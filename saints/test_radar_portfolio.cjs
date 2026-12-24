// Una lista diaria distinta nunca sustituye a la cartera del navegador.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const day='2026-12-22',first='2026-12-18',entry='2026-12-21'
function page(parts,lag,hash='#Portada',withOpen=false,missing=false){
 const d=JSON.parse(fs.readFileSync('saints/latest.json','utf8'))
 const snap=(date,syms)=>({Selector:syms,research:{stamp:date+'T22:17Z',row:[[],syms,[],false,0,true],sourceDay:'2026-12-07'}})
 const open={fx:1.04,quotes:{COST:{open:101},DUK:{open:99}}}
 d.date=day;d.stage='Crónica intradiaria'
 const stop=d.plan.days.indexOf(day)
 assert.ok(stop>1)
 d.plan.days=d.plan.days.slice(0,stop+1)
 d.plan.confirmed={[first]:snap(first,['COST','DUK']),[day]:snap(day,['COST','AMGN'])}
 d.plan.rotation=missing?{}:{[entry]:open}
 if(withOpen)d.plan.rotation['2026-12-23']=open
 const original=JSON.stringify(d.plan)
 const saved=JSON.stringify({route:'Selector',parts,lag,anchor:first,limit:0,flat:0,minEUR:23,rate:.2,cash:30000})
 const nodes={},writes=[]
 const ctx=vm.createContext({window:{SAINTS_EDITION:d},location:{hash},
  document:{querySelector:q=>nodes[q]??={innerHTML:'',setAttribute(){}},addEventListener(){}},
  Date:class extends Date{static now(){return Date.parse('2026-12-23T15:38Z')}},
  localStorage:{getItem:k=>k==='saints-plan-v1'?saved:null,setItem:(...a)=>writes.push(a)},addEventListener(){},setInterval(){}})
 for(const f of ['sky','delay','regime','methods','board','strategies','plan','reading','app'])
  vm.runInContext(fs.readFileSync('saints/'+f+'.js','utf8'),ctx)
 assert.deepEqual(writes,[])
 assert.equal(JSON.stringify(d.plan),original)
 const html=nodes['#main'].innerHTML
 assert.doesNotMatch(html,/Mi plan · COST|Mi Top ·|NaN|undefined/)
 const card=html.match(/<aside class="radarPortfolio"[^>]*>(.*?)<\/aside>/s)?.[1]
 assert.ok(card)
 assert.doesNotMatch(card,/AMGN/)
 assert.match(card,/Esta lista diaria no cambia tu cartera|Faltan datos/)
 return {html,card}
}
for(const hash of ['#Portada','#Radar']){
 const {html,card}=page(3,1,hash)
 assert.match(card,/COST · DUK/)
 assert.match(card,/Desde 21 dic/)
 assert.match(card,/Lista del 12 ene · Apertura del 13 ene/)
 assert.match(html,/Lista del modelo · Selector/)
 assert.match(html,/COST · AMGN/)
 if(hash==='#Portada'){
  const status=html.split('hero daily')[0]
  assert.match(status,/Posiciones simuladas.*COST.*DUK.*Próxima revisión/s)
  assert.doesNotMatch(status,/AMGN/)
 }
}
assert.match(page(1,1).card,/Lista del 12 ene · Apertura del 13 ene/)
const late=page(3,3)
assert.equal(late.card,page(1,1).card)
assert.match(late.html,/Simulación recalculada/)
assert.doesNotMatch(late.html,/Parte 2|Parte 1|Apertura del 29 dic|Apertura del 31 dic/)
const pending=page(3,1,'#Portada',false,true).card
assert.match(pending,/pendiente de precios.*COST · DUK/)
assert.doesNotMatch(pending,/radarLot/)
console.log('Radar y cartera · entrada única, sin rotación intermedia, conservación de copia y aperturas pendientes')
