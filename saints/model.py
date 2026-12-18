"""Modelos de clasificación transversal. Las filas son sesiones de señal."""
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, HistGradientBoostingClassifier
from sklearn.linear_model import Ridge
from universe import UNIVERSE

H=15
COST=.002
N=5
EXPERTS=['Tendencia','Persistencia','Rotación','Retroceso','Aprendizaje']
NAMES=['Adaptativo','SPY','Universo']+EXPERTS

def rank(x):
    return x.rank(axis=1,pct=True)

def features(bars,ref):
    idx=bars[ref].index
    cols=sorted(set(bars)&set(UNIVERSE))
    o,h,l,c,v,raw=[pd.DataFrame({s:bars[s][k if k in bars[s] else 'c'] for s in cols},index=idx) for k in ('o','h','l','c','v','raw')]
    spy=bars[ref].c
    ret=c.pct_change(fill_method=None)
    def ch(n):
        return c.pct_change(n,fill_method=None)
    r1,r5,r20,r60,r126,r252=map(ch,(1,5,20,60,126,252))
    vol=ret.rolling(20).std().clip(lower=.003)
    vol60=ret.rolling(60).std().clip(lower=.003)
    market=spy.pct_change(fill_method=None)
    beta=ret.rolling(60).cov(market).div(market.rolling(60).var(),axis=0).clip(-2,4)
    residual=ret-beta.shift(1).mul(market,axis=0)
    base=c.rolling(50).mean()
    flow=((2*c-h-l)/(h-l).replace(0,np.nan)).fillna(0).clip(-1,1)
    vr=v/v.rolling(20).mean().shift(1).replace(0,np.nan)
    pressure=(flow*vr.clip(0,3)).rolling(10).mean()
    valid=(raw>2)&((v*raw).rolling(20).median().shift(1)>5e6)&(c.rolling(126).count()==126)&vr.notna()&beta.notna()
    breadth=(c.gt(base)&valid).sum(axis=1)/valid.sum(axis=1).clip(lower=1)
    excess=r20.sub(spy.pct_change(20,fill_method=None),axis=0)
    trend=(.65*r60+.35*r20)/vol
    medium=(c.shift(10)/c.shift(126)-1)/vol60
    slow=(c.shift(21)/c.shift(252)-1)/ret.rolling(126).std().clip(lower=.003)
    groups=[UNIVERSE[s][1] for s in cols]
    sector=medium.where(valid).T.groupby(groups).transform('median').T
    thrust=residual.rolling(20).sum()/vol
    near=c/h.rolling(126).max()-1
    compression=vol60/ret.rolling(10).std().clip(lower=.003)
    recoil=-r5/vol
    path=r60/(ret.abs().rolling(60).sum()+1e-8)
    q={k:rank(m.where(valid)).fillna(.5) for k,m in dict(trend=trend,medium=medium,slow=slow,
        sector=sector,relative=excess/vol,turn=(r5-r20/4)/vol,flow=pressure,squeeze=compression,
        resilience=thrust,near=near,recoil=recoil,path=path,vol=vol,beta=beta,
        downside=ret.clip(upper=0).rolling(40).std(),gap=(o/c.shift(1)-1).rolling(10).mean()/vol,
        shock=-r1/vol,volume=vr,within=medium-sector,raw6=r126,raw12=r252,
        skew=ret.rolling(60).skew(),relvol=vol/vol60).items()}
    mat=np.stack([m.to_numpy(dtype=np.float32) for m in q.values()],axis=-1)
    # Interacciones de régimen, sin emplear etiquetas posteriores.
    regime=np.column_stack([breadth,spy.pct_change(20,fill_method=None),market.rolling(20).std()])
    mat=np.concatenate([mat,np.broadcast_to(regime[:,None,:],(*mat.shape[:2],3)).astype('f')],axis=-1)
    obs=dict(above=c/base-1,week=r5,day=r1,month=r20,volatility=vol*252**.5,
             excess=excess,support=l.rolling(10).min()/c-1,rawflow=pressure,beta=beta,
             volume=vr,price=raw,average=base*raw/c,resistance=h.rolling(20).max().shift()*raw/c,
             r60=r60,r126=r126)
    labels=c.shift(-H)/o.shift(-1)-1-COST
    hold=spy.shift(-H)/spy-1
    return dict(c=c,o=o,spy=spy,X=mat,valid=valid,y=labels,ref=hold,obs=obs,q=q,breadth=breadth)

