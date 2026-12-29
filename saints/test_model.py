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
    def test_execution_data(self):
        days=pd.bdate_range('2026-01-02',periods=42).strftime('%Y-%m-%d').tolist()
        bars={'EURUSD=X':pd.DataFrame({'c':[1.1,1.2]},index=days[:2]),
              'X':pd.DataFrame({'o':9,'c':10},index=days).drop(days[3])}
        signal=[['A','B'],['X','Y'],[],True,0,True]
        plan=dict(days=days,plus=[signal]+[None]*41,entryPrices=[{} for _ in days])
        plan['entryPrices'][1]['X']=[1,2]
        execution_data(plan,bars,dict(days=days[:1],eurUsd=[1.05]))
        self.assertEqual(plan['eurUsd'],[1.05]+[1.2]*41)
        prices=plan['entryPrices']
        self.assertEqual(prices[1]['X'],[1,2])
        self.assertEqual(prices[3],{})
        self.assertEqual(prices[40],{'X':[9000000,10000000]})
        self.assertEqual(prices[41],{})
        self.assertEqual(plan['plus'][0],signal)

    def test_published_open_and_basis(self):
        old=dict(days=['2026-12-22'],entryPrices=[{'A':[10,12],'B':[20,25]}])
        plan=dict(days=old['days'],entryPrices=[{'A':[11,12],'B':[10,12]}],plus=[None])
        execution_data(plan,{},old)
        self.assertEqual(plan['entryPrices'][0],{'A':[10,12],'B':[10,12]})

    def test_closed_sessions_only(self):
        self.assertEqual(missed_sessions('2026-12-22',datetime(2026,12,24).date()),['2026-12-23'])
        self.assertEqual(missed_sessions('2026-12-23',datetime(2026,12,28).date()),['2026-12-24'])
        self.assertEqual(missed_sessions('2026-12-31',datetime(2027,1,4).date()),[])
        with self.assertRaises(ValueError):
            missed_sessions('2026-12-01',datetime(2026,12,24).date())

    def test_repair_uses_only_completed_bars(self):
        from unittest.mock import patch
        prior={'plan':{'days':['2026-12-22']}}
        now=datetime.fromisoformat('2026-12-24T11:35+00:00')
        df=pd.DataFrame({'c':[100,99,200]},index=['2026-12-22','2026-12-23','2026-12-24'])
        bars={k:df for k in ('SPY',*UNIVERSE)}
        def checked(cut,ref,stamp,ledger,recover_day):
            self.assertEqual(stamp,now)
            self.assertEqual(recover_day,'2026-12-23')
            self.assertTrue(all(v.index[-1]==recover_day for v in cut.values()))
            return {'stamp':stamp.isoformat()}
        with patch('edition.build',side_effect=checked),patch('edition.complete',side_effect=lambda x,*args:x):
            repair_closes(prior,{},bars,now,['2026-12-23'])
        with self.assertRaisesRegex(ValueError,'incompleto'):
            repair_closes(prior,{},dict(bars,SPY=df.drop('2026-12-23')),now,['2026-12-23'])
        with self.assertRaisesRegex(ValueError,'no válida'):
            build(bars,'SPY',now,{},recover_day='2026-12-23')

    def test_rotation(self):
        from copy import deepcopy
        days=pd.bdate_range('2026-01-02',periods=17).strftime('%Y-%m-%d')
        prices=pd.DataFrame(dict(o=range(100,117),c=100,raw=100),index=days)
        bars={s:prices for s in ('SPY','X','Y','Z','EURUSD=X')}
        plan=dict(confirmed={days[0]:dict(Selector=['X','Y'],research=dict(stamp=days[0]+'T22:17Z')),days[15]:dict(Selector=['Y','Z'],research=dict(stamp=days[15]+'T22:17Z'))})
        ledger={}
        rotation_prices(plan,ledger,bars,'a')
        row=plan['rotation'][days[16]]['quotes']
        self.assertEqual(set(row),{'X','Y','Z'})
        self.assertEqual(row['X']['ratio'],116/101)
        self.assertEqual(row['Y']['start'],days[1])
        self.assertNotIn('ratio',row['Z'])
        original=deepcopy(ledger)
        prices.loc[days[16],'o']=222
        rotation_prices(plan,ledger,bars,'b')
        self.assertEqual(ledger,original)
        late={'confirmed':{days[0]:plan['confirmed'][days[0]],days[15]:dict(Selector=['Y','Z'],research=dict(stamp=days[16]+'T16:00Z'))}}
        rotation_prices(late,{},bars,'c')
        self.assertNotIn(days[16],late['rotation'])

    def test_family_without_future_rows(self):
        from family import SYMBOLS, extend
        rng = np.random.default_rng(42)
        days = pd.bdate_range('2020-01-02', periods=264).strftime('%Y-%m-%d').tolist()
        c = pd.DataFrame(np.exp(rng.normal(0,.02,(len(days),len(SYMBOLS))).cumsum(0)), index=days, columns=SYMBOLS)
        x = pd.Series(np.exp(rng.normal(0,.013,len(days)).cumsum()),index=days)
        credit = rng.normal(0,.4,len(days))
        def replay(n):
            rows = [None]*221
            extend(days[:n],c.iloc[:n],x.iloc[:n],rows,credit[:n])
            return rows
        full = replay(len(days))
        for n in (229,245,261):
            self.assertIsNotNone(full[n-1])
            self.assertEqual(full[:n],replay(n))

    def test_family_signals(self):
        from family import guard
        from tracebook import record_fills
        self.assertEqual(guard(2,0,1),1)
        self.assertEqual(guard(2,0,0),0)
        self.assertEqual(guard(2,.25,0),1)
        self.assertIsNone(guard(2,float('nan'),0))
        self.assertEqual(guard(3,float('nan'),0),1)
        days=pd.bdate_range('2026-01-02',periods=32).strftime('%Y-%m-%d')
        px=pd.DataFrame(dict(o=range(100,132),c=100,raw=100),index=days)
        bars={s:px for s in ('SPY','X','Y','Z','EURUSD=X')}
        journal={}
        for i in [0,15]:
            stamp=days[i]+'T22:17Z'
            pair=['X','Y'] if i==0 else ['X','Z']
            journal[days[i]]={'stamp':stamp,'research':{'stamp':stamp,'row':[[],[],[]]},
                'family':{'pairs':{'Pulso':pair}},'Pulso':pair}
        plan=dict(confirmed=journal)
        rotation_prices(plan,{},bars,'test')
        quotes=plan['rotation'][days[16]]['quotes']
        self.assertEqual(set(quotes),{'X','Y','Z'})
        self.assertEqual(quotes['Y']['start'],days[1])
        table=pd.DataFrame({s:px.c for s in ('X','Y','Z')},index=days)
        tape=dict(c=table,o=table,obs=dict(price=table))
        fills=record_fills(tape,31,journal,{},'seen',research=True)
        self.assertEqual(fills[days[1]]['X']['exit'],days[15])
        self.assertEqual(set(fills[days[16]]),{'X','Z'})
        self.assertFalse(fills[days[3]])

    def test_rotation_routes(self):
        days=pd.bdate_range('2026-01-02',periods=32).strftime('%Y-%m-%d')
        px=pd.DataFrame(dict(o=range(100,132),c=100,raw=100),index=days)
        bars={s:px for s in ('SPY','X','Y','Z','EURUSD=X')}
        journal={}
        for i in [0,15]:
            stamp=days[i]+'T22:17Z'
            journal[days[i]]={'stamp':stamp,'research':{'stamp':stamp},
                'Adaptativo':['X'],'Tendencia':['Y'],'Consenso defensivo':[] if i else ['Z']}
        plan=dict(confirmed=journal)
        rotation_prices(plan,{},bars,'test')
        for lag in range(1,16):
            row=plan['rotation'][days[15+lag]]['quotes']
            for symbol in ['X','Y']:
                self.assertEqual(row[symbol]['start'],days[lag])
                self.assertEqual(row[symbol]['ratio'],(115+lag)/(100+lag))
        self.assertEqual(plan['rotation'][days[16]]['quotes']['Z']['start'],days[1])

    def test_journal(self):
        from tracebook import record_fills
        from copy import deepcopy
        days=self.dt
        journal={}
        for i in [-31,-30]:
            journal[days[i]]=dict(stamp='first',Tendencia=list(self.p['c'].columns[:4]),
                                   Adaptativo=list(self.p['c'].columns[:5]))
        ledger={'confirmedBaskets':journal}
        stop=len(days)-1
        table=record_fills(self.p,stop-1,journal,ledger,'old')
        sym=self.p['c'].columns[0]
        self.assertNotIn('exit',table[days[-15]][sym])
        old=deepcopy(ledger)
        record_fills(self.p,stop,journal,ledger,'now')
        self.assertEqual(len(table),16)
        for day,signal in journal.items():
            for lag in range(1,16):
                i=days.get_loc(day)+lag
                x=table[days[i]][sym]
                self.assertEqual(signal['entries'][str(lag)],days[i])
                self.assertEqual(x['exit'],days[i+14])
                self.assertAlmostEqual(x['gross'],self.p['c'][sym].iloc[i+14]/self.p['o'][sym].iloc[i]-1)
        plan=dict(fills=table,confirmed=journal)
        verify(old,ledger,plan)
        frozen=deepcopy(ledger)
        record_fills({**self.p,'o':self.p['o']*2},stop,journal,ledger,'revision')
        self.assertEqual(ledger,frozen)
        table[days[-16]][sym]['gross']=100
        with self.assertRaises(ValueError):
            verify(frozen,ledger,plan)
    @classmethod
    def setUpClass(cls):
        cls.b=fixtures()
        cls.dt=cls.b['SPY'].index
        cls.p=features(cls.b,'SPY')
        cls.m=run_models(cls.p,500)

    def test_research_fills(self):
        from tracebook import record_fills
        rows=self.dt
        i=len(rows)-21
        symbols=list(self.p['c'].columns[:2])
        journal={rows[i]:dict(research=dict(row=[symbols,symbols,symbols,True,0,False]))}
        ledger={}
        fills=record_fills(self.p,i+1,journal,ledger,'first',research=True)
        self.assertEqual(list(fills),[rows[i+1]])
        record_fills(self.p,i+17,journal,ledger,'last',research=True)
        for k in (1,3):
            for sym in symbols:
                self.assertEqual(fills[rows[i+k]][sym]['exit'],rows[i+k+14])
        self.assertEqual(fills[rows[i+1]][symbols[0]]['seen'],'first')

    def test_decisions(self):
        from plus import attach, signals, reserve, ASSETS
        from copy import deepcopy
        stamp=self.dt[-1]+'T22:17Z'
        bars={s:b.assign(raw=b.c) for s,b in self.b.items()}
        book={}
        doc=planning(self.p,self.m,self.dt[-1],book,True,stamp)
        baseline=signals(doc)
        other=deepcopy(doc)
        for i in range(1061,len(self.dt)):
            other['spy'][i]*=.5
            for pair in other['entryPrices'][i].values():
                pair[1]*=2
        self.assertEqual(signals(other)[:1061],baseline[:1061])
        attach(doc,book,stamp,bars)
        locked=deepcopy(book)
        other['confirmed']=deepcopy(doc['confirmed'])
        attach(other,book,'2027-01-01T22:17Z',bars)
        self.assertEqual(book,locked)
        self.assertEqual(other['plus'][-1],doc['plus'][-1])
        verify(locked,book,doc)
        reserve(doc,{s:bars['SPY'] for s in ASSETS})
        self.assertEqual(set(doc['reserve']),set(ASSETS))
        encode(doc)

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

    def test_benchmark(self):
        r=simulate(self.p,self.m,self.dt[850],self.dt[-1])
        self.assertAlmostEqual(r['periods'][0]['results'][2],self.p['y'].iloc[850].mean())
        self.assertEqual(len(r['periods'][0]['syms']),5)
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
    def test_feed_adjustments(self):
        import feed
        from unittest.mock import patch
        from io import BytesIO
        q={k:[100.]*200 for k in ['open','high','low','close','volume']}
        obj={'chart':{'result':[dict(timestamp=list(range(1609459200,1609459200+200*86400,86400)),meta={'exchangeTimezoneName':'UTC'},events={'dividends':{'event':dict(date=1609459200+10*86400,amount=1.0)}},
               indicators=dict(quote=[q],adjclose=[{'adjclose':[90.]*200}]))]}}
        with patch.object(feed,'CONTEXT',['SPY']), patch.object(feed,'UNIVERSE',{}), patch('urllib.request.urlopen',return_value=BytesIO(encode(obj).encode())):
            bars=feed.fetch()['SPY']
        self.assertAlmostEqual(bars.c.iloc[-1],101)
        self.assertAlmostEqual(bars.c.iloc[9],100)
        self.assertAlmostEqual(bars.c.iloc[10]/bars.o.iloc[10],1)
        self.assertAlmostEqual(bars.raw.iloc[-1],100)
    def test_sleeves(self):
        from model import ladder
        r=simulate(self.p,self.m,self.dt[850],self.dt[-1])
        a=ladder(self.p,self.m,r)['Adaptativo']
        self.assertEqual(len(a['curve']),len(r['periods'])+1)
        self.assertEqual(a['trades'],(15*len(r['periods'])-14)*5)
        first=[]
        for i in range(850,865):
            ids=self.m['legs']['Adaptativo'][0][i]
            first.append((self.p['c'].iloc[865,ids]/self.p['o'].iloc[i+1,ids]).mean()-COST)
        self.assertAlmostEqual(a['curve'][1],np.mean(first))
    def test_calendar_replay(self):
        journal={}
        plan=planning(self.p,self.m,self.dt[-2],journal,False,'x')
        self.assertFalse(plan['confirmed'])
        self.assertEqual(len(plan['paths']['Tendencia'][-1]),1)
        self.assertEqual(plan['days'][-1],self.dt[-2])
        for name in plan['paths']:
            rets=np.array([v[-1]/1e7 for v in plan['paths'][name][850:1100]])
            np.testing.assert_allclose(rets-COST,self.m['legs'][name][1][850:1100].mean(axis=1),atol=5.1e-8)
        plan=planning(self.p,self.m,self.dt[-1],journal,True,'first')
        plan=planning(self.p,self.m,self.dt[-1],journal,True,'second')
        self.assertEqual(plan['confirmed'][self.dt[-1]]['stamp'],'first')
        self.assertEqual(len(plan['confirmed'][self.dt[-1]]['Tendencia']),4)
    def test_frozen_plan(self):
        day=self.dt[-17]
        names=list(self.p['c'].columns[:4])
        journal={'confirmedBaskets':{day:dict(stamp='frozen',Tendencia=names)}}
        plan=planning(self.p,self.m,self.dt[-1],journal,False,'later')
        mark=plan['confirmed'][day]['marks']['Tendencia']
        self.assertEqual(mark['asof'],self.dt[-2])
        self.assertAlmostEqual(mark['gross'],(self.p['c'][names].iloc[-2]/self.p['o'][names].iloc[-16]).mean()-1)
        self.assertEqual(len(plan['members']['Adaptativo'][-1]),5)
        for key in plan['paths']:
            np.testing.assert_allclose([np.mean(row) for row in plan['returns'][key]],
                [row[-1] for row in plan['paths'][key]],atol=1.01)
        self.assertIn('settled',journal['confirmedBaskets'][day])
        encode(plan)

    def test_delayed_entries(self):
        plan=planning(self.p,self.m,self.dt[-2],{},False,'test')
        tape=plan['entryPrices']
        self.assertEqual(len(tape),len(plan['days']))
        self.assertEqual(tape[0],{})
        for name in plan['members']:
            i=1010
            frozen=plan['members'][name][i]
            for lag in (1,2,3,15):
                ratio=[tape[i+lag+14][s][1]/tape[i+lag][s][0] for s in frozen]
                actual=self.p['c'][frozen].iloc[i+lag+14]/self.p['o'][frozen].iloc[i+lag]
                np.testing.assert_allclose(ratio,actual,atol=1e-6)
                if lag==1:
                    self.assertAlmostEqual(np.mean(ratio)-1,plan['paths'][name][i][14]/1e7,places=6)

    def test_brief(self):
        book={}
        sample=dict(stamp='2026-12-17T15:40+00:00',date='2026-12-17',stage='Intradiaria',ref='SPY',
                    tape=[dict(s='SPY',day=.02,date='2026-12-17',week=.01)],
                    rows=[dict(day=.01,above=-.1,kind='Acción') for _ in range(8)])
        publish(sample,book)
        self.assertIn('8 suben',sample['briefs'][0]['lead'])
        sample.update(stage='Cierre',stamp='2026-12-17T22:17+00:00')
        publish(sample,book)
        self.assertIn('16:40',sample['briefs'][-1]['parts'][0]['title'])
        sample.update(stage='Preapertura',stamp='2026-12-18T07:17+00:00')
        sample['tape'].append(dict(s='ES=F',day=.04,date='2026-12-17'))
        publish(sample,book)
        self.assertNotIn('+4,00',encode(sample['briefs'][-1]))
        sample['tape'][-1]['date']='2026-12-18'
        publish(sample,book)
        self.assertEqual(len(book['briefs']),3)
        self.assertIn('+4,00',sample['briefs'][-1]['parts'][0]['text'])
        self.assertNotIn('http',encode(sample['briefs']))
