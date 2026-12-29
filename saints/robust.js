// Auditoría independiente sobre el calendario y las señales del simulador de Saints.
const Robust = (() => {
const median = a => a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]
function falls(v){
 let high=0,worst=0,trough=0,peak=0,periods=[],active=null
 const path=v.map((n,i)=>{
  if(n>=v[high]){
   if(active){active.recovery=i; periods.push(active);active=null}
   high=i;return 0
  }
  const r=n/v[high]-1
  if(!active)active={peak:high,trough:i,dd:r,recovery:null}
  if(r<active.dd){active.trough=i;active.dd=r}
  if(r<worst){worst=r;trough=i;peak=high}
  return r
 })
 if(active)periods.push(active)
 periods.sort((a,b)=>a.dd-b.dd)
 return {path,periods,worst,trough,peak}
}
function analysis(p,c,a,b,single=false){
 const days=p.days, route=c.route
 const simulate=(i,k=route)=>Strategies.simulate(p,c,i,b,k)
 const base=simulate(a)
 if(!base||base.blocked||base.shortfall||base.net<=0)throw Error('Faltan precios o saldo suficiente para mantener la cartera. Revisa la fecha y el capital.')
 const usd=x=>x.curve.map(v=>v*c.cash/100)
 const nav=usd(base),spy=usd(Strategies.benchmark(p,a,b)),risk=falls(nav)
 const fx=i=>Costs.fx(p,i)
 const fee=(v,i)=>Costs.charge(c,v,fx(i))
 const prices=(i,s,side)=>p.entryPrices[i][s][side]/1e6
 // Conservar lotes físicos por identificador de entrada. Una exclusión inmoviliza
 // el presupuesto completo del lote en USD hasta su baja, sin costes ni intereses.
 function replay(omit=new Set()){
  let holdings=new Map(),cash=c.cash,book=[],line=[cash],weights=[],fees=0
  const exit=(t,i,side)=>{
   const gross=t.qty*prices(i,t.s,side),cost=fee(gross,i)
   if(!side)fees+=cost
   book.push({...t,end:i,open:!!side,pnl:gross-cost-t.budget,fees:t.inFee+cost})
   return gross-cost
  }
  for(let i=a+1;i<=b;i++){
   if((i-a-1)%15===0){
    const target=Strategies.picks(p,i-1,route)
    for(const [s,t] of holdings)if(!target.includes(s)){
     cash+=t.skip?t.budget:exit(t,i,0);holdings.delete(s)
    }
    const add=target.filter(s=>!holdings.has(s))
    if(add.length){
     const budget=cash/add.length
     const amount=Costs.ticket(c,budget,fx(i))
     for(const s of add){
      const id=i+'-'+s,skip=omit.has(id)
      if(!skip&&Costs.proceeds(c,amount,fx(i))<=0)throw Error('Capital insuficiente en el escenario de estrés.')
      const inFee=skip?0:fee(amount,i)
      fees+=inFee
      holdings.set(s,{s,id,skip,start:i,budget,qty:skip?0:amount/prices(i,s,0),inFee})
     }
     cash=0
    }
   }
   let val=cash,gross=cash,largest=0,sym=''
   for(const [s,t] of holdings){
    if(t.skip){val+=t.budget;gross+=t.budget;continue}
    const mark=t.qty*prices(i,s,1)
    if(mark>largest){largest=mark;sym=s}
    gross+=mark
    val+=i===b?exit(t,i,1):mark-fee(mark,i)
   }
   weights.push({i,s:sym,w:gross?largest/gross:0})
   line.push(val)
  }
  return {book,line,fees,weights,net:line.at(-1),risk:falls(line)}
 }
 const original=replay()
 if(original.line.some((n,i)=>Math.abs(n-nav[i])>.005)||Math.abs(original.fees-base.fees)>.005)throw Error('Las dos reconstrucciones no coinciden. Se ha interrumpido la comparación.')
 const trades=original.book.slice().sort((x,y)=>y.pnl-x.pnl),wins=trades.filter(t=>!t.open&&t.pnl>0)
 const group=new Map()
 for(const t of trades){
  if(!group.has(t.s))group.set(t.s,{s:t.s,pnl:0,fees:0,ops:[],open:false})
  const g=group.get(t.s);g.pnl+=t.pnl;g.fees+=t.fees;g.ops.push(t);g.open||=t.open
 }
 const stocks=[...group.values()].sort((x,y)=>y.pnl-x.pnl)
 if(Math.abs(stocks.reduce((v,s)=>v+s.pnl,c.cash)-base.net)>.005)throw Error('Las contribuciones no cuadran con el saldo.')
 const shifts=Array.from({length:single?1:Math.min(15,b-a-3)},(_,h)=>{
  let x=h?simulate(a+h):base
  if(!x||x.blocked||x.shortfall)return null
  return {h,ret:x.total,net:x.net,dd:x.dd,ref:p.spy[b]/p.spy[a+h]-1,line:usd(x),start:a+h}
 }).filter(Boolean)
 const ordered=shifts.slice().sort((l,r)=>l.ret-r.ret)
 const middle=nav.map((v,i)=>i<shifts.at(-1).h?null:median(shifts.map(x=>x.line[i-x.h])))
 const stress=n=>replay(new Set(wins.slice(0,n).map(t=>t.id)))
 const years=Delay.years(p,a,base)
 return {nav,risk,spy,shifts,middle,ordered,base,original,stocks,trades,wins,stress,years,simulate,usd}
}
return {analysis,falls,median}
})()