def train(p,start):
    # Reentrenamiento trimestral. En cada bloque el último resultado
    # de entrenamiento ya se conoce al cierre anterior a la primera señal.
    X=p['X']
    dates=p['c'].index
    eligible=p['valid'].values
    y=p['y'].values
    alpha=p['y'].sub(p['ref'],axis=0)
    target=rank(alpha.where(p['valid'])).values
    out=np.full_like(y,np.nan)
    prob=out.copy()
    for i in range(start,len(dates),63):
        tr=np.arange(max(126,i-1260),i-H,5)
        ok=(eligible[tr]&np.isfinite(target[tr]))
        X0=X[tr][ok]
        if len(X0)<2000:
            raise ValueError('Entrenamiento insuficiente')
        y0=target[tr][ok]
        win=(y[tr][ok]>0).astype(int)
        a=slice(i,min(i+63,len(dates)))
        test=X[a].reshape(-1,X.shape[-1])
        kw=dict(max_iter=52,max_leaf_nodes=8,min_samples_leaf=150,learning_rate=.06,
                l2_regularization=7,random_state=8,early_stopping=False)
        trees=HistGradientBoostingRegressor(**kw).fit(X0,y0)
        clf=HistGradientBoostingClassifier(**kw).fit(X0,win)
        ridge=Ridge(alpha=200).fit(X0,y0)
        score=.6*trees.predict(test)+.4*ridge.predict(test)
        out[a]=score.reshape(y[a].shape)
        prob[a]=clf.predict_proba(test)[:,1].reshape(y[a].shape)
    def ranked(arr):
        return rank(pd.DataFrame(arr,index=dates,columns=p['c'].columns).where(eligible))
    return ranked(out),ranked(prob)

def top(scores,n):
    return np.argsort(-np.nan_to_num(scores,nan=-10),axis=1,kind='stable')[:,:n]

def realised(p,z,n):
    ids=top(z,n)
    net=np.take_along_axis(p['y'].values,ids,axis=1)
    bad=np.any(~np.isfinite(np.take_along_axis(z,ids,axis=1)),axis=1)
    net[bad]=np.nan
    return ids,net

def run_models(p,start):
    q=p['q']
    pred,hit=train(p,start)
    experts={
      'Tendencia':q['trend'],
      'Persistencia':.35*q['medium']+.25*q['slow']+.20*q['path']+.20*q['near'],
      'Rotación':.25*q['sector']+.20*q['resilience']+.20*q['turn']+.15*q['flow']+.10*q['squeeze']+.10*q['within'],
      'Retroceso':.30*q['medium']+.20*q['slow']+.20*q['recoil']+.15*q['shock']+.15*q['near'],
      'Aprendizaje':.60*pred+.40*hit}
    valid=p['valid']
    scores={k:rank(m.where(valid)).to_numpy() for k,m in experts.items()}
    legs={k:realised(p,z,4 if k=='Tendencia' else N) for k,z in scores.items()}
    net=pd.DataFrame({k:np.mean(v,axis=1) for k,(_,v) in legs.items()},index=valid.index)
    edge=net.sub(p['ref'],axis=0)
    # Cada fecha del pasado pesa por igual. El desplazamiento excluye operaciones vivas.
    reward=(edge.clip(-.15,.15)+.025*(net.gt(0).astype(float)-.5)-.25*net.clip(upper=0).abs()).shift(H+1)
    mu=reward.rolling(504,min_periods=252).mean()
    noise=edge.shift(H+1).rolling(504,min_periods=252).std().clip(lower=.025)
    weights=np.exp((mu/noise*5).clip(-1.5,1.5).fillna(0))
    weights=.75*weights.div(weights.sum(axis=1),axis=0)+.25/len(EXPERTS)
    combined=sum(weights[k].to_numpy()[:,None]*scores[k] for k in EXPERTS)
    scores['Adaptativo']=rank(pd.DataFrame(combined)).to_numpy()
    legs['Adaptativo']=realised(p,scores['Adaptativo'],N)
    return dict(legs=legs,weights=weights,scores=scores,pred=pred,hit=hit)

