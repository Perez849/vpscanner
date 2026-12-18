const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
global.setInterval=()=>{}
global.document={addEventListener(){}}
vm.runInThisContext(fs.readFileSync('saints/plan.js','utf8'))
const c={cash:10000,flat:1,rate:0.1,route:'Adaptativo',parts:1,anchor:''}
const fixture=JSON.parse(fs.readFileSync('saints/latest.json'))
let p=fixture.plan
for(let r of Object.values(fixture.reports)){
 for(let route of ['Adaptativo','Tendencia']){
  let conf={...c,route,flat:0,rate:0}
  const i=p.days.indexOf(r.start),j=p.days.indexOf(r.end)
  for(const n of [1,3,15]){
   const a=Plan.scenarios(p,conf,r,n)
   assert.equal(a.tests.length,15/n)
   const rolls=Array(n).fill(1)
   for(let z=i;z<j;z+=15/n){
    rolls[((z-i)%15)/(15/n)]*=1+p.paths[route][z][Math.min(14,j-z-1)]/1e7
   }
   assert.ok(Math.abs(rolls.reduce((x,y)=>x+y)/n-1-a.tests[0].total)<1e-10)
   const q=Plan.test(p,{...conf,flat:1,rate:.1},r,n,0)
   if(q)assert.ok(a.tests[0].total>q.total)
  }
 }
}
const days=Array.from({length:31},(_,i)=>'d'+i)
const flat={days,spy:days.map(()=>100),paths:{Adaptativo:days.map(()=>days.map(()=>0))}}
for(let n of [1,3,15]){
 const sim=Plan.test(flat,{...c,rate:0},{start:'d0',end:'d30'},n,0)
 assert.equal(sim.orders,20*n)
 assert.ok(Math.abs(sim.total*10000+sim.orders)<1e-8)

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
assert.deepEqual(cal('2026-12-18T19:00Z','',3).items.slice(0,3).map(t=>t.entry),['2026-12-21','2026-12-29','2027-01-06'])
delete p.confirmed[anchor]
assert.equal(cal('2026-12-21T14:31Z',anchor).items[0].state,'Omitido')
const first=Plan.test(flat,c,{start:'d0',end:'d15'},1,0)
const invested=(c.cash-5)/1.001
assert.ok(Math.abs((1+first.total)*c.cash-(invested*.999-5))<1e-8)
assert.ok(Math.abs(first.fees+c.cash*first.total)<1e-8)
assert.equal(Plan.test(flat,{...c,cash:9},{start:'d0',end:'d30'},1,0),null)
console.log('Plan · calendarios, rotaciones y comisiones verificados')