class EditionChecks(unittest.TestCase):
    def setUp(self):
        day='2026-12-22'
        self.now=datetime.fromisoformat('2026-12-23T07:17+00:00')
        signal=dict(Selector=['A','B'],Adaptativo=['A'],Tendencia=['B'])
        record=dict(Adaptativo=['A'],Tendencia=['B'],research=dict(row=[[],['A','B'],[],False,0,True]))
        self.ledger=dict(confirmedBaskets={day:record},snapshots=[dict(date=day,confirmed=True)])
        self.prior=dict(stamp='2026-12-22T22:17+00:00',date=day,stage='Cierre',ref='SPY',
            plan=dict(days=[day],confirmed={day:signal}),
            tape=[dict(s='SPY',day=.02,date=day,week=.01),dict(s='NQ=F',day=.03,date=day)],
            rows=[dict(day=.01,above=-.1,kind='Acción')])
        dates=pd.bdate_range(end='2026-12-23',periods=32).strftime('%Y-%m-%d')
        self.live=pd.DataFrame(dict(c=[100.]*31+[104.]),index=dates)
        self.bars={'ES=F':self.live,'SPY':self.live.iloc[:-2]}

    def test_preopen_frozen_close(self):
        before=encode(self.prior)
        sealed=encode(self.ledger)
        for i in range(2):
            doc=preopen(self.prior,self.ledger,self.bars,self.now+timedelta(minutes=i))
        self.assertEqual(len(doc['briefs']),1)
        self.assertEqual(doc['briefs'][0]['label'],'Morning')
        self.assertEqual(doc['briefs'][0]['session'],'2026-12-22')
        self.assertIn('+4,00',doc['briefs'][0]['parts'][0]['text'])
        self.assertEqual([t['s'] for t in doc['tape']],['SPY','ES=F'])
        self.assertEqual(doc['tape'][0],self.prior['tape'][0])
        self.assertEqual(doc['plan'],self.prior['plan'])
        self.assertEqual(encode(self.prior),before)
        self.assertEqual(encode({k:v for k,v in self.ledger.items() if k!='briefs'}),sealed)

    def test_preopen_requires_fresh_data_and_confirmed_lists(self):
        for bars in ({},{'ES=F':self.live.iloc[:-1]},{'BTC-USD':self.live}):
            with self.assertRaisesRegex(ValueError,'sin referencias nuevas'):
                preopen(self.prior,self.ledger,bars,self.now)
        with self.assertRaises(ValueError):
            preopen(self.prior,self.ledger,self.bars,self.now+timedelta(hours=8))
        for key in ('Adaptativo','Selector','Tendencia'):
            signal=self.prior['plan']['confirmed'][self.prior['date']]
            saved=signal.pop(key)
            with self.assertRaisesRegex(ValueError,'sin cierre confirmado'):
                preopen(self.prior,self.ledger,self.bars,self.now)
            signal[key]=saved
        self.assertNotIn('briefs',self.ledger)

    def test_intraday_never_uses_stale_spy_against_live_market(self):
        bars={'SPY':self.live.iloc[:-1],next(iter(UNIVERSE)):self.live}
        with self.assertRaisesRegex(ValueError,'SPY atrasado'):
            build(bars,'SPY',self.now+timedelta(hours=8),self.ledger)

    def test_intraday_brief_with_missing_history(self):
        day=self.prior['date']
        self.prior['tape']=[dict(s=s,date=day,level=100.) for s in ('SPY','QQQ','IWM')]
        self.prior['rows']=[dict(s=s,kind=v[2],group=v[1],price=102.) for s,v in UNIVERSE.items()]
        live=self.live.drop(day).rename(columns={'c':'raw'})
        bars={s:live for s in ('SPY','QQQ','IWM',*UNIVERSE)}
        now=self.now+timedelta(hours=8)
        original=encode(self.prior)
        doc=live_brief(self.prior,self.ledger,bars,now)
        self.assertEqual(encode(self.prior),original)
        self.assertEqual(doc['plan'],self.prior['plan'])
        self.assertEqual(doc['rows'],self.prior['rows'])
        report=doc['briefs'][-1]
        self.assertEqual(report['label'],'Intradiario')
        self.assertEqual(report['session'],'2026-12-23')
        self.assertEqual(report['base'],day)
        self.assertAlmostEqual(report['day'],.04)
        self.assertEqual(report['observedPrices']['SPY'],[100.,104.])
        for bad in ({'SPY':live},dict(bars,SPY=live.iloc[:-1])):
            with self.assertRaises(ValueError):
                live_brief(self.prior,self.ledger,bad,now)
        with self.assertRaises(ValueError):
            live_brief(self.prior,self.ledger,bars,now+timedelta(hours=7))

    def test_recover_calendar_gaps_before_adjustment(self):
        from feed import repair_history,adjust
        from unittest.mock import Mock
        def result(days,values):
            ts=[int(pd.Timestamp('2026-12-'+str(d),tz='UTC').timestamp()) for d in days]
            q={key:values for key in ('open','high','low','close','volume')}
            return dict(timestamp=ts,meta=dict(symbol='SPY'),indicators=dict(quote=[q]))
        days=['2026-12-21','2026-12-22']
        for original in (result([21,23],[99.,103.]),result([21,22,23],[99.,None,103.])):
            other=result([21,22,23],[90.,100.,110.])
            other['events']=dict(dividends=dict(x=dict(date=other['timestamp'][1],amount=1.)))
            download=Mock(side_effect=[result([23],[104.]),other])
            b=repair_history(original,timezone.utc,days,download)
            self.assertEqual(download.call_count,2)
            self.assertEqual(b['c'].tolist(),[99.,100.,103.])
            adjust(b,list(original['events']['dividends'].values()),timezone.utc)
            np.testing.assert_allclose(b['c'],[99.,101.,104.03])
        intact=result([21,22,23],[99.,100.,103.])
        download=Mock(return_value=result([21,23],[91.,105.]))
        repair_history(intact,timezone.utc,days,download)
        download.assert_not_called()
        with self.assertRaisesRegex(ValueError,'2026-12-22'):
            repair_history(result([21,23],[99.,103.]),timezone.utc,days,download)

    def test_preopen_after_intraday_report(self):
        day='2026-12-23'
        self.prior['stage']='Crónica intradiaria'
        self.prior['stamp']='2026-12-23T15:30+00:00'
        self.ledger['briefs']=[dict(label='Intradiario',session=day,stamp=self.prior['stamp'])]
        fresh=self.live.copy()
        fresh.loc['2026-12-24']=105.
        edition=preopen(self.prior,self.ledger,{'ES=F':fresh},self.now+timedelta(days=1))
        report=edition['briefs'][-1]
        self.assertEqual(report['label'],'Morning')
        self.assertEqual(report['session'],'2026-12-22')
        self.assertIn('23 dic',report['lead'])
        self.assertEqual(edition['plan'],self.prior['plan'])
        self.assertNotIn(day,self.ledger['confirmedBaskets'])
        self.prior['stage']='Intradiaria'
        with self.assertRaises(ValueError):
            preopen(self.prior,self.ledger,{'ES=F':fresh},self.now+timedelta(days=1))

    def test_early_with_incomplete_prices(self):
        self.prior['rows'][0].update(s='COST',price=100.)
        for row in self.prior['tape']: row.update(level=100.)
        from unittest.mock import patch
        fresh=self.live.copy()
        fresh.loc['2026-12-24']=105.
        now=self.now+timedelta(days=1)
        with patch('edition.fetch',return_value={'ES=F':fresh}),patch('edition.datetime',wraps=datetime) as clock:
            clock.now.return_value=now
            doc=generate(self.prior,self.ledger,now)
        self.assertIn('23 dic',doc['briefs'][-1]['lead'])
        self.assertEqual(doc['plan'],self.prior['plan'])
        self.assertNotIn('2026-12-23',self.ledger['confirmedBaskets'])

    def test_secondary_source_and_archive(self):
        from recovery import daily_bars, recover, save_recent
        from feed import snapshot,repair_history,adjust
        from unittest.mock import patch
        from io import BytesIO
        def bar(day):
            return dict(symbol='SPY',timestamp=day+'T05:00:00Z',is_gap=False,gap_fill_method=0,
                        open=101,high=103,low=99,close=100.02,volume=1000)
        first,missing,last='2026-12-21','2026-12-22','2026-12-23'
        def payload(*rows):
            return BytesIO(('\n'.join(map(encode,rows))).encode())
        def stamp(day):
            return int(pd.Timestamp(day+' 09:30',tz=NY).timestamp())
        result=dict(meta=dict(symbol='SPY'),timestamp=[stamp(first),stamp(last)],
                    indicators=dict(quote=[dict(open=[100,105],high=[101,106],low=[99,104],
                                                close=[100,105],volume=[200,300])]))
        anchors={missing:{'SPY':100.}}
        def retrieve(archive):
            def backup(gaps,known):
                return recover('SPY',gaps,known,archive,anchors)
            return repair_history(result,NY,[first,missing,last],lambda w:result,backup)
        with patch('urllib.request.urlopen',return_value=payload(bar(first),bar(missing),bar(last))):
            b=retrieve({})
        self.assertEqual(b['c'].tolist(),[100,100,105])
        self.assertEqual(b['o'].tolist(),[100,101,105])
        self.assertEqual(b['v'].tolist(),[200,1000,300])
        payout=dict(date=stamp(missing),amount=2)
        frame=pd.DataFrame()
        frame.attrs['nominal']=snapshot(b,NY,[payout])
        ledger={}
        save_recent(ledger,{'SPY':frame},[first,missing])
        self.assertNotIn(last,ledger['recentBars'])
        with patch('urllib.request.urlopen') as request:
            replay=retrieve(ledger['recentBars'])
            request.assert_not_called()
        adjust(replay,list(result['events']['dividends'].values()),NY)
        np.testing.assert_allclose(replay['c'],[100,102,107.1])
        with patch('urllib.request.urlopen',return_value=payload(dict(bar(first),symbol='QQQ'))):
            with self.assertRaises(ValueError):
                daily_bars('SPY')
        with patch('urllib.request.urlopen',return_value=payload(bar(first),bar(first))):
            with self.assertRaises(ValueError):
                daily_bars('SPY')
        for change in (dict(volume=0),dict(low=104),dict(is_gap=True),dict(gap_fill_method=1),
                       dict(close=102),dict(close=float('inf'))):
            bad=dict(bar(missing),**change)
            with patch('urllib.request.urlopen',return_value=BytesIO(
                    (json.dumps(bar(first))+'\n'+json.dumps(bad)).encode())):
                with self.assertRaisesRegex(ValueError,missing):
                    retrieve({})
        with patch('urllib.request.urlopen',return_value=payload(bar(first),bar(missing))):
            with self.assertRaises(ValueError):
                recover('SPY',{missing},{first:50.},{},anchors)
        with patch('urllib.request.urlopen',side_effect=TimeoutError()):
            with self.assertRaisesRegex(ValueError,missing):
                retrieve({})

    def test_spy_retries_stale_response(self):
        from unittest.mock import patch
        from io import BytesIO
        def response(day):
            ts=pd.date_range(end=day,periods=200,tz='UTC')
            quote={k:[100.]*200 for k in ('open','high','low','close','volume')}
            r=dict(timestamp=[int(t.timestamp()) for t in ts],meta=dict(exchangeTimezoneName='UTC'),
                   indicators=dict(quote=[quote]),events=dict(dividends=dict(x=dict(date=ts[2].timestamp(),amount=1.))))
            return BytesIO(encode(dict(chart=dict(result=[r]))).encode())
        with patch('time.sleep'), patch('urllib.request.urlopen',side_effect=[
                response('2026-12-22'),response('2026-12-23')]) as request:
            data=fetch(symbols=['SPY'],expected_session='2026-12-23')
        self.assertEqual(data['SPY'].index[-1],'2026-12-23')
        self.assertEqual(request.call_count,2)
        self.assertNotEqual(*[call.args[0].host for call in request.call_args_list])

