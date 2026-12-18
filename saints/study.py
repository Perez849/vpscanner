from edition import *
data=fetch()
bench=data['SPY']
old=json.loads((ROOT/'latest.json').read_text())
univ={r['s'] for r in old['rows']}
df,c=panel({k:b for k,b in data.items() if k in univ or k=='SPY'},'SPY')
out=[]
for row in old['report']['periods']:
    t=row['date']
    a=df.loc[t].nlargest(4,'trend')
    i=c.index.get_loc(t)
    ret=c.SPY.iloc[i+15]/c.SPY.iloc[i]-1
    out.append(dict(date=t,hold=ret,net=a.net.mean(),legacy=row['net'],names=dict(a.net),old=row['simple'],filtered=row['syms']))
result={'first':out,'missing':list(univ-set(data))}
(ROOT/'result.json').write_text(encode(result))
