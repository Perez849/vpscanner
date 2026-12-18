import unittest
from edition import *
from model import FEATURES

def fixtures():
    dates=pd.bdate_range('2024-01-01',periods=280).strftime('%Y-%m-%d')
    rng=np.random.default_rng(42)
    bars={}
    for s in ['SPY']+list(UNIVERSE)[::5]:
        c=100*np.exp(np.cumsum(rng.normal(.001,.014,len(dates))))
        bars[s]=pd.DataFrame(dict(o=c*.999,h=c*1.01,l=c*.98,c=c,v=1000000),index=dates)
    return bars

class Checks(unittest.TestCase):
    def setUp(self):
        self.b=fixtures()
        self.dt=self.b['SPY'].index
    def test_future(self):
        d,c=panel(self.b,'SPY')
        before=fit_score(d,self.dt,200,200)
        for b in self.b.values():
            b.loc[self.dt[201]:,'c']*=1.5
        after,_=panel(self.b,'SPY')
        pd.testing.assert_frame_equal(before[FEATURES+['score']],fit_score(after,self.dt,200,200)[FEATURES+['score']])
    def test_returns(self):
        d,c=panel(self.b,'SPY')
        s=c.columns[0]
        self.assertAlmostEqual(d.loc[(self.dt[150],s),'net'],c[s].iloc[165]/self.b[s].o.iloc[151]-1-COST)
        self.assertTrue(d.loc[self.dt[-1]].net.isna().all())
    def test_book(self):
        book={}
        now=datetime.now(timezone.utc)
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
        step(215,True,[])
        self.assertTrue(p['closed'])
        self.assertAlmostEqual(p['net'],self.b[s].c.iloc[215]/self.b[s].o.iloc[201]-1-COST)
    def test_risk(self):
        d,c=panel(self.b,'SPY')
        x=fit_score(d,self.dt,279,279).loc[self.dt[-1]]
        self.assertTrue(x.score.between(0,100).all())
        x['breadth']=.1
        self.assertFalse(select(x,c,self.dt[-1]))
if __name__=='__main__':
    unittest.main()
