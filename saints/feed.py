"""Serie diaria ajustada para análisis y cierre nominal para la ficha."""
import json
import urllib.request
from zoneinfo import ZoneInfo
import pandas as pd
import numpy as np
from universe import UNIVERSE, CONTEXT

def fetch():
    # También se conserva la sesión en curso para la edición provisional.
    from concurrent.futures import ThreadPoolExecutor
    HOSTS=('query1.finance.yahoo.com','query2.finance.yahoo.com')
    URL='https://{host}/v8/finance/chart/{sym}?{span}&interval=1d&includeAdjustedClose=true'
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
                adj=np.asarray(z['adjclose'][0]['adjclose'],float) if z.get('adjclose') else b['c']
                if s in UNIVERSE or s=='SPY':
                    if not z.get('adjclose'):
                        raise ValueError('Sin ajuste por dividendos')
                ratio=adj/b['c']
                if np.isnan(ratio[-1]):
                    ratio[-1]=ratio[-2]
                b['raw']=b['c'].copy()
                for k in 'ohlc':
                    b[k]=b[k]*ratio
                return s,b,result['meta'].get('exchangeTimezoneName') or 'America/New_York'
            except Exception as e:
                if isinstance(e,(NameError,TypeError,AttributeError)):
                    raise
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
        a=pd.DataFrame({k:b[k] for k in ('o','h','l','c','v','raw')},index=dates)
        a=a.replace([np.inf,-np.inf],np.nan)
        a=a[(a.c>0)&(a.o>0)]
        a=a[~a.index.duplicated(keep='last')].sort_index().dropna()
        if len(a)>180 and a.c.iloc[-1]>0:
            data[s]=a
    return data

