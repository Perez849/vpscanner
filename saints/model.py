"""Modelo transversal. Sólo precios disponibles en t, resultado de t+1 a t+15."""
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from universe import UNIVERSE

H, COST = 15, .002
FEATURES = 'trend relative turn flow squeeze resilience volatility beta gap high breadth market speed'.split()

def panel(bars, benchmark):
    dates = bars[benchmark].index
    cols = sorted(set(bars) & set(UNIVERSE)) + [benchmark]
    o, h, l, c, v = [pd.DataFrame({s:bars[s][k] for s in cols}, index=dates) for k in 'ohlcv']
    ret = c.pct_change(fill_method=None)
    def change(n):
        return c.pct_change(n,fill_method=None)
    r5,r20,r60 = map(change,[5,20,60])
    vol = ret.rolling(20).std().clip(lower=.003)
    beta = ret.rolling(60).cov(ret[benchmark]).div(ret[benchmark].rolling(60).var(),axis=0).clip(-2,4)
    sma = c.rolling(50).mean()
    breadth = (c.iloc[:,:-1] > sma.iloc[:,:-1]).sum(axis=1)/sma.iloc[:,:-1].count(axis=1)
    flow = ((2*c-h-l)/(h-l).replace(0,np.nan)).fillna(0).clip(-1,1)
    vratio = v/v.rolling(20).mean().shift(1).replace(0,np.nan)
    residual = ret - beta.shift(1).mul(ret[benchmark],axis=0)
    trend = (.65*r60+.35*r20)/vol
    relative = r20.sub(r20[benchmark],axis=0)/vol
    turn = (r5-.25*r20)/vol
    pressure = (flow*vratio.clip(0,3)).rolling(10).mean()
    squeeze = ret.rolling(40).std()/ret.rolling(10).std().clip(lower=.003)
    resilience = residual.rolling(20).sum()/vol
    high = c/h.rolling(40).max()-1
    gap = (o/c.shift(1)-1).rolling(10).mean()/vol
    data = {}
    factors = dict(trend=trend,relative=relative,turn=turn,flow=pressure,squeeze=squeeze,resilience=resilience)
    for k, x in factors.items():
        data[k] = x.iloc[:,:-1].rank(axis=1,pct=True)
    data.update(beta=beta,volatility=vol*252**.5,high=high,gap=gap,day=ret,week=r5,
                month=r20,above=c/sma-1,speed=r5/vol,volume=vratio,
                support=l.rolling(10).min()/c-1,rawflow=pressure,excess=r20.sub(r20[benchmark],axis=0))
    y = c.shift(-H)/o.shift(-1)-1
    data.update(net=y-COST, alpha=y.sub(y[benchmark],axis=0)-COST)
    df = pd.concat({k:x.reindex(columns=cols[:-1]).stack(future_stack=True) for k,x in data.items()},axis=1)
    df['breadth'] = df.index.get_level_values(0).map(breadth)
    df['market'] = df.index.get_level_values(0).map(r20[benchmark])
    df.index.names = ['date','sym']
    df = df.replace([np.inf,-np.inf],np.nan).dropna(subset=FEATURES+['above','volume','support'])
    return df, c

def fit_score(df, dates, i, end):
    # Última etiqueta de entrenamiento termina antes del primer día de predicción.
    ix = df.index.get_level_values(0)
    train = df[(ix < dates[i-H]) & (ix >= dates[max(0,i-756)])].dropna(subset=['alpha','net'])
    test = df[(ix >= dates[i]) & (ix <= dates[end])].copy()
    if train.empty or test.empty or train.index.get_level_values(0).nunique()<60:
        raise ValueError('Historial insuficiente')
    y = (.7*train.alpha+.3*train.net).clip(-.20,.20)
    linear = make_pipeline(StandardScaler(),Ridge(alpha=150))
    trees = HistGradientBoostingRegressor(max_iter=70,max_leaf_nodes=9,learning_rate=.045,
                min_samples_leaf=100,l2_regularization=8,random_state=42,early_stopping=False)
    for model,k in [(linear,'linear'),(trees,'trees')]:
        test[k]=model.fit(train[FEATURES],y).predict(test[FEATURES])
    rank = lambda k:test.groupby(level=0)[k].rank(pct=True)
    test['score']=100*(.23*rank('linear')+.27*rank('trees')+.13*test.trend+.12*test.relative+
                       .09*test.turn+.08*test.flow+.04*test['squeeze']+.04*test.resilience)
    return test

