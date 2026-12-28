// Desde la raíz, node saints/test_editor.cjs. Sin red, bróker ni navegador real.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const fixture=JSON.parse(fs.readFileSync('saints/latest.json'))
const events={},nodes={},memory={}
const key='saints-plan-v1'
const initial={anchor:'2026-12-18',route:'Tendencia',parts:3,cash:12000,flat:0,rate:0,minEUR:0,configured:true}
memory[key]=JSON.stringify(initial)
global.localStorage={getItem:k=>memory[k],setItem:(k,v)=>memory[k]=v}
global.document={querySelector(q){return nodes[q]??={innerHTML:'',focus(){},checkValidity(){return true},dataset:{},setAttribute(){}}},addEventListener(k,f){(events[k]??=[]).push(f)}}
global.addEventListener=global.setInterval=global.scrollTo=()=>{}
global.location={hash:'#Plan'}
global.window={SAINTS_EDITION:fixture}
const dates=fixture.plan.days
const current=dates.indexOf('2026-12-17')
if(current<0)throw Error('La edición debe incluir diciembre de 2026')
const history=structuredClone(fixture.plan)
const data=fixture.plan
data.days=dates.slice(0,current+2)
data.fills={}
data.confirmed={'2026-12-18':{stamp:'2026-12-18T22:17Z',Tendencia:['PG','REGN','MCD','DIS'],Adaptativo:['AMGN','PANW','REGN','V','PG']}}
fixture.date='2026-12-18'
Date.now=()=>Date.parse('2026-12-18T22:40Z')
for(const name of ['sky','delay','regime','board','plan','reading','app'])vm.runInThisContext(fs.readFileSync('saints/'+name+'.js','utf8'))
const click=dataset=>events.click[0]({target:{closest(){return {dataset}}}})
const change=(id,value)=>events.change[0]({target:{id,value,checkValidity:()=>true}})
const enter=(cash,entry)=>{
 for(const [k,v] of Object.entries({cash,rate:0,flat:0,minEUR:0}))document.querySelector('#budget-'+k).value=v
 events.input[0]({target:{id:'budget-cash'}})
 document.querySelector('[data-open-date]').dataset.openDate=entry
 events.submit[0]({target:{id:'planform'},submitter:{hasAttribute:k=>k==='data-open-date'},preventDefault(){}})
}
const read=()=>JSON.parse(memory[key])
const body=()=>nodes['#main'].innerHTML
assert.match(body(),/4 × 3000,00/)
assert.match(body(),/21 dic/)
assert.match(body(),/13 ene/)
assert.equal(Plan.savedTerms().parts,1)
assert.equal(Plan.savedTerms().originalPlan,JSON.stringify(initial))
assert.doesNotMatch(body(),/planParts|data-parts=|Repartos ·|29 dic · 15:30/)
assert.match(body(),/MCD/)
click({strategy:'Adaptativo'})
assert.match(body(),/5 × 2400,00/)
assert.equal(read().route,'Tendencia')
click({plan:'discard'})
assert.equal(Plan.strategy(),'Tendencia')
Date.now=()=>Date.parse('2026-12-21T18:00Z')
click({strategy:'Adaptativo'})
enter(12000,'2027-01-13')
assert.equal(Plan.strategy(),'Adaptativo')
const after=read()
assert.equal(after.anchor,initial.anchor)
assert.equal(after.versions.length,2)
assert.equal(after.versions[1].from,'2027-01-12')
data.days.push('2026-12-21')
data.confirmed['2026-12-21']={stamp:'2026-12-21T22:18Z',Tendencia:['A','B','C','D'],Adaptativo:['AA','BB','CC','DD','EE']}
Date.now=()=>Date.parse('2026-12-22T17:00Z')
let cal=Plan.calendar(data,after)
assert.equal(cal.active.length,1)
assert.equal(cal.active[0].route,'Tendencia')
assert.deepEqual(cal.active[0].syms,['PG','REGN','MCD','DIS'])
assert.equal(cal.active[0].ticket,3000)
assert.equal(cal.upcoming.route,'Adaptativo')
assert.equal(cal.upcoming.ticket,null)
assert.equal(cal.upcoming.entry,'2027-01-13')
click({parts:'3'})
assert.equal(Plan.budget().parts,1)
enter(15000,'2027-01-13')
assert.equal(read().cash,15000)
assert.equal(read().carry.length,1)
cal=Plan.calendar(data,read())
assert.equal(cal.active[0].exit,'2027-01-12')
assert.equal(cal.upcoming.entry,'2027-01-13')
assert.equal(cal.upcoming.ticket,3000)
const changed=memory[key]
fixture.plan=history

