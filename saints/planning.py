"""Trayectorias brutas por cesta para simular los gastos en el navegador."""
import numpy as np
from model import H
from tracebook import record_fills, origin

def entry_prices(p,first,stop,members,confirmed):
    """Solo ventanas tras una señal, hasta D+15 y la apertura de renovación."""
    close,op=p['c'],p['o']
    symbols={s:i for i,s in enumerate(close.columns)}
    tape=[]
    until={}
    for i,day in enumerate(close.index[first:stop+1]):
        # Las listas de hoy solo habilitan precios de mañana en adelante.
        prices={}
        for symbol,end in list(until.items()):
            if end<i:
                del until[symbol]
                continue
            j=symbols.get(symbol)
            if j is None:
                continue
            o=op.iat[first+i,j]
            c=close.iat[first+i,j]
            if np.isfinite(o) and np.isfinite(c) and min(o,c)>0:
                prices[symbol]=[round(float(o)*1e6),round(float(c)*1e6)]
        tape.append(prices)
        for name,rows in members.items():
            for symbol in (rows[i] if i<len(rows) else [])+confirmed.get(day,{}).get(name,[]):
                until[symbol]=i+2*H
    return tape

def planning(p,models,last,ledger,confirmed,stamp):
    dates=p['c'].index
    first=dates.searchsorted('2018-01-02')
    stop=dates.get_loc(last)
    paths={}
    members={}
    returns={}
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
        members[name]=[]
        returns[name]=[]
        for i in range(first,stop):
            tickers=ids[i]
            ratio=close[i+1:min(i+H,stop)+1,tickers]/op[i+1,tickers]
            if not np.isfinite(ratio).all() or np.any(ratio<=0):
                raise ValueError('Precios incompletos para el plan de '+name+' '+dates[i])
            members[name].append(list(p['c'].columns[tickers]))
            returns[name].append(np.rint((ratio[-1]-1)*1e7).astype(int).tolist())
            rows.append(np.rint((ratio.mean(axis=1)-1)*1e7).astype(int).tolist())
        paths[name]=rows
    if confirmed and last==dates[-1]:
        if last not in journal:
            journal[last]=dict(stamp=stamp,source=origin(stamp),**basket)
    fills=record_fills(p,stop,journal,ledger,stamp)
    # Valorar exclusivamente los títulos de la primera lista publicada.
    # Conservar el rendimiento de vencimiento para planes de más de 50 sesiones.
    confirmed_data={}
    for day,record in sorted(journal.items()):
        if day not in dates or day>last:
            continue
        i=dates.get_loc(day)
        end=min(stop,i+H)
        marks={}
        if end>i:
            for name in paths:
                if name in record.get('settled',{}):
                    marks[name]=record['settled'][name]
                    continue
                names=record.get(name,[])
                cols=p['c'].columns.get_indexer(names)
                if not names or (cols<0).any():
                    continue
                ratios=close[end,cols]/op[i+1,cols]
                if not np.isfinite(ratios).all() or (ratios<=0).any():
                    continue
                marks[name]=dict(asof=dates[end],gross=float(ratios.mean()-1))
                if end==i+H:
                    record.setdefault('settled',{})[name]=marks[name]
        confirmed_data[day]=dict(**({'recovered':True} if record.get('recovered') else {}),stamp=record['stamp'],marks=marks,entries=record.get('entries',{}),source=record.get('source'),
                                 **{key:record[key] for key in paths if key in record})
    return dict(fills=fills,observations=ledger['observations'],candidates=basket,days=list(dates[first:stop+1]),spy=p['spy'].values[first:stop+1].round(6).tolist(),
                paths=paths,members=members,returns=returns,confirmed=confirmed_data,
                entryPrices=entry_prices(p,first,stop,members,confirmed_data))
