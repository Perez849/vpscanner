import unittest
from edition import *
from model import train, run_models, simulate

def fixtures():
    dates=pd.bdate_range('2020-01-01',periods=1150).strftime('%Y-%m-%d')
    rng=np.random.default_rng(42)
    bars={}
    for s in ['SPY']+list(UNIVERSE)[::4]:
        c=100*np.exp(np.cumsum(rng.normal(.001,.014,len(dates))))
        bars[s]=pd.DataFrame(dict(o=c*.999,h=c*1.01,l=c*.98,c=c,v=1000000),index=dates)
    return bars

class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b=fixtures()
        cls.dt=cls.b['SPY'].index
        cls.p=features(cls.b,'SPY')
        cls.m=run_models(cls.p,500)

    def test_future(self):
        changed=fixtures()
        for b in changed.values():
            b.loc[self.dt[1061]:,'c']*=1.5
        after=run_models(features(changed,'SPY'),500)
        for k in self.m['scores']:
            np.testing.assert_allclose(self.m['scores'][k][1060],after['scores'][k][1060])
        np.testing.assert_allclose(self.m['weights'].iloc[1060],after['weights'].iloc[1060])

    def test_alignment(self):
        s=self.p['c'].columns[0]
        self.assertAlmostEqual(self.p['y'][s].iloc[150],self.b[s].c.iloc[165]/self.b[s].o.iloc[151]-1-COST)
        self.assertTrue(self.p['y'].iloc[-H:].isna().all().all())
        r=simulate(self.p,self.m,self.dt[850],self.dt[-1])
        self.assertAlmostEqual(r['stats']['SPY']['total'],self.b['SPY'].loc[r['end'],'c']/self.b['SPY'].loc[r['start'],'c']-1)
        self.assertEqual(len(r['stats']['Adaptativo']['paths']),15)
        self.assertTrue(np.allclose(self.m['weights'].sum(axis=1),1))
        self.assertTrue(all(x['end']==y['date'] for x,y in zip(r['periods'],r['periods'][1:])))

    def test_book(self):
        book={}
        now=datetime.fromisoformat(self.dt[215]+'T16:00:00+00:00')
        s=list(self.b)[1]
        def step(i,verified,picks):
            bars={k:b.iloc[:i+1] for k,b in self.b.items()}
            return ledger_update(book,bars,'SPY',self.dt[i],picks,[dict(s=s,score=75)],now,verified)
        self.assertFalse(step(200,False,[s])['positions'])
        step(200,True,[s])
        step(200,True,[s])
        self.assertEqual(len(book['positions']),1)
        p=step(205,False,[])['positions'][0]
        self.assertFalse(p['closed'])
        self.assertEqual(p['entry'],self.dt[201])
        step(215,False,[])
        self.assertFalse(p['closed'])
        step(215,True,[])
        self.assertTrue(p['closed'])
        self.assertAlmostEqual(p['net'],self.b[s].c.iloc[215]/self.b[s].o.iloc[201]-1-COST)

    def test_availability(self):
        bars=fixtures()
        s=list(bars)[1]
        bars[s]=bars[s].tail(125)
        self.assertFalse(features(bars,'SPY')['valid'][s].any())
        self.assertTrue(np.isfinite(self.m['scores']['Adaptativo'][-1]).all())
if __name__=='__main__':
    unittest.main()
