// Una lista diaria distinta nunca sustituye a la cartera del navegador.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const day='2026-12-22',first='2026-12-18',entry='2026-12-21'
function page(parts,lag,hash='#Portada',withOpen=false){
 const d=JSON.parse(fs.readFileSync('saints/latest.json','utf8'))
 const snap=(date,syms)=>({Selector:syms,research:{stamp:date+'T22:17Z',row:[[],syms,[],false,0,true],sourceDay:'2026-12-07'}})
 const open={fx:1.04,quotes:{COST:{open:101},DUK:{open:99}}}
 d.date=day;d.stage='Crónica intradiaria'
 const stop=d.plan.days.indexOf(day)
 assert.ok(stop>1)
 d.plan.days=d.plan.days.slice(0,stop+1)
 d.plan.confirmed={[first]:snap(first,['COST','DUK']),[day]:snap(day,['COST','AMGN'])}
 d.plan.rotation={[entry]:open}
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
 assert.match(card,/Parte 1 · Desde 21 dic/)
 assert.match(card,/Parte 2 de 3 · Lista del 28 dic · Apertura del 29 dic/)
 assert.match(html,/Lista del modelo · Selector/)
 assert.match(html,/COST · AMGN/)
 if(hash==='#Portada'){
  const status=html.split('hero daily')[0]
  assert.match(status,/Posiciones simuladas.*COST.*DUK.*Próximo turno · Parte 2/s)
  assert.doesNotMatch(status,/AMGN/)
 }
}
assert.match(page(1,1).card,/Lista del 12 ene · Apertura del 13 ene/)
const late=page(3,3).card
assert.match(late,/pendiente de precios.*COST · DUK/)
assert.doesNotMatch(late,/radarLot/)
assert.match(late,/Apertura del 31 dic/)
assert.match(page(3,3,'#Portada',true).card,/Parte 1 · Desde 23 dic/)
console.log('Radar y cartera separados · D+1, D+3, una y tres partes, apertura pendiente y almacenamiento intacto')
