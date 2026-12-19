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
