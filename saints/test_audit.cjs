const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
global.setInterval=()=>{}
global.document={addEventListener(){}}
for(const file of ['delay','plan'])vm.runInThisContext(fs.readFileSync('saints/'+file+'.js','utf8'))
const edition=require('./latest.json'),p=edition.plan
const range={start:p.days[0],end:p.days.at(-1)}
let tests=0,blocked=0
for(const [route,n] of [['Tendencia',4],['Adaptativo',5]]){
 const c={route,cash:10000,parts:1,flat:1,rate:.1}
 for(let lag=1;lag<=15;lag++){
  let signals
  for(let limit=1;limit<=n;limit++)for(const parts of [1,3,15]){
   const book=[],curve=[100],x=Delay.portfolio(p,{...c,limit},range,parts,lag,curve,book)
   if(!x){ assert.ok(Delay.portfolio(p,{...c,limit,flat:0},range,parts,lag));blocked++;continue}
   const balances=Array(parts).fill(c.cash/parts)
   let costs=0
   for(const t of book){
    const fixed=p.members[route][t.signal].slice(0,limit)
    assert.deepEqual(t.syms,fixed)
    const budget=balances[t.part-1]
    let value=0
    for(const s of fixed){
     const stake=(budget/limit-1)/1.001
     const proceeds=stake*p.entryPrices[t.end][s][1]/p.entryPrices[t.start][s][0]
     value+=proceeds*.999-1
     costs+=2+(stake+proceeds)*.001
    }
    balances[t.part-1]=value
    assert.ok(Math.abs(value-t.value)<1e-6*Math.max(value,1))
   }
   assert.equal(book.length*2*limit,x.orders)
   assert.ok(Math.abs(costs-x.fees)<1e-6)
   if(parts===1){
    const days=book.map(t=>t.signal)
    if(signals)assert.deepEqual(days,signals)
    signals=days
   }
   tests++
  }
 }
}
const signal='2026-12-18',entry='2026-12-23',exit='2027-01-14'
const snap={stamp:'2026-12-18T22:00Z',Tendencia:['PG','REGN','MCD','DIS'],Adaptativo:['PG','REGN','MCD','DIS','V']}
const c={cash:10000,parts:1,flat:2,rate:.1,route:'Tendencia',limit:2,anchor:signal,lag:3}
const data={days:['2026-12-17',signal],confirmed:{[signal]:snap},fills:{}}
const future=Plan.calendar(data,c,Date.parse('2026-12-19T13:00Z')).days
data.days=future.slice(0,future.indexOf('2027-01-15')+1)
data.confirmed['2026-12-21']={...snap,stamp:'2026-12-21T22:00Z'}
data.confirmed['2027-01-12']={...snap,stamp:'2027-01-12T22:00Z'}
data.fills[entry]={PG:{exit,open:100,close:120,gross:.2,sealed:exit+'T22:00Z'}}
const now=Date.parse('2027-01-15T16:00Z')
Date.now=()=>now
global.d={plan:data}
const cal=()=>Plan.calendar(data,c,now)
assert.equal(cal().items[0].settled,null)
assert.equal(cal().items[1].state,'Saldo pendiente')
assert.equal(cal().active.length,0)
data.fills[entry].REGN={exit,open:100,close:90,gross:-.1,sealed:'2027-01-15T15:00Z'}
assert.equal(cal().items[1].state,'Omitido')
data.fills[entry].REGN.sealed=exit+'T22:00Z'
const result=cal(),first=result.items[0]
assert.equal(result.active.length,1)
assert.deepEqual(first.syms,['PG','REGN'])
assert.equal(first.exit,exit)
const pnl=Plan.operations([first]).reduce((total,x)=>total+x.beneficio_usd,0)
assert.ok(Math.abs(result.active[0].capital-c.cash-pnl)<1e-8)
assert.equal(result.active[0].capital,first.settled)
const ids=Array.from({length:15},(_,j)=>Plan.operations(Plan.publicRows(j+1))).flat().map(x=>x.id)
assert.equal(new Set(ids).size,405)
assert.equal(Plan.operations(Plan.publicRows(3)).filter(r=>r.senal===signal&&r.valor==='PG').length,2)
assert.equal(Plan.operations(Plan.publicRows(3)).filter(r=>r.senal===signal&&r.valor==='PG')[0].bruto_pct,20)
assert.equal(tests+blocked,405)
console.log(blocked,'planes con comisiones inviables,',tests,'escenarios de cartera contrastados por posición, 405 IDs distintos, ausencia y retraso del cierre verificados')
