"""Serie diaria ajustada para análisis y cierre nominal para la ficha."""
import json
import urllib.request
from zoneinfo import ZoneInfo
import pandas as pd
import numpy as np
from universe import UNIVERSE, CONTEXT
from recovery import recover, valid_bar

US = set(UNIVERSE) | {'SPY','QQQ','IWM','DIA','GLD','IEF','TLT','DBC','HYG'}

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

def quotes(result):
    q=result['indicators']['quote'][0]
    b={k:np.asarray(q[f],float) for k,f in zip('ohlcv',('open','high','low','close','volume'))}
    b['t']=np.asarray(result['timestamp'])
    return b

class SessionGap(ValueError):
    pass

def repair_history(result,zone,required,download,backup=None):
    """Recuperar barras completas ausentes antes de aplicar los dividendos."""
    def dates(b):
        return pd.to_datetime(b['t'],unit='s',utc=True).tz_convert(zone).strftime('%Y-%m-%d')
    def complete(b):
        return np.logical_and.reduce([np.isfinite(b[k]) for k in 'ohlcv']) & (b['o']>0) & (b['c']>0)
    b=quotes(result)
    if not required:
        return b
    days=dates(b)
    missing=set(required)-set(days[complete(b)])
    if not missing:
        return b
    print(result['meta'].get('symbol',''), '· faltan sesiones',sorted(missing))
    for window in ('range=1mo','range=3mo'):
        try:
            extra=download(window)
        except (OSError,ValueError,KeyError,IndexError):
            continue
        if (extra['meta'].get('symbol')!=result['meta'].get('symbol')
                or extra['meta'].get('exchangeTimezoneName')!=result['meta'].get('exchangeTimezoneName')):
            raise ValueError('Referencia incompatible al recuperar sesiones')
        alt=quotes(extra)
        alt_days=dates(alt)
        valid=complete(alt)
        rows={d:i for i,d in enumerate(alt_days) if d in missing and valid[i]}
        if not rows:
            continue
        # Reemplazar solo las filas inválidas o ausentes, nunca una barra completa.
        keep=~days.isin(rows)
        for key in b:
            b[key]=np.concatenate((b[key][keep],alt[key][list(rows.values())]))
        order=np.argsort(b['t'])
        b={k:v[order] for k,v in b.items()}
        days=dates(b)
        for key in ('dividends','capitalGains'):
            def exday(event):
                return pd.Timestamp(event['date'],unit='s',tz='UTC').tz_convert(zone).date().isoformat()
            events=result.setdefault('events',{}).setdefault(key,{})
            known={exday(e) for e in events.values()}
            for code,event in extra.get('events',{}).get(key,{}).items():
                if exday(event) in rows and exday(event) not in known:
                    events.setdefault(code,event)
        missing.difference_update(rows)
        if not missing:
            return b
    if backup:
        complete_mask=complete(b)
        known={d:float(b['c'][i]) for i,d in enumerate(days) if complete_mask[i]}
        try:
            recovered=backup(missing,known)
        except (OSError,ValueError,KeyError,TypeError,OverflowError) as error:
            print(result['meta']['symbol'],'· respaldo rechazado:',str(error)[:160])
            recovered={}
        if recovered.keys() == missing:
            restored={}
            payouts=[e for group in ('dividends','capitalGains')
                     for e in result.get('events',{}).get(group,{}).values()]
            keep=~days.isin(missing)
            additions=[]
            for day in sorted(missing):
                row,cash,source=recovered[day]
                stamp=int(pd.Timestamp(day+' 09:30',tz=zone).timestamp())
                amounts=[float(e['amount']) for e in payouts
                         if pd.Timestamp(e['date'],unit='s',tz='UTC').tz_convert(zone).date().isoformat()==day]
                if cash and not amounts:
                    restored[str(stamp)]=dict(date=stamp,amount=cash)
                elif cash is not None and not np.isclose(sum(amounts),cash,atol=1e-6):
                    raise SessionGap(f'Distribuciones incompatibles en {day}')
                additions.append(dict(zip('ohlcvt',(*row,stamp))))
                print(result['meta']['symbol'],day,'· recuperado de',source)
            if restored:
                result.setdefault('events',{}).setdefault('dividends',{}).update(restored)
            merged={k:np.concatenate((v[keep],[row[k] for row in additions])) for k,v in b.items()}
            order=np.argsort(merged['t'])
            return {k:v[order] for k,v in merged.items()}
    raise SessionGap(f'No se recuperaron sesiones publicadas: {sorted(missing)}')

