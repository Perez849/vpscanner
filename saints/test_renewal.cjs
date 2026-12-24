// Conciliación de las siete suscripciones con sus curvas, sin depender de cotizaciones externas.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
global.document={addEventListener(){}}
for(const f of ['delay','strategies','plan'])vm.runInThisContext(fs.readFileSync('saints/'+f+'.js','utf8'))
const almost=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,[a,b].join(' != '))
const seed={days:['2026-12-17','2026-12-18'],confirmed:{}}
const common={cash:30000,rate:.2,minEUR:23,flat:0,lag:1,parts:1,anchor:seed.days[1]}
const calendar=Plan.calendar(seed,{...common,route:'Tendencia'},Date.parse('2026-12-18T19:00Z'))
const dates=calendar.days.slice(1)
let cases=0
for(const route of [...Strategies.routes,'Tendencia','Adaptativo']){
 const adv=Strategies.routes.includes(route),def=route.endsWith('defensivo')
 const k=adv?2:route==='Tendencia'?4:5
 for(const lag of adv?[1]:[1,3,15])for(const legacyParts of [1,3,15]){
  const parts=1,cfg={...common,route,lag,parts:legacyParts}
  const a=200,b=a+lag+45
  const p={days:Array(a).fill('').concat(dates.slice(0,b-a+1)),entryPrices:[],rotation:{},confirmed:{},members:{[route]:[]},plus:[],eurUsd:[],spy:[]}
  const names=['A','B','C','D','E','F']
  for(let i=0;i<=b-a;i++){
   const tickers=names.slice(0,k),j=a+i,day=dates[i],stamp=day+'T22:17Z'
   if(i>=15)tickers.reverse()
   if(i>=30)tickers[0]='F'
   const risk=!(def&&i>=30&&i<45)
   p.plus[j]=[tickers,tickers,tickers,risk,0,false]
   p.confirmed[day]={stamp,research:{stamp},[route]:risk?tickers:[]}
   p.members[route][j]=tickers
   p.eurUsd[j]=1.05+i*.001;p.spy[j]=100
   const quotes={},prices={}
   for(const [h,s] of names.entries()){
    const open=100+(h+1)*i,close=open+1
    quotes[s]={open,seen:day+'T16:00Z'}
    prices[s]=[open*1e6,close*1e6]
    if(i>15)Object.assign(quotes[s],{start:dates[i-15],ratio:open/(open-(h+1)*15)})
   }
   p.rotation[day]={fx:p.eurUsd[j],quotes};p.entryPrices[j]=prices
  }
  Date.now=()=>Date.parse(p.days[b]+'T22:30Z');global.d={plan:p}
  const sim=adv?Strategies.simulate(p,cfg,a,b,route):Delay.portfolio(p,cfg,{start:p.days[a],end:p.days[b]},parts,lag)
  const cal=Plan.calendar(p,cfg),report=Plan.recap(cal)
  const rows=cal.items.filter(r=>r.move),log=Plan.operations(rows)
  assert.ok(!cal.waiting)
  assert.equal(cal.parts,1);assert.equal(sim.parts,1)
  assert.ok(rows.every((r,i)=>r.part===1&&r.signal===p.days[a+i*15]))
  assert.equal(rows[parts].move.orders,0)
  assert.equal(rows[parts].move.keep.length,k)
  assert.equal(rows[2*parts].move.orders,2)
  if(def){assert.equal(rows[2].held.length,0);assert.equal(rows[3].move.bought.length,2)}
  assert.ok(log.every(x=>x.modelo===route&&x.demora===lag&&x.parte>=1&&x.parte<=parts))
  assert.equal(log.length,new Set(log.map(x=>x.id)).size)
  assert.equal(sim.orders,log.filter(x=>['Comprar','Vender'].includes(x.accion)).length)
  assert.equal(sim.avoided,2*log.filter(x=>x.accion==='Mantener').length)
  almost(sim.fees,log.reduce((sum,o)=>sum+o.gasto_compra+o.gasto_venta,0))
  almost(sim.net,cfg.cash+report.realized+report.open)
  assert.ok(Plan.validBackup({...cfg,archive:rows}))
  const next=dates[lag+15]
  delete p.confirmed[dates[15]]
  const omitted=Plan.calendar(p,cfg,Plan.at(next,true)+60000)
  assert.equal(omitted.items[parts].state,'Omitido')
  assert.equal(omitted.held.filter(t=>t.part===1).length,k)
  cases++
 }
}
console.log(cases,'calendarios conciliados con el historial, CSV, órdenes y comisiones de los siete modelos')
