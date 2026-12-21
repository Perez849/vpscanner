"""Publica una edición atómica de investigación. Ejecución desde la raíz."""
from pathlib import Path
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
import json
from morning import publish
import numpy as np
import pandas as pd
from model import H, COST, N, EXPERTS, features, run, analogues
from feed import fetch
from planning import planning
from tracebook import verify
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

def build(bars,ref,now,ledger,preview=False):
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
    locked=ledger.get('confirmedBaskets',{}).get(date,{})
    picks=locked.get(route,list(names[top]))
    valid=p['valid'].iloc[-1]
    if not all(valid.get(s,False) for s in picks+locked.get('Tendencia',[])) or not valid.iloc[m['legs']['Tendencia'][0][-1]].all() or not valid.iloc[top].all() or valid.sum()<.85*len(names):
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
    if confirmed:
        signal=ledger['confirmedBaskets'][date]
        if signal.get('source') and 'scores' not in signal:
            signal['scores']={key:{sym:float(m['scores'][key][-1,names.get_loc(sym)]) for sym in signal[key]}
                              for key in ('Tendencia','Adaptativo')}
            signal['weights']=weights
    edition=dict(plan=plan,version=3,route=route,stamp=now.isoformat(timespec='minutes'),date=date,ref=ref,
                stage='Archivo' if preview else 'Intradiaria' if intra else 'Cierre' if confirmed else 'Último cierre' if ny.hour>=10 or ny.weekday()>=5 else 'Preapertura',
                total=len(UNIVERSE),rows=rows,picks=picks,dates=list(p['c'].index[-64:]),tape=tape,
                reports=reports,weights=weights,risk=risk,tracking=tracking)
    publish(edition,ledger)
    return edition

def execution_data(plan,bars,previous):
    """Tipos USD por EUR y precios adicionales para contrastar plazos sin cambiar señales."""
    days=plan['days']
    prior=dict(zip(previous.get('days',[]),previous.get('eurUsd',[])))
    fx=bars.get('EURUSD=X')
    quotes=fx.c.reindex(days,method='ffill') if fx is not None else {}
    rates=[]
    for day in days:
        rate=prior.get(day) or quotes.get(day)
        rates.append(round(float(rate),6) if rate and np.isfinite(rate) and rate>0 else None)
    plan['eurUsd']=rates
    # Ampliar exclusivamente las ventanas de las parejas del Selector ya calculadas.
    # No interpolar ni completar precios faltantes con el último cierre.
    for i,row in enumerate(plan['plus']):
        if not row:
            continue
        for sym in row[1 if row[5] else 0]:
            if sym not in bars:
                continue
            for j in range(i+1,min(len(days),i+41)):
                prices=plan['entryPrices'][j]
                if sym in prices or days[j] not in bars[sym].index:
                    continue
                q=bars[sym].loc[days[j]]
                if q.o>0 and q.c>0 and np.isfinite(q.o+q.c):
                    prices[sym]=[round(float(q.o)*1e6),round(float(q.c)*1e6)]

def rotation_prices(plan,ledger,bars,stamp):
    """Primera apertura observada y retorno ajustado entre aperturas consecutivas."""
    from tracebook import origin
    days=bars['SPY'].index
    fx=bars.get('EURUSD=X')
    tape=ledger.setdefault('rotation',{})
    # Una misma apertura puede corresponder a varios modelos y demoras.
    # Cada uno conserva su último origen válido si faltó una señal.
    from plus import ROUTES
    previous={}
    for i in range(1,len(days)):
        entry=days[i]
        opening=datetime.fromisoformat(entry+'T09:30').replace(tzinfo=NY)
        symbols=set()
        starts={}
        for lag in range(1,min(15,i)+1):
            signal=plan['confirmed'].get(days[i-lag])
            if not signal:
                continue
            keys=['Tendencia','Adaptativo']
            if lag in (1,3):
                keys.extend(ROUTES)
            for key in keys:
                if key not in signal:
                    continue
                new=signal[key]
                if not new and not key.endswith('defensivo'):
                    continue
                released=(signal if key in ('Tendencia','Adaptativo') else signal.get('research',{})).get('stamp')
                if not released or datetime.fromisoformat(released)>=opening:
                    continue
                slot=(key,lag,i%15)
                start,old=previous.get(slot,(None,[]))
                previous[slot]=(entry,new)
                symbols.update(new)
                symbols.update(old)
                for sym in old:
                    starts.setdefault(sym,set()).add(start)
        if not symbols:
            continue
        row=tape.setdefault(entry,dict(quotes={}))
        if not row.get('fx') and fx is not None:
            quotes=fx.c.loc[:entry].dropna()
            if len(quotes) and quotes.iloc[-1]>0:
                row['fx']=round(float(quotes.iloc[-1]),6)
        for sym in sorted(symbols):
            prices=bars.get(sym)
            if prices is None or entry not in prices.index:
                continue
            q=prices.loc[entry]
            if not (min(q.o,q.raw,q.c)>0 and np.isfinite(q.o+q.raw+q.c)):
                continue
            item=row['quotes'].setdefault(sym,dict(open=round(float(q.o*q.raw/q.c),4),seen=stamp))
            for start in sorted(starts.get(sym,()),reverse=True):
                if start==item.get('start') or start in item.get('links',{}):
                    continue
                if start not in prices.index or not (prices.at[start,'o']>0):
                    continue
                ratio=float(q.o/prices.at[start,'o'])
                if not np.isfinite(ratio) or ratio<=0:
                    continue
                if 'start' not in item:
                    item.update(start=start,ratio=ratio)
                else:
                    item.setdefault('links',{})[start]=ratio
            ledger.setdefault('observations',{}).setdefault(item['seen'],origin(item['seen']))
    plan['rotation']=tape


def main():
    path=ROOT/'ledger.json'
    # El registro ya existe en producción. Nunca reiniciarlo por una descarga parcial.
    original=path.read_text()
    ledger=json.loads(original)
    if not ledger.get('confirmedBaskets'):
        raise ValueError('Registro ausente o vacío')
    bars=fetch()
    edition=build(bars,'SPY',datetime.now(timezone.utc),ledger)
    from plus import attach, reserve
    attach(edition['plan'],ledger,edition['stamp'],bars)
    reserve(edition['plan'],bars)
    rotation_prices(edition['plan'],ledger,bars,edition['stamp'])
    verify(json.loads(original),ledger,edition['plan'])
    previous=json.loads((ROOT/'latest.json').read_text())['plan']
    execution_data(edition['plan'],bars,previous)
    previous=previous['days']
    days=edition['plan']['days']
    if days[:len(previous)]!=previous:
        raise ValueError('Revisión de sesiones ya publicadas, requiere revisión manual')
    data=encode(edition)
    path.write_text(encode(ledger))
    (ROOT/'latest.json').write_text(data)
    print(edition['date'],edition['stage'],len(edition['rows']),edition['picks'])
if __name__=='__main__':
    main()