def choose(history):
    # Se excluye la última cohorte, incluso si termina justo en la fecha de decisión.
    past=history[:-1][-16:]
    if len(past)<12:
        return 'Tendencia'
    excess=np.array([r['ml']-max(0.,(r['ref']+r['simple'])/2) for r in past])
    return 'Combinado' if excess.mean()>excess.std()/np.sqrt(len(past)) else 'Tendencia'

def applied(day,route):
    d=day.copy()
    d['combined']=d.score
    if route=='Tendencia':
        d['score']=d.trend*100
    return d.sort_values('score',ascending=False)

def select(day, c, date,route='Combinado'):
    # El filtro permite no seleccionar nada. Una sola idea por temática.
    eligible = day[(day.score>=66)&(day.above>0)&(day.excess>0)&(day.volatility<.65)&
                   (day.speed<4.5)&(((day.linear+day.trees)>0)|(route=='Tendencia'))&(day.breadth>=.25)]
    corr = c.loc[:date].tail(61).pct_change(fill_method=None).corr(min_periods=45)
    picks, groups = [],set()
    for s in eligible.sort_values('score',ascending=False).index:
        group=UNIVERSE[s][1]
        if group in groups or any(not abs(corr.loc[s,t])<.78 for t in picks):
            continue
        groups.add(group)
        picks.append(s)
        if len(picks)==4:
            break
    return picks

def validate(df,c):
    dates=c.index
    start=max(170,dates.searchsorted('2024-01-02')) if len(dates)>800 else 170
    results=[]
    for i in range(start,len(dates)-H,60):
        stop=min(i+60,len(dates)-H)
        f=fit_score(df,dates,i,stop-1)
        for date in dates[i:stop:H]:
            if date not in f.index.get_level_values(0):
                continue
            d=f.loc[date]
            ml=select(d,c,date)
            route=choose(results)
            picks=select(applied(d,route),c,date,route)
            sample=d.loc[picks]
            if sample.net.isna().any():
                raise ValueError('Una selección histórica carece de precio de salida')
            ref=float((d.net-d.alpha).median())
            base=d.nlargest(4,'trend')
            results.append(dict(date=date,syms=picks,net=float(sample.net.mean()) if picks else 0.,
                                ref=ref,route=route,ml=float(d.loc[ml].net.mean()) if ml else 0.,simple=float(base.net.mean()),wins=int((sample.net>0).sum())))
    if not results:
        raise ValueError('Sin tramos evaluables')
    a=np.array([[r[k] for k in ('net','ref','simple','ml')] for r in results])
    wealth=np.vstack([np.ones(4),np.cumprod(1+a,axis=0)])
    dd=wealth/np.maximum.accumulate(wealth,axis=0)-1
    # Intervalo exploratorio por bloques de tres cohortes contiguas.
    rng=np.random.default_rng(42)
    idx=(rng.integers(0,len(a),size=(2000,(len(a)+2)//3,1))+np.arange(3))%len(a)
    err=(a[:,0]-a[:,1])[idx.reshape(2000,-1)[:,:len(a)]].mean(axis=1)
    return dict(periods=results,curve=wealth.tolist(),drawdown=dd.min(axis=0).tolist(),
                ci=np.quantile(err,[.025,.975]).tolist(),end=dates[dates.get_loc(results[-1]['date'])+H])