def snapshot(b,zone,payouts):
    cash={}
    for event in payouts:
        date=pd.Timestamp(event['date'],unit='s',tz='UTC').tz_convert(zone).date().isoformat()
        cash[date]=cash.get(date,0.)+round(float(event['amount']),6)
    result={}
    for i in range(max(0,len(b['t'])-8),len(b['t'])):
        day=pd.Timestamp(b['t'][i],unit='s',tz='UTC').tz_convert(zone).date().isoformat()
        row=[float(b[k][i]) for k in 'ohlcv']
        if valid_bar(row):
            result[day]=row+[cash.get(day,0.)]
    return result


def fetch(symbols=None,expected_session=None,required=(),archive=None,anchors=None,closing=False):
    # También se conserva la sesión en curso para la edición provisional.
    from concurrent.futures import ThreadPoolExecutor
    HOSTS=('query1.finance.yahoo.com','query2.finance.yahoo.com')
    URL='https://{host}/v8/finance/chart/{sym}?{span}&interval=1d&includeAdjustedClose=true&events=div%7CcapitalGains'
    UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'
    def span(_):
        return f'period1=1262304000&period2={int(time.time())+86400}' 
    from urllib.parse import quote
    import time
    nominal={}
    def load(s):
        for i in range(3):
            try:
                def download(window):
                    url=URL.format(host=HOSTS[i%2],sym=quote(s,safe=''),span=window)
                    req=urllib.request.Request(url,headers={'User-Agent':UA,'Accept':'application/json'})
                    with urllib.request.urlopen(req,timeout=18) as res:
                        return json.load(res)['chart']['result'][0]
                result=download(span('17y'))
                zone=ZoneInfo(result['meta'].get('exchangeTimezoneName') or 'America/New_York')
                try:
                    needed=list(required) if s in US else []
                    if s in US and closing and expected_session and (s!='SPY' or i==2):
                        needed.append(expected_session)
                    def backup(missing,known):
                        if result['meta'].get('symbol')!=s or str(zone)!='America/New_York' or result['meta'].get('currency')!='USD':
                            raise ValueError('Símbolo, divisa o mercado incompatible')
                        return recover(s,missing,known,archive or {},anchors or {})
                    b=repair_history(result,zone,needed,download,backup)
                except SessionGap as gap:
                    # La cotización de hoy sigue siendo útil para la crónica.
                    # El generador exige el calendario completo antes del modelo.
                    print(s,gap)
                    b=quotes(result)
                if s=='SPY' and expected_session and i<2:
                    # Una respuesta HTTP válida puede venir atrasada. Probar el
                    # otro servidor antes de aceptar la última sesión disponible.
                    valid=np.logical_and.reduce([np.isfinite(b[k]) for k in 'ohlcv']) & (b['o']>0) & (b['c']>0)
                    last=pd.Timestamp(b['t'][valid].max(),unit='s',tz='UTC').tz_convert(zone).date().isoformat()
                    if last<expected_session:
                        print(f'SPY hasta {last}, se esperaba {expected_session}. Reintentando.')
                        raise ValueError('SPY atrasado')
                payouts=[e for key in ('dividends','capitalGains')
                         for e in result.get('events',{}).get(key,{}).values()]
                if s in US:
                    nominal[s]=snapshot(b,zone,payouts)
                if s in UNIVERSE or s in ('SPY','GLD','IEF','TLT','DBC'):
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
                    print(s,type(e).__name__,str(e)[:160])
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
            if s in nominal:
                a.attrs['nominal']=nominal[s]
            data[s]=a
    return data