for(const route of ['Adaptativo','Tendencia']){
 click({strategy:route})
 for(const parts of ['1','3','15']){
  click({parts})
  for(const period of ['Desde 2024','2018–2023','Desde 2018','Desde 2025']){
   change('planrange',period)
   let last=''
   for(const i of [1,2,3,15]){
    click({offset:String(i)})
    const html=nodes['#planbody'].innerHTML
    assert.doesNotMatch(html,/data-parts|Repartos ·|planParts/)
    assert.equal(Plan.budget().parts,1)
    assert.match(html,/Capital final/)
    assert.doesNotMatch(html,/NaN|undefined|Infinity/)
    const chart=html.match(/<polyline [^>]+>/)[0]
    assert.notEqual(chart,last)
    last=chart
    assert.equal(memory[key],changed)
   }
  }
 }
}
change('planrange','Desde 2024')
change('historyDay','2024-01-06')
assert.match(nodes['#planbody'].innerHTML,/2024-01-08/)
click({offset:'3'})

assert.equal(memory[key],changed)
assert.ok(nodes['#planbody'].innerHTML.includes('D+3 · Compra'))
data.confirmed['2026-12-18'].marks={Tendencia:{asof:'2027-01-12',gross:.1}}
data.fills={'2026-12-21':Object.fromEntries(['PG','REGN','MCD','DIS'].map((s,i)=>[s,{open:100,exit:'2027-01-12',close:110,gross:[.20,.10,.10,0][i],sealed:'2027-01-12T22:00Z'}]))}
const renewed=Plan.calendar(data,after,Date.parse('2027-01-12T22:00Z')).upcoming
assert.equal(renewed.capital,13200)
assert.equal(renewed.ticket,2640)
console.log('Plan · cambio de modelo, preservación de cestas, capital, gastos, renovación, 96 gráficos y señal congelada verificados')
fixture.plan=data
Date.now=()=>Date.parse('2026-12-22T17:00Z')

click({plan:'discard'})
click({limit:'2'})
assert.match(nodes['#planbody'].innerHTML,/2 × 7500,00/)
assert.equal(memory[key],changed)
enter(15000,'2027-01-13')
assert.equal(Plan.limit(),2)
assert.equal(Plan.personalRows()[0].ticket,3000)
assert.equal(Plan.personalRows()[0].syms.length,4)
const ids=Plan.operations(Plan.personalRows()).map(x=>x.id)
global.confirm=()=>true
click({plan:'stop'})
assert.equal(read().anchor,'')
assert.equal(read().archive.length,1)
assert.ok(Plan.validBackup(read()))
assert.ok(!Plan.validBackup({...read(),archive:[{...read().archive[0],part:'<img>'}]}))
assert.deepEqual(Plan.operations(Plan.personalRows()).map(x=>x.id),ids)
assert.match(Plan.journal(),/Archivado en curso/)
Date.now=()=>Date.parse('2027-01-12T22:15Z')
assert.equal(Plan.operations(Plan.personalRows())[0].beneficio_usd,600)
assert.equal(Plan.operations(Plan.publicRows(3)).length,18)
console.log('Archivo al finalizar, copia, ID y cambio de tamaño verificados')
const dispatchSample={label:'Morning',stamp:'2026-12-28T07:17+00:00',session:'2026-12-24'}
const note={label:'Morning',day:'2026-12-28',updated:'2026-12-28T10:33Z',title:'Crónica',lead:'Resumen',
 paragraphs:['<script>','Riesgo'],watch:'Seguimiento',sources:[{name:'AP',url:'https://apnews.com/story'},{name:'Reuters',url:'https://www.reuters.com/story'}]}
const addStory=x=>acceptEditorial({version:1,items:[{...note,...x}]})
assert.equal(addStory({sources:[note.sources[0],{name:'x',url:'javascript:alert(1)'}]}),false)
assert.equal(addStory({updated:'2027-12-28T10:00Z',day:'2027-12-28'}),false)
assert.equal(addStory({updated:'2026-12-28T06:00Z'}),false)
assert.equal(addStory({}),true)
assert.equal(addStory({updated:'2026-12-28T08:00Z'}),false)
assert.deepEqual(storyFor(dispatchSample),note)
assert.ok(!dispatches(storyFor(dispatchSample)).includes('<script>'))
assert.equal(storyFor({...dispatchSample,label:'Intradiario',stamp:'2026-12-28T15:22Z'}),undefined)
assert.equal(storyFor({...dispatchSample,stamp:'2026-12-29T07:17Z'}),undefined)
assert.ok(addStory({label:'Al cierre',updated:'2026-12-28T23:10Z'}))
assert.ok(storyFor({label:'Al cierre',stamp:'2026-12-28T22:17Z'}))
assert.equal(slotKey('Morning','2026-07-14T06:17Z'),'2026-07-14|Morning')
assert.equal(slotKey('Al cierre','2026-07-14T22:02Z'),'2026-07-14|Al cierre')
assert.equal(slotKey('Cierre recuperado','2026-12-28T22:17Z'),'')
console.log('Crónica por franja, archivo, fuentes y horario de Madrid verificados')
