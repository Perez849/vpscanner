const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
global.setInterval=()=>{}
global.document={addEventListener(){}}
vm.runInThisContext(fs.readFileSync('saints/delay.js','utf8'))
vm.runInThisContext(fs.readFileSync('saints/plan.js','utf8'))
const c={cash:10000,flat:1,rate:0.1,route:'Adaptativo',parts:1,anchor:''}
const fixture=JSON.parse(fs.readFileSync('saints/latest.json'))
let p=fixture.plan
for(const range of Object.values(fixture.reports)){
 for(const route of ['Adaptativo','Tendencia']){
  const conf={...c,route,flat:0,rate:0}
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end)
  const analysis=Delay.compare(p,conf,range,3)
  assert.equal(analysis.rows.length+analysis.missing,b-a-28)
  for(const i of analysis.indices){
   const f=Delay.row(p,route,i)
   assert.ok(Math.abs((f.arms[1].gross-1)-p.paths[route][i][14]/1e7)<1e-6)
   for(const lag of [1,3,15]){
    f.syms.forEach((s,j)=>assert.equal(f.arms[lag].ratios[j],p.entryPrices[i+lag+14][s][1]/p.entryPrices[i+lag][s][0]))
   }
  }
  for(const n of [1,3,15]){
   let frozen
   for(let lag=1;lag<=15;lag++){
    const book=[],curve=[100],x=Plan.test(p,conf,range,n,lag,curve,book)
    assert.equal(curve.length,b-a+1)
    assert.equal(x.closed,book.filter(t=>t.end<=b).length)
    assert.ok(Math.abs(curve.at(-1)/100-1-x.total)<1e-9)
    const previous={}
    for(const pos of book){
     assert.equal(pos.start,pos.signal+lag)
     assert.equal(pos.end,pos.start+14)
     assert.ok(!previous[pos.part]||pos.start>previous[pos.part])
     previous[pos.part]=pos.end
    }
    const ids=book.filter(t=>t.signal+29<=b).map(x=>[x.signal,x.syms])
    if(frozen)assert.deepEqual(ids,frozen)
    else frozen=ids
   }
  }
 }
}
const days=Array.from({length:45},(_,i)=>'d'+i)
const fake=days.map(()=>['A','B','C','D','E'])
const tick=days.map(()=>Object.fromEntries(fake[0].map(s=>[s,[100,100]])))
const flat={days,spy:days.map(()=>100),members:{Adaptativo:fake},entryPrices:tick}
for(const n of [1,3,15]){
 const sim=Plan.test(flat,{...c,rate:0},{start:'d0',end:'d44'},n,1)
 assert.equal(sim.orders,5)
 assert.equal(sim.parts,1)
 assert.ok(Math.abs(sim.total*10000+2*sim.orders)<1e-8)
}
p={days:['2026-12-16','2026-12-17'],confirmed:{}}
const cal=(now,anchor='',parts=1)=>Plan.calendar(p,{...c,parts,anchor},Date.parse(now))
const anchor='2026-12-18'
let t=cal('2026-12-18T18:44Z')
assert.equal(t.upcoming.entry,'2026-12-21');assert.equal(t.upcoming.exit,'2027-01-12')
assert.equal(Plan.at('2026-12-24'),Date.parse('2026-12-24T18:00Z'))
assert.equal(Plan.at('2027-03-16',true),Date.parse('2027-03-16T13:30Z'))
p.confirmed[anchor]={stamp:'2026-12-18T22:17Z',Adaptativo:['AMGN']}
for(let ts of ['2026-12-19T13:00Z','2026-12-21T14:29Z'])assert.equal(cal(ts,anchor).ready,true)
assert.equal(cal('2026-12-21T14:31Z',anchor).active[0].age,1)
assert.equal(cal('2027-01-12T18:00Z',anchor).due.age,15)
assert.equal(cal('2027-01-12T21:05Z',anchor).active.length,0)
assert.deepEqual(cal('2026-12-18T19:00Z','',3).items.slice(0,3).map(t=>t.entry),['2026-12-21','2027-01-13','2027-02-04'])
p.confirmed['2026-12-21']={stamp:'2026-12-21T22:17Z',Adaptativo:['XYZ']}
const late=now=>Plan.calendar(p,{...c,anchor,lag:3},Date.parse(now))
const later=late('2026-12-22T21:45Z').upcoming
assert.deepEqual(later.syms,['AMGN'])
assert.equal(later.entry,'2026-12-23')
assert.equal(later.exit,'2027-01-14')
assert.equal(late('2026-12-23T14:31Z').active[0].age,1)
assert.equal(late('2027-01-14T20:45Z').due.age,15)
const renewed=late('2027-01-14T21:05Z').upcoming
assert.equal(renewed.signal,'2027-01-12')
assert.equal(renewed.entry,'2027-01-15')
delete p.confirmed[anchor]
assert.equal(cal('2026-12-21T14:31Z',anchor).items[0].state,'Omitido')
const first=Plan.test(flat,c,{start:'d0',end:'d29'},1,1)
const invested=(c.cash-5)/1.001
assert.ok(Math.abs((1+first.total)*c.cash-(invested*.999-5))<1e-8)
assert.equal(first.orders,5)
assert.ok(Math.abs(first.fees-(c.cash-invested))<1e-8)
assert.equal(Plan.test(flat,{...c,cash:9},{start:'d0',end:'d29'},1,1).blocked,2)
console.log('Plan · calendarios, rotaciones y comisiones verificados')
