"""Cestas cerradas D+1 a partir de listas de hace nueve sesiones y panel de reservas."""
import math
from universe import UNIVERSE
from tracebook import record_fills, origin

ASSETS=('GLD','IEF','TLT','DBC')
ROUTES=('Selector','Consenso','Tendencia 10','Selector defensivo','Consenso defensivo')

def signals(p):
    days,prices=p['days'],p['entryPrices']
    def mark(i,s,side):
        return prices[i][s][side]
    def top(score):
        order=sorted(score,key=lambda s:(-score[s],s))
        a=order[0]
        return [a,next((b for b in order[1:] if UNIVERSE[b][1]!=UNIVERSE[a][1]),order[1])]
    result=[None]*len(days)
    pairs={}
    gaps=[]
    for i in range(20,len(days)):
        j=i-9
        # Solo las dos clasificaciones conocidas al cierre de origen.
        frozen=p['confirmed'].get(days[j],{})
        trend,adaptive=[frozen.get(k) or p['members'][k][j] for k in ('Tendencia','Adaptativo')]
        rank={}
        for row in (trend,adaptive):
            for pos,s in enumerate(row):
                rank[s]=rank.get(s,0)+(1-pos/len(row))
        move={s:-mark(i,s,1)/mark(j+1,s,0) for s in rank}
        a,b=top(rank),top(move)
        fixed=p['confirmed'].get(days[i],{}).get('research')
        if fixed:
            a,b=fixed['consensus'],fixed['pullback']
        pairs[i]=a,b
        if i>=199:
            edge=sum(gaps[-126:])/126
            gate=p['spy'][i]>sum(p['spy'][i-199:i+1])/200
            result[i]=[a,b,trend[:2],gate,round(edge,10),edge>0]
            if fixed:
                result[i]=fixed['row']
        # Se conserva la señal de referencia original (evaluación D+3). La ejecución pasa a D+1.
        # La cesta que vence hoy solo puede decidir a partir de mañana.
        if i>=37:
            def ret(row):
                return sum(mark(i,s,1)/mark(i-14,s,0) for s in row)/2
            old,new=pairs[i-17]
            gaps.append(max(-.12,min(.12,ret(new)-ret(old))))
    return result

def attach(p,ledger,stamp,bars):
    journal=ledger['confirmedBaskets']
    for day,snap in p['confirmed'].items():
        if 'research' in journal[day]:
            snap['research']=journal[day]['research']
    p['plus']=signals(p)
    for i,day in enumerate(p['days']):
        if day not in p['confirmed'] or not p['plus'][i]:
            continue
        a,b,t,on,edge,dip=p['plus'][i]
        rec=journal[day].setdefault('research',dict(row=p['plus'][i],consensus=a,pullback=b,
                   sourceDay=p['days'][i-9],stamp=stamp,source=origin(stamp)))
        snap=p['confirmed'][day]
        snap['research']=rec
        chosen=b if dip else a
        for key,row in zip(ROUTES,[chosen,a,t,chosen if on else [],a if on else []]):
            snap[key]=row
        snap['Tendencia 12']=t  # Compatibilidad de las suscripciones y exportaciones D+3.
        # Estas cotizaciones también cubren las primeras nueve listas previas al alta.
        for j in range(i+1,min(len(p['days']),i+18)):
            for s in set(a+b+t):
                if s in p['entryPrices'][j]:
                    continue
                q=bars[s].loc[p['days'][j]]
                p['entryPrices'][j][s]=[round(float(q.o)*1e6),round(float(q.c)*1e6)]
    if not bars:
        return
    import family
    family.attach(p,journal,bars,stamp)
    # Guardar las aperturas y salidas de las nuevas cestas en el registro aditivo.
    import pandas as pd
    symbols=sorted({s for row in journal.values() if 'research' in row for group in row['research']['row'][:3] for s in group})
    symbols=sorted(set(symbols) | {s for row in journal.values() for pair in row.get('family',{}).get('pairs',{}).values() for s in pair})
    if symbols:
        def table(col):
            return pd.DataFrame({s:bars[s][col] for s in symbols if s in bars},index=p['days'])
        tape=dict(o=table('o'),c=table('c'),obs={'price':table('raw')})
        record_fills(tape,len(p['days'])-1,journal,ledger,stamp,research=True)

def reserve(p,bars):
    # Ante una serie incompleta, suspender el laboratorio sin afectar a los planes.
    panel={}
    for s in ASSETS:
        if s not in bars:
            return
        vals=bars[s].c.reindex(p['days'])
        if not all(math.isfinite(x) and x>0 for x in vals):
            return
        panel[s]=[round(float(x),6) for x in vals]
    p['reserve']=panel
