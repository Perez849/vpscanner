from edition import encode,ROOT
from feed import fetch
from quant import features,run
bars=fetch()
p=features(bars,'SPY')
print('Precios',len(bars),p['c'].shape)
m,reports=run(p,p['c'].index[-2])
(ROOT/'result.json').write_text(encode(dict(reports=reports,weights=m['weights'].iloc[-1].to_dict())))
