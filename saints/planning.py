"""Trayectorias brutas por cesta para simular los gastos en el navegador."""
import numpy as np
from model import H

def planning(p,models,last,ledger,confirmed,stamp):
    dates=p['c'].index
    first=dates.searchsorted('2018-01-02')
    stop=dates.get_loc(last)
    paths={}
    journal=ledger.setdefault('confirmedBaskets',{})
    close=p['c'].values
    op=p['o'].values
    basket={}
    for name in ('Adaptativo','Tendencia'):
        ids=models['legs'][name][0]
        basket[name]=list(p['c'].columns[ids[-1]])
        # Cada fila contiene los retornos a 1..15 cierres de la MISMA cesta.
        # Una fila al final del histórico solo incluye cierres ya observados.
        rows=[]
        for i in range(first,stop):
            tickers=ids[i]
            ratio=close[i+1:min(i+H,stop)+1,tickers]/op[i+1,tickers]
            if not np.isfinite(ratio).all() or np.any(ratio<=0):
                raise ValueError('Precios incompletos para el plan de '+name+' '+dates[i])
            rows.append(np.rint((ratio.mean(axis=1)-1)*1e7).astype(int).tolist())
        paths[name]=rows
    if confirmed and last==dates[-1]:
        journal.setdefault(last,dict(stamp=stamp,**basket))
    return dict(days=list(dates[first:stop+1]),spy=p['spy'].values[first:stop+1].round(6).tolist(),
                paths=paths,confirmed={k:journal[k] for k in sorted(journal)[-50:]})