def simulate(p,models,first,last,active='Adaptativo'):
    dates=p['c'].index
    first=dates.searchsorted(first)
    last=dates.searchsorted(last,side='right')-1
    if last-first<3*H:
        raise ValueError('Ventana de control insuficiente')
    hold=p['ref'].values
    legs=models['legs']
    stats={}
    matrix={}
    # Control de selección. Una fracción igual por activo disponible en t.
    # Si falta apertura, el hueco queda en efectivo, sin sustituir el valor.
    eq=p['y'].where(p['valid']).fillna(0.).sum(axis=1)/p['valid'].sum(axis=1).clip(lower=1)
    for name in NAMES:
        strategy=eq.values[:,None] if name=='Universo' else hold[:,None] if name=='SPY' else legs[name][1]
        net=strategy.mean(axis=1)
        if not np.isfinite(net[first:last-H+1]).all():
            raise ValueError('Resultado incompleto en '+name)
        arr=[]
        for shift in range(H):
            idx=np.arange(first+shift,last-H+1,H)
            returns=net[idx]
            wealth=np.r_[1,np.cumprod(1+returns)]
            dd=(wealth/np.maximum.accumulate(wealth)-1).min()
            arr.append([wealth[-1]-1,(strategy[idx]>0).mean(),(returns>0).mean(),(returns>hold[idx]).mean(),dd])
        a=np.array(arr)
        stats[name]=dict(total=a[0,0],hit=a[0,1],positive=a[0,2],beat=a[0,3],
                         dd=a[0,4],median=np.median(a[:,0]),min=a[:,0].min(),max=a[:,0].max(),
                         hitAll=np.median(a[:,1]),paths=a[:,0].tolist())
        matrix[name]=net
    idx=np.arange(first,last-H+1,H)
    perf=np.stack([matrix[k][idx] for k in NAMES],axis=1)
    paths=np.array(stats['SPY']['paths'])
    for k in NAMES:
        stats[k]['better']=int(np.sum(stats[k]['paths']>paths))
    period=[]
    for j,i in enumerate(idx):
        ids=legs[active][0][i]
        period.append(dict(date=dates[i],end=dates[i+H],syms=list(p['c'].columns[ids]),
                      returns=legs[active][1][i].tolist(),results=perf[j].tolist()))
    curve=np.vstack([np.ones(len(NAMES)),(1+perf).cumprod(axis=0)])
    excess=perf[:,NAMES.index(active)]-perf[:,1]
    rng=np.random.default_rng(42)
    boot=(rng.integers(0,len(idx),size=(3000,(len(idx)+2)//3,1))+np.arange(3))%len(idx)
    ci=np.quantile(excess[boot.reshape(3000,-1)[:,:len(idx)]].mean(axis=1),[.025,.975])
    # Caída real a cierres diarios, incluyendo la noche sin posición entre bloques.
    for name in NAMES:
        w=[1.]
        for i in idx:
            if name=='SPY':
                t=p['spy'].iloc[i+1:i+H+1].values/p['spy'].iloc[i]
            elif name=='Universo':
                ids=p['valid'].values[i]
                parts=p['c'].values[i+1:i+H+1,ids]/p['o'].values[i+1,ids]-COST
                t=np.where(np.isfinite(parts),parts,1.).mean(axis=1)
            else:
                ids=legs[name][0][i]
                t=(p['c'].values[i+1:i+H+1,ids]/p['o'].values[i+1,ids]).mean(axis=1)-COST
            w.extend(w[-1]*t)
        stats[name]['dailyDD']=float((w/np.maximum.accumulate(w)-1).min())
    return dict(stats=stats,periods=period,curve=curve.tolist(),start=dates[first],
                end=dates[idx[-1]+H],ci=ci.tolist(),names=NAMES)

def run(p,last):
    dates=p['c'].index
    models=run_models(p,dates.searchsorted('2015-01-02'))
    reports={k:simulate(p,models,a,b) for k,a,b in [
        ('control','2018-01-02','2023-12-29'),('recent','2024-01-02',last),('full','2018-01-02',last)]}
    for report in reports.values():
        report['ladder']=ladder(p,models,report)
    return models,reports

def analogues(p,m):
    """Una observación por bloque no solapado, como máximo. Estadística descriptiva."""
    x=p['X']
    start=p['c'].index.searchsorted('2018-01-02')
    slots=np.arange(start,len(x)-H-1,H)
    use=['Tendencia','Retroceso','Rotación','Aprendizaje','Adaptativo']
    # Riesgo, posición en máximos, fuerza a 6 meses y puntuaciones de los expertos.
    vector=np.stack([m['scores'][k] for k in use]+[x[:,:,j] for j in [1,9,12,13,23]],axis=2)
    y=p['y'].values[slots]
    matrix=vector[slots]
    avail=p['valid'].values[slots]&np.isfinite(matrix).all(axis=2)
    samples={}
    for j,s in enumerate(p['c'].columns):
        if not p['valid'].iloc[-1,j]:
            continue
        dist=np.mean((matrix-vector[-1,j])**2,axis=2)
        dist[~avail]=np.inf
        idx=np.argmin(dist,axis=1)
        chosen=np.argsort(np.min(dist,axis=1))[:60]
        values=y[chosen,idx[chosen]]
        ok=np.isfinite(values)&np.isfinite(dist[chosen,idx[chosen]])
        values=values[ok]
        if len(values)<30:
            continue
        samples[s]=dict(n=len(values),win=int((values>0).sum()),better=int((values>p['ref'].values[slots[chosen[ok]]]).sum()),
                        quantiles=np.quantile(values,[.1,.5,.9]).round(5).tolist())
    return samples

def ladder(p,models,report):
    """Quince fracciones de capital. Cierre común y valoración diaria, incluso posiciones abiertas."""
    dates=p['c'].index
    start=dates.get_loc(report['start'])
    end=dates.get_loc(report['end'])
    close=p['c'].values
    op=p['o'].values
    out={}
    for name in ['Adaptativo','Tendencia']:
        ids= models['legs'][name][0]
        sleeves=np.ones((H,end-start+1))
        wins=trades=0
        for i in range(start,end):
            j=i-start
            t=min(i+H,end)
            chosen=ids[i]
            ratio=close[i+1:t+1,chosen]/op[i+1,chosen]-COST
            if not np.isfinite(ratio).all():
                raise ValueError('Faltan precios en la cartera escalonada')
            sleeves[j%H,j+1:t-start+1]=sleeves[j%H,j]*ratio.mean(axis=1)
            if t==i+H:
                trades+=len(chosen)
                wins+=int((ratio[-1]>1).sum())
        wealth=sleeves.mean(axis=0)
        block=wealth[::H]
        ret=block[1:]/block[:-1]-1
        ref=p['spy'].values[start:end+1:H]
        diff=ret-(ref[1:]/ref[:-1]-1)
        rng=np.random.default_rng(42)
        shifts=(rng.integers(0,len(diff),size=(3000,(len(diff)+2)//3,1))+np.arange(3))%len(diff)
        ci=np.quantile(diff[shifts.reshape(3000,-1)[:,:len(diff)]].mean(axis=1),[.025,.975])
        out[name]=dict(total=wealth[-1]-1,dailyDD=(wealth/np.maximum.accumulate(wealth)-1).min(),
                       positive=(ret>0).mean(),beat=(diff>0).mean(),curve=block.tolist(),
                       hit=wins/trades,wins=wins,trades=trades,ci=ci.tolist())
    return out
