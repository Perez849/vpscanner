const fs=require('fs'),vm=require('vm')
const objects={}
global.document={querySelector:q=>objects[q]??=( {innerHTML:'',focus(){},showModal(){},close(){},setAttribute(){}} ),addEventListener(){}}
global.addEventListener=()=>{}
global.location={hash:''}
global.window={SAINTS_EDITION:JSON.parse(fs.readFileSync('saints/latest.json'))}
global.setInterval=()=>{};Date.now=()=>Date.parse(window.SAINTS_EDITION.stamp)
for (const name of ['sky','delay','regime','methods','board','strategies','plan','reading','app']) vm.runInThisContext(fs.readFileSync('saints/'+name+'.js','utf8'))
vm.runInThisContext(`
for(let t of tabs){
 section=t;render();console.log(t,main.innerHTML.length)
 if(/NaN|undefined|Infinity/.test(main.innerHTML))throw Error(t)
}
for (const s of [...d.rows,...d.tape]){detail(s.s);if(/NaN|undefined|Infinity/.test(body.innerHTML))throw Error(s.s)}
console.log("checked",d.rows.length,d.tape.length)
`)
vm.runInThisContext(`
for(let t of ['Desde 2024','2018–2023','Desde 2018']){
 spanView=t
 for(const name of ['Universo',...Object.keys(d.weights)]){
   compare=name
   for(let i=0;i<1;i++){
    pathNumber=i
    const html=model()
    if(/NaN|undefined|Infinity/.test(html))throw Error(t+' '+name+' '+i)
   }
 }
}
for (const k of Object.keys(viewField)){
 view=k
 for (const candidate of d.picks){
  focusedSymbol=candidate
  if(/NaN|undefined|Infinity/.test(board()))throw Error('board '+k)
 }
}
console.log('Todos los calendarios, comparadores y pestañas superados')
`)
vm.runInThisContext(`
{
 const ok=(q,name)=>{if(!q)throw Error('Guía · '+name)}
 for(const k of radarModels()){
  const page=Methods.guide(k),x=radarSignal(k)
  ok(page.includes('Guía de los siete métodos')&&page.includes('Qué puede salir mal')&&!/NaN|undefined|Infinity/.test(page),k)
  for(const s of x.names){
   if(!pick(s))continue
   view=k;section='Portada';focusedSymbol=s
   ok(board().includes('¿Por qué '+s),k+' · portada')
   detail(s)
   ok(body.innerHTML.includes('¿Por qué '+s),k+' · ficha')
  }
 }
 const day='2026-12-18',record=d.plan.confirmed[day]
 if(record?.research?.sourceDay==='2026-12-07'&&record.Selector?.join()==='COST,DUK'&&record.Consenso?.join()==='COST,CRWD'){
  const x=radarSignal('Selector',day),a=Methods.explain(x,'DUK')
  ok(a.includes('DUK y no V')&&a.includes('n.º 3 de Tendencia')&&a.includes('8 dic'),'origen y comparación')
  const b=Methods.explain(radarSignal('Consenso',day),'CRWD')
  ok(b.includes('orden alfabético')&&b.includes('comparte grupo con COST'),'empate y grupo')
  ok(Methods.explain(radarSignal('Tendencia 10',day),'PG').includes('y no DUK'),'lista de origen')
  ok(Methods.trace({...x,names:['V','DUK']})===null,'respetar el registro')
  ok(Methods.trace({...x,rec:null})===null,'no inventar una decisión')
  const gate=radarSignal('Selector defensivo',day)
  ok(gate.cash&&Methods.gate(gate).includes('efectivo'),'filtro defensivo')
 }
 const basic=radarSignal('Adaptativo')
 if(basic.names.length>=2&&Methods.trace(basic)){
  ok(Methods.explain(basic,basic.names[0],1).includes('y no '+basic.names[1]),'el Top acorta la lista')
  ok(Methods.explain(basic,basic.names[1],1).includes('Queda fuera'),'posición fuera del Top')
 }
 console.log('Guía, fichas, listas de origen, empates, filtro defensivo y Top verificados')
}
`)
vm.runInThisContext(`
{
 const day=d.plan.days.at(-1), record={stamp:day+'T22:00Z',Selector:['COST','DUK'],Consenso:['COST','CRWD'],'Tendencia 10':['PG','COST'],'Selector defensivo':[],'Consenso defensivo':[],Adaptativo:['AMGN','REGN','PANW','PG','V'],Tendencia:['PG','REGN','MCD','DIS'],research:{stamp:day+'T22:00Z',row:[[],[],[],false,0,true]}}
 d.plan.confirmed[day]=record;d.date=day;d.stage='Cierre'
 const verify=(q,name)=>{if(!q)throw Error(name)}
 section='Portada'
 view='';front()
 verify(view==='Selector','Modelo sin suscripción')
 const saved={...Plan}
 Plan.subscribed=()=>true
 // La suscripción simulada debe cambiar también el Top al cambiar de modelo.
 const fullLimit=k=>k==='Adaptativo'?5:k==='Tendencia'?4:2
 Plan.limit=()=>fullLimit(Plan.strategy())
 for(const k of radarModels()){
  Plan.strategy=()=>k
  view='';front()
  verify(view===k,'Suscripción '+k)
  const html=board()
  const symbols=Array.from(html.matchAll(/data-focus="([^"]+)"/g),x=>x[1])
  verify(symbols.join()===record[k].join(),k+' · orden')
  verify(html.includes('data-view="'+k+'" aria-pressed="true"'),k+' · pestaña')
  if(!symbols.length)verify(html.includes('Mantener en efectivo')&&!html.includes('Sin resultados'),k+' · efectivo')
  else{
   detail(symbols[0])
   verify(body.innerHTML.includes('Cierre · '+k),k+' · ficha')
  }
 }
 // Comprobar que la portada limita la lista sin reordenarla ni truncar el registro.
 for(const k of ['Adaptativo','Tendencia']){
  Plan.strategy=()=>k
  view=k
  const original=record[k].slice()
  for(let n=1;n<=fullLimit(k);n++){
   Plan.limit=()=>n
   const shown=Array.from(board().matchAll(/data-focus="([^"]+)"/g),x=>x[1])
   verify(shown.join()===original.slice(0,n).join(),k+' · orden Top '+n)
   verify(record[k].join()===original.join(),k+' · registro intacto')
  }
 }
 Plan.limit=()=>fullLimit(Plan.strategy())
 // Aislar el modelo en cada pantalla, incluso al cambiar de pestaña sin recargar.
 for(const key of radarModels()){
  Plan.strategy=()=>key
  section='Portada';view=key
  const screen=front()
  verify(screen.includes('Riesgo e historial · '+key)&&!screen.includes('selección adaptativa'),key+' · riesgo')
  const risk=screen.split('id="selectionRisk"')[1]
  verify(record[key].length?risk.includes(record[key].join(' · ')):risk.includes('efectivo')&&!risk.includes('Vol. anualizada'),key+' · cesta')
  section='Mercados';marketPage='Mercados'
  verify(markets().includes('data-tab="Modelo">'+key+' '),key+' · Morning')
  section='Radar';radarKey=key;filter='Selección'
  const html=results()
  verify(!/NaN|undefined|Infinity/.test(html),key+' · radar')
  verify(Array.from(html.matchAll(/data-s="([^"]+)"/g),x=>x[1]).join()===record[key].join(),key+' · lista')
  if(record[key].length){
   verify(ordered()[0].s===record[key][0],key+' · búsqueda')
   detail(ordered()[0].s)
   verify(body.innerHTML.includes('Puesto · '+key),key+' · puesto')
   verify(body.innerHTML.includes('Factores de Adaptativo')===(key==='Adaptativo'),key+' · ficha aislada')
  }
  section='Seguimiento';Plan.openJournal(key)
  const log=tracking()
  verify(log.includes('Señales confirmadas · '+key+'<')&&!log.includes('Archivo auxiliar'),key+' · historial')
  section='Modelo';studyKey=key;spanView='Desde 2024'
  const test=model()
  verify(test.includes(key+' frente a SPY')&&!/NaN|undefined|Infinity/.test(test),key+' · prueba histórica')
  verify(!/Entradas escalonadas|en (3|15) partes|Repartos ·/i.test(test),'Comparación en una sola entrada')
  const race=test.split('id="modelComparison"')[1].split('</details>')[0]
  verify((race.match(/<polyline/g)||[]).length===8&&race.includes('Órdenes')&&race.includes('Top 5 · D+1')&&race.includes('Top 4 · D+1'),key+' · siete curvas y SPY')
  verify(test.includes('Ciclos de Adaptativo · D+1')===(key==='Adaptativo'),key+' · referencia')
 }
 section='Portada';view='Tendencia';Plan.strategy=()=>view;Plan.limit=()=>1
 const solo=board().split('id="selectionRisk"')[1].split('</section>')[0]
 verify(solo.includes('<h3>PG</h3>')&&!solo.includes('REGN')&&!solo.includes('Mayor correlación'), 'Top 1')
 verify(!basketRisk([pick('PG'),null]),'Sin cotizaciones no hay riesgo parcial')
 const series=Array.from({length:61},(_,i)=>100+i%2)
 const same=basketRisk([{s:'a',line:series},{s:'b',line:series}])
 verify(Math.abs(same.pair.corr-1)<1e-8&&same.vol>0,'Correlación')
 for(const v of ['ETF','Giros']){view=v;verify(!board().includes('selectionRisk'),v+' exploración')}
 view='Selector';Plan.limit=()=>2
 const before=d.plan.days.at(-2),prev=d.plan.confirmed[before]
 d.plan.confirmed[before]={Selector:['COST','CRWD'],research:record.research}
 verify(board().includes('Altas · DUK. Bajas · CRWD'),'Cambios del mismo modelo')
 if(prev)d.plan.confirmed[before]=prev
 else delete d.plan.confirmed[before]
 Plan.openJournal();studyKey='';radarKey='';filter='Todo'
 console.log('Siete modelos · riesgo, Morning, Radar, búsqueda, fichas, historial y resultados verificados')
 Object.assign(Plan,saved)
 view='Selector'
 d.date=new Date(Date.parse(day)+86400000).toISOString().slice(0,10)
 d.stage='Intradiaria'
 verify(board().includes('Lista del último cierre')&&board().includes('data-focus="DUK"'),'Intradiaria')
 delete record.Selector
 verify(!board().includes('data-focus=')&&!board().includes('Vol. anualizada')&&board().includes('Esperando confirmación'),'Pendiente sin sustitución')
 console.log('Radar · siete modelos, fichas, orden, liquidez, intradía y falta de señal verificados')
}
`)
