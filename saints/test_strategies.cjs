const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const fixture=require('./latest.json'),p=fixture.plan
assert.equal(p.plus.length,p.days.length)
const cash=12000,flat=0,rate=0,entry='2026-12-21',exit='2027-01-12',day='2026-12-18'
const start=p.days.indexOf(day),src=p.days[start-9]
const memory={},key='saints-plan-v1'
let now=Date.parse('2026-12-19T13:00Z')
const snap={stamp:day+'T22:17Z',Tendencia:['PG','REGN','MCD','DIS'],Adaptativo:['AMGN','REGN','PANW','PG','V'],Selector:['PG','REGN'],'Selector defensivo':[],research:{sourceDay:src,stamp:day+'T22:30Z'}}
function browser(hash){
 const nodes={},event={}
 const doc={querySelector(q){return nodes[q]??={innerHTML:'',focus(){},checkValidity(){return true},dataset:{},setAttribute(){}}},addEventListener(k,f){(event[k]??=[]).push(f)}}
 const location={hash}
 const context=vm.createContext({document:doc,window:{SAINTS_EDITION:fixture},location,Date:class extends Date{static now(){return now}},
  history:{pushState(a,b,x){location.hash=x}},localStorage:{getItem:k=>memory[k],setItem:(k,v)=>memory[k]=v},addEventListener(){},setInterval(){},scrollTo(){}})
 for(const name of ['sky','delay','regime','board','strategies','plan','reading','app'])vm.runInContext(fs.readFileSync('saints/'+name+'.js','utf8'),context)
 return {doc,event,location,html:()=>nodes['#main'].innerHTML,plan:vm.runInContext('Plan',context),M:vm.runInContext('Strategies',context)}
}
const {M}=browser('#Plan')
for(const k of M.routes){
 const a=p.days.findIndex(t=>t>='2020'),b=p.days.length-1
 const x=M.simulate(p,{cash,flat:1,rate:.1},a,b,k)
 assert.ok(x&&x.net>0&&x.curve.length===b-a+1)
 assert.equal(x.book[0].start,a+1)
 assert.equal(x.book[0].end,a+15)
 for(const [stamp,rec] of Object.entries(p.confirmed))if(rec.research)assert.deepEqual([...M.picks(p,p.days.indexOf(stamp),k)],rec[k])
}
const a=p.days.findIndex(t=>t>='2020'),b=p.days.length-1
const dyn=M.simulate(p,{cash,flat,rate},a,b,'Selector',0,'dynamic')
for(const x of dyn.book){
 assert.ok([0,.25,.5,.75,1].includes(x.weight))
 assert.equal(x.weight,M.dynamic(p,x.signal).weight)
 assert.ok(Math.abs(x.left-x.cap*(1-x.weight))<1e-6)
}
assert.deepEqual(M.dynamic(p,a),M.dynamic({spy:p.spy.slice(0,a+1)},a))
assert.match(browser('#Experimental').html(),/¿Cuánto invertir en cada entrada/)
const reserve=Object.fromEntries(['GLD','IEF','TLT','DBC'].map(s=>[s,Array.from({length:250},(_,i)=>s==='GLD'?100+i:500-i)]))
const fixture2={reserve,plus:Array.from({length:250},()=>[[],[],[],false])}
const muted=M.simulate(fixture2,{cash,flat,rate},200,220,'Selector defensivo')
assert.equal(muted.net,cash);assert.equal(muted.orders,0)
const mixed=M.simulate(fixture2,{cash,flat,rate},200,220,'Selector defensivo',.5)
assert.equal(mixed.book[0].items[0].sym,'GLD')
assert.equal(mixed.book[0].items[0].amount,6000)
assert.equal(mixed.book[0].items[0].open,301)
assert.equal(mixed.book[0].value,6000+6000*315/301)
p.days=p.days.slice(0,start+1);p.confirmed={[day]:snap};p.fills={};fixture.date=day
for(const route of ['Selector','Selector defensivo']){
 delete memory[key]
 const u=browser('#Plan')
 u.event.click[0]({target:{closest:()=>({dataset:{strategy:route}})}})
 assert.match(u.html(),/data-open-date="2026-12-21"/)
 assert.doesNotMatch(u.html(),/NaN|undefined|Infinity/)
 for(const [k,v] of Object.entries({cash,rate,flat,minEUR:0}))u.doc.querySelector('#budget-'+k).value=v
 u.doc.querySelector('[data-open-date]').dataset.openDate=entry
 u.event.submit[0]({target:{id:'planform'},submitter:{hasAttribute:()=>true},preventDefault(){}})
 const conf=JSON.parse(memory[key]),v=browser('#Portada')
 assert.equal(conf.route,route);assert.equal(conf.lag,1);assert.equal(conf.parts,1)
 assert.ok(v.plan.validBackup(conf));assert.equal(v.plan.strategy(),route)
 const first=v.plan.calendar(p,conf,now).upcoming
 if(route==='Selector'){
  assert.match(v.html(),/PG · REGN/);assert.equal(first.ticket,6000)
  p.fills[entry]=Object.fromEntries(snap.Selector.map(s=>[s,{exit,gross:.1,sealed:exit+'T22:00Z'}]))
  p.rotation={[entry]:{fx:1.1,quotes:{PG:{open:100},REGN:{open:100}}}}
  const cal=v.plan.calendar(p,conf,Date.parse('2027-01-15T08:00Z'))
  assert.equal(cal.items[0].settled,undefined)
  assert.equal(cal.items[0].move.orders,2)
  assert.equal(cal.held.length,2)
  assert.equal(cal.due,undefined)
 }else{
  assert.match(v.html(),/Sin compra/);assert.equal(first.ticket,null);assert.equal(first.state,'Liquidez')
  assert.equal(v.plan.calendar(p,conf,now).items[1].capital,12000)
 }
}
const old={cash,flat,rate,parts:3,lag:3,anchor:day,route:'Selector'}
memory[key]=JSON.stringify(old)
const prior=browser('#Plan')
assert.match(prior.html(),/Simulación recalculada/)
assert.equal(prior.plan.savedTerms().parts,1)
assert.equal(prior.plan.savedTerms().lag,1)
assert.equal(prior.plan.savedTerms().originalPlan,JSON.stringify(old))
assert.match(prior.html(),/Plan suscrito/)
assert.equal(prior.plan.savedTerms().minEUR,23)
assert.equal(memory[key],JSON.stringify(old))
const pending=prior.plan.calendar(p,old,now).upcoming
assert.ok(pending.ticket>5900&&pending.ticket<6000)
assert.equal(pending.entry,'2026-12-21')
assert.equal(prior.plan.sizing({...old,lag:1,cash:30000,rate:.1,minEUR:0}).ticket,15000/1.001)
assert.ok(prior.plan.validBackup({...old,route:'Tendencia 12'}))
assert.ok(prior.plan.validBackup({...old,route:'Tendencia 10',lag:1}))
assert.ok(prior.plan.publicRows(1).some(x=>x.route==='Selector'))
const c={...old,lag:1}
p.confirmed['2026-12-28']={...snap,Selector:['REGN','V'],research:{stamp:'2026-12-28T22:17Z'}}
p.confirmed['2027-01-05']={...snap,Selector:['A','B'],research:{stamp:'2027-01-05T22:17Z'}}
for(const d of ['2026-12-29','2027-01-06'])p.rotation[d]={fx:1.1,quotes:Object.fromEntries(['REGN','V','A','B'].map(s=>[s,{open:100}]))}
const q=prior.plan.calendar(p,c,Date.parse('2027-01-06T17:00Z'))
assert.equal(q.active.length,1)
assert.equal(q.upcoming.signal,'2027-01-12')
assert.equal(q.active.map(x=>x.syms.join('+')).join(','),'PG+REGN')
assert.equal(q.active.map(x=>x.exit).join(','),'2027-01-12')
snap.research.stamp='2026-12-21T15:00Z'
assert.equal(prior.plan.calendar(p,c,Date.parse('2026-12-21T16:00Z')).items[0].state,'Omitido')
console.log('Cinco curvas, rotación, liquidez, saldo retenido, suscripción y recarga verificados')
// Cada orden paga su propio mínimo y al vender se usa el tipo de la salida.
const actual={cash:20000,parts:1,flat:0,rate:.2,minEUR:23,route:'Selector',lag:1}
const px=Array.from({length:216},()=>({X:[100e6,100e6],Y:[100e6,100e6]}))
px[215]={X:[100e6,200e6],Y:[100e6,80e6]}
const data16={entryPrices:px,plus:[],eurUsd:Array(216).fill(1.1)}
data16.plus[200]=[['X','Y']]
data16.eurUsd[215]=1.2
const outcome=M.simulate(data16,actual,200,215,'Selector')
const single=10000-23*1.1,paid=2*23*1.1+2*single*.002+23*1.2
assert.ok(Math.abs(outcome.fees-2*23*1.1)<1e-8)
assert.ok(Math.abs(outcome.net-(single*2.8-2*single*.002-23*1.2))<1e-8)
assert.equal(outcome.orders,2)
assert.ok(!prior.plan.validBackup({...actual,anchor:'',minEUR:-1}))
assert.ok(Math.abs(prior.plan.sizing({...actual,cash:30000},1,1.1).cost-119.760479)<1e-5)
assert.equal(prior.plan.sizing(actual,1,1.1).ticket,single)
assert.equal(prior.plan.sizing({...actual,cash:50},1,1.1).ok,false)

