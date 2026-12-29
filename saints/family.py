"""Parejas de Saints. La muestra histórica no constituye una publicación en directo."""
import json
from pathlib import Path
from urllib.request import urlopen
import numpy as np
import pandas as pd

NAMES = ("Pulso", "Baluarte", "Centinela")
SYMBOLS = ['AAPL', 'ABT', 'ADBE', 'ALB', 'AMAT', 'AMD', 'AMGN', 'AMT', 'AMZN', 'AVGO', 'AXON', 'BA', 'BAC', 'BKNG', 'BLK', 'C', 'CAT', 'CEG', 'COP', 'COST', 'CRM', 'CRWD', 'CVX', 'DE', 'DIS', 'DUK', 'DVN', 'DXCM', 'ENPH', 'F', 'FANG', 'FCX', 'FITB', 'FSLR', 'FTNT', 'GD', 'GE', 'GILD', 'GOOGL', 'GS', 'HD', 'HON', 'IBM', 'INTC', 'JNJ', 'JPM', 'KLAC', 'KO', 'LIN', 'LLY', 'LMT', 'LRCX', 'MA', 'MCD', 'META', 'MPC', 'MRK', 'MS', 'MSFT', 'MU', 'NEE', 'NEM', 'NFLX', 'NKE', 'NOC', 'NOW', 'NUE', 'NVDA', 'ORCL', 'OXY', 'PANW', 'PEP', 'PFE', 'PG', 'PLD', 'PLTR', 'PM', 'QCOM', 'RCL', 'REGN', 'RF', 'RTX', 'SBUX', 'SCHW', 'SHW', 'SLB', 'SMCI', 'SO', 'STLD', 'TDG', 'TMO', 'TMUS', 'TSLA', 'UBER', 'UNH', 'UNP', 'V', 'VRTX', 'VST', 'WMT', 'XOM']
GROUP = np.array([21, 18, 21, 2, 19, 19, 3, 14, 8, 19, 9, 9, 12, 8, 12, 12, 13, 10, 11, 7, 21, 4, 11, 13, 6, 10, 11, 18, 20, 8, 11, 16, 1, 20, 4, 9, 13, 3, 6, 12, 8, 13, 21, 19, 18, 12, 19, 7, 15, 18, 9, 19, 12, 8, 6, 11, 18, 12, 21, 19, 10, 17, 6, 8, 9, 21, 0, 19, 21, 11, 4, 7, 18, 7, 14, 21, 7, 19, 8, 3, 1, 9, 8, 12, 15, 11, 21, 10, 0, 9, 18, 6, 8, 8, 18, 13, 12, 3, 10, 7, 11])


def force(logs):
    eligible = logs.dropna(axis=1)
    if eligible.shape[1] < 10:
        return None
    groups = GROUP[[SYMBOLS.index(s) for s in eligible]]
    def rank(offset):
        v = eligible.iloc[-6] - eligible.iloc[-1-offset]
        return ((v.rank()-1)/(len(v)-1)).to_numpy()
    score = (rank(63)+rank(126))/2
    top = np.argsort(-score,kind='stable')[:10]
    u, w = np.repeat(top,10), np.tile(top,10)
    valid = groups[u] != groups[w]
    if not valid.any():
        valid = u != w
    u, w = u[valid], w[valid]
    neg = np.minimum(np.diff(eligible.to_numpy()[-64:],axis=0),0)
    norm = np.linalg.norm(neg,axis=0)
    loss = (neg[:,u]*neg[:,w]).sum(0)/np.maximum(1e-14,norm[u]*norm[w])
    k = (.5*(score[u]+score[w])-.10*loss).argmax()
    return [eligible.columns[u[k]],eligible.columns[w[k]]]


def credit(days):
    # Dos sesiones de demora. Solo se conserva la decisión, nunca la serie externa.
    try:
        with urlopen('https://fred.stlouisfed.org/graph/fredgraph.csv?id=BAMLH0A0HYM2',timeout=12) as res:
            frame = pd.read_csv(res,index_col=0,parse_dates=True)
        s = pd.to_numeric(frame['BAMLH0A0HYM2'],errors='coerce').dropna().sort_index()
        y = s.reindex(pd.to_datetime(days),method='ffill',tolerance=pd.Timedelta(days=5))
        return y.shift(2).diff(21).round(6).to_numpy()
    except (OSError,ValueError,TypeError,KeyError) as err:
        print('Centinela · crédito pendiente',type(err).__name__)
        return np.full(len(days),np.nan)


