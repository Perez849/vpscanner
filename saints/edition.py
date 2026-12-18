"""Publica una edición atómica de investigación. Ejecución desde la raíz."""
from pathlib import Path
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
import json
import urllib.request
import numpy as np
import pandas as pd
from model import H, COST, N, EXPERTS, features, run, analogues
from feed import fetch
from planning import planning
from universe import CONTEXT, UNIVERSE

ROOT = Path(__file__).parent
NY = ZoneInfo('America/New_York')
MAD = ZoneInfo('Europe/Madrid')

def encode(obj):
    def cast(x):
        if isinstance(x,np.generic):
            return x.item()
        raise TypeError(type(x))
    return json.dumps(obj,ensure_ascii=False,allow_nan=False,default=cast,separators=(',',':'))

def extras():
    """Prensa externa fechada. Nunca se usa como etiqueta ni como señal."""
    import xml.etree.ElementTree as ET
    from email.utils import parsedate_to_datetime
    import urllib.parse
    links=[]
    try:
        search=urllib.parse.quote('("Wall Street" OR "S&P 500" OR Nasdaq OR "Reserva Federal" OR "Ibex 35") when:1d')
        url='https://news.google.com/rss/search?q='+search+'&hl=es&gl=ES&ceid=ES:es'
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=10) as res:
            feed=ET.fromstring(res.read(2000000))
        for item in feed.findall('.//item'):
            link=item.findtext('link') or ''
            if not link.startswith('https://news.google.com/'):
                continue
            stamp=parsedate_to_datetime(item.findtext('pubDate'))
            source=item.findtext('source') or ''
            title=(item.findtext('title') or '').removesuffix(' - '+source)
            if title and source and not any(l['source']==source for l in links):
                links.append(dict(title=title,source=source,url=link,stamp=stamp.isoformat()))
        links.sort(key=lambda x:x['stamp'],reverse=True)
    except Exception as e:
        print('Sin titulares',type(e).__name__)
    return dict(links=links[:6])

def ledger_update(ledger, bars, ref, date, picks, rows, now, confirmed, route='Adaptativo'):
    dates=bars[ref].index
    positions=ledger.setdefault('positions',[])
    snapshots=ledger.setdefault('snapshots',[])
    if snapshots and date<snapshots[-1]['date']:
        raise ValueError('Edición anterior a la ya publicada')
    previous=snapshots[-1] if snapshots and snapshots[-1].get('route')==route else {}
    stamp=now.isoformat(timespec='minutes')
    scores={r['s']:r['score'] for r in rows}
    for r in rows:
        last=previous.get('scores',{}).get(r['s'])
        r['delta']=round(r['score']-last,1) if last is not None else None
    for p in positions:
        if p.get('closed'):
            continue
        p['missing']=True
        t=p['s']
        if t not in bars or p['signal'] not in dates:
            continue
        start=dates.get_loc(p['signal'])+1
        if start>=len(dates):
            p['missing']=False
            continue
        end=min(start+H-1,len(dates)-1)
        if not {dates[start],dates[end]}.issubset(bars[t].index):
            continue
        def pnl(s):
            return bars[s].loc[dates[end],'c']/bars[s].loc[dates[start],'o']-1
        p.update(entry=dates[start],asof=dates[end],age=end-start+1,net=pnl(t)-COST,
                 ref=pnl(ref),closed=end-start+1==H and (dates[end]<date or confirmed or date<now.astimezone(NY).date().isoformat()),missing=False)
    if confirmed:
        for t in picks:
            if not any(p['s']==t and (not p.get('closed') or p['signal']==date) for p in positions):
                positions.append(dict(s=t,route=route,signal=date,stamp=stamp,score=scores[t],missing=False))
    snap=dict(route=route,stamp=stamp,date=date,picks=picks,confirmed=confirmed,scores=scores,
              top=[r['s'] for r in rows[:5]])
    ledger['snapshots']=(snapshots+[snap])[-90:]
    return dict(positions=positions,snapshots=[{k:v for k,v in x.items() if k!='scores'}
        for x in ledger['snapshots'][-21:]])