class ContextTests(unittest.TestCase):
    def test_primary_sources(self):
        from dispatch import articles
        sample="""<rss><channel><item><title>Adjusting imports of steel</title>
          <link>https://www.whitehouse.gov/presidential-actions/example/</link>
          <pubDate>Wed, 23 Dec 2026 15:00:00 GMT</pubDate></item></channel></rss>"""
        now=datetime.fromisoformat('2026-12-24T07:17+00:00')
        def read(doc,at=now):
            return list(articles('Presidencia de EE. UU.',doc,at))
        self.assertIn('importaciones',read(sample)[0]['fact'])
        self.assertEqual(read(sample.replace('.gov/', '.gov.invalid/')),[])
        self.assertEqual(read(sample.replace('15:00:00 GMT','invalid')),[])
        self.assertEqual(read(sample,now-timedelta(days=1)),[])
        self.assertEqual(read(sample,now+timedelta(days=4)),[])
        self.assertEqual(read(sample.replace('Adjusting imports of steel','Other')),[])
        atom="""<feed xmlns="http://www.w3.org/2005/Atom"><entry>
          <title>CPI for all items increases 0.3% in June</title>
          <link href="https://www.bls.gov/news.release/archives/cpi.htm"/>
          <published>2026-07-14T08:30:00-04:00</published></entry></feed>"""
        rows=list(articles('BLS · IPC',atom,datetime.fromisoformat('2026-07-14T12:31+00:00')))
        self.assertIn('0,3 % mensual en junio',rows[0]['fact'])

    def test_context_is_optional(self):
        from dispatch import enrich
        from unittest.mock import patch
        report=dict(label='Morning',stamp='2026-12-28T07:17+00:00')
        data=dict(briefs=[report],stamp=report['stamp'],plan={'confirmed':{'day':{}}})
        log=dict(briefs=[report])
        original=encode(data)
        with patch('dispatch.collect',side_effect=TimeoutError):
            enrich(data,log)
        self.assertEqual(encode(data),original)
        with patch('dispatch.collect',return_value=[dict(title='Ejemplo')]):
            enrich(data,log)
        self.assertEqual(data['briefs'],log['briefs'])
        self.assertNotIn('stories',report)
        self.assertEqual(data['plan'],json.loads(original)['plan'])
        self.assertEqual(data['briefs'][-1]['stories'][0]['title'],'Ejemplo')

    def test_fx_and_oil(self):
        from morning import market_angle
        tape={'CL=F':{'day':.02},'EURUSD=X':{'day':.01}}
        self.assertIn('+0,99 %',market_angle(tape,True,[],'2026-12-24')[1])
        self.assertIsNone(market_angle({},True,[],'2026-12-24'))

if __name__=='__main__':
    unittest.main()
