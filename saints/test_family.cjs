// Probar con el mismo catálogo, costes y precios que la página, también antes del primer cierre.
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm')
const read=name=>fs.readFileSync(__dirname+'/'+name,'utf8')
const ctx=vm.createContext({})
for(const f of ['delay','family','strategies','robust'])vm.runInContext(read(f+'.js'),ctx)
const {Family,Strategies,Robust}=vm.runInContext('({Family,Strategies,Robust})',ctx)
const p=JSON.parse(read('latest.json')).plan
const h=JSON.parse(read('family-history.json'))
const confirmed=JSON.stringify(p.confirmed)
Family.history(p,h)
assert.equal(JSON.stringify(p.confirmed),confirmed)
const a=p.days.findIndex(s=>s>='2020'),b=h.days.length-1
assert.deepEqual([...Family.active],['Selector','Pulso','Baluarte','Centinela'])
for(const [i,route] of Family.active.entries()){
 const c={route,cash:30000,rate:.2,minEUR:23,flat:0,lag:1,parts:1}
 const z=Robust.analysis(p,c,a,b)
 assert.equal(z.shifts.length,15)
 assert.equal(z.nav.length,b-a+1)
 assert.equal(z.stress(0).net,z.original.net)
 for(const n of [1,3,5,10])assert.ok(Number.isFinite(z.stress(n).net))
 for(const [j,t] of z.base.book.entries()){
  assert.equal(t.signal,a+15*j)
  assert.equal(t.start,t.signal+1)
  const r=h.rows[t.signal],expected=i&&r[i]?r[0]:Strategies.picks(p,t.signal,'Selector')
  assert.deepEqual([...Strategies.picks(p,t.signal,route)],expected)
 }
 console.log(route, z.shifts.length, 'inicios,',z.base.book.length,'revisiones')
}
const t=p.days[b],q={...p,family:h.rows,confirmed:{[t]:{Pulso:['X','Y']}}}
assert.deepEqual(Strategies.picks(q,b,'Pulso'),['X','Y'])
assert.equal(Strategies.picks(q,b,'Centinela'),null)
