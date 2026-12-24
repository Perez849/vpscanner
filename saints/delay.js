// Costes de una orden en USD. El mínimo en euros sustituye a la tarifa inferior.
const Costs=(()=>{
 function spot(p){
  const rate=p?.eurUsd?.at(-1)
  if(rate>0)return rate
  const pair=typeof d!=='undefined'&&d?.tape?.find(t=>t.s==='EURUSD=X')
  return pair?.level>0?pair.level:1.0704
 }
 function fx(p,i){
  return p?.eurUsd?.[i]>0?p.eurUsd[i]:spot(p)
 }
 const floor=(c,q)=>(c.minEUR||0)*q
 const charge=(c,v,q)=>Math.max(floor(c,q),(c.flat||0)+v*c.rate/100)
 const ticket=(c,v,q)=>Math.max(0,Math.min(v-floor(c,q),(v-(c.flat||0))/(1+c.rate/100)))
 const proceeds=(c,v,q)=>v-charge(c,v,q)
 function label(c){
  return (c.flat?fmt(c.flat,2)+' $ + ':'')+fmt(c.rate,2)+' %'+(c.minEUR?' · mínimo '+fmt(c.minEUR,2)+' €':'')+' por orden'
 }
 function value(c,amount,ratios,q){
  return ratios.reduce((v,r)=>v+proceeds(c,amount*r,q),0)
 }
 return {fx,spot,charge,ticket,proceeds,label,value}
})()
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
  const all=p.confirmed?.[p.days[i]]?.[route]||p.members?.[route]?.[i]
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
  const cash=c.cash,k=rows[0].syms.length
  const net=(arm,entry)=>{
   const ticket=Costs.ticket(c,cash/k,Costs.fx(p,entry))
   return Costs.value(c,ticket,arm.ratios,Costs.fx(p,entry+14))/cash-1
  }
  const arms=Array.from({length:H},(_,j)=>{
   let total=0,pos=0,cheap=0,move=0,better=0
   for(let h=0;h<rows.length;h++){
    const x=rows[h],t=x.arms[j+1],ret=net(t,indices[h]+j+1)
    total+=ret
    move+=t.move
    if(ret>0)pos++
    if(t.move<0)cheap++
    if(ret>net(x.arms[1],indices[h]+1))better++
   }
   return {lag:j+1,mean:total/rows.length,win:pos/rows.length,cheap:cheap/rows.length,move:move/rows.length,better:better/rows.length}
  })
  const diff=arms[lag-1].mean-arms[0].mean
  const byYear={},diffs=[]
  for(let j=0;j<rows.length;j++){
   const t=rows[j].arms
   const delayed=net(t[lag],indices[j]+lag),first=net(t[1],indices[j]+1),delta=delayed-first
   diffs.push(delta)
   const year=p.days[indices[j]].slice(0,4)
   const rec=byYear[year]??={n:0,base:0,selected:0}
   rec.n++
   rec.base+=first
   rec.selected+=delayed
  }
  return {...set,arms,diff,byYear,interval:uncertainty(diffs,diff)}
 }
 // Las posiciones llegan valoradas en la apertura. Una coincidencia conserva
 // sus unidades y la base de coste original. El efectivo procede solo de las bajas.
 function rotate(held,target,c,q,cash=0,weight=1){
  const priorCash=cash
  const keep=held.filter(t=>target.includes(t.sym)),sold=[],bought=[]
  let fees=0
  for(const t of held)if(!target.includes(t.sym)){
   const fee=Costs.charge(c,t.value,q)
   cash+=t.value-fee;fees+=fee
   sold.push({...t,sale:t.value,feeOut:fee})
  }
  const add=target.filter(s=>!keep.some(t=>t.sym===s))
  // En el antiguo plan al 75 %, reservar un cuarto en una entrada completa.
  // Una renovación parcial mantiene el efectivo anterior y las unidades repetidas.
  const reserve=weight===1?0:keep.length?priorCash:cash*(1-weight)
  const amount=add.length?Costs.ticket(c,(cash-reserve)/add.length,q):0
  const blocked=!!add.length&&!(Costs.proceeds(c,amount,q)>0)
  if(!blocked&&add.length){
   const feeIn=Costs.charge(c,amount,q)
   for(const sym of add)bought.push({sym,amount,value:amount,feeIn,buyFX:q})
   fees+=feeIn*add.length;cash=reserve
  }
  return {held:keep.concat(bought),keep,bought,sold,fees,cash,blocked,orders:sold.length+bought.length}
 }
 // Una cuenta y una única apertura cada 15 sesiones. Cada lote mantiene la base de coste hasta su venta real.
 function continuous(p,c,a,b,_legacyParts,lag,targets,k,defensive=false,curve=[100],book=[]){
  const step=H,slot={cash:c.cash,held:[],net:c.cash}
  let net=c.cash,peak=net,dd=0,orders=0,fees=0,avoided=0,closed=0,wins=0,blocked=0,cashTurns=0,shortfall=false,hits=0,trades=0
  for(let i=a+1;i<=b;i++){
   const prices=p.entryPrices?.[i],q=Costs.fx(p,i),signal=i-lag
   if(signal>=a&&(signal-a)%step===0){
    const target=targets(signal)
    if(!Array.isArray(target)||!(target.length===k||defensive&&!target.length)||new Set(target).size!==target.length)return null
    const before=slot.held.map(t=>({...t,value:t.value*prices?.[t.sym]?.[0]/t.open}))
    if(before.some(t=>!(t.value>0)))return null
    const move=rotate(before,target,c,q,slot.cash)
    if(!target.length)cashTurns++
    for(const t of move.sold){
     trades++
     if(t.sale-t.feeOut>t.amount+t.feeIn)hits++
    }
    fees+=move.fees;orders+=move.orders;blocked+=+move.blocked;avoided+=2*move.keep.length
    slot.cash=move.cash
    slot.held=move.held.map(t=>({...t,open:prices?.[t.sym]?.[0]}))
    if(slot.held.some(t=>!(t.open>0)))return null
    slot.turn={signal,start:i,end:i+14,part:1,items:slot.held,syms:target,capital:slot.net,cap:slot.net,move}
    book.push(slot.turn)
   }
   let value=slot.cash
   for(const t of slot.held){
    const gross=t.value*prices?.[t.sym]?.[1]/t.open
    if(!(gross>0))return null
    value+=Costs.proceeds(c,gross,q)
   }
   if(!Number.isFinite(value))return null
   if(value<0)shortfall=true
   slot.net=value;net=value
   if(i===slot.turn?.end){
    slot.turn.value=value
    if(slot.held.length){closed++;if(value>slot.turn.cap)wins++}
   }
   curve.push(100*net/c.cash);peak=Math.max(peak,net);dd=Math.min(dd,net/peak-1)
  }
  return {curve,book,total:net/c.cash-1,net,dd,fees,orders,avoided,shortfall,closed,wins,won:wins,blocked,cashTurns,refTrades:0,roll:true,parts:1,hits,trades,missing:0,ref:p.spy?.[a]>0?p.spy[b]/p.spy[a]-1:null}
 }
 function portfolio(p,c,range,n,lag,curve=[100],book=[]){
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end)
  if(a<0||b-a<last||!Number.isInteger(lag)||lag<1||lag>H)return null
  const k=c.limit||(c.route==='Adaptativo'?5:4)
  const target=j=>(p.confirmed?.[p.days[j]]?.[c.route]||p.members[c.route][j])?.slice(0,k)
  return continuous(p,c,a,b,n,lag,target,k,false,curve,book)
 }
 function settled(p,signal,entry,exit,syms){
  if(!syms?.length)return null
  if(p.fills){
   const evidence=syms.map(s=>p.fills[entry]?.[s])
   if(!evidence.every(x=>x?.exit===exit&&Number.isFinite(x.gross)&&Number.isFinite(Date.parse(x.sealed))))return null
   return {ratios:evidence.map(x=>1+x.gross),gross:average(evidence.map(x=>x.gross)),asof:exit,sealed:Math.max(...evidence.map(x=>Date.parse(x.sealed)))}
  }
  const i=p.days.indexOf(entry),j=p.days.indexOf(exit)
  if(i<0||j!==i+14||!p.entryPrices)return null
  const ratios=syms.map(s=>p.entryPrices[j]?.[s]?.[1]/p.entryPrices[i]?.[s]?.[0])
  if(!ratios.every(x=>x>0&&Number.isFinite(x)))return null
  return {ratios,gross:average(ratios)-1,asof:exit}
 }
 function sizes(p,c,range,lag){
  const max=c.route==='Tendencia'?4:5
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end)
  const shifts=Array.from({length:15},(_,i)=>({...range,start:p.days[a+i]})).filter(x=>p.days.indexOf(x.start)<=b-last)
  const base=shifts.map(x=>portfolio(p,{...c,limit:0},x,1,lag))
  const set=sample(p,{...c,limit:0},range)
  if(!set?.rows.length)return []
  const budget=c.cash,r=c.rate/100
  const net=(ratios,k,entry)=>Costs.value(c,Costs.ticket(c,budget/k,Costs.fx(p,entry)),ratios.slice(0,k),Costs.fx(p,entry+14))/budget-1
  return Array.from({length:max},(_,i)=>{
   const k=i+1,conf={...c,limit:k===max?0:k}
   const curve=[100]
   const runs=shifts.map((x,j)=>j===0?portfolio(p,conf,x,1,lag,curve):k===max?base[j]:portfolio(p,conf,x,1,lag))
   const paired=runs.map((x,j)=>x&&base[j]?x.total-base[j].total:null).filter(Number.isFinite)
   const gross=portfolio(p,{...conf,rate:0,flat:0,minEUR:0},range,1,lag)
   const diffs=set.rows.map((x,j)=>{
    const arm=x.arms[lag]
    return net(arm.ratios,k,set.indices[j]+lag)-net(arm.ratios,max,set.indices[j]+lag)
   })
   const mean=average(diffs)
   return {k,curve,sim:runs[0],gross,wins:paired.filter(x=>x>1e-10).length,n:paired.length,
    mean,ci:uncertainty(diffs,mean),samples:diffs.length}
  })
 }
 // Cada año arranca en el último valor de diciembre anterior. Solo se
 // leen puntos de la curva y órdenes ya simuladas, sin reabrir posiciones.
 function years(p,a,x){
  const values=x.curve,orders=new Map(),rows=[]
  for(const turn of x.book||[]){
   if(!turn.move)continue
   const year=p.days[turn.start].slice(0,4)
   const charged=orders.get(year)||{fees:0,count:0}
   charged.fees+=turn.move.fees;charged.count+=turn.move.orders
   orders.set(year,charged)
  }
  let from=0
  while(from<values.length-1){
   const year=p.days[a+from+1].slice(0,4)
   let to=from,high=values[from],dd=0
   while(to+1<values.length&&p.days[a+to+1].startsWith(year)){
    const nav=values[++to]
    high=Math.max(high,nav)
    if(high>0)dd=Math.min(dd,nav/high-1)
   }
   const first=values[from],last=values[to]
   rows.push({year,from:a+from,to:a+to,first,last,dd,total:first>0?last/first-1:null,
    spy:p.spy[a+to]/p.spy[a+from]-1,fees:orders.get(year)?.fees||0,orders:orders.get(year)?.count||0})
   from=to
  }
  return rows
 }
 function annualTable(p,a,x,c){
  const rows=years(p,a,x)
  const cash=v=>fmt(v*c.cash/100,2)+' $'
  const line=(name,v)=>'<td data-label="'+name+'">'+v+'</td>'
  const body=rows.map(r=>'<tr><th scope="row">'+r.year+'</th>'+
   line('Neto',r.total==null?'—':pct(r.total,2))+line('SPY',pct(r.spy,2))+
   line('Saldo final',cash(r.last))+line('Acumulado',pct(r.last/100-1,2))+
   line('Caída anual',pc(r.dd,2))+line('Gastos',fmt(r.fees,2)+' $')+'</tr>').join('')
  return '<section class="annualFlow"><h3>Cartera continua · Año a año</h3>'+
   '<p class="note">'+date(p.days[a],true)+' — '+date(p.days[a+x.curve.length-1],true)+' · '+cash(100)+' iniciales. En enero continúan las posiciones, el saldo y el calendario. Cada año se mide desde el cierre anterior o desde el inicio elegido.</p>'+
   '<div class="table"><table><thead><tr><th>Año</th><th>Neto</th><th>SPY</th><th>Saldo final</th><th>Acumulado</th><th>Caída anual</th><th>Gastos</th></tr></thead><tbody>'+body+'</tbody></table></div>'+
   '<p class="note">El saldo estima el importe tras vender al cierre. Los gastos incluyen solo las órdenes simuladas en cada año. Los años extremos pueden ser parciales. La caída anual se mide desde el máximo alcanzado dentro del año, incluido el saldo inicial.</p></section>'
 }
 return {years,annualTable,compare,portfolio,rotate,continuous,settled,row,sizes}
})()
