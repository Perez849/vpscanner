"""Registro aditivo de señales y ejecuciones teóricas. Nunca recibe datos personales."""
import os
import math
from model import H

ROUTES=('Tendencia','Adaptativo')

def origin(stamp):
    return dict(observed=stamp,run=os.getenv('GITHUB_RUN_ID'),code=os.getenv('GITHUB_SHA'))

def record_fills(p,stop,journal,ledger,stamp,research=False):
    # La misma pareja (apertura, instrumento) comparte precios entre estrategias,
    # pero nunca identidad, orden de selección, presupuesto ni estado personal.
    closes=p['c']
    dates=closes.index
    if not dates.is_unique or not dates.is_monotonic_increasing:
        raise ValueError('Sesiones inválidas')
    fills=ledger.setdefault('fills',{})
    raw=p['obs']['price']
    observed=ledger.setdefault('observations',{})
    for day,signal in sorted(journal.items()):
        if day not in dates or day>dates[stop]:
            raise ValueError('Señal publicada fuera del calendario '+day)
        i=dates.get_loc(day)
        names=sorted({s for route in ROUTES for s in signal.get(route,[])})
        if research:
            if 'research' not in signal or i+1>stop:
                continue
            names=sorted({s for group in signal['research']['row'][:3] for s in group})
            current=sorted(set(names) | {s for pair in signal.get('family',{}).get('pairs',{}).values() for s in pair})
        for j in ([j for j in (i+1,i+3) if j<=stop] if research else range(i+1,min(stop,i+H)+1)):
            entry=dates[j]
            if signal.setdefault('entries',{}).setdefault(str(j-i),entry)!=entry:
                raise ValueError('Cambio en las sesiones de entrada '+day)
            table=fills.setdefault(entry,{})
            end=j+H-1
            for symbol in (current if research and j==i+1 else names):
                if symbol not in closes:
                    continue
                x=table.get(symbol)
                if x and 'exit' in x:
                    if end>stop or x['exit']!=dates[end]:
                        raise ValueError('Cambio en la sesión de salida '+entry)
                    continue
                adj_open=p['o'].at[entry,symbol]
                adj_close=closes.at[entry,symbol]
                price=raw.at[entry,symbol]
                if not all(math.isfinite(v) and v>0 for v in (adj_open,adj_close,price)):
                    continue
                if x is None:
                    x=table[symbol]=dict(open=round(float(adj_open*price/adj_close),4),seen=stamp)
                    observed.setdefault(stamp,origin(stamp))
                if end<=stop:
                    exit_day=dates[end]
                    close=raw.at[exit_day,symbol]
                    final=closes.at[exit_day,symbol]
                    if not all(math.isfinite(v) and v>0 for v in (close,final)):
                        continue
                    # Mismo corte del proveedor para ambos extremos, incluso tras un split.
                    # Conservar también la apertura que se observó en su día.
                    x.update(exit=exit_day,close=float(close),basis=float(adj_open),
                             adjusted=float(final),gross=float(final/adj_open-1),sealed=stamp)
                    observed.setdefault(stamp,origin(stamp))
    return fills

def verify(old,new,plan):
    def contains(a,b):
        if isinstance(a,dict):
            return isinstance(b,dict) and all(k in b and contains(v,b[k]) for k,v in a.items())
        return a==b
    for key in ('confirmedBaskets','fills','observations','rotation'):
        if not contains(old.get(key,{}),new.get(key,{})):
            raise ValueError('Modificación de un dato sellado en '+key)
    for day,signal in new['confirmedBaskets'].items():
        for route,pair in signal.get('family',{}).get('pairs',{}).items():
            if len(pair)!=2 or len(set(pair))!=2 or plan['confirmed'][day].get(route)!=pair:
                raise ValueError('Pareja incompleta o alterada '+day)
        for route,n in [('Tendencia',4),('Adaptativo',5)]:
            if len(set(signal[route]))!=n or len(signal[route])!=n or signal[route]!=plan['confirmed'][day][route]:
                raise ValueError('Lista incompleta o alterada '+day)
    if plan['fills']!=new['fills']:
        raise ValueError('Faltan precios en la edición')
