const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const fixture=require('./latest.json'),p=fixture.plan
const stamp='2026-12-18',entry='2026-12-23',exit='2027-01-14'
const snap={stamp:stamp+'T22:17Z',Tendencia:['PG','REGN','MCD','DIS'],Adaptativo:['AMGN','REGN','PANW','PG','V']}
const stop=p.days.indexOf(stamp)
p.days=p.days.slice(0,stop+1);p.confirmed={[stamp]:snap};p.fills={}
fixture.date=stamp
const memory={},key='saints-plan-v1'
let now=Date.parse('2026-12-19T13:00Z')
function browser(hash){
 const nodes={},event={}
 const doc={querySelector(q){return nodes[q]??={innerHTML:'',focus(){},checkValidity(){return true},dataset:{},setAttribute(){}}},addEventListener(k,f){(event[k]??=[]).push(f)}}
 const location={hash}
 const context=vm.createContext({document:doc,window:{SAINTS_EDITION:fixture},location,Date:class extends Date{static now(){return now}},
  history:{pushState(a,b,x){location.hash=x}},localStorage:{getItem:k=>memory[k],setItem:(k,v)=>memory[k]=v},addEventListener(){},setInterval(){},scrollTo(){}})
 for(const name of ['sky','delay','regime','board','plan','reading','app'])vm.runInContext(fs.readFileSync('saints/'+name+'.js','utf8'),context)
 return {doc,event,location,html:()=>nodes['#main'].innerHTML,body:()=>nodes['#planbody'].innerHTML,plan:vm.runInContext('Plan',context)}
}
const ui=browser('#Plan')
const click=dataset=>ui.event.click[0]({target:{closest:()=>({dataset})}})
const change=(id,value)=>ui.event.change[0]({target:{id,value}})
assert.match(ui.html(),/Suscribir este plan/)
assert.match(ui.html(),/Rentabilidad por periodos/)
const curves=html=>(html.split('id="planplot"')[1].split('id="scrub"')[0].match(/<polyline /g)||[]).length
assert.equal(curves(ui.html()),6)
click({strategy:'Tendencia'})
change('entryLag','3')
click({limit:'2'})
assert.equal(curves(ui.body()),5)
assert.match(ui.body(),/PG · REGN/)
assert.match(ui.body(),/data-open-date="2026-12-23"/)
assert.equal(memory[key],undefined)
for(const [k,v] of Object.entries({cash:10000,flat:0,rate:0,minEUR:0}))ui.doc.querySelector('#budget-'+k).value=v
const submit=()=>ui.event.submit[0]({target:{id:'planform'},submitter:{hasAttribute:()=>true},preventDefault(){}})
ui.doc.querySelector('[data-open-date]').dataset.openDate='2026-12-21'
submit()
assert.equal(memory[key],undefined)
ui.doc.querySelector('[data-open-date]').dataset.openDate=entry
submit()
assert.equal(ui.location.hash,'#Portada')
assert.ok(ui.html().indexOf('Mi plan suscrito')<ui.html().indexOf('hero daily'))
assert.match(ui.html(),/Esperar · sin compra hoy/)
assert.match(ui.html(),/PG · REGN/)
const saved=memory[key]
const other=browser('#Plan')
other.event.click[0]({target:{closest:()=>({dataset:{limit:'3'}})}})
assert.equal(memory[key],saved)
assert.equal(other.plan.limit(),2)
const config=JSON.parse(saved)
const days=ui.plan.calendar(p,config,now).days
p.confirmed['2026-12-21']={...snap,stamp:'2026-12-21T22:17Z',Tendencia:['V','DIS','PG','REGN']}
p.days=days.slice(0,days.indexOf(entry))
now=Date.parse(entry+'T13:00Z')
const live=browser('#Portada')
assert.match(live.html(),/Comprar en la apertura de hoy/)
assert.match(live.plan.teaser(),/PG · REGN/)
now=Date.parse(entry+'T16:30Z')
assert.match(live.plan.teaser(),/Entrada simulada/)
p.days=days.slice(0,days.indexOf(exit)+1)
p.fills[entry]=Object.fromEntries(['PG','REGN'].map((s,i)=>[s,{open:100,exit,close:i?90:120,gross:i?-.1:.2,sealed:exit+'T22:17Z'}]))
now=Date.parse(exit+'T17:00Z')
assert.match(live.plan.teaser(),/Vender al cierre de hoy/)
now=Date.parse(exit+'T22:30Z')
const cal=live.plan.calendar(p,config,now),report=live.plan.recap(cal)
assert.equal(report.realized,500)
assert.equal(report.n,1)
assert.equal(cal.upcoming.capital,10500)
assert.match(live.plan.journal(),/500,00/)
assert.equal(memory[key],saved)
console.log('Comparador, suscripción, recarga en otro contexto, cambio de ranking, salida y acumulación verificados')
