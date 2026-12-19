const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const fixture=require('./latest.json'),p=fixture.plan
assert.equal(p.plus.length,p.days.length)
const cash=12000,flat=0,rate=0,entry='2026-12-23',exit='2027-01-14',day='2026-12-18'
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
 assert.equal(x.book[0].start,a+3)
 assert.equal(x.book[0].end,a+17)
 for(const [stamp,rec] of Object.entries(p.confirmed))if(rec.research)assert.deepEqual([...M.picks(p,p.days.indexOf(stamp),k)],rec[k])
}
const reserve=Object.fromEntries(['GLD','IEF','TLT','DBC'].map(s=>[s,Array.from({length:250},(_,i)=>s==='GLD'?100+i:500-i)]))
const fixture2={reserve,plus:Array.from({length:250},()=>[[],[],[],false])}
const muted=M.simulate(fixture2,{cash,flat,rate},200,220,'Selector defensivo')
assert.equal(muted.net,cash);assert.equal(muted.orders,0)
const mixed=M.simulate(fixture2,{cash,flat,rate},200,220,'Selector defensivo',.5)
assert.equal(mixed.book[0].items[0].sym,'GLD')
assert.equal(mixed.book[0].items[0].amount,2000)
assert.equal(mixed.book[0].items[0].open,303)
assert.equal(mixed.book[0].value,2000+2000*317/303)
p.days=p.days.slice(0,start+1);p.confirmed={[day]:snap};p.fills={};fixture.date=day
for(const route of ['Selector','Selector defensivo']){
 delete memory[key]
 const u=browser('#Plan')
 u.event.click[0]({target:{closest:()=>({dataset:{strategy:route}})}})
 assert.match(u.html(),/data-open-date="2026-12-23"/)
 assert.doesNotMatch(u.html(),/NaN|undefined|Infinity/)
 for(const [k,v] of Object.entries({cash,rate,flat}))u.doc.querySelector('#budget-'+k).value=v
 u.doc.querySelector('[data-open-date]').dataset.openDate=entry
 u.event.submit[0]({target:{id:'planform'},submitter:{hasAttribute:()=>true},preventDefault(){}})
 const conf=JSON.parse(memory[key]),v=browser('#Portada')
 assert.equal(conf.route,route);assert.equal(conf.lag,3);assert.equal(conf.parts,3)
 assert.ok(v.plan.validBackup(conf));assert.equal(v.plan.strategy(),route)
 const first=v.plan.calendar(p,conf,now).upcoming
 if(route==='Selector'){
  assert.match(v.html(),/PG · REGN/);assert.equal(first.ticket,1500)
  p.fills[entry]=Object.fromEntries(snap.Selector.map(s=>[s,{exit,gross:.1,sealed:exit+'T22:00Z'}]))
  const cal=v.plan.calendar(p,conf,Date.parse('2027-01-15T08:00Z'))
  assert.equal(cal.items[0].settled,4300);assert.equal(cal.items[3].capital,4300)
 }else{
  assert.match(v.html(),/Sin compra/);assert.equal(first.ticket,null);assert.equal(first.state,'Liquidez')
  assert.equal(v.plan.calendar(p,conf,now).items[3].capital,4000)
 }
}
console.log('Cinco curvas, rotación, liquidez, saldo retenido, suscripción y recarga verificados')