// Mismo camino en el simulador y en una cuenta con listas confirmadas.
// Se invierte el orden, después cambia un nombre y finalmente los dos.
{
 const cfg={...actual,anchor:day,cash:30000}
 memory[key]=JSON.stringify(cfg)
 now=Date.parse('2026-12-20T20:20Z')
 snap.research.stamp=day+'T22:17Z'
 const ui=browser('#Portada'),P=ui.plan
 const dates=P.calendar(p,cfg,now).days.slice(start)
 const names=[['PG','REGN'],['REGN','PG'],['PG','V'],['A','B']]
 const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' vs '+y)
 const opening=j=>P.at(dates[j],true)
 const prog=j=>{now=opening(j)+3*36e5;return P.calendar(p,cfg,now)}
 assert.equal(dates[15],'2027-01-12')
 assert.equal(dates[16],'2027-01-13')
 assert.match(ui.html(),/Revisión|revisión/)
 assert.equal(prog(1).held[0].entry,entry)
 p.days=p.days.slice(0,start)
 p.entryPrices=p.entryPrices.slice(0,start)
 p.rotation={};p.confirmed={};p.plus=p.plus.slice(0,start)
 p.eurUsd=Array(start).fill(1.1)
 for(let i=0;i<47;i++){
  const quotes={},prices={},k=Math.floor(i/15)
  p.days.push(dates[i]);p.eurUsd.push(1.1)
  for(const s of ['PG','REGN','V','A','B']){
   const price=s==='PG'?100+2*i:s==='REGN'?100-i:100
   prices[s]=[price*1e6,price*1e6]
   quotes[s]={open:price,seen:dates[i]+'T16:30Z'}
   if(i>=16)Object.assign(quotes[s],{start:dates[i-15],ratio:price*1e6/p.entryPrices[start+i-15][s][0]})
  }
  p.entryPrices.push(prices)
  p.plus.push([names[k],names[k]])
  p.confirmed[dates[i]]={Selector:names[k],research:{stamp:dates[i]+'T22:17Z'}}
  p.rotation[dates[i]]={quotes,fx:1.1}
 }
 const first=prog(1)
 assert.equal(first.lastAction.move.orders,2)
 const review=prog(15)
 assert.ok(!review.ready&&!review.due)
 assert.doesNotMatch(P.teaser(),/Vender al cierre/)
 now=opening(16)-1
 assert.match(P.teaser(),/Sin órdenes ni comisiones/)
 const flip=prog(16)
 assert.equal(flip.lastAction.move.orders,0)
 assert.equal(flip.lastAction.move.fees,0)
 assert.ok(flip.held.every(t=>t.entry===entry))
 now=opening(31)-1
 assert.match(P.teaser(),/Mantener<\/strong><span>PG/)
 assert.match(P.teaser(),/Vender<\/strong><span>REGN/)
 assert.match(P.teaser(),/Comprar<\/strong><span>V/)
 const one=prog(31)
 assert.equal(one.lastAction.move.orders,2)
 assert.equal(one.held[0].entry,entry)
 close(one.held[0].value,first.held[0].amount*162/102)
 close(one.held[1].amount,first.held[1].amount*69/99-2*23*1.1)
 const both=prog(46)
 assert.equal(both.lastAction.move.orders,4)
 const ops=P.operations(P.personalRows())
 assert.equal(ops.filter(x=>x.accion==='Mantener').length,3)
 assert.ok(ops.filter(x=>x.accion==='Mantener').every(x=>!x.gasto_compra&&!x.gasto_venta&&x.beneficio_usd==null))
 assert.equal(ops.filter(x=>x.accion==='Vender'&&x.valor==='PG')[0].compra,entry)
 const sim=M.simulate(p,cfg,start,start+46,'Selector')
 assert.equal(sim.orders,8);assert.equal(sim.avoided,6)
 close(sim.fees,ops.reduce((a,t)=>a+t.gasto_compra+t.gasto_venta,0))
 const result=P.recap(both)
 close(sim.net,cfg.cash+result.realized+result.open)
 assert.equal(P.validBackup({...cfg,archive:P.personalRows()}),true)
 assert.doesNotMatch(P.journal(),/NaN|undefined|Infinity/)
 const quote=p.rotation[dates[31]]
 delete p.rotation[dates[31]]
 assert.ok(prog(31).waiting)
 assert.match(P.teaser(),/Esperar los precios/)
 p.rotation[dates[31]]=quote
 p.confirmed[dates[30]].research.stamp=dates[31]+'T17:00Z'
 assert.equal(prog(31).items[2].state,'Omitido')
 assert.equal(prog(31).held.map(x=>x.sym).join(','),'PG,REGN')
 console.log('Selector · 0, 2 y 4 órdenes, pesos variables, comisiones y conciliación con el simulador verificadas')
}

// Los mínimos pueden superar el valor de una venta hipotética sin que falten precios.
const tiny={cash:100,flat:0,minEUR:23,rate:.2,parts:1}
const series=Array.from({length:207},()=>({X:[100,100],Y:[100,100]}))
series[202]={X:[100,40],Y:[100,40]}
const small=M.simulate({entryPrices:series,plus:data16.plus,eurUsd:Array(207).fill(1)},tiny,200,206,'Selector')
assert.ok(small.shortfall&&small.curve[2]<0)
assert.equal(small.orders,2)
assert.equal(small.net,8)
