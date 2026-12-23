"""Serie diaria ajustada para análisis y cierre nominal para la ficha."""
import json
import urllib.request
from zoneinfo import ZoneInfo
import pandas as pd
import numpy as np
from universe import UNIVERSE, CONTEXT

def adjust(b,payouts,zone):
    # Precios con splits del proveedor. Reinversión de cada distribución al
    # cierre ex-dividendo. El factor de esa fecha cancela al entrar en apertura.
    dates=pd.to_datetime(b['t'],unit='s',utc=True).tz_convert(zone).date
    cash={}
    for event in payouts:
        day=pd.Timestamp(event['date'],unit='s',tz='UTC').tz_convert(zone).date()
        cash[day]=cash.get(day,0.)+round(float(event['amount']),6)
    raw=b['c'].round(4)
    div=np.array([cash.get(d,0.) for d in dates])
    if np.any((div>0)&(~np.isfinite(raw)|(raw<=0))):
        raise ValueError('Dividendo sin cierre')
    scale=np.cumprod(1+np.divide(div,raw,out=np.zeros_like(div),where=div!=0))
    b['raw']=raw
    for k in 'ohlc':
        b[k]=b[k].round(4)*scale

def fetch(symbols=None,expected_session=None):
    # También se conserva la sesión en curso para la edición provisional.
    from concurrent.futures import ThreadPoolExecutor
    HOSTS=('query1.finance.yahoo.com','query2.finance.yahoo.com')
    URL='https://{host}/v8/finance/chart/{sym}?{span}&interval=1d&includeAdjustedClose=true&events=div%7CcapitalGains'
    UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'
    def span(_):
        return f'period1=1262304000&period2={int(time.time())+86400}' 
    from urllib.parse import quote
    import time
    def load(s):
        for i in range(3):
            try:
                url=URL.format(host=HOSTS[i%2],sym=quote(s,safe=''),span=span('17y'))
                req=urllib.request.Request(url,headers={'User-Agent':UA,'Accept':'application/json'})
                with urllib.request.urlopen(req,timeout=18) as res:
                    obj=json.load(res)
                result=obj['chart']['result'][0]
                z=result['indicators']
                q=z['quote'][0]
                b={k:np.asarray(q[f],float) for k,f in zip('ohlcv',('open','high','low','close','volume'))}
                b['t']=np.asarray(result['timestamp'])
                zone=ZoneInfo(result['meta'].get('exchangeTimezoneName') or 'America/New_York')
                if s=='SPY' and expected_session and i<2:
                    # Una respuesta HTTP válida puede venir atrasada. Probar el
                    # otro servidor antes de aceptar la última sesión disponible.
                    valid=np.logical_and.reduce([np.isfinite(b[k]) for k in 'ohlcv']) & (b['o']>0) & (b['c']>0)
                    last=pd.Timestamp(b['t'][valid].max(),unit='s',tz='UTC').tz_convert(zone).date().isoformat()
                    if last<expected_session:
                        print(f'SPY hasta {last}, se esperaba {expected_session}. Reintentando.')
                        raise ValueError('SPY atrasado')
                if s in UNIVERSE or s in ('SPY','GLD','IEF','TLT','DBC'):
                    payouts=[]
                    for key in ('dividends','capitalGains'):
                        payouts.extend(result.get('events',{}).get(key,{}).values())
                    if s=='SPY' and not payouts:
                        raise ValueError('SPY sin historial de dividendos')
                    adjust(b,payouts,zone)
                else:
                    b['raw']=b['c'].copy()
                return s,b,result['meta'].get('exchangeTimezoneName') or 'America/New_York'
            except Exception as e:
                if isinstance(e,(NameError,TypeError,AttributeError)):
                    raise
                if i==2:
                    print(s,type(e).__name__)
            time.sleep(2**i)
        return s,None,None
    with ThreadPoolExecutor(max_workers=4) as pool:
        if symbols is None:
            symbols=list(CONTEXT)+list(UNIVERSE)+(['IEF','DBC'] if 'GLD' in CONTEXT else [])
        raw=list(pool.map(load,symbols))
    data={}
    for s,b,tz in raw:
        if b is None:
            continue
        dates=pd.to_datetime(b['t'],unit='s',utc=True).tz_convert(ZoneInfo(tz)).strftime('%Y-%m-%d')
        a=pd.DataFrame({k:b[k] for k in ('o','h','l','c','v','raw')},index=dates)
        a=a.replace([np.inf,-np.inf],np.nan)
        a=a[(a.c>0)&(a.o>0)]
        a=a[~a.index.duplicated(keep='last')].sort_index().dropna()
        if len(a)>180 and a.c.iloc[-1]>0:
            data[s]=a
    return data

