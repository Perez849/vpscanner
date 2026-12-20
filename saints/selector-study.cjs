// node saints/selector-study.cjs [archivo de edición] [primera fecha] [capital USD]
// No modifica la edición, las listas, las órdenes ni las suscripciones.
const fs=require('node:fs'),path=require('node:path')
const edition=JSON.parse(fs.readFileSync(process.argv[2]||path.join(__dirname,'latest.json'),'utf8'))
const p=edition.plan||edition,capital=Number(process.argv[4]||30000)
const first=p.days.findIndex(t=>t>=(process.argv[3]||'2020-01-02')),end=p.days.length-1
if(first<199||end-first<80||!Number.isFinite(capital)||capital<=0)throw Error('Revisa periodo y capital')
const med=a=>{a=[...a].sort((a,b)=>a-b);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
const rnd=x=>Math.round(x*100)/100
const basket=i=>p.plus[i]?.[p.plus[i][5]?1:0]
const price=(i,s,k)=>p.entryPrices[i]?.[s]?.[k]
const fee=(i,v)=>Math.max(.002*v,23*p.eurUsd[i])
const size=(i,v)=>Math.min(v/1.002,v-23*p.eurUsd[i])
// Las decisiones se fijan en el cierre anterior. Las ventas en apertura exponen
// al salto nocturno y suponen poder reasignar el efectivo en la misma subasta.
// Si se conserva un nombre, sus unidades no cambian. Solo se reparte el efectivo libre.
function run(start,h,mode,stop=end,logs=null){
 let before=capital
 let cash=capital,book=new Map(),peak=cash,dd=0,net=cash,count=0,paid=0
 function sell(i,s,k){
  const v=book.get(s)*price(i,s,k),f=fee(i,v)
  cash+=v-f;paid+=f;count++;book.delete(s)
 }
 for(let i=start+1;i<=stop;i++){
  if(!(p.eurUsd?.[i]>0))return null
  if((i-start-1)%h===0){
   const picks=basket(i-1)
   if(!picks||new Set(picks).size!==2)return null
   for(const s of book.keys())if(mode!=='conservar'||!picks.includes(s))sell(i,s,0)
   const fresh=picks.filter(s=>!book.has(s))
   if(fresh.length){
    const ticket=size(i,cash/fresh.length)
    if(!(ticket>fee(i,ticket)))return null
    for(const s of fresh){book.set(s,ticket/price(i,s,0));count++;paid+=fee(i,ticket)}
    cash=0
   }
  }
  // Liquidación común al último cierre también para ciclos incompletos.
  if((mode==='cierre'&&(i-start)%h===0)||i===stop)for(const s of book.keys())sell(i,s,1)
  net=cash
  for(const [s,units] of book){
   const v=units*price(i,s,1)
   net+=v-fee(i,v)
  }
  if(!(net>0&&Number.isFinite(net)))return null
  if(logs){logs.push(Math.log(net/before));before=net}
  peak=Math.max(peak,net);dd=Math.min(dd,net/peak-1)
 }
 return {anual:100*((net/capital)**(252/(stop-start))-1),caida:100*dd,ordenes:count,gastos:paid}
}
const rules=[...[15,20,25,30,40].map(n=>[n,'cierre']),[15,'apertura'],[15,'conservar']]
console.log('Selector Top 2, D+1, 0,20 % con mínimo de 23 € por orden.',capital,'USD',p.days[first],p.days[end])
console.log('Medianas de todos los inicios. Los calendarios y las ventanas de 252 sesiones se solapan.')
console.table(rules.map(([h,mode])=>{
 const rows=Array.from({length:h},(_,j)=>run(first+j,h,mode))
 const out={sesiones:h,venta:mode,validos:rows.filter(Boolean).length}
 if(rows.some(x=>!x))return out
 for(const k of Object.keys(rows[0]))out[k]=rnd(med(rows.map(x=>x[k])))
 let wins=0,n=0
 for(let a=first;a+252<=end;a++){
  const base=run(a,15,'cierre',a+252),test=run(a,h,mode,a+252)
  if(base&&test){n++;if(test.anual>base.anual)wins++}
 }
 return {...out,ventanas:n,supera15:h===15&&mode==='cierre'?'—':wins}
}))
// Bootstrap circular pareado. Se remuestrean los mismos días en todas las reglas.
// Se recortan las 40 primeras sesiones para que cada calendario tenga ya posiciones.
// Bandas exploratorias sin corrección por búsqueda múltiple. Sin reentrenar la señal.
function bootstrap(block=63,reps=5000){
 const n=end-first-40
 if(n<block*3)return
 const curves=rules.map(([h,m])=>Array.from({length:h},(_,j)=>{
  const logs=[]
  if(!run(first+j,h,m,end,logs))return null
  const aligned=logs.slice(40-j),cs=[0]
  for(const x of aligned.concat(aligned.slice(0,block)))cs.push(cs.at(-1)+x)
  return cs
 }))
 if(curves.flat().some(x=>!x))return
 const range=rules.map(()=>[])
 let seed=16
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 for(let r=0;r<reps;r++){
  const starts=Array.from({length:Math.ceil(n/block)},()=>Math.floor(random()*n))
  const result=curves.map(group=>med(group.map(cs=>{
   let total=0
   for(const i of starts)total+=cs[i+block]-cs[i]
   return Math.exp(total*252/(starts.length*block))
  })))
  result.forEach((v,j)=>range[j].push(100*(v-result[0])))
 }
 console.log('Diferencia de rentabilidad anual mediana frente al cierre 15, en puntos porcentuales.',reps,'réplicas, bloques de',block)
 console.table(range.map((arr,j)=>{
  arr.sort((a,b)=>a-b)
  return {sesiones:rules[j][0],venta:rules[j][1],p025:rnd(arr[Math.floor(.025*reps)]),p50:rnd(med(arr)),p975:rnd(arr[Math.floor(.975*reps)])}
 }))
}
bootstrap()