def guard(count,change,prior):
    if not np.isfinite(change):
        # Sin dato, solo decidir si las dos posibilidades dan el mismo resultado.
        a,b = guard(count,0,prior),guard(count,1,prior)
        return a if a==b else None
    n = count+int(change>=.25)
    return prior if n==2 else int(n>=3)


def extend(days,c,x,rows,changes,journal=None):
    ma = x.rolling(200).mean()
    avg = c.rolling(50).mean()
    breadth = (c>avg).sum(axis=1)/avg.count(axis=1).replace(0,np.nan)
    low = c.rolling(63).min()
    lows = ((c==low).sum(axis=1)/low.count(axis=1).replace(0,np.nan)).rolling(10).mean()
    ret = c/c.shift(63)-1
    def sectors(groups):
        return sum(ret.loc[:,GROUP==j].median(axis=1) for j in groups)/len(groups)
    diff = sectors([7,10,18])-sectors([8,12,13])
    stress = (x/x.rolling(200).max()-1<=-.10).rolling(21).sum()
    vol = np.log(x).diff().rolling(21).std()*np.sqrt(252)
    logs = np.log(c.where(c>0))
    for i in range(len(rows),len(days)):
        frozen = (journal or {}).get(days[i],{}).get('family')
        if frozen and frozen['row'][4] is not None:
            rows.append(frozen['row'])
            continue
        pair = force(logs.iloc[i-126:i+1])
        if not pair or not np.isfinite([ma.iloc[i],ma.iloc[i-21],breadth.iloc[i],lows.iloc[i],
                                       diff.iloc[i],stress.iloc[i],vol.iloc[i]]).all():
            rows.append(None)
            continue
        votes = sum([ma.iloc[i]<ma.iloc[i-21],lows.iloc[i]>=.02,diff.iloc[i]>0,stress.iloc[i]>=10])
        prev = rows[i-15]
        stop = guard(votes,changes[i],prev[4] if prev else None)
        wide = breadth.iloc[i]>.5
        persistent = 0 if not wide else None if stop is None else 1-stop
        rows.append([pair,int(vol.iloc[i]<.20),int(wide and diff.iloc[i]<=0),persistent,stop])


def attach(p,journal,bars,stamp):
    days = p['days']
    seed = json.loads(Path(__file__).with_name('family-history.json').read_text())
    n = len(seed['days'])
    if len(days)<n or days[:n]!=seed['days']:
        print('Parejas pendientes · calendario incompatible con el estudio')
        return
    rows = seed['rows'][:-1]
    c = pd.DataFrame({s:bars[s].c for s in SYMBOLS if s in bars},index=days).reindex(columns=SYMBOLS)
    extend(days,c,bars['SPY'].c.reindex(days),rows,credit(days),journal)
    p['family'] = rows
    for i,day in enumerate(days):
        snap = p['confirmed'].get(day)
        if not snap or 'research' not in snap:
            continue
        sealed = journal[day]
        if (i==len(days)-1 and sealed.get('stamp')==stamp and snap['research']['stamp']==stamp and rows[i]
                and 'family' not in sealed and c.iloc[i].notna().all()):
            pairs = {}
            for k,name in enumerate(NAMES,1):
                flag = rows[i][k]
                if flag is not None:
                    pairs[name] = rows[i][0] if flag else snap['Selector']
            sealed['family'] = dict(row=rows[i],pairs=pairs,stamp=stamp)
        if 'family' in sealed:
            frozen = sealed['family']
            if frozen['row'][4] is not None:
                rows[i] = frozen['row']
            snap['family'] = frozen
            snap.update(frozen['pairs'])
    # Precios ajustados de toda la tenencia, incluida la apertura de renovación.
    for i,row in enumerate(rows):
        if not row or not any(row[1:4]):
            continue
        for s in row[0]:
            if s not in bars:
                continue
            for j in range(i+1,min(len(days),i+17)):
                table = p['entryPrices'][j]
                if s in table or days[j] not in bars[s].index:
                    continue
                q = bars[s].loc[days[j]]
                if q.o>0 and q.c>0 and np.isfinite(q.o+q.c):
                    table[s] = [round(float(q.o)*1e6),round(float(q.c)*1e6)]
