"""Publica una edición atómica de investigación. Ejecución desde la raíz."""
from pathlib import Path
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
import json
import urllib.request
import numpy as np
import pandas as pd
from model import H, COST, panel, fit_score, select, validate, choose, applied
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

def context(macro, ideas):
    output={}
    if macro:
        m=macro['current']
        output['macro']=dict(phase=m['phase'],rating=m['call_strength'],probs=m['probs'],
                             date=m['date'],stamp=macro['meta']['generated_utc'])
    if ideas:
        s=ideas['sesion']
        output['news']=dict(stamp=s['cuando'],title=s['titular'].replace('*',''),brief=s['pulso'],
                          facts=[{k:h.get(k,'') for k in ('titulo','detalle','efecto')} for h in s.get('hechos',[])[:6]])
    return output

def fetch():
    # Igual que el escáner, pero aquí se conserva la sesión abierta.
    from concurrent.futures import ThreadPoolExecutor
    from vp.data import parse, HOSTS, URL, UA, span
    from urllib.parse import quote
    import time
    def load(s):
        for i in range(3):
            try:
                url=URL.format(host=HOSTS[i%2],sym=quote(s,safe=''),span=span('7y'))
                req=urllib.request.Request(url,headers={'User-Agent':UA,'Accept':'application/json'})
                with urllib.request.urlopen(req,timeout=18) as res:
                    obj=json.load(res)
                b=parse(obj)
                if b is not None:
                    return s,b,obj['chart']['result'][0]['meta'].get('exchangeTimezoneName') or 'America/New_York'
            except Exception as e:
                if i==2:
                    print(s,type(e).__name__)
            time.sleep(2**i)
        return s,None,None
    with ThreadPoolExecutor(max_workers=4) as pool:
        raw=list(pool.map(load,list(CONTEXT)+list(UNIVERSE)))
    data={}
    for s,b,tz in raw:
        if b is None:
            continue
        dates=pd.to_datetime(b['t'],unit='s',utc=True).tz_convert(ZoneInfo(tz)).strftime('%Y-%m-%d')
        a=pd.DataFrame({k:b[k] for k in 'ohlcv'},index=dates)
        a=a[~a.index.duplicated(keep='last')].sort_index().dropna()
        if len(a)>180 and a.c.iloc[-1]>0:
            data[s]=a
    return data

def extras():
    m=s=None
    try:
        req=urllib.request.Request('https://raw.githubusercontent.com/Perez849/reloj-inversion/main/docs/data/data.json')
        with urllib.request.urlopen(req,timeout=12) as res:
            m=json.load(res)
        context(m,None)
    except Exception as e:
        print('Macro no disponible',e)
        m=None
    try:
        s=json.loads(Path('data/ideas.json').read_text())
        context(None,s)
    except Exception as e:
        print('Noticias no disponibles',e)
        s=None
    return context(m,s)

def ledger_update(ledger, bars, ref, date, picks, rows, now, confirmed, route='Combinado'):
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
                positions.append(dict(s=t,signal=date,stamp=stamp,score=scores[t],missing=False))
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
                    level=round(float(a.iloc[-1]),4)))
    universe={s:b for s,b in bars.items() if s in UNIVERSE and b.index[-1]==date and len(b)>180
              and b.c.iloc[-1]>2 and (b.v*b.c).iloc[-21:-1].median()>5e6
              and b.index.intersection(bars[ref].index[-65:]).size==65}
    if not preview and len(universe)<.85*len(UNIVERSE):
        raise ValueError('Cobertura insuficiente, se conserva la última edición')
    df,c=panel({**universe,ref:bars[ref]},ref)
    day=fit_score(df,c.index,len(c)-1,len(c)-1).loc[date].sort_values('score',ascending=False)
    if len(day)<.85*len(universe):
        raise ValueError('Faltan factores para demasiados activos')
    # Una barra parcial no debe cerrar una cohorte histórica.
    report=validate(df,c.iloc[:-1] if intra else c)
    route=choose(report['periods'])
    day=applied(day,route)
    picks=select(day,c,date,route)
    rows=[]
    for s,r in day.iterrows():
        name,group,kind=UNIVERSE[s]
        line=c[s].tail(64)
        reasons=[]
        for condition,why in [(r.score<66,'Puntuación inferior a 66'),(r.above<=0,'Bajo la media de 50 sesiones'),
           (r.excess<=0,'Fuerza relativa negativa'),(r.volatility>=.65,'Volatilidad anualizada elevada'),
           (r.speed>=4.5,'Subida semanal demasiado acelerada'),(route=='Combinado' and r.linear+r.trees<=0,'Previsión conjunta desfavorable'),
           (r.breadth<.25,'Amplitud inferior al 25 %')]:
            if condition:
                reasons.append(why)
        if not reasons and s not in picks:
            reasons.append('Límite de cuatro ideas, sector repetido o correlación elevada')
        row=dict(s=s,name=name,group=group,kind=kind,price=round(float(line.iloc[-1]),2),
                 resistance=round(float(bars[s].h.iloc[-21:-1].max()),2),
                 average=round(float(line.tail(50).mean()),2),line=(100*line/line.iloc[0]).round(3).tolist(),
                 reasons=reasons,pick=s in picks)
        row.update({k:round(float(v),5 if k!='score' else 1) for k,v in r.items() if k not in ('alpha','net')})
        rows.append(row)
    tracking=ledger_update(ledger,bars,ref,date,picks,rows,now,confirmed,route)
    return dict(version=2,route=route,stamp=now.isoformat(timespec='minutes'),date=date,ref=ref,
                stage='Archivo' if preview else 'Intradiaria' if intra else 'Cierre' if confirmed else 'Último cierre' if ny.hour>=10 else 'Preapertura',
                total=len(UNIVERSE) if not preview else len(universe),rows=rows,picks=picks,
                dates=list(c.index[-64:]),tape=tape,report=report,tracking=tracking,**extra)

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
