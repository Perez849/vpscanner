const fs=require('fs'),vm=require('vm')
const objects={}
global.document={querySelector:q=>objects[q]??=( {innerHTML:'',focus(){},showModal(){},close(){},setAttribute(){}} ),addEventListener(){}}
global.addEventListener=()=>{}
global.location={hash:''}
global.window={SAINTS_EDITION:JSON.parse(fs.readFileSync('saints/latest.json'))}
global.setInterval=()=>{};Date.now=()=>Date.parse(window.SAINTS_EDITION.stamp)
for (const name of ['sky','delay','regime','board','strategies','plan','reading','app']) vm.runInThisContext(fs.readFileSync('saints/'+name+'.js','utf8'))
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
 const day=d.plan.days.at(-1), record={stamp:day+'T22:00Z',Selector:['COST','DUK'],Consenso:['COST','CRWD'],'Tendencia 10':['PG','COST'],'Selector defensivo':[],'Consenso defensivo':[],Adaptativo:['AMGN','REGN','PANW','PG','V'],Tendencia:['PG','REGN','MCD','DIS'],research:{stamp:day+'T22:00Z',row:[[],[],[],false,0,true]}}
 d.plan.confirmed[day]=record;d.date=day;d.stage='Cierre'
 const verify=(q,name)=>{if(!q)throw Error(name)}
 section='Portada'
 view='';front()
 verify(view==='Selector','Modelo sin suscripción')
 const saved={...Plan}
 Plan.subscribed=()=>true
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
 Object.assign(Plan,saved)
 view='Selector'
 d.date=new Date(Date.parse(day)+86400000).toISOString().slice(0,10)
 d.stage='Intradiaria'
 verify(board().includes('Lista del último cierre')&&board().includes('data-focus="DUK"'),'Intradiaria')
 delete record.Selector
 verify(!board().includes('data-focus=')&&board().includes('Esperando confirmación'),'Pendiente sin sustitución')
 console.log('Radar · siete modelos, fichas, orden, liquidez, intradía y falta de señal verificados')
}
`)
