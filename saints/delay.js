// Cada fila se indexa por su cierre de señal. La demora solo desplaza los precios de ejecución.
const Delay=(()=>{
 const H=15,last=H+14
 const average=xs=>xs.reduce((a,x)=>a+x,0)/xs.length
 const cache=new WeakMap()
 function row(p,route,i,k=0){
  let byRoute=cache.get(p)
  if(!byRoute){byRoute={};cache.set(p,byRoute)}
  const data=byRoute[route+k]??=[]
  if(data[i]!==undefined)return data[i]
  const all=p.members?.[route]?.[i]
  if(k&&k!==all?.length){
   // La lista completa debe ser observable en todas las variantes.
   const full=row(p,route,i)
   if(!full||k<1||k>all.length||!Number.isInteger(k))return data[i]=null
   const arms=full.arms.map(({open,ratios})=>{
    const part=ratios.slice(0,k),entry=open.slice(0,k)
    return {open:entry,ratios:part,gross:average(part),move:average(entry.map((x,j)=>x/full.arms[1].open[j]))-1}
   })
   return data[i]={syms:all.slice(0,k),prices:full.prices,arms}
  }
  const syms=all
  if(!syms?.length||!p.entryPrices||i+last>=p.days.length)return data[i]=null
  const prices=[]
  for(let j=1;j<=last;j++){
   const tick=p.entryPrices[i+j]
   const v=syms.map(s=>tick?.[s])
   if(!v.every(x=>x&&x[0]>0&&x[1]>0))return data[i]=null
   prices[j]=v
  }
  const arms=[]
  for(let lag=1;lag<=H;lag++){
   const open=prices[lag].map(x=>x[0])
   const move=average(open.map((x,k)=>x/prices[1][k][0]))-1
   const ratios=open.map((x,k)=>prices[lag+14][k][1]/x)
   arms[lag]={open,move,ratios,gross:average(ratios)}
  }
  return data[i]={syms,prices,arms}
 }
 // Muestra fija con todas las aperturas y todos los cierres observados.
 function sample(p,c,range){
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end)
  const indices=[],rows=[]
  let missing=0
  if(a<0||b<a+last)return null
  for(let i=a;i+last<=b;i++){
   const x=row(p,c.route,i,c.limit)
   if(!x){missing++;continue}
   indices.push(i)
   rows.push(x)
  }
  return {a,b,rows,indices,missing}
 }
 // Intervalo aproximado de la diferencia media con autocovarianzas y pesos de Bartlett.
 function uncertainty(diffs,mean){
  const n=diffs.length
  if(n<120)return null
  let sum=0
  for(let h=0;h<=29;h++){
   let cov=0
   for(let j=h;j<n;j++)cov+=(diffs[j]-mean)*(diffs[j-h]-mean)
   sum+=(h?2:1)*(1-h/30)*cov
  }
  const margin=1.96*Math.sqrt(Math.max(0,sum))/n
  return [mean-margin,mean+margin]
 }
 function compare(p,c,r,lag){
  const set=sample(p,c,r)
  if(!set?.rows.length)return null
  const {indices,rows}=set
  const cash=c.cash/c.parts,rho=c.rate/100,fees=c.flat*rows[0].syms.length
  const invested=(cash-fees)/(1+rho)
  const net=g=>(invested*g*(1-rho)-fees)/cash-1
  const arms=Array.from({length:H},(_,j)=>{
   let total=0,pos=0,cheap=0,move=0,better=0
   for(const x of rows){
    const t=x.arms[j+1],ret=net(t.gross)
    total+=ret
    move+=t.move
    if(ret>0)pos++
    if(t.move<0)cheap++
    if(t.gross>x.arms[1].gross)better++
   }
   return {lag:j+1,mean:total/rows.length,win:pos/rows.length,cheap:cheap/rows.length,move:move/rows.length,better:better/rows.length}
  })
  const diff=arms[lag-1].mean-arms[0].mean
  const byYear={},diffs=[]
  for(let j=0;j<rows.length;j++){
   const t=rows[j].arms
   const delta=net(t[lag].gross)-net(t[1].gross)
   diffs.push(delta)
   const year=p.days[indices[j]].slice(0,4)
   const rec=byYear[year]??={n:0,base:0,selected:0}
   rec.n++
   rec.base+=net(t[1].gross)
   rec.selected+=net(t[lag].gross)
  }
  return {...set,arms,diff,byYear,interval:uncertainty(diffs,diff)}
 }
 // Una parte solo se reinvierte después de su propia venta. Las señales ya están fijadas.
 function portfolio(p,c,range,n,lag,curve=null,book=null){
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end)
  if(a<0||b-a<last||!Number.isInteger(lag)||lag<1||lag>H)return null
  const r=c.rate/100,step=H/n,parts=Array(n).fill(c.cash/n)
  let won=0,closed=0,hits=0,trades=0,fees=0,orders=0,peak=c.cash,dd=0,net=c.cash,missing=0
  for(let i=a+1;i<=b;i++){
   const signal=i-lag
   if(signal>=a&&signal+last<=b&&(signal-a)%step===0){
    const slot=(signal-a)/step%n,capital=parts[slot],basket=row(p,c.route,signal,c.limit)
    if(!basket)missing++
    else{
     const k=basket.syms.length,fee=k*c.flat,buy=(capital-fee)/(1+r)
     if(!Number.isFinite(buy)||buy*(1-r)<=fee)return null
     parts[slot]={buy,capital,signal,start:i,basket,k,fee}
     fees+=fee+buy*r
     orders+=k
    }
   }
   net=0
   for(let h=0;h<n;h++){
    const leg=parts[h]
    if(typeof leg==='number'){net+=leg;continue}
    const {basket,start,signal,k,buy,capital,fee}=leg
    const l=basket.arms[lag]
    let ratio=0
    for(let j=0;j<k;j++)ratio+=basket.prices[i-signal][j][1]/l.open[j]
    const sale=buy*(ratio/k),value=sale*(1-r)-fee
    if(!Number.isFinite(value)||value<=0)return null
    if(i===start+14){
     if(value>capital)won++
     closed++
     hits+=l.ratios.filter(x=>buy*x*(1-r)-fee>capital).length
     trades+=k
     fees+=fee+sale*r
     orders+=k
     parts[h]=value
     if(book)book.push({signal,start,end:i,capital,value,part:h+1,syms:basket.syms})
    }
    net+=value
   }
   curve?.push(100*net/c.cash)
   peak=Math.max(peak,net)
   dd=Math.min(dd,net/peak-1)
  }
  return closed?{total:net/c.cash-1,dd,fees,orders,won,closed,hits,trades,missing,ref:p.spy[b]/p.spy[a]-1}:null
 }
 function settled(p,signal,entry,exit,syms){
  if(!syms?.length)return null
  if(p.fills){
   const evidence=syms.map(s=>p.fills[entry]?.[s])
   if(!evidence.every(x=>x?.exit===exit&&Number.isFinite(x.gross)&&Number.isFinite(Date.parse(x.sealed))))return null
   return {gross:average(evidence.map(x=>x.gross)),asof:exit,sealed:Math.max(...evidence.map(x=>Date.parse(x.sealed)))}
  }
  const i=p.days.indexOf(entry),j=p.days.indexOf(exit)
  if(i<0||j!==i+14||!p.entryPrices)return null
  const ratios=syms.map(s=>p.entryPrices[j]?.[s]?.[1]/p.entryPrices[i]?.[s]?.[0])
  if(!ratios.every(x=>x>0&&Number.isFinite(x)))return null
  return {gross:average(ratios)-1,asof:exit}
 }
 function sizes(p,c,range,lag){
  const max=c.route==='Tendencia'?4:5
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end)
  const shifts=Array.from({length:15/c.parts},(_,i)=>({...range,start:p.days[a+i]})).filter(x=>p.days.indexOf(x.start)<=b-last)
  const base=shifts.map(x=>portfolio(p,{...c,limit:0},x,c.parts,lag))
  const set=sample(p,{...c,limit:0},range)
  if(!set?.rows.length)return []
  const budget=c.cash/c.parts,r=c.rate/100
  const net=(ratio,k)=>((budget-c.flat*k)*ratio*(1-r)/(1+r)-c.flat*k)/budget-1
  return Array.from({length:max},(_,i)=>{
   const k=i+1,conf={...c,limit:k===max?0:k}
   const curve=[100]
   const runs=shifts.map((x,j)=>j===0?portfolio(p,conf,x,c.parts,lag,curve):k===max?base[j]:portfolio(p,conf,x,c.parts,lag))
   const paired=runs.map((x,j)=>x&&base[j]?x.total-base[j].total:null).filter(Number.isFinite)
   const gross=portfolio(p,{...conf,rate:0,flat:0},range,c.parts,lag)
   const diffs=set.rows.map(x=>{
    const arm=x.arms[lag]
    return net(average(arm.ratios.slice(0,k)),k)-net(arm.gross,max)
   })
   const mean=average(diffs)
   return {k,curve,sim:runs[0],gross,wins:paired.filter(x=>x>1e-10).length,n:paired.length,
    mean,ci:uncertainty(diffs,mean),samples:diffs.length}
  })
 }
 return {compare,portfolio,settled,row,sizes}
})()