def build(bars,ref,now,ledger,extra,preview=False):
    ny=now.astimezone(NY)
    today=ny.date().isoformat()
    date=bars[ref].index[-1]
    if date>today or (ny.date()-datetime.fromisoformat(date).date()).days>4:
        raise ValueError('Referencia fuera de fecha')
    intra=date==today and (ny.hour,ny.minute)<(16,20)
    if not preview and ((ny.hour,ny.minute)>=(10,0) and ny.weekday()<5 and date!=today):
        # Posible festivo o descarga incompleta. No se inicia un seguimiento.
        print('Sesión anterior o festivo')
    confirmed=not preview and date==today and not intra and ny.weekday()<5
    tape=[]
    for s,name in CONTEXT.items():
        if s not in bars:
            continue
        a=bars[s].c.tail(64)
        if len(a)<22 or (a<=0).any():
            continue
        tape.append(dict(s=s,name=name,date=a.index[-1],day=a.iloc[-1]/a.iloc[-2]-1,
                    week=a.iloc[-1]/a.iloc[-6]-1,month=a.iloc[-1]/a.iloc[-21]-1,
                    line=(100*a/a.iloc[0]).round(3).tolist(),dates=list(a.index),
                    level=round(float(bars[s].iloc[-1].get('raw',a.iloc[-1])),4)))

    if not preview and len(set(bars)&set(UNIVERSE))<len(UNIVERSE)*.95:
        raise ValueError('Cobertura insuficiente')
    p=features(bars,ref)
    m,reports=run(p,p['c'].index[-2] if intra else date)
    route='Adaptativo'
    names=p['c'].columns
    top=m['legs'][route][0][-1]
    picks=list(names[top])
    valid=p['valid'].iloc[-1]
    if not valid.iloc[top].all() or valid.sum()<.85*len(names):
        raise ValueError('Faltan datos de la última sesión')
    cases=analogues(p,m)
    rows=[]
    for j,sym in enumerate(names):
        if not valid[sym]:
            continue
        name,group,kind=UNIVERSE[sym]
        line=p['c'][sym].tail(64)
        scores={k:round(float(m['scores'][k][-1,j])*100,1) for k in EXPERTS}
        row=dict(s=sym,name=name,cases=cases.get(sym),group=group,kind=kind,line=(line/line.iloc[0]*100).round(3).tolist(),
                 score=round(float(m['scores'][route][-1,j])*100,2),experts=scores,
                 breadth=round(float(p['breadth'].iloc[-1]),5),pick=sym in picks,
                 mlHit=round(float(m['hit'].iloc[-1,j]),4),
                 mlRank=round(float(m['pred'].iloc[-1,j]),4))
        for k in ('trend','turn','relative','flow','resilience','squeeze','near','medium','sector'):
            row[k]=round(float(p['q'][k].iloc[-1,j]),5)
        for k,frame in p['obs'].items():
            value=frame.iloc[-1,j]
            row[k]=round(float(value),5) if np.isfinite(value) else None
        rows.append(row)
    rows.sort(key=lambda r:-r['score'])
    weights=m['weights'].iloc[-1].to_dict()
    tracking=ledger_update(ledger,bars,ref,date,picks,rows,now,confirmed,route)
    corr=p['c'][picks].tail(61).pct_change(fill_method=None).corr()
    risk=dict(corr=corr.round(3).values.tolist(),vol=float(p['c'][picks].tail(61).pct_change(fill_method=None).mean(axis=1).std()*252**.5))
    plan=planning(p,m,p["c"].index[-2] if intra else date,ledger,confirmed,now.isoformat(timespec="minutes"))
    return dict(plan=plan,version=3,route=route,stamp=now.isoformat(timespec='minutes'),date=date,ref=ref,
                stage='Archivo' if preview else 'Intradiaria' if intra else 'Cierre' if confirmed else 'Último cierre' if ny.hour>=10 else 'Preapertura',
                total=len(UNIVERSE),rows=rows,picks=picks,dates=list(p['c'].index[-64:]),tape=tape,
                reports=reports,weights=weights,risk=risk,tracking=tracking,**extra)

def main():
    path=ROOT/'ledger.json'
    ledger=json.loads(path.read_text()) if path.exists() else {}
    bars=fetch()
    edition=build(bars,'SPY',datetime.now(timezone.utc),ledger,extras())
    data=encode(edition)
    path.write_text(encode(ledger))
    (ROOT/'latest.json').write_text(data)
    print(edition['date'],edition['stage'],len(edition['rows']),edition['picks'])
if __name__=='__main__':
    main()
