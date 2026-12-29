// Plan local. Ni las tarifas ni la fecha elegida viajan al servidor.
const Plan=(()=>{
 const extra=typeof Strategies==='undefined'?[]:Strategies.routes
 const family=typeof Family!=='undefined'?Family:null
 const visible=()=>family?family.menu(cfg.anchor?proposal(cfg).route:''):routes
 const advanced=c=>extra.includes(c.route)||c.route==='Tendencia 12'
 // Un único calendario. Solo se reconocen repartos antiguos al leer una copia.
 const risk=()=>1
 const single=c=>{
  const old=c.parts!==1||advanced(c)&&c.lag===3
  const fees=old&&c.minEUR==null?{flat:0,rate:.2,minEUR:23}:{}
  return {...c,...fees,parts:1,lag:advanced(c)?1:c.lag||1,route:c.route==='Tendencia 12'?'Tendencia 10':c.route}
 }
 function readPlan(c){
  const next=single({...c,limit:count(c)===counts[c.route]?0:count(c),anchor:c.anchor||""})
  if(c.parts!==1||advanced(c)&&c.lag===3){
   // Mantener la copia original para auditoría. Nunca convertir archivos cerrados en nuevas entradas.
   next.originalPlan=c.originalPlan||JSON.stringify(c)
   next.replayed=!!c.anchor
   if(c.versions)next.versions=c.versions.map(v=>({...v,route:v.route==='Tendencia 12'?'Tendencia 10':v.route}))
  }
  // Un borrador sin fecha nunca representa una suscripción en vigor.
  if(family&&!next.anchor&&!family.menu().includes(next.route)){
   return {...next,route:'Selector',lag:1,limit:0}
  }
  return next
 }
 const proposal=c=>({...single(c),...(c.minEUR==null?{flat:0,rate:.2,minEUR:23}:{})})
 let plusPeriod='Desde 2020',plusDay=''
 const routes=['Adaptativo','Tendencia',...extra], importModes=[1,3,15], counts={Adaptativo:5,Tendencia:4,'Tendencia 12':2}
 for(const k of extra)counts[k]=2
 const count=c=>Number.isInteger(c.limit)&&c.limit>0&&c.limit<counts[c.route]?c.limit:counts[c.route]
 const defaults={limit:0,lag:1,route:extra[0]||routes[0],parts:1,cash:30000,flat:0,rate:.2,minEUR:23,anchor:''}
 const id='saints-plan-v1'
 let cfg={...defaults},saved=true,span='Desde 2024',historyStart=''
 try{
  const c=JSON.parse(localStorage.getItem(id))
  if(validBackup(c))cfg=readPlan(c)
 }catch{}
 const save=()=>{try{localStorage.setItem(id,JSON.stringify(cfg));saved=true}catch{saved=false}}
 if(typeof addEventListener==='function')addEventListener('storage',e=>{
  if(e.key!==id||!e.newValue)return
  try{
   const next=JSON.parse(e.newValue)
   if(!validBackup(next))return
   openJournal();cfg=readPlan(next);draft=proposal(cfg);pickDay='';err='';noticeText='Se actualizó el plan desde otra pestaña.'
   if(d){view='';render()}
  }catch{}
 })
 const usd=(v,n=2)=>fmt(v,n)+' $'
 const interval=()=> 'cada 15 sesiones'
 function sizing(c,_unused=1,q=Costs.spot(typeof d==="undefined"?null:d?.plan)){
  c=single(c)
  const k=count(c),part=c.cash
  const ticket=Costs.ticket(c,part*risk(c)/k,q)
  const cost=2*k*Costs.charge(c,ticket,q)
  return {k,part,ticket,cost,orders:2*k,burden:cost/part,ok:ticket>0&&Costs.proceeds(c,ticket,q)>0}
 }
 const test=Delay.portfolio
 const shortDays=new Set(['2026-11-27','2026-12-24','2027-11-26','2028-07-03','2028-11-24'])
 // https://www.nyse.com/trade/hours-calendars — no inventar sesiones más allá de la tabla.
 const holidays=new Set(('2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 '+
 '2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24 '+
 '2028-01-17 2028-02-21 2028-04-14 2028-05-29 2028-06-19 2028-07-04 2028-09-04 2028-11-23 2028-12-25').split(' '))
 const ny=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 const hourNY=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'})
 const madridClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 // La edición de cierre conserva su hora de Madrid incluso en medias sesiones.
 function closeDue(day,now){
  const cutoff=Date.parse(day+'T23:30Z')
  const madridHour=Number(madridClock.format(cutoff-12*36e5).slice(0,2))
  return now>=cutoff-(madridHour-11)*36e5
 }
 const dayNY=ms=>{const p=Object.fromEntries(ny.formatToParts(ms).map(k=>[k.type,k.value]));return p.year+'-'+p.month+'-'+p.day}
 function at(day,open=false){
  const noon=Date.parse(day+'T12:00Z')
  return noon+((open?9.5:shortDays.has(day)?13:16)-Number(hourNY.format(noon)))*36e5
 }
 function settlement(data,signal,entry,exit,syms,v){
  if(!syms?.length)return null
  if(data.fills)return Delay.settled(data,signal,entry,exit,syms)
  const prior=data.confirmed[signal]?.marks?.[v.route]
  if(!v.minEUR&&!v.limit&&prior?.asof===exit&&data.days.indexOf(signal)+1===data.days.indexOf(entry))return {...prior,ratios:Array(syms.length).fill(1+prior.gross)}
  return Delay.settled(data,signal,entry,exit,syms)
 }
 const rolling=c=>typeof Strategies!=='undefined'
 function rotationCalendar(data,c,now,today,days,i,origin,items){
  const lag=c.lag||1,step=15
  const slot={held:[],cash:c.cash}
  let next=null,lastAction=null
  for(let j=origin;j<=Math.max(i,origin)+30&&days[j+lag+15];j+=step){
   const signal=days[j],entry=days[j+lag],exit=days[j+lag+14],renew=days[j+lag+15]
   const v=c.versions?.findLast(x=>x.from<=signal)||c, k=count(v)
   const {held,cash}=slot
   const snap=data.confirmed[signal],pub=advanced(v)?snap?.research:snap
   const stamp=Date.parse(pub?.stamp),past=now>=at(entry,true)
   const declared=stamp<=now&&stamp<at(entry,true)&&snap?.[v.route]
   const parked=v.route.endsWith('defensivo')&&Array.isArray(declared)&&!declared.length
   const syms=parked?[]:Array.isArray(declared)&&declared.length>=k&&new Set(declared).size===declared.length?declared.slice(0,k):null
   const row={...terms(v),uid:c.uid||'local',part:1,lag,roll:true,signal,entry,exit,renew,syms,parked,
    ticket:null,capital:null,repeat:j>=origin+15,state:past?'Omitido':'Pendiente'}
   items.push(row)
   if(!past&&slot.future){if(slot.future.parked&&!held.length)row.capital=cash;continue}
   if(!past){slot.future=row;next??=row}
   const tape=data.rotation?.[entry],fx=tape?.fx||Costs.fx(data,data.days.indexOf(entry))
   if(slot.waiting){row.state='Apertura pendiente';row.unknown=true;continue}
   if(!syms){
    if(past){row.late=stamp>=at(entry,true);row.held=held;if(slot.active)slot.active.exit=exit}
    else if(!held.length&&!slot.active){row.capital=cash;row.ticket=Costs.ticket(v,cash*risk(c)/k,fx)}
    continue
   }
   const keep=held.filter(t=>syms.includes(t.sym)).map(t=>t.sym)
   row.actions={keep,sell:held.filter(t=>!syms.includes(t.sym)).map(t=>t.sym),buy:syms.filter(s=>!keep.includes(s))}
   if(!past){
    row.state=parked?'Liquidez':'Preparado'
    if(!held.length){row.capital=cash;if(!parked)row.ticket=Costs.ticket(v,cash*risk(c)/k,fx)}
    if(row.ticket!=null&&Costs.proceeds(v,row.ticket,fx)<=0){row.blocked=true;row.state='Sin saldo';row.ticket=null}
    continue
   }
   const quotes=tape?.quotes||{}
   const marked=held.map(t=>{
    const obs=quotes[t.sym]
    const ratio=obs?.start===t.mark?obs.ratio:obs?.links?.[t.mark]
    return {...t,value:t.value*ratio}
   })
   if(((held.length||syms.length)&&!(tape?.fx>0))||[...held.map(t=>t.sym),...syms].some(s=>!(quotes[s]?.open>0))||
      marked.some(t=>!(t.value>0&&Number.isFinite(t.value)))){
    row.state='Apertura pendiente';row.unknown=slot.waiting=true;lastAction=row;continue
   }
   row.capital=marked.reduce((sum,t)=>sum+t.value,cash)
   const m=Strategies.rotate(marked,syms,v,fx,cash,risk(c))
   for(const t of m.bought)Object.assign(t,{entry,signal,open:quotes[t.sym].open})
   for(const t of m.sold)t.gain=t.sale-t.feeOut-t.amount-t.feeIn
   slot.held=m.held.map(t=>({...t,mark:entry}));slot.cash=m.cash
   row.move=m;row.held=slot.held;row.fx=fx;row.ticket=m.bought[0]?.amount??null
   row.state=m.blocked?'Sin saldo':parked?'Liquidez':'Aplicado';row.blocked=m.blocked
   if(slot.active)slot.active.state='Revisado'
   slot.active=slot.held.length?row:null
   lastAction=row
  }
  if(!next)return null
  const older=items.filter(x=>(!x.roll||x.closeOnExit)&&['En curso','Salida al cierre'].includes(x.state))
  const expected=days[i]===today&&closeDue(today,now)?today:days[i-1]
  const stale=expected>data.days.at(-1),waiting=!!slot.waiting
  const active=slot.active?[slot.active]:[]
  const held=slot.held.map(t=>({...t,part:1}))
  return {roll:true,parts:1,items,active:[...older,...active],held,cash:slot.cash,waiting,expected,lastAction,upcoming:next,due:older.find(x=>x.exit===today),
   ready:!!next.actions&&!next.blocked&&!next.unknown&&!stale,first:next,stale,start:days[origin],today,days}
 }
 function instructions(row){
  const a=row?.actions
  if(!a)return ''
  const line=(verb,arr,kind)=>arr.length?'<div class="rollaction '+kind+'"><strong>'+verb+'</strong><span>'+esc(arr.join(' · '))+'</span></div>':''
  const n=a.sell.length+a.buy.length
  const note=row.parked?(a.sell.length?'El filtro defensivo pasa a efectivo. Vende las posiciones y conserva el saldo neto.':'Sin compra. El saldo continúa en efectivo.'):
   n===0?'Sin órdenes ni comisiones. Conservas las mismas unidades.':
   row.blocked?'Saldo insuficiente para las nuevas compras. Revisa el registro.':
   row.ticket!=null?usd(row.ticket)+' por compra, descontada la comisión.':
   (a.keep.length?'Conserva las unidades de cada coincidencia. ':'')+(a.buy.length===1?'Invierte el saldo neto de las ventas en la nueva posición.':'Reparte el saldo neto de las ventas entre las '+a.buy.length+' altas por igual.')
  return '<div class="rollactions">'+line('Mantener',a.keep,'keep')+line('Vender',a.sell,'sell')+line('Comprar',row.blocked?[]:a.buy,'buy')+'</div>'+
   '<p class="note">'+(n&&!row.blocked?n+(n===1?' orden · ':' órdenes · '):'')+note+'</p>'
 }
 // Valores de la última sesión completa. No mezclar aperturas de hoy
 // con posiciones o precios de ayer, ni imputar ventas al registro.
 function markLot(p,t,terms){
  const i=p.days.indexOf(t.mark),last=p.days.length-1
  const factor=p.entryPrices?.[last]?.[t.sym]?.[1]/p.entryPrices?.[i]?.[t.sym]?.[0]
  const gross=t.value*factor
  if(i<0||!(gross>0&&Number.isFinite(gross)))return null
  return {gross,net:Costs.proceeds(terms,gross,Costs.fx(p,last))}
 }
 function valuation(cal){
  const p=calendarData(),last=p.days.at(-1),terms=cal.active.find(t=>t.roll&&!t.closeOnExit)
  if(!terms||!cal.held.length||cal.waiting||cal.active.length!==1)return ''
  const lots=cal.held.map(t=>markLot(p,t,terms))
  if(lots.some(x=>!x))return '<p class="note">Valoración pendiente de precios completos. Se muestran los importes originales.</p>'
  const sum=key=>lots.reduce((v,t)=>v+t[key],cal.cash)
  const total=sum('gross'),net=sum('net')
  const metric=(label,v)=>'<div><small>'+label+'</small><strong>'+usd(v)+'</strong><span>'+pct(v/cfg.cash-1,2)+'</span></div>'
  return '<section class="closeMark"><div class="label">Valor al cierre del '+date(last,true)+'</div><div class="balancePair">'+
   metric('Cartera y efectivo',total)+metric('Tras una venta hipotética',net)+'</div>'+
   '<p class="note">Variación sobre '+usd(cfg.cash)+' desde el inicio del plan. La segunda cifra descuenta '+usd(total-net)+' de gastos de salida estimados. No se registra una venta.</p></section>'
 }
 function rotationCard(cal,preview=false){
  const u=cal.upcoming,r=cal.lastAction
  const executed=r?.entry===cal.today,pending=u.unknown||cal.stale
  const heading=cal.due?'Venta del plan anterior al cierre':u.blocked?'Saldo insuficiente':u.unknown||r?.unknown?'Esperar los precios de apertura':cal.stale?(cal.held.length&&u.signal>cal.today?'Cartera en seguimiento':'Pendiente de cierre confirmado'):
   executed?'Revisión simulada en la apertura de hoy':cal.ready?u.parked?(u.actions.sell.length?'Pasar a efectivo en la próxima apertura':'Sin compra · mantener efectivo'):
   u.actions.buy.length?(u.actions.sell.length?'Cambios en la próxima apertura':'Entrada en la próxima apertura'):'Mantener sin operar':
   cal.held.length?'Mantener · sin venta al cierre':'Esperar la selección confirmada'
  const positions=cal.held.map(t=>'<div class="rolllot"><b>'+esc(t.sym)+'</b><span>'+'Desde '+date(t.entry,true)+'</span><span>Compra original '+usd(t.amount)+'</span></div>').join('')
  const current=positions?'<h3>'+(cal.waiting?'Últimas posiciones registradas':'Posiciones simuladas')+'</h3>'+positions:''
  const old=cal.active.filter(x=>!x.roll||x.closeOnExit).map(x=>'<p>Plan anterior · '+esc(x.syms.join(' · '))+' · Venta '+fullTime(x.exit)+'</p>').join('')
  const last=executed&&r.actions?(r.unknown?'<p>Revisión del '+date(r.entry)+' pendiente de precios. Lista prevista · '+esc(r.syms?.join(' · ')||'Liquidez')+'.</p>':'<div class="tag">Apertura de hoy'+'</div>'+instructions(r)):''
  const upcoming=u.blocked?'<p>Revisa los importes y las comisiones.</p>':pending?'<p>'+(cal.stale&&u.signal>cal.today?'La próxima lista se fija el '+date(u.signal,true)+'. Las listas intermedias no cambian esta cartera.':'Faltan datos para verificar la próxima revisión. No se calculan cambios provisionales.')+'</p>':
   cal.ready?instructions(u):'<p>Espera la lista confirmada del '+date(u.signal,true)+'. Si falta al abrir, conserva la cartera. Las listas intermedias no generan órdenes.</p>'
  return '<section class="card planstatus '+(preview?'':'liveRotation')+'" data-next-entry="'+u.entry+'"><div class="kicker">'+(preview?'Vista previa':'Mi plan suscrito · Simulación')+' · '+esc(u.route)+' · D+'+u.lag+' · Entrada única'+'</div>'+
   '<h2>'+heading+'</h2>'+old+last+current+(!preview?valuation(cal):'')+
   (cal.stale?'<p class="warning">Pendiente el cierre del '+date(cal.expected,true)+'. Último cierre disponible · '+date(calendarData().days.at(-1),true)+'.</p>':'')+'<h3>Próxima revisión</h3>'+
   '<div class="plansteps"><div><small>Lista al cierre</small><b>'+fullTime(u.signal)+'</b></div><div><small>Operar solo los cambios</small><b>'+fullTime(u.entry,true)+'</b></div><div><small>Siguiente revisión</small><b>'+fullTime(cal.days[cal.days.indexOf(u.signal)+15])+'</b></div></div>'+
   upcoming+(cal.ready&&u.syms.length?'<p>Lista confirmada · '+names(u.syms,u)+'</p>':'')+
   (preview?'':'<div class="actions">'+go('Seguimiento','Mi historial')+go('Plan','Gestionar plan')+'</div>')+'</section>'
 }
 function rotationLedger(cal){
  const list=a=>a?.length?esc(a.join(' · ')):'—'
  const rows=cal.items.filter(x=>x.roll&&!x.legacy)
  const summary=rows.reduce((s,x)=>{if(x.move){s.orders+=x.move.orders;s.avoided+=2*x.move.keep.length;s.fees+=x.move.fees}return s},{orders:0,avoided:0,fees:0})
  return '<section class="card"><h3>Calendario de renovación</h3>'+(rows.some(x=>x.move)?Strategies.savings(summary):'')+
   '<p class="note">Horas de Madrid. Una entrada con todo el saldo disponible y una revisión cada 15 sesiones. Las posiciones repetidas conservan sus unidades y su peso puede cambiar.</p>'+
   '<div class="table scrollbook"><table><thead><tr><th>Lista</th><th>Apertura</th><th>Mantener</th><th>Vender</th><th>Comprar</th><th>Gastos</th><th>Estado</th></tr></thead><tbody>'+
   rows.map(x=>'<tr class="'+(x===cal.upcoming?'chosen':'')+'"><td>'+date(x.signal,true)+'</td><td>'+date(x.entry,true)+'</td><td>'+list(x.actions?.keep)+'</td><td>'+list(x.actions?.sell)+'</td><td>'+(x.blocked?'—':list(x.actions?.buy))+'</td><td>'+(x.move?usd(x.move.fees):'—')+'</td><td>'+esc(x.state)+'</td></tr>').join('')+'</tbody></table></div></section>'
 }
 function calendar(data,c,now=Date.now()){
  c=single(c)
  const today=dayNY(now),lag=c.lag||1
  if(today<'2026-01-02'||today>'2028-12-31')return null
  const days=data.days.slice()
  for(let t=Date.parse(days.at(-1))+86400000;t<=Math.min(now+145*86400000,Date.parse('2028-12-31'));t+=86400000){
   const day=new Date(t).toISOString().slice(0,10)
   if(t>=Date.parse('2026-01-01')&&![0,6].includes(new Date(t).getUTCDay())&&!holidays.has(day))days.push(day)
  }
  const i=days.findIndex(day=>day>=today)
  if(i<1||!days[i+48])return null
  let next=i+Number(at(days[i],true)<=now)
  const before=days[next-1]
  // Sin señal de ayer, esperar a la publicación de hoy. Nunca entrar tarde.
  if(before<today&&!data.confirmed[before]?.[c.route])next++
  const origin=c.anchor?days.indexOf(c.anchor):next-1
  if(origin<0||origin>i+30)return null
  // Una edición del modelo solo afecta a compras aún no realizadas.
  const items=[],step=15,balances=[c.cash]
  const versions=c.versions||[]
  function current(x){
   delete x.settledPending
   if(x.parked){x.state='Liquidez';return x}
   x.age=Math.max(0,Math.min(15,1+i-days.indexOf(x.entry)-Number(today!==days[i]||at(days[i],true)>now)))
   if(now>=at(x.exit))x.state=x.syms?'Cerrado':'Omitido'
   else if(now>=at(x.entry,true))x.state=!x.syms?'Omitido':today===x.exit?'Salida al cierre':'En curso'
   else x.state=x.syms?'Preparado':x.signal===today?'Esperar edición':'Pendiente'
   if(x.syms&&x.state==='Cerrado'&&x.settled==null)x.settledPending=true
   if(x.unknown)x.state='Saldo pendiente'
   if(x.late)x.state='Omitido'
   return x
  }
  for(const old of c.carry||[]){
   if(old.roll){
    const row={...old,legacy:true}
    if(row.closeOnExit){
     row.state=now>=at(row.exit)?'Cerrado':today===row.exit?'Salida al cierre':'En curso'
     if(row.state==='Cerrado'){
      const fx=Costs.fx(data,data.days.indexOf(row.exit)),fills=data.fills?.[row.entry]
      if(row.held.every(t=>fills?.[t.sym]?.exit===row.exit&&Number.isFinite(fills[t.sym].gross))){
       row.finalFX=fx
       row.finalSales=row.held.map(t=>{
        const sale=t.value*(1+fills[t.sym].gross),feeOut=Costs.charge(row,sale,fx)
        return {...t,sale,feeOut,gain:sale-feeOut-t.amount-t.feeIn}
       })
      }else row.settledPending=true
     }
    }
    items.push(row);continue
   }
   const x=current({...old,legacy:true})
   const mark=settlement(data,x.signal,x.entry,x.exit,x.syms,x)
   if(x.syms&&x.ticket!=null&&mark?.asof===x.exit&&Number.isFinite(mark.gross)){
    x.settled=x.capital*(1-risk(x))+Costs.value(x,x.ticket,mark.ratios,Costs.fx(data,data.days.indexOf(x.exit)))
   }
   if(x.settled!=null)delete x.settledPending
   if(x.blocked)x.state='Sin saldo'
   items.push(x)
  }
  if(rolling(c))return rotationCalendar(data,c,now,today,days,i,origin,items)
  const last=Math.max(i,origin)+30
  const available=[0]
  for(let j=origin;j<=last&&days[j+lag+14];j+=step){
   const signal=days[j],entry=days[j+lag],exit=days[j+lag+14]
   const v={...(versions.findLast(x=>x.from<=signal)||c),lag}
   const slot=((j-origin)%15)/step
   const snap=data.confirmed[signal]
   const stamp=advanced(v)?snap?.research?.stamp:snap?.stamp
   const published=snap?.[v.route]
   const raw=stamp&&Date.parse(stamp)<at(entry,true)?published?.slice(0,count(v)):null
   const parked=advanced(v)&&v.route.endsWith('defensivo')&&raw?.length===0
   const syms=raw?.length?raw:null
   const mark=settlement(data,signal,entry,exit,syms,v)
   const capital=balances[slot]
   const size=capital==null?null:sizing({...v,cash:capital},1,Costs.fx(data,data.days.indexOf(entry)))
   const blocked=!parked&&!!size&&!size.ok
   const late=!parked&&available[slot]>at(entry,true)
   const unknown=!parked&&capital==null&&now>=at(entry,true)
   const settled=!late&&syms&&size?.ok&&mark?.asof===exit&&Number.isFinite(mark.gross)
     ?capital*(1-risk(v))+Costs.value(v,size.ticket,mark.ratios,Costs.fx(data,data.days.indexOf(exit))):null
   if(!late&&size?.ok&&syms){
    balances[slot]=settled==null?null:Math.max(0,settled)
    available[slot]=mark?.sealed||0
   }
   else if(now<at(entry,true)&&!blocked&&!parked)balances[slot]=null
   const x=current({uid:c.uid||"local",signal,entry,exit,lag,limit:v.limit||0,unknown,late,syms:blocked||unknown||late?null:syms,part:slot+1,route:v.route,flat:v.flat,rate:v.rate,minEUR:v.minEUR||0,
    capital,parked,ticket:!parked&&size?.ok?size.ticket:null,blocked,settled,repeat:j>=origin+15})
   if(blocked)x.state='Sin saldo'
   items.push(x)
  }
  const active=items.filter(x=>x.state==='En curso'||x.state==='Salida al cierre')
  const upcoming=items.find(x=>at(x.entry,true)>now)
  const due=active.find(x=>x.exit===today)
  const ready=upcoming?.state==='Preparado'
  const first=due||(ready?upcoming:null)||active[0]||upcoming
  if(!first||!upcoming)return null
  const stale=days[i-1]>data.days.at(-1)
  return {items,active,upcoming,due,ready,first,stale,start:days[origin],today,days}
 }
 const calendarData=()=>d.plan||{days:d.dates,confirmed:{}}
 const fields=['limit','lag','route','parts','cash','flat','rate','minEUR']
 const terms=c=>({limit:c.limit||0,route:c.route,flat:c.flat,rate:c.rate,minEUR:c.minEUR||0})
 const change=(c,from)=>({...terms(c),from})
 let draft=proposal(cfg),pickDay='',feesOpen=false,err='',noticeText='',probe=null
 const dirty=()=>!!pickDay||fields.some(k=>draft[k]!==cfg[k])
 function preview(now=Date.now()){
  const data=calendarData(),active=cfg.anchor?calendar(data,cfg,now):null
  const same=active&&!(family?.is(draft.route)&&draft.route!==cfg.route&&active.upcoming.signal<dayNY(now)&&!data.confirmed[active.upcoming.signal]?.[draft.route])&&(!rolling(cfg)||!active.active.length||count(cfg)===count(draft))&&rolling(cfg)===rolling(draft)&&draft.cash===cfg.cash&&draft.parts===cfg.parts&&draft.lag===cfg.lag&&!pickDay
  const fresh=calendar(data,{...draft,anchor:'',versions:[],carry:[]},now)
  if(!fresh||cfg.anchor&&!active)return {}
  const carry=active?.active||[]
  const archive=active?.items.filter(x=>x.roll&&!carry.includes(x)&&at(x.entry,true)<=now||['Cerrado','Omitido','Sin saldo','Saldo pendiente','Liquidez'].includes(x.state)&&at(x.entry,true)<=now)||[]
  const pending=active?.upcoming.signal
  const proposed=pending&&fresh.days[fresh.days.indexOf(pending)+draft.lag]
  const unfilled=active&&(!family?.is(draft.route)||pending>=fresh.start)&&!carry.length&&!archive.length&&proposed&&at(proposed,true)>now?pending:fresh.start
  const earliest=carry.reduce((a,x)=>x.exit>a?x.exit:a,unfilled)
  const options=fresh.days.slice(fresh.days.indexOf(earliest),fresh.days.indexOf(earliest)+15)
  const c={...draft,configured:true}
  if(same){
   if(dirty()){
    const from=active.upcoming.signal
    const past=(cfg.versions?.length?cfg.versions:[change(cfg,cfg.anchor)]).filter(x=>x.from<from)
    c.versions=[...past,change(c,from)]
   }
  }else{
   if(pickDay&&!options.includes(pickDay))return {active,options,fresh,invalid:true}
   c.anchor=pickDay||earliest
   c.versions=[]
   c.carry=[...archive,...carry.map(x=>x.roll?{...x,closeOnExit:true}:x)]
  }
  return {active,options,fresh,c,reset:!!active&&!same,cal:calendar(data,c,now)}
 }
 const fullTime=(day,open=false)=>time(at(day,open))
 const names=(syms,x)=>syms.map(s=>pick(s)?'<button type="button" class="link" data-s="'+esc(s)+'" data-origin="'+esc(x.signal)+'" data-source-model="'+esc(x.route)+'" data-count="'+x.syms.length+'">'+esc(s)+' ↗</button>':esc(s)).join(' · ')
 const short=x=>x.route+' · 100 % · Top '+count(x)+' · Entrada única · D+' +(x.lag||1)+(rolling(x)?' · Mantener repetidos':'')
 function status(cal){
  if(!cal)return ['Calendario pendiente','Comprueba la fecha del dispositivo y espera la siguiente edición.']
  const {upcoming:u,due,active,ready,stale}=cal
  if(due)return ['Vence la cesta al cierre',esc(due.syms.join(' · '))+' · '+fullTime(due.exit)+'.']
  if(stale)return ['Faltan datos de cierre','Revisa las fechas de salida y espera la actualización antes de interpretar una entrada.']
  if(u.parked)return ['Mantener en efectivo','SPY no superó su media de 200 sesiones. Este ciclo no genera órdenes.']
  if(!u.syms&&!u.blocked&&!u.late&&u.signal<cal.today)return ['Sin lista confirmada del '+date(u.signal),'Si sigue faltando al abrir el '+date(u.entry)+', el saldo queda en efectivo hasta su turno siguiente.']
  if(u.late)return ['Entrada omitida','El cierre anterior se registró después de esta apertura.']
  if(u.blocked)return ['Saldo insuficiente','El saldo no cubre los gastos de las órdenes.']
  if(ready&&u.ticket==null)return ['Importe pendiente de confirmar','Falta el saldo final de la cartera. Espera al cierre registrado antes de interpretar el importe.']
  if(ready)return ['Lista del '+date(u.signal)+' · '+u.route,esc(u.syms.join(' · '))+' · D+'+u.lag+' en la apertura del '+fullTime(u.entry,true)+'. '+(u.ticket==null?'Importe pendiente del cierre anterior.':usd(u.ticket)+' por activo tras los gastos de compra.')]
  if(active.length&&u.signal>cal.today)return ['Mantener la cartera simulada','La lista de hoy no cambia tus posiciones. Próximo cierre de selección el '+date(u.signal,true)+'.']
  return [u.signal<=cal.today?'Esperar la lista de cierre':'Esperar al '+date(u.signal),'Solo cuenta el cierre del '+date(u.signal,true)+'. La edición se programa a las 23:17 de Madrid. Si falta la confirmación al abrir, se omite esa entrada.']
 }
 function stale(){
  const now=Date.now(),today=dayNY(now),cal=calendar(calendarData(),defaults,now)
  return !cal||cal.stale||cal.days.includes(today)&&
    (closeDue(today,now)&&!d.plan?.confirmed?.[today]||now>at(today,true)+2*36e5&&d.date<today&&!d.briefs?.some(b=>b.label==='Intradiario'&&b.session===today&&Date.parse(b.stamp)<=now))
 }
 function recap(cal){
  const p=calendarData(),last=p.days.length-1,closed=[],live=[]
  let missing=0,waiting=0,omitted=0
  for(const x of cal.items){
   if(at(x.entry,true)>Date.now())continue
   if(x.roll){
    if(x.unknown||x.settledPending)missing++
    for(const t of x.move?.sold||[])closed.push({day:x.entry,gain:t.gain})
    for(const t of x.finalSales||[])closed.push({day:x.exit,gain:t.gain})
    if(cal.active.includes(x)&&!cal.items.some(y=>y.unknown&&y.part===x.part&&y.signal>x.signal)){
     for(const t of x.held||[]){
      const quote=markLot(p,t,x)
      if(!quote){waiting++;continue}
      live.push(quote.net-t.amount-t.feeIn)
     }
    }
    if(x.state==='Omitido')omitted++
    continue
   }
   if(x.parked)continue
   if(!x.syms||x.ticket==null){
    if(x.unknown)missing++
    else omitted++
    continue
   }
   if(x.state==='Cerrado'){
    if(x.settled==null){missing++;continue}
    closed.push({day:x.exit,gain:x.settled-x.capital})
    continue
   }
   // Los importes abiertos son estimaciones al último cierre completo, netas de venta.
   const i=p.days.indexOf(x.entry)
   if(i<0){waiting++;continue}
   const ratios=x.syms.map(s=>p.entryPrices?.[last]?.[s]?.[1]/p.entryPrices?.[i]?.[s]?.[0])
   if(!ratios.every(v=>Number.isFinite(v)&&v>0)){waiting++;continue}
   live.push(Costs.value(x,x.ticket,ratios,Costs.fx(p,last))-x.capital*risk(x))
  }
  closed.sort((a,b)=>a.day.localeCompare(b.day))
  const series=[]
  let realized=0
  for(const x of closed){
   realized+=x.gain
   if(series.at(-1)?.day===x.day)series.at(-1).value=realized
   else series.push({day:x.day,value:realized})
  }
  return {series,realized,n:closed.length,positive:closed.filter(x=>x.gain>0).length,
    open:live.reduce((sum,v)=>sum+v,0),marked:live.length,waiting,missing,omitted,asof:p.days[last]}
 }
 function progress(cal){
  if(!cal)return ''
  const x=recap(cal)
  const pending=x.waiting+x.missing
  const metrics=stat('Neto realizado',x.n?usd(x.realized):'—')+
   stat('Abierto estimado',x.waiting?'Pendiente':x.marked?usd(x.open):'—')+
   stat('Resultados cerrados',x.n?x.n+' · '+pctHit(x.positive,x.n)+' positivas':'0')
  const history=x.series.length?'<div class="table scrollbook"><table><thead><tr><th>Fecha de venta</th><th>Neto del día</th><th>Neto acumulado</th></tr></thead><tbody>'+
   x.series.map((s,i)=>'<tr><td>'+date(s.day,true)+'</td><td>'+usd(s.value-(x.series[i-1]?.value||0))+'</td><td>'+usd(s.value)+'</td></tr>').reverse().join('')+'</tbody></table></div>':''
  return '<section class="card space"><div class="split"><h3>Evolución de mi suscripción</h3>'+tag('Desde '+date(cfg.subscribed||cfg.anchor,true))+'</div>'+
   '<div class="stats">'+metrics+'</div><p class="note">'+(pending?pending+' registros pendientes de precio o saldo. ':'')+
   (x.omitted?x.omitted+' entradas omitidas. ':'')+'Cada venta descuenta la comisión original de compra y la de venta. Mantener conserva la fecha de entrada y no genera comisiones ni beneficio realizado. Incluye los cambios del plan activo y excluye suscripciones finalizadas. Las posiciones abiertas se estiman al cierre del '+date(x.asof,true)+' descontando la venta.</p>'+history+'</section>'
 }
 function replayNote(){
  return cfg.anchor&&cfg.replayed?'<p class="note">Simulación recalculada con una entrada única desde la lista del '+date(cfg.anchor,true)+'. Los importes son simulados. Puedes descargar la configuración anterior en Mi historial.</p>':''
 }
 function teaser(){
  if(!cfg.anchor)return '<div class="planstrip"><div><div class="tag">Mi plan</div><b>¿Qué modelo encaja contigo?</b><p>Compara los modelos, revisa los gastos y suscribe una simulación para ver aquí tus próximas señales.</p></div>'+go('Plan','Comparar planes')+'</div>'
  const cal=calendar(calendarData(),cfg)
  if(!cal)return '<div class="planstrip">Calendario pendiente. '+go('Plan','Revisar mi plan')+'</div>'
  if(cal.roll)return '<div class="singlePlan">'+replayNote()+rotationCard(cal)+'</div>'
  const {upcoming:u,due,active,ready,today,stale}=cal
  const bought=active.filter(x=>x.entry===today)
  const canShow=ready&&!stale&&u.ticket!=null
  const x=recap(cal)
  const symbols=t=>'<strong title="'+esc(t.syms.join(' · '))+'">'+names(t.syms,t)+'</strong>'
  const title=due?'Vender al cierre de hoy':bought.length?'Entrada simulada en la apertura de hoy':canShow&&u.entry===today?'Comprar en la apertura de hoy':active.length?'Mantener · sin compra hoy':'Esperar · sin compra hoy'
  const source=canShow?'Lista fija del '+date(u.signal)+' · D+'+u.lag:'Cierre de selección · '+date(u.signal)
  const action=due?'<p>'+symbols(due)+' · '+fullTime(due.exit)+'</p>':''
  const entered=bought.map(t=>'<p>'+symbols(t)+' · '+usd(t.ticket)+' por valor · Venta el '+fullTime(t.exit)+'.</p>').join('')
  const hold=active.filter(t=>t!==due&&t.entry!==today)
  const positions=hold.map(t=>'<p>'+symbols(t)+' · Venta '+fullTime(t.exit)+'</p>').join('')
  const next=u.parked?'<p>La cartera sigue en efectivo. SPY por debajo o en su media de 200 sesiones. Próxima revisión el '+date(cal.items[cal.items.indexOf(u)+1]?.signal||u.exit,true)+'.</p>':canShow?symbols(u)+'<p>Toca un valor para ver por qué se eligió.</p><p>'+usd(u.ticket)+' por valor<br>Venta '+fullTime(u.exit)+'</p>':
   '<p>'+(stale?'Falta una actualización de cierre. No hay señal operativa disponible.':u.blocked?'Saldo insuficiente para las comisiones.':u.ticket==null?'Esperar el saldo de la venta anterior.':u.signal<today?'Sin confirmación. Si falta al abrir se omite la compra.':'Esperar la lista definitiva. Se omite la compra si falta al abrir.')+'</p>'
  return '<section class="planstrip todayplan"><div class="daygrid"><div><div class="kicker">Mi plan suscrito · Simulación</div><b>'+title+'</b>'+action+entered+
   (hold.length>2?'<details><summary>'+hold.length+' posiciones en cartera</summary>'+positions+'</details>':positions)+
   (!active.length?'<p>'+short(cfg)+' · '+usd(cfg.cash)+' iniciales</p>':'<p>'+short(cfg)+'</p>')+
   '</div><div><div class="kicker">'+source+'</div><b>'+(u.parked?'Sin compra':canShow?'Compra':'Apertura prevista')+' · '+fullTime(u.entry,true)+'</b>'+next+'</div></div>'+
   '<div class="dayfooter"><span>'+(x.n?'Realizado · '+usd(x.realized)+' en '+x.n+' cestas':'Sin cestas cerradas')+(x.marked&&!x.waiting?' · Abierto al '+date(x.asof)+' · '+usd(x.open):'')+(x.missing||x.waiting?' · Valoración pendiente':'')+'</span>'+
   '<div class="actions">'+go('Seguimiento','Mi historial')+go('Plan','Gestionar plan')+'</div></div></section>'
 }
 function context(route,day=d.date,cash=false,pending=false){
  if(!cfg.anchor)return 'Sin plan activo. Elige uno en Mi plan para seguirlo.'
  if(route!==cfg.route)return 'Estás explorando. Tu suscripción sigue en '+cfg.route+'.'
  const cal=calendar(calendarData(),cfg)
  if(!cal)return 'Consulta tu calendario en Mi plan.'
  const u=cal.upcoming
  if(u.signal!==day)return 'Tu próximo turno usa la lista del '+date(u.signal,true)+'.'
  if(cal.roll)return cal.ready?'Es tu revisión. Consulta en Hoy qué mantener, vender y comprar.':'La renovación espera datos confirmados.'
  if(cash)return 'Coincide con tu revisión.'
  if(pending||!cal.ready||cal.stale||u.ticket==null)return 'Consulta el estado de tu cartera en Mi plan antes de interpretar una entrada.'
  return 'Tu plan usa el Top '+count(cfg)+' de esta lista el '+date(u.entry,true)+'.'
 }
 function ledger(rows){
  if(!rows.length)return ''
  return '<div class="table planagenda"><table><thead><tr><th>Modelo</th><th>Presupuesto</th><th>Por activo</th><th>Selección</th><th>Compra</th><th>Venta</th><th>Lista confirmada</th></tr></thead><tbody>'+
   rows.map(x=>{
    const cell=(key,txt)=>'<td data-key="'+key+'">'+txt+'</td>'
    return '<tr>'+cell('Modelo',esc(x.route)+(x.legacy?' · anterior':'')+'<small>'+x.state+(x.settledPending?' · pendiente de precio':x.late?' · saldo tardío':'')+(x.age?' · '+x.age+'/15':'')+'</small>')+
     cell('Presupuesto',x.capital==null?'Saldo al vencer':usd(x.capital)+(x.settled!=null?'<small>Final '+usd(x.settled)+'</small>':''))+
     cell('Por activo',x.parked?'Sin orden':x.ticket==null?'Pendiente':count(x)+' × '+usd(x.ticket))+
     cell('Lista al cierre',date(x.signal))+cell('Apertura',x.parked?'—':fullTime(x.entry,true).replace(' Madrid',''))+
     cell('Cierre 15',x.parked?'—':fullTime(x.exit).replace(' Madrid',''))+cell('Cesta',x.syms?names(x.syms,x):'—')+'</tr>'
   }).join('')+'</tbody></table></div>'
 }
 function agenda(p){
  const cal=p.cal
  if(!cal)return '<p class="warning">'+(p.invalid?'Esa apertura ya no está disponible. Elige otra fecha.':'Calendario no disponible. Revisa la hora del dispositivo.')+'</p>'
  if(cal.roll)return '<div class="rotationPreview">'+rotationCard(cal,!cfg.anchor||dirty())+rotationLedger(cal)+'</div>'
  const {upcoming:u,active,ready,stale,items}=cal
  const [title,note]=status(cal)
  const rec=advanced(u)?d.plan?.confirmed?.[u.signal]?.research:null
  const reason=rec?.sourceDay?'<p class="note">Listas de origen del '+date(rec.sourceDay,true)+' · Decisión del '+date(u.signal,true)+(u.route.startsWith('Selector')?' · '+(rec.row?.[5]?'Retroceso':'Consenso')+' (ventaja media del retroceso en 126 cestas vencidas '+pc(rec.row?.[4]||0,2)+')':'')+(u.route.endsWith('defensivo')?' · SPY '+(rec.row?.[3]?'por encima de':'en o por debajo de')+' la media de 200 sesiones':'')+'.</p>':''
  const rows=items.slice(items.indexOf(u),items.indexOf(u)+3)
  const history=items.filter(x=>x.state==='Cerrado'||x.state==='Omitido'||x.state==='Saldo pendiente'||(x.parked&&at(x.entry,true)<=Date.now())||(x.state==='Sin saldo'&&at(x.entry,true)<=Date.now()))
  const held=active.flatMap(x=>x.syms)
  const same=[...new Set(held.filter((x,i)=>held.indexOf(x)!==i||u.syms?.includes(x)))]
  const dates=u.parked?[['Filtro activado',date(u.signal,true)],['Turno en efectivo',date(u.entry,true)],['Siguiente decisión',date(items[items.indexOf(u)+1]?.signal||u.exit,true)]]:[['D+0 · Lista fija',fullTime(u.signal)],['D+'+u.lag+' · Compra',fullTime(u.entry,true)],['Venta al cierre 15',fullTime(u.exit)]]
  return '<section class="card planstatus" data-next-entry="'+u.entry+'"><div class="split"><div class="tag">'+(cfg.anchor&&!dirty()?'Plan activo · simulación':'Vista previa · sin aplicar')+'</div>'+tag(u.route,'warn')+'</div>'+
   '<h2>'+title+'</h2><p>'+note+'</p>'+reason+
   (active.length?'<div class="nowbox"><div class="tag">Ya en cartera · seguimiento simulado</div>'+active.map(x=>'<div class="held"><div>'+names(x.syms,x)+'<small>'+esc(x.route)+' · Sesión '+x.age+'/15'+(x.capital!=null?' · '+usd(x.capital):'')+'</small></div><div>Salida <br>'+fullTime(x.exit)+'</div></div>').join('')+'</div>':'')+
   '<div class="tag">Próximo turno · Entrada única</div><div class="plansteps">'+dates.map(([t,v])=>'<div><small>'+t+'</small><b>'+v+'</b></div>').join('')+'</div>'+
   (ready&&!stale?'<div class="allocation">'+u.syms.map(s=>'<div>'+names([s],u)+'<span>'+(u.ticket!=null?usd(u.ticket):'Pendiente')+'</span></div>').join('')+'</div>':'')+
   '<p class="note">'+(u.parked?'El saldo se conserva sin gastos.':u.ticket==null?'El importe de la renovación depende del saldo al vencimiento.':usd(u.capital)+' disponibles para '+count(u)+(count(u)===1?' activo de ':' activos de ')+usd(u.ticket)+' y '+usd(u.capital*risk(u)-count(u)*u.ticket)+' de gastos de compra.')+'</p></section>'+
   '<section class="card"><div class="split"><h3>Calendario de tu capital</h3>'+tag(usd(draft.cash)+' iniciales')+'</div>'+
   '<p class="note">Cada fila muestra una entrada y su vencimiento. El día de compra es la sesión 1. Horas de Madrid.</p>'+ledger([...active,...rows])+
   (same.length?'<p class="note gold">'+esc(same.join(', '))+' se repite. Cada compra mantiene su propia fecha de venta.</p>':'')+
   '<p class="note">La lista se fija al cierre indicado y se mantiene hasta la apertura elegida. El saldo vuelve a estar disponible al vender. Si se repite un valor en la nueva cesta, la venta y la siguiente compra tienen comisión. Si falta confirmación en la apertura, se omite esa entrada.</p>'+
   (history.length?'<details><summary>Entradas anteriores · '+history.length+'</summary>'+ledger(history.slice().reverse())+'</details>':'')+'</section>'
 }
 function ranges(p){
  const last=p.days.at(-1)
  const out={'Desde 2024':{start:d.reports.recent.start,end:last},'2018–2023':{start:d.reports.control.start,end:p.days.findLast(day=>day<'2024-01-01')},'Desde 2018':{start:d.reports.full.start,end:last}}
  const years=[...new Set(p.days.map(x=>x.slice(0,4)))].reverse()
  for(const yr of years){
   const ds=p.days.filter(x=>x.startsWith(yr))
   if(ds.length>30)out['Desde '+yr]={start:ds[0],end:last}
  }
  return out
 }
 function pctHit(n,t){return t?fmt(n/t*100,1)+' %':'—'}
 function summaryNums(x,c){
  return '<div class="summarynums">'+[
   ['Capital final',usd(c.cash*(1+x.total))],['Rentabilidad neta',pct(x.total)],['Frente a SPY',signed((x.total-x.ref)*100)+' pp'],
   ['Caída máxima',pc(x.dd)],['Cestas positivas',pctHit(x.won,x.closed)],['Ventas con beneficio',pctHit(x.hits,x.trades)],
   ['Comisiones pagadas',usd(x.fees)],['Órdenes',x.orders],['Ciclos completos',x.closed]
  ].map(([k,v])=>stat(k,v)).join('')+'</div>'
 }
 const palette=['#78c8ff','#e9c27e','#6de0ac','#ed9996','#c3a0fa','#abbcb7']
 const badge=i=>'<i aria-hidden="true" style="background:'+palette[i]+'"></i>'
 function sizePanel(p,c,range,lag,periods,menu,subscribe){
  const rows=Delay.sizes(p,c,range,lag)
  if(!rows.length)return ''
  const max=counts[c.route],selected=count(c),choice=rows[selected-1].sim
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end)
  const dates=p.days.slice(a,b+1),spy=p.spy.slice(a,b+1).map(z=>100*z/p.spy[a])
  let peak=100,dd=0
  for(const z of spy){peak=Math.max(peak,z);dd=Math.min(dd,z/peak-1)}
  const spyNet=spy.at(-1)/100-1
  const keys=['2018–2023','Desde 2024','Desde 2018']
  const history=keys.map(key=>{
   const r=periods[key]
   return [...rows.map(row=>{
    if(r.start===range.start&&r.end===range.end)return row.sim?.total
    return test(p,{...c,limit:row.k===max?0:row.k},r,c.parts,lag)?.total
   }),p.spy[p.days.indexOf(r.end)]/p.spy[p.days.indexOf(r.start)]-1]
  })
  const paths=rows.filter(t=>t.sim).map(t=>({k:t.k,line:t.curve,label:'Top '+t.k,color:palette[t.k-1]}))
  paths.push({k:0,line:spy,label:'SPY',color:palette[5]})
  // Último trazo visible sobre los demás. La tabla y el cursor conservan los colores.
  const lines=paths.map(t=>t.line),labels=paths.map(t=>t.label),colors=paths.map(t=>t.color)
  probe={dates,lines,labels,cash:c.cash,colors}
  const chart='<div id="planplot" class="chartbox">'+graph(lines,dates,labels,'plan',{colors,selected:'Top '+selected})+
   '<input id="scrub" aria-label="Recorrer los saldos diarios" type="range" min="0" max="'+(dates.length-1)+'" value="'+(dates.length-1)+'"><div class="quotestrip" id="quotestrip">'+quote(dates.length-1)+'</div></div>'
  const name=k=>'<button type="button" class="topname" data-limit="'+k+'" aria-pressed="'+(k===selected)+'">'+badge(k-1)+'Top '+k+(selected===k?' ✓':'')+'</button>'
  const tab=(headers,make,bench)=>'<div class="topgrid"><table><thead><tr><th>Cesta</th>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(t=>'<tr class="'+(selected===t.k?'chosen':'')+'" data-size-row="'+t.k+'"><td>'+name(t.k)+'</td>'+make(t)+'</tr>').join('')+
    (bench?'<tr class="bench"><td>'+badge(5)+'SPY</td>'+bench+'</tr>':'')+'</tbody></table></div>'
  const cells=xs=>xs.map(x=>'<td>'+x+'</td>').join('')
  const money=n=>fmt(n,0)+' $'
  const profits=tab(['Neto','Caída máx.','Órdenes'],({sim:x})=>x?cells([pct(x.total,2),pc(x.dd,2),x.orders]):'<td colspan="3">Saldo insuficiente</td>',cells([pct(spyNet,2),pc(dd,2),'—']))
  const periodCells=i=>cells(history.map(h=>h[i]==null?'—':pct(h[i],2)))
  const historic=tab(['2018–23','Desde 2024','Desde 2018'],t=>periodCells(t.k-1),periodCells(max))
  const costs=tab(['Bruto','Neto','Órdenes','Gastos'],({sim:x,gross:g})=>x?cells([pc(g.total,1),pc(x.total,1),x.orders,money(x.fees)]):'<td colspan="4">Saldo insuficiente</td>')
  const detail=rows.slice(0,-1).map(({k,mean,ci,sim,wins,n})=>'<p>Top '+k+' · '+(!sim||!rows.at(-1).sim?'Sin comparación viable':wins+' de '+n+' inicios mejores. Diferencia media por señal de '+signed(mean*100,3)+' pp'+(ci?' · intervalo de '+signed(ci[0]*100,3)+' a '+signed(ci[1]*100,3)+' pp':' · muestra corta'))+'</p>').join('')
  const against=choice&&rows.at(-1).sim&&selected!==max?' Frente al Top '+max+' son '+signed(100*(choice.total-rows.at(-1).sim.total),2)+' pp netos y '+usd(rows.at(-1).sim.fees-choice.fees)+' de diferencia en comisiones (cesta completa menos elegida).':''
  const title='<div class="split charttitle"><div><h3>Rentabilidad acumulada · Entrada única</h3><small>'+date(range.start,true)+' – '+date(range.end,true)+'</small></div>'+menu+'</div>'
  return '<section class="card race">'+title+'<div class="racegrid"><div>'+chart+'</div><div>'+profits+
   '<p class="note">Toca una fila para elegir tu cesta. Top 2 empieza con dos posiciones iguales. Los pesos cambian al mantener valores repetidos.</p></div></div>'+
   (choice?'<div class="picked" aria-live="polite"><div><small>'+c.route+' · Top '+selected+' · D+'+lag+'</small><b>'+usd(c.cash*(1+choice.total))+'</b></div><div><small>Neto</small><b>'+pct(choice.total,2)+'</b></div><div><small>Cestas positivas</small><b>'+pctHit(choice.won,choice.closed)+'</b></div><div><small>Gastos</small><b>'+usd(choice.fees)+'</b></div></div>':'<p class="warning">El tamaño elegido agota el saldo en este periodo. Prueba otra fila o revisa los gastos.</p>')+
   '<p class="note">Rentabilidad simulada en USD con reinversión. SPY se mantiene sin gastos. La caída máxima se mide al cierre.'+against+'</p>'+(choice&&typeof Strategies!=='undefined'?Strategies.savings(choice):'')+'</section>'+subscribe+
   '<div class="evidence"><section class="card"><h3>Rentabilidad por periodos</h3>'+historic+'<p class="note">Cada columna empieza con '+usd(c.cash)+' y reinicia el calendario. Los tres intervalos son fijos. El desglose anual de la curva elegida se muestra en Cartera continua.</p></section>'+
   '<section class="card"><h3>Coste de cada cesta</h3>'+costs+'<p class="note">'+(historyStart?'Desde '+date(historyStart,true):span)+' · Compras y ventas, redondeadas al dólar. La comisión variable depende del capital negociado. Menos valores implican más concentración.</p></section></div>'+
   '<details class="evidencenote"><summary>¿Se mantiene la ventaja al cambiar la fecha inicial?</summary><p>Comparamos cada tamaño con el Top '+max+' en los mismos inicios viables, siempre en D+'+lag+'. Los calendarios se solapan. Usamos '+rows[0].samples+' señales diarias con presupuesto fijo para estimar la diferencia por señal. Los intervalos aproximados del 95 % usan 29 retardos, sin corrección por probar múltiples variantes. Si incluyen cero, la mejora es incierta.</p>'+detail+'</details>'
 }
 function analysis(state){
  const subscribe='<div id="allocation">'+allocation(state)+'</div>'
  const p=d.plan,c=draft
  if(!p?.entryPrices)return subscribe+'<section class="card">Pendiente de la edición con precios por apertura. Recarga la página en unos minutos.</section>'
  const periods=ranges(p),preset=periods[span]||periods['Desde 2024']
  const range={...preset,start:historyStart||preset.start}
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end),v=c.lag
  const menu='<select id="planrange" aria-label="Periodo de simulación">'+Object.keys(periods).map(k=>'<option '+(span===k?'selected':'')+'>'+k+'</option>').join('')+'</select>'
  const filter='<label class="datepick">Primera señal del estudio <input type="date" id="historyDay" min="'+preset.start+'" max="'+p.days[b-29]+'" value="'+range.start+'"></label>'
  const m=Delay.compare(p,c,range,v)
  if(!m)return subscribe+'<section class="card">'+menu+filter+'<p>Faltan señales con las 15 alternativas completas. Elige un periodo más amplio.</p></section>'
  const comparison=m.arms[v-1],baseCase=m.arms[0]
  const choose='<div class="planvariants">'+m.arms.map(t=>'<button data-offset="'+t.lag+'" aria-pressed="'+(t.lag===v)+'" class="'+(t.mean>=0?'up':'down')+'"><small>D+'+t.lag+'</small>'+pc(t.mean,2)+'</button>').join('')+'</div>'
  const cal=state.cal,u=cal?.upcoming
  const signal=u?cal.days.indexOf(u.signal):-1
  const example=signal>=0&&cal.days[signal+v+14]?'<div class="entrybudget"><small>Ejemplo de tu calendario · '+date(u.signal,true)+' · D+0</small><b>'+(u.syms?esc(u.syms.join(' · ')):'Lista pendiente de confirmar')+'</b><p>Se mantienen los mismos títulos. '+(v===1?'':'D+1 sería el '+date(cal.days[signal+1])+'. ')+'En D+'+v+' la compra sería el '+fullTime(cal.days[signal+v],true)+' y la sesión 15 termina el '+fullTime(cal.days[signal+v+14])+'.</p></div>':''
  const note=v===1?'D+1 es la primera apertura tras la selección. Los demás botones prueban esa misma cesta más tarde.':
    'D+'+v+' frente a D+1 · '+signed(m.diff*100,3)+' puntos de diferencia media por cesta. '+(m.interval?'Intervalo aproximado del 95 % de '+signed(100*m.interval[0],3)+' a '+signed(100*m.interval[1],3)+' puntos. '+(m.interval[0]<=0&&m.interval[1]>=0?'Los datos son compatibles con una diferencia nula.':'Es una comparación exploratoria entre muchas posibles.'):'La muestra es corta para estimar la incertidumbre.')
  const pair='<div class="summarynums">'+stat('D+1 · media neta',pct(baseCase.mean,2))+(v===1?'':stat('D+'+v+' · media neta',pct(comparison.mean,2)))+stat('Cestas positivas',pctHit(comparison.win,1))+
    (v===1?'':stat('Compra más barata',pctHit(comparison.cheap,1))+stat('Precio medio vs. D+1',pc(comparison.move,2))+stat('Mejor retorno que D+1',pctHit(comparison.better,1)))+'</div>'
  const byYear=v===1?'':'<details><summary>Comparar demoras por año de señal</summary><div class="table"><table><thead><tr><th>Año</th><th>Listas</th><th>D+1</th><th>D+'+v+'</th><th>Diferencia</th></tr></thead><tbody>'+Object.entries(m.byYear).map(([yr,x])=>'<tr><td>'+yr+'</td><td>'+x.n+'</td><td>'+pct(x.base/x.n,2)+'</td><td>'+pct(x.selected/x.n,2)+'</td><td>'+signed(100*(x.selected-x.base)/x.n,3)+' pp</td></tr>').join('')+'</tbody></table></div></details>'
  const sizes=sizePanel(p,c,range,v,periods,menu,subscribe)
  const hd='<details class="card simulation" id="waitStudy"><summary>¿Compensa esperar? · D+1 a D+15</summary>'+
   '<p class="note">'+c.route+' · Estudio independiente, con compra y venta completa para aislar el efecto de la demora. Se fija el Top '+count(c)+' de cada cierre. Comparamos las siguientes 15 aperturas y mantenemos la cesta 15 sesiones desde cada compra.</p>'+
   '<div class="tag">Media neta por cesta · '+m.rows.length+' señales diarias</div>'+choose+example+
   '<p class="note">'+note+'</p>'+pair+'<p class="note">Del '+date(range.start,true)+' al '+date(range.end,true)+'. Las señales se solapan. Esta media por operación se calcula con el mismo capital inicial, sin capitalizar.</p>'+
   byYear+'<details><summary>Fechas, precios y método</summary>'+filter+
   '<p>Se incluyen las listas reconstruidas entre '+date(p.days[m.indices[0]],true)+' y '+date(p.days[m.indices.at(-1)],true)+' con tiempo para que venza incluso D+15. Se excluyeron '+m.missing+' listas por precios incompletos. Si la fecha elegida no tiene sesión se usa la siguiente.</p><p>Compra más barata mide cuántas veces bajó el precio medio relativo de los mismos títulos frente a la primera apertura, con igual peso inicial y ajuste por dividendos y desdoblamientos. La rentabilidad usa pesos iguales en cada compra. También cambia la fecha de salida. El intervalo de la diferencia emplea Newey-West con 29 retardos, sin ajuste por probar múltiples demoras.</p></details>'+
   '<p class="note">Una demora cambia la vista previa. Se guarda al confirmar la suscripción.</p></details>'
  const book=[],base=[100],gross=[100],first=[100]
  const x=test(p,c,range,c.parts,v,base,book)
  if(!x)return sizes+hd+'<p class="warning">El saldo no cubre los gastos de la cartera. Revisa las tarifas.</p>'
  const y=test(p,c,range,c.parts,1,first)
  const g=test(p,{...c,flat:0,rate:0,minEUR:0},range,c.parts,v,gross)
  const altLines=[base,p.spy.slice(a,b+1).map(z=>100*z/p.spy[a])],altLabels=['Top '+count(c)+' · D+'+v,'SPY']
  if(y&&v!==1){altLines.push(first);altLabels.push('Mismas cestas D+1')}
  if(g&&(c.flat||c.rate||c.minEUR)){altLines.push(gross);altLabels.push('D+'+v+' sin gastos')}
  const rival=c.route==='Tendencia'?'Adaptativo':'Tendencia'
  const other=test(p,{...c,limit:0,route:rival},range,c.parts,v)
  const detail=typeof Strategies!=='undefined'?Strategies.history(p,x):'<details><summary>Ver las '+book.length+' cestas y sus fechas</summary><div class="table scrollbook"><table><thead><tr><th>Señal</th><th>Valores fijos</th><th>Compra D+1</th><th>Compra D+'+v+'</th><th>Venta D+'+v+'</th><th>Inicial</th><th>Final</th><th>Neto</th></tr></thead><tbody>'+
    book.filter(t=>t.value!=null).reverse().map(t=>'<tr><td>'+p.days[t.signal]+'</td><td>'+esc(t.syms.join(' · '))+'</td><td>'+p.days[t.signal+1]+'</td><td>'+p.days[t.start]+'</td><td>'+p.days[t.end]+'</td><td>'+usd(t.capital)+'</td><td>'+usd(t.value)+'</td><td>'+pct(t.value/t.capital-1)+'</td></tr>').join('')+'</tbody></table></div></details>'
  return sizes+'<div class="card space">'+Delay.annualTable(p,a,x,c)+'</div><div class="agenda10" id="agenda10">'+agenda(state)+message()+'</div>'+hd+
   '<details class="card simulation" id="planBreakdown"><summary>Resultados del Top '+count(c)+' · D+'+v+' y operaciones históricas</summary><p class="note">'+usd(c.cash)+' · '+short(c)+' · Una señal '+interval(c.parts)+'. La cartera conserva los valores repetidos y reinvierte el importe neto de las ventas.</p>'+
   summaryNums(x,c)+'<div class="chartbox">'+graph(altLines,p.days.slice(a,b+1),altLabels)+'</div><p class="note">SPY '+pct(x.ref)+(y&&v!==1?' · Misma cartera en D+1 '+pct(y.total):'')+(other?' · '+rival+' completo en D+'+v+' '+pct(other.total):'')+' · '+x.won+' de '+x.closed+' cestas ganan. '+x.hits+' de '+x.trades+' ventas generan un beneficio neto.</p>'+
   detail+
   '<details><summary>Cómo se simula la cartera</summary><p>La entrada se hace de una vez. Cada 15 sesiones se compara la cartera con la nueva lista al llegar a la apertura elegida. Las coincidencias conservan las unidades. Las bajas se venden y el saldo neto se divide entre las altas. La simulación supone reinversión simultánea y asume el riesgo de la noche.</p><p>El gráfico valora posiciones abiertas al cierre descontando una venta hipotética. Las comisiones pagadas solo reflejan las órdenes efectuadas. SPY incluye dividendos y se mantiene sin gastos. Se admiten fracciones, sin impuestos ni coste de divisa. El universo tiene sesgo de supervivencia. Elegir la demora a posteriori puede sobreajustar los resultados.</p></details></details>'
 }
 function quote(i){
  return '<b>'+date(probe.dates[i],true)+'</b>'+probe.lines.map((l,j)=>'<span style="color:'+probe.colors[j]+'">'+probe.labels[j]+' · '+usd((probe.bases?.[j]??probe.cash)*l[i]/100)+'</span>').join('')
 }
 function cursor(i){
  if(!probe)return
  const p=document.querySelector('#planpointer')
  if(!p)return
  const j=Math.min(probe.dates.length-1,Math.max(0,Math.round(i)))
  p.setAttribute('d','M'+(50+543*j/(probe.dates.length-1))+' 19v169')
  document.querySelector('#quotestrip').innerHTML=quote(j)
  document.querySelector('#scrub').value=j
  if(probe.read){
   const row=probe.read(j)
   document.querySelector('#through').textContent=row.date
   document.querySelector('#windowRows').innerHTML=row.data
   document.querySelector('#windowStats').innerHTML=row.stats
  }
 }
 function choices(field,values,selected){
  return '<div class="pchoices">'+values.map(([k,name,caption])=>'<button type="button" aria-pressed="'+(k===selected)+'" data-'+field+'="'+k+'">'+name+(caption?'<small>'+caption+'</small>':'')+'</button>').join('')+'</div>'
 }
 const field=(k,txt,min,max)=>'<label>'+txt+'<input id="budget-'+k+'" name="'+k+'" type="number" inputmode="decimal" step="any" min="'+min+'" max="'+max+'" required value="'+Number(draft[k])+'"></label>'
 // Solo listas fechadas, independientes de la reconstrucción y de la cartera local.
 function record(c){
  const p=d.plan,k=c.route
  const days=p.days,lag=advanced(c)?1:c.lag||1
  let published=0,settled=0
  for(const [day,snap] of Object.entries(p.confirmed||{})){
   const stamp=Date.parse((family.is(k)?snap.family:advanced(c)?snap.research:snap)?.stamp)
   const list=snap[k],i=days.indexOf(day)
   if(i<0||!Array.isArray(list)||!Number.isFinite(stamp)||stamp>Date.now())continue
   const entry=days[i+lag]||snap.entries?.[lag],exit=days[i+lag+14]
   if(entry&&stamp>=at(entry,true))continue
   published++
   if(exit&&list.length&&p.fills&&Delay.settled(p,day,entry,exit,list))settled++
  }
  const msg=!published?'Aún sin listas confirmadas.':published+' listas confirmadas. '+(settled?settled+' con cierre documentado a 15 sesiones. Las listas pueden solaparse.':'Aún sin cestas con cierre documentado a 15 sesiones.')
  return '<div class="ruletext" id="publishedRecord"><b>'+k+' · Registro de señales</b><br>'+msg+' Se excluyen las listas tardías. Ver detalle en Seguimiento. No son operaciones reales.</div>'
 }
 function editor(){
  const c=draft
  return '<form id="planform" class="card setup">'+
   (family?'<div class="strategybar current"><div><div class="kicker">Modelos originales</div>'+choices('strategy',family.original.map(k=>[k,k]),c.route)+'</div>'+
    '<div><div class="kicker">Experimentales · Sin ventaja demostrada</div>'+choices('strategy',family.experiments.map(k=>[k,k]),c.route)+'</div></div>':
   '<div class="strategybar"><div><div class="kicker">Personalizables</div>'+choices('strategy',[['Adaptativo','Adaptativo',''],['Tendencia','Tendencia','']],c.route)+'</div>'+
   (extra.length?'<div><div class="kicker">Parejas · D+1</div>'+choices('strategy',extra.map(k=>[k,k,'']),c.route)+'</div>':'')+'</div>')+
   (advanced(c)?'<p class="note"><b>'+c.route+'.</b> '+Strategies.explainer(c.route)+' La pareja se fija al cierre. La simulación aplica los cambios en la siguiente apertura (D+1).</p>':'')+
   '<p class="note"><b>Entrada única · Revisión cada 15 sesiones.</b> Cuando corresponde invertir, se utiliza el 100 % del saldo disponible, gastos incluidos. La simulación mantiene las posiciones repetidas sin reajustar su peso y reparte el importe neto de las ventas entre las nuevas. Si la lista no cambia, no hay órdenes.</p>'+
   (typeof Methods==='undefined'?'':Methods.guideLink(c.route,'Cómo funciona '+c.route+' · Guía de los métodos'))+
   '<div class="plancontrols simplecontrols" '+(advanced(c)?'style="display:none"':'')+'>'+
   '<label>Apertura simulada<select id="entryLag">'+Array.from({length:15},(_,j)=>'<option value="'+(j+1)+'" '+(c.lag===j+1?'selected':'')+'>D+'+(j+1)+' · '+(j+1)+'.ª apertura</option>').join('')+'</select></label>'+
   '<div><div class="label">Valores en la cesta</div>'+choices('limit',Array.from({length:counts[c.route]},(_,i)=>[i+1,''+(i+1),'']),count(c))+'</div></div>'+
   '<details id="tariffs" '+(feesOpen?'open':'')+'><summary id="tariffSummary">'+tariffText()+'</summary><div class="feesline">'+field('cash','Capital inicial en USD',.01,1e9)+field('minEUR','Mínimo por orden (€)',0,1e6)+field('rate','Variable por orden (%)',0,99)+'</div><p class="note">'+(advanced(c)?'Si hay entrada, se utiliza el saldo disponible.':c.route==='Adaptativo'?'El ranking combina tendencia, persistencia, rotación, retrocesos y aprendizaje automático.':'Se ordenan los avances a 20 y 60 sesiones ajustados por volatilidad.')+' El capital se distribuye por igual entre los valores en una única apertura. El día de compra es la primera de las 15 sesiones de cartera.</p></details></form>'
 }
 function tariffText(){
  return 'Capital y gastos · '+usd(draft.cash)+' · '+Costs.label(draft)
 }
 function allocation(p){
  const c=draft,s=sizing(c),u=p.cal?.upcoming
  const cycle=u?.ticket!=null?2*count(u)*Costs.charge(u,u.ticket,Costs.spot(d.plan)):null
  if(err||!s.ok)return '<p class="warning" role="alert">'+(err||'El capital no cubre los gastos. Revisa las comisiones.')+'</p>'
  const active=cfg.anchor&&!dirty()
  const dateMenu=p.options?'<label class="datepick">Cierre de selección<select id="startDay"><option value="">'+(cfg.anchor&&p.active&&!p.reset?'Mantener · '+date(p.active.upcoming.signal,true):'Primer cierre disponible')+'</option>'+p.options.filter(day=>at(p.fresh.days[p.fresh.days.indexOf(day)+c.lag],true)>Date.now()).map(day=>'<option value="'+day+'" '+(day===pickDay?'selected':'')+'>'+date(day,true)+'</option>').join('')+'</select></label>':''
  const changeText=p.active?.waiting?'Espera a que se registre la apertura antes de cambiar el plan.':p.reset?(p.active.active.length&&count(cfg)!==count(draft)?'Al cambiar el número de valores se reinicia la cartera. ':'')+'Nuevo calendario con el capital indicado. '+(p.active.active.length?'Arranca después de la última venta pendiente. ':''):'El cambio se aplica desde la próxima entrada. Las posiciones anteriores mantienen sus condiciones.'
  if(advanced(c)&&!d.plan?.plus)return '<p>La suscripción estará disponible cuando se publique la primera edición completa.</p>'
  const upcoming=rolling(c)&&u?'<p>'+date(u.signal,true)+' · '+(u.parked?'Efectivo':u.syms?esc(u.syms.join(' · ')):'Lista pendiente')+'<br>Apertura '+fullTime(u.entry,true)+' · Siguiente lista '+fullTime(p.cal.days[p.cal.days.indexOf(u.signal)+15])+'</p>':u?.parked?'<p>Decisión del '+date(u.signal,true)+' · Sin órdenes. El capital queda en efectivo.</p>':u?'<p>'+date(u.signal,true)+' · '+(u.syms?esc(u.syms.join(' · ')):'Lista pendiente')+'<br>Apertura '+fullTime(u.entry,true)+' · Salida '+fullTime(u.exit)+'</p>':'<p class="warning">Elige un cierre disponible.</p>'
  const ctrl=active?'<div class="split"><span class="up">Plan suscrito</span><button type="button" class="link" data-plan="stop">Finalizar</button></div><button class="secondary" data-tab="Portada">Ver en Hoy →</button>':
   '<button type="submit" form="planform" data-open-date="'+(u?.entry||'')+'" class="primary" '+(!u||p.cal.stale||p.active?.waiting?'disabled':'')+'>'+(cfg.anchor?'Actualizar mi suscripción':'Suscribir este plan')+'</button>'
  return '<section class="card signup"><div><div class="kicker">'+(active?'Suscripción activa':'Tu selección · vista previa')+'</div><h3>'+short(c)+'</h3>'+
   '<b>'+usd(c.cash)+' iniciales · '+(u?.parked?(u.actions?.sell.length?'Pasar a efectivo':'Sin compra'):u?.ticket!=null?count(u)+' × '+usd(u.ticket):rolling(c)?'Renovación sin recompras':'Saldo pendiente')+'</b>'+upcoming+
   (advanced(c)?'<p class="note">'+usd(c.cash/2)+' de presupuesto inicial por valor si hay entrada, comisión incluida. Las listas diarias entre dos decisiones no generan órdenes.</p>':'')+
   '<p class="note">En cada compra y cada venta se cobra el mayor entre el porcentaje y el mínimo. Se usa el EUR/USD de la sesión cuando está disponible y el último cambio en los demás casos. Estimación para próximas órdenes a '+fmt(Costs.spot(d.plan),4)+' $ por euro.'+(c.rate&&c.minEUR?' El mínimo se aplica hasta '+fmt(100*c.minEUR/c.rate,2)+' € por orden.':'')+'</p>'+
   (rolling(c)?'<p class="note">Una lista '+interval(c.parts)+' · '+(u?.ticket!=null?count(u)+(count(u)===1?' compra · ':' compras · ')+usd(cycle/2)+' de gastos estimados. ':'')+'De 0 a '+(2*count(c))+' órdenes por revisión. Se supone reinversión en la misma apertura y se asume el riesgo de mantener las posiciones durante la noche.</p>':'<p class="note">Señal '+interval(c.parts)+' · '+(u?.parked?'0 órdenes y 0 $ de gastos en este ciclo.':s.orders+' órdenes por ciclo completo · '+(c.parts===1&&cycle==null?'Gastos pendientes del saldo.':usd(c.parts===1?cycle:s.cost*c.parts)+' de gastos a precios y cambio constantes.'))+'</p>')+
   (cfg.anchor&&dirty()?'<p class="note gold">'+changeText+'</p>':'')+'</div><div>'+dateMenu+ctrl+
   '<p class="note">Seguimiento simulado en este navegador. Sin órdenes ni avisos externos.</p></div></section>'+
   (noticeText?'<p class="note gold" role="status">'+noticeText+'</p>':'')
 }
 function top(){
  const changed=dirty()||!!err
  return '<div><div class="kicker">'+(changed?'Vista previa · sin aplicar':cfg.anchor?'Suscripción activa':'Simulador de cartera')+'</div><h2>Compara y elige tu plan</h2>'+
   (cfg.anchor?'<p class="note">Suscrito · '+short(cfg)+' · '+usd(cfg.cash)+' iniciales.</p>':'')+'</div><div class="actions">'+
   (changed?'<button class="link" data-plan="discard">'+'Deshacer'+'</button>':'')+'<button class="secondary" data-jump="allocation">'+(cfg.anchor?'Ver suscripción':'Ver mi selección')+' ↓</button></div>'
 }
 function publicRows(lag){
  const p=calendarData(),days=calendar(p,{...defaults,route:routes[0],parts:1,lag})?.days||p.days
  const rows=[]
  for(const [signal,snap] of Object.entries(p.confirmed).reverse()){
   const i=days.indexOf(signal)
   if(i<0)continue
   const entry=snap.entries?.[lag]||days[i+lag],exit=days[i+lag+14]
   for(const route of visible()){
    if(extra.includes(route)){
     if(lag!==1||!Number.isFinite(Date.parse(snap.research?.stamp)))continue
     if(route.endsWith('defensivo')&&snap[route]?.length===0)rows.push({signal,entry,exit,route,lag,state:'Liquidez',parked:true})
    }
    for(const [j,s] of (snap[route]||[]).entries()){
     const x=p.fills?.[entry]?.[s]
     const state=!entry?'Sin calendario':Date.parse(extra.includes(route)?snap.research.stamp:snap.stamp)>=at(entry,true)?'Omitido':Date.now()<at(entry,true)?'Previsto':x?.exit===exit&&exit?'Cerrado':exit&&Date.now()>=at(exit)?'Falta cierre':x?'En curso':'Falta apertura'
     rows.push({signal,entry,exit,route,lag,state,rank:j+1,syms:[s]})
    }
   }
  }
  return rows
 }
 function rotationOps(x,p){
  const m=x.move,snap=p.confirmed[x.signal],pub=advanced(x)?snap?.research:snap
  const actions=m?[...m.keep.map(t=>['Mantener',t]),...m.sold.map(t=>['Vender',t]),...m.bought.map(t=>['Comprar',t])]:[[x.state,{}]]
  if(m&&m.blocked)actions.push(['Sin saldo',{}])
  if(m&&!actions.length)actions.push([x.parked?'Liquidez':x.state,{}])
  if(x.finalSales)for(const t of x.finalSales)actions.push(['Salir al cierre',t])
  return actions.map(([action,t])=>{
   const buy=action==='Comprar',finish=action==='Salir al cierre',sell=action==='Vender'||finish,hold=action==='Mantener'
   const quote=p.rotation?.[x.entry]?.quotes?.[t.sym],end=p.fills?.[x.entry]?.[t.sym]
   const day=finish?x.exit:x.entry
   return {id:[x.uid||'local',x.route,x.signal,action,t.sym||'sin-orden'].join('-'),modelo:x.route,senal:x.signal,publicacion:pub?.stamp,origen_lista:pub?.sourceDay,
    ejecucion_github:pub?.source?.run,version:pub?.source?.code,demora:x.lag,parte:x.part,puesto:x.syms?.includes(t.sym)?x.syms.indexOf(t.sym)+1:null,
    valor:t.sym,estado:(x.stopped?'Archivado · ':'')+(m?action:x.state),compra:t.entry,venta_prevista:sell?day:null,apertura:t.open,
    observada:quote?.seen,cierre:sell?(finish?end?.close:quote?.open):null,sellado:sell?(finish?end?.sealed:quote?.seen):null,
    ejecucion_apertura:p.observations?.[p.rotation?.[t.entry]?.quotes?.[t.sym]?.seen]?.run,
    ejecucion_cierre:sell?p.observations?.[finish?end?.sealed:quote?.seen]?.run:null,
    bruto_pct:sell?100*(t.sale/t.amount-1):null,presupuesto_parte:x.capital,importe_usd:buy?t.amount:sell?t.sale:hold?0:null,
    fijo:x.flat,variable_pct:x.rate,minimo_eur:x.minEUR,eurusd_compra:t.buyFX,eurusd_venta:sell?(finish?x.finalFX:x.fx):null,
    gasto_compra:buy?t.feeIn:0,gasto_venta:sell?t.feeOut:0,beneficio_usd:sell?t.gain:null,neto_pct:sell?100*t.gain/(t.amount+t.feeIn):null,
    archivado:x.stopped,accion:action,fecha_accion:day,compra_original_usd:t.amount,comision_original_usd:t.feeIn,precio_accion:hold?null:finish?end?.close:quote?.open}
  })
 }
 function operations(rows){
  const p=calendarData()
  return rows.flatMap(x=>x.roll?rotationOps(x,p):(x.syms?.length?x.syms:['']).map(s=>{
   const snap=p.confirmed[x.signal],pub=advanced(x)?snap?.research:snap,fill=p.fills?.[x.entry]?.[s]
   const started=s&&x.state!=='Omitido'&&Date.now()>=at(x.entry,true)
   const done=started&&fill?.exit&&fill.exit===x.exit&&Number.isFinite(fill.gross)&&Date.now()>=at(x.exit)
   const personal=x.part!=null
   const buy=started&&personal&&x.ticket!=null?x.ticket:null
   const sale=done&&buy!=null?buy*(1+fill.gross):null
   const feeIn=buy!=null?Costs.charge(x,buy,Costs.fx(p,p.days.indexOf(x.entry))):null
   const feeOut=sale!=null?Costs.charge(x,sale,Costs.fx(p,p.days.indexOf(x.exit))):null
   const gain=sale!=null?sale-feeOut-buy-feeIn:null
   const key=[x.signal,x.route,'D'+x.lag,s||(x.parked?'liquidez':'omitida')].join('-')
   return {id:personal?[x.uid||'local',x.part,key].join('-'):key,modelo:x.route,senal:x.signal,publicacion:pub?.stamp,origen_lista:pub?.sourceDay,
    ejecucion_github:pub?.source?.run,version:pub?.source?.code,demora:x.lag,parte:x.part,puesto:s?snap?.[x.route]?.indexOf(s)+1:null,
    valor:s,estado:x.late?'Omitido por saldo tardío':x.settledPending&&!done?'Falta cierre':x.state,
    compra:x.parked?null:x.entry,venta_prevista:x.parked?null:x.exit,apertura:started?fill?.open:null,observada:started?fill?.seen:null,
    cierre:done?fill.close:null,sellado:done?fill.sealed:null,ejecucion_apertura:started?p.observations?.[fill?.seen]?.run:null,ejecucion_cierre:done?p.observations?.[fill.sealed]?.run:null,apertura_ajustada:done?fill.basis:null,cierre_ajustado:done?fill.adjusted:null,
    bruto_pct:done?100*fill.gross:null,presupuesto_parte:x.capital,importe_usd:buy,fijo:x.flat,variable_pct:x.rate,minimo_eur:personal?x.minEUR||0:null,eurusd_compra:buy==null?null:Costs.fx(p,p.days.indexOf(x.entry)),eurusd_venta:sale==null?null:Costs.fx(p,p.days.indexOf(x.exit)),
    gasto_compra:feeIn,gasto_venta:feeOut,beneficio_usd:gain,neto_pct:gain==null?null:100*gain/(buy+feeIn),archivado:x.stopped}
  }))
 }
 function personalRows(){
  const cal=cfg.anchor?calendar(calendarData(),cfg):null
  return [...(cal?.items||[]).filter(x=>at(x.entry,true)<=Date.now()).reverse(),...(cfg.archive||[])]
 }
 function download(name,content,type){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 function exportBook(personal){
  const rows=personal?operations(personalRows()).map(r=>({...r,simulacion:r.archivado?'Archivada':cfg.replayed?'Recalculada · entrada única':'Entrada única'})):Array.from({length:15},(_,j)=>operations(publicRows(j+1))).flat()
  if(!rows.length)return
  const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"'
  const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))]
  const csv=[keys.join(';'),...rows.map(r=>keys.map(k=>r[k]).map(x=>cell(typeof x==='number'?String(x).replace('.',','):x)).join(';'))]
  download('saints-'+(personal?'plan':'senales')+'-'+d.date+'.csv','\uFEFF'+csv.join('\r\n'),'text/csv;charset=utf-8')
 }
 function traceTable(rows,personal){
  if(!rows.length)return '<p class="note">Todavía no hay operaciones para mostrar.</p>'
  const value=x=>x==null?'—':usd(x)
  return '<div class="table scrollbook"><table><thead><tr><th>Valor · puesto</th><th>Modelo</th><th>Señal</th><th>Compra</th><th>Salida</th><th>Precio entrada</th><th>Precio salida</th><th>Bruto</th>'+(personal?'<th>Neto</th><th>Resultado</th>':'')+'<th>Estado</th><th>ID</th></tr></thead><tbody>'+
   operations(rows).map(r=>'<tr><td>'+esc(r.valor||'—')+(r.puesto?' · '+r.puesto:'')+'</td><td>'+esc(r.modelo)+' · D+'+r.demora+'</td><td>'+r.senal+'</td><td>'+(r.compra||'—')+'</td><td>'+(r.venta_prevista||'—')+'</td><td>'+value(r.apertura)+'</td><td>'+value(r.cierre)+'</td><td>'+(r.bruto_pct==null?'—':pct(r.bruto_pct/100,2))+'</td>'+(personal?'<td>'+(r.neto_pct==null?'—':pct(r.neto_pct/100,2))+'</td><td>'+value(r.beneficio_usd)+'</td>':'')+'<td>'+esc(r.estado)+(r.fecha_accion?'<br>'+r.fecha_accion:'')+'</td><td>'+esc(r.id)+'</td></tr>').join('')+'</tbody></table></div>'
 }
 let auditLag=0,auditModel=''
 function openJournal(key){
  auditModel=routes.includes(key)?key:''
  auditLag=0
 }
 function journal(){
  const key=auditModel||(cfg.anchor?proposal(cfg).route:extra[0]||routes[0])
  const fixed=extra.includes(key)||key==='Todos'&&visible().every(k=>extra.includes(k))
  const lag=fixed?1:auditLag||(cfg.anchor&&cfg.route===key?cfg.lag:1)
  const rows=publicRows(lag).filter(t=>key==='Todos'||t.route===key),mine=personalRows()
  const picker='<label>Modelo <select id="auditModel">'+[...(family?visible():[...extra,...routes.slice(0,2)]),'Todos'].map(k=>'<option '+(key===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label>'
  const personal='<section class="card space"><div class="split"><h3>Mis operaciones simuladas · activas y archivadas</h3>'+go('Plan','Ver calendario')+'</div>'+
    (mine.length?traceTable(mine,true)+'<button class="link" data-log="mine">Mis operaciones en CSV ↓</button>':'<p class="note">Aquí aparecerá cada posición desde su apertura.</p>')+
    '<p class="note">Este historial es local. Antes de borrar datos o cambiar de dispositivo, guarda una copia con tus ajustes. Finalizar archiva el plan y deja de generar compras. Las posiciones abiertas al finalizar quedan archivadas sin inventar una venta.</p>'+
    '<div class="actions"><button class="link" data-log="backup">Guardar copia JSON ↓</button>'+(cfg.originalPlan&&typeof cfg.originalPlan==='string'?'<button class="link" data-log="original">Copia anterior a la corrección ↓</button>':'')+(!cfg.anchor&&!cfg.archive?.length?'<label class="link">Restaurar copia <input id="restorePlan" type="file" accept=".json"></label>':'')+'</div></section>'
  return (saved?'':'<p class="warning">No se pudo guardar. Descarga una copia JSON antes de salir.</p>')+teaser()+(cfg.anchor?progress(calendar(calendarData(),cfg)):'')+personal+'<section class="card space"><h3>Señales confirmadas · '+key+'</h3><p class="note">Archivo diario del modelo. Solo las fechas del calendario personal cuentan para la cartera simulada.</p><div class="tools">'+picker+'<select id="auditLag" '+(fixed?'disabled ':'')+' aria-label="Demora del registro">'+Array.from({length:fixed?1:15},(_,j)=>'<option value="'+(j+1)+'" '+(lag===j+1?'selected':'')+'>D+'+(j+1)+'</option>').join('')+'</select></div>'+
   '<p class="note">'+(key==='Todos'&&lag>1?'Para esta demora solo hay registros de Adaptativo y Tendencia. ':'')+'Cada cierre conserva la lista completa y el orden original. Estas referencias independientes miden cada señal hasta el cierre 15, sin gastos. Para ver los movimientos de tu plan, consulta Mis operaciones. Allí se conservan los repetidos. Los precios se registran tras el cierre de la sesión y el retorno incluye ajustes por dividendos y desdoblamientos.</p>'+
   traceTable(rows.slice(0,180),false)+'<p class="note">Últimas '+Math.min(rows.length,180)+' de '+rows.length+' registros de esta vista. La descarga incluye todos los modelos y sus demoras disponibles.</p><button class="link" data-log="all">Señales disponibles en CSV ↓</button>'+(key==='Adaptativo'&&d.tracking?.positions?.length?'<button class="link" data-action="csv">Archivo de Adaptativo · valores únicos en CSV ↓</button>':'')+'</section>'
 }
 function validOriginal(raw){
  try{const x=JSON.parse(raw);return !!x&&!x.originalPlan&&validBackup(x)}catch{return false}
 }
 function validBackup(c){
  const dateOK=x=>typeof x==='string'&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))
  const validLag=x=>Number.isInteger(x)&&x>=1&&x<=15
  const termsOK=v=>(routes.includes(v.route)||v.route==='Tendencia 12')&&(!advanced(v)||!v.limit)&&(v.minEUR==null||Number.isFinite(v.minEUR)&&v.minEUR>=0&&v.minEUR<=1e6)&&[v.flat,v.rate].every(Number.isFinite)&&v.flat>=0&&v.flat<=1e6&&v.rate>=0&&v.rate<=99&&(!v.limit||Number.isInteger(v.limit)&&v.limit>=1&&v.limit<=counts[v.route])
  const safeID=v=>v==null||typeof v==='string'&&/^[a-zA-Z0-9-]{1,70}$/.test(v)
  const lotOK=t=>typeof t?.sym==='string'&&/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(t.sym)&&dateOK(t.entry)&&[t.amount,t.value,t.feeIn].every(Number.isFinite)
  const moveOK=x=>!x.roll||[x.held,x.move?.bought,x.move?.sold,x.move?.keep,x.finalSales].every(a=>a==null||Array.isArray(a)&&a.every(lotOK))&&(!x.move||['bought','sold','keep'].every(k=>Array.isArray(x.move[k])))&&(!x.closeOnExit||Array.isArray(x.held))
  const rowOK=x=>moveOK(x)&&termsOK(x)&&safeID(x.uid)&&validLag(x.part)&&validLag(x.lag)&&[x.signal,x.entry,x.exit].every(dateOK)&&x.signal<x.entry&&x.entry<x.exit&&
   [x.capital,x.ticket,x.settled].every(v=>v==null||Number.isFinite(v))&&(!x.syms||Array.isArray(x.syms)&&x.syms.length<=5&&x.syms.every(s=>typeof s==='string'&&/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(s)))&&
   (!x.stopped||Number.isFinite(Date.parse(x.stopped))&&typeof x.stopped==='string'&&/^[0-9T:Z.-]+$/.test(x.stopped))
  if(!c||typeof c!=='object')return false
  const lag=c.lag??1
  const methodOK=!advanced(c)||lag===1&&c.route!=='Tendencia 12'||lag===3&&c.route!=='Tendencia 10'
  return methodOK&&(!c.subscribed||typeof c.subscribed==='string'&&Number.isFinite(Date.parse(c.subscribed)))&&termsOK(c)&&safeID(c.uid)&&importModes.includes(c.parts)&&validLag(lag)&&Number.isFinite(c.cash)&&c.cash>0&&c.cash<=1e9&&
   (c.anchor==null||c.anchor===''||dateOK(c.anchor))&&(c.originalPlan==null||typeof c.originalPlan==='string'&&validOriginal(c.originalPlan))&&(c.versions||[]).every(x=>termsOK(x)&&dateOK(x.from))&&[...(c.archive||[]),...(c.carry||[])].every(rowOK)
 }
 async function restore(file){
  if(!file||cfg.anchor||cfg.archive?.length)return
  try{
   if(file.size>5e6)throw Error()
   const copy=JSON.parse(await file.text())
   if(copy.format!=='saints-local-2'||!validBackup(copy.plan))throw Error()
   if(!confirm('¿Restaurar en este navegador la simulación y los ajustes de la copia?'))return
   openJournal();cfg=readPlan(copy.plan);draft=proposal(cfg);pickDay='';err='';save();render()
   if(!saved)alert('No se pudo guardar la copia en el navegador.')
  }catch{alert('Copia incompatible o dañada. Revisa el archivo JSON.')}
 }
 function message(){
  if(rolling(draft))return '<div class="ruletext"><b>¿Y si mañana cambia la lista?</b> Solo cuenta la lista de tu calendario. Cada 15 sesiones, conserva los valores repetidos aunque cambien de puesto. Si falta la lista a la hora de apertura, mantén la cartera hasta la siguiente revisión.</div>'
  return '<div class="ruletext"><b>¿Y si mañana cambia la lista?</b> Cada cesta se sigue durante 15 sesiones. Las listas intermedias no generan otra entrada.</div>'
 }
 function plusPlot(lines,dates,labels,colors,selected,bases,read){
  probe={lines,dates,labels,colors,cash:draft.cash,bases,read}
  return '<div id="planplot" class="chartbox">'+graph(lines,dates,labels,'plan',{colors,selected,models:true})+
   '<input id="scrub" aria-label="Recorrer los saldos diarios" type="range" min="0" max="'+(dates.length-1)+'" value="'+(dates.length-1)+'"><div class="quotestrip" id="quotestrip">'+quote(dates.length-1)+'</div></div>'
 }
 function output(p){
  if(err||!sizing(draft).ok)return '<section class="card"><h3>Revisa los importes</h3><p class="note">Ajusta los campos para volver a calcular la simulación. El plan guardado sigue igual.</p></section>'
  const signal=family?record(draft):''
  if(advanced(draft))return signal+Strategies.panel(d.plan,draft,plusPeriod,plusDay,plusPlot)+'<div id="allocation">'+allocation(p)+'</div><div class="agenda10" id="agenda10">'+agenda(p)+message()+'</div>'
  return signal+analysis(p)
 }
 function redraw(){
  const p=preview()
  const box=document.querySelector('#planbody')
  const opened=Array.from(box.querySelectorAll?.('details[open]')||[],e=>e.id).filter(Boolean)
  box.innerHTML=output(p)
  for(const key of opened){const node=document.querySelector('#'+key);if(node)node.open=true}
  document.querySelector('#planheading').innerHTML=top()
  document.querySelector('#tariffSummary').textContent=tariffText()
  document.querySelector('#entryLag').value=draft.lag
 }
 function renderPage(){
  const p=preview()
  return '<div class="plan"><div class="split planbar" id="planheading">'+top()+'</div>'+
   (saved?'':'<p class="warning">El navegador no ha podido guardar el plan. Al recargar se perderán los cambios.</p>')+
   replayNote()+editor()+'<div id="planbody">'+output(p)+'</div></div>'
 }
 function inputAmounts(){
  const form=document.querySelector('#planform')
  if(!form.checkValidity()){
   err='Introduce capital positivo y gastos no negativos. El porcentaje debe estar entre 0 y 99.'
   return false
  }
  draft.flat=0
  for(const key of ['cash','rate','minEUR'])draft[key]=Number(document.querySelector('#budget-'+key).value)
  err=''
  return true
 }
 document.addEventListener('input',e=>{
  if(e.target.id==='scrub'){cursor(+e.target.value);return}
  if(!e.target.id?.startsWith('budget-'))return
  noticeText=''
  inputAmounts()
  redraw()
 })
 document.addEventListener('pointermove',e=>{
  if(!probe||!e.target.closest?.('#planplot svg'))return
  const box=e.target.closest('svg').getBoundingClientRect()
  cursor(((e.clientX-box.left)*605/box.width-50)*(probe.dates.length-1)/543)
 })
 document.addEventListener('submit',e=>{
  if(e.target.id!=='planform')return
  e.preventDefault()
  if(!e.submitter?.hasAttribute('data-open-date'))return
  if(!visible().includes(draft.route))return
  if(cfg.anchor&&!dirty())return
  if(!inputAmounts()||!sizing(draft).ok){redraw();return}
  const p=preview()
  if(!p.cal||p.cal.stale||p.active?.waiting||advanced(draft)&&!d.plan?.plus){redraw();return}
  if(document.querySelector('[data-open-date]')?.dataset.openDate!==p.cal.upcoming.entry){
   noticeText='Ha cambiado la fecha de entrada. Revisa el calendario y vuelve a aplicar el plan.'
   redraw()
   return
  }
  cfg={...p.c,subscribed:cfg.anchor?cfg.subscribed:new Date(Date.now()).toISOString(),uid:cfg.anchor?(cfg.uid||'local'):(globalThis.crypto?.randomUUID?.()||String(Date.now()))}
  save()
  openJournal(); draft=proposal(cfg);pickDay='';view='';focusedSymbol=''
  noticeText=!saved?'No se pudo guardar. Exporta una copia desde Seguimiento.':'Plan aplicado. La portada y las próximas señales siguen este calendario en este navegador.'
  if(saved&&typeof history!=='undefined'&&typeof history.pushState==='function')route('Portada')
  else {render();scrollTo(0,0)}
 })
 document.addEventListener('change',e=>{
  if(e.target.id==='auditModel'){auditModel=e.target.value;auditLag=0;render();document.querySelector('#auditModel')?.focus();return}
  if(e.target.id==='auditLag'){auditLag=Number(e.target.value);render();return}
  if(e.target.id==='restorePlan'){restore(e.target.files[0]);return}
  if(e.target.id==='planrange'){span=e.target.value;historyStart='';redraw()}
  if(e.target.id==='plusPeriod'){plusPeriod=e.target.value;redraw();return}
  if(e.target.id==='plusDay'){plusDay=e.target.value;plusPeriod='Todo el histórico';redraw();return}
  if(e.target.id==='entryLag'&&!advanced(draft)){
   draft.lag=Number(e.target.value)
   noticeText='Revisa la fecha de la lista y la apertura para los cambios.'
   redraw()
  }
  if(e.target.id==='historyDay'){
   const p=d.plan,r=ranges(p)[span]
   if(!e.target.value||!e.target.checkValidity()){redraw();return}
   const day=p.days.find(x=>x>=e.target.value)
   historyStart=day
   redraw()
  }
  if(e.target.id==='startDay'){
   pickDay=e.target.value
   noticeText=''
   redraw()
  }
 })
 document.addEventListener('click',e=>{
  const b=e.target.closest('button')||e.target.closest?.('[data-size-row]')?.querySelector('button')
  if(!b)return
  const {strategy,offset,plan,limit,jump}=b.dataset
  if(jump){(document.querySelector('#'+jump)||document.querySelector('#planbody'))?.scrollIntoView?.({block:'center',behavior:'smooth'});return}
  if(b.dataset.log==='original'&&validOriginal(cfg.originalPlan)){
   download('saints-plan-anterior.json',JSON.stringify({format:'saints-local-2',plan:JSON.parse(cfg.originalPlan)}),'application/json');return
  }
  if(b.dataset.log==='backup'){download('saints-plan.json',JSON.stringify({format:'saints-local-2',plan:cfg}),'application/json');return}
  if(b.dataset.log){exportBook(b.dataset.log==='mine');return}
  if(!limit&&!strategy&&offset==null&&!plan)return
  if(err&&(strategy||limit)){document.querySelector('#planform')?.reportValidity();return}
  noticeText=''
  feesOpen=!!document.querySelector('#tariffs')?.open
  if(offset!=null&&!advanced(draft)){
   draft.lag=Number(offset);redraw()
   document.querySelector('[data-offset="'+draft.lag+'"]')?.focus({preventScroll:true})
   return
  }
  if(plan==='stop'){
   if(!confirm('¿Finalizar el seguimiento local de todas las cestas? Las entradas anteriores quedarán archivadas en este navegador. No se envían órdenes.'))return
   if(!calendar(calendarData(),cfg)){alert('Faltan datos para archivar el plan. Guarda una copia antes de finalizar.');return}
   const archive=personalRows().map(x=>x.stopped?x:{...x,stopped:new Date(Date.now()).toISOString(),state:x.state==='En curso'||x.state==='Salida al cierre'?'Archivado en curso':x.state})
   cfg=readPlan({...cfg,replayed:false,archive,uid:null,anchor:'',versions:[],carry:[]});openJournal();save()
  }
  if(plan){draft=proposal(cfg);pickDay='';err=''}
  if(visible().includes(strategy)&&strategy!==draft.route){draft.route=strategy;draft.limit=0;draft.lag=1;if(advanced(draft))draft.parts=1}
  if(limit&&!advanced(draft)&&Number.isInteger(+limit)&&+limit>=1&&+limit<=counts[draft.route])draft.limit=+limit===counts[draft.route]?0:+limit
  if(limit){
   redraw()
   document.querySelectorAll?.('#planform [data-limit]').forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.limit===count(draft))))
  }else render()
 })
 function studyDates(route){
  return advanced({route})?{period:plusPeriod,start:plusDay}:{period:span,start:historyStart}
 }
 function enter(route){
  if(visible().includes(route)&&route!==draft.route&&!err){
   draft={...draft,route,parts:1,lag:1,limit:0}
   pickDay='';noticeText=''
  }
  if(route&&route===draft.route){
   if(advanced(draft)){plusPeriod=spanView;plusDay=studyStart}
   else{span=ranges(d.plan)[spanView]?spanView:'Desde 2024';historyStart=studyStart}
  }
 }
 function refresh(){
  if(!d||document.hidden||dialog.open)return
  if(section==='Seguimiento'&&!document.activeElement?.closest?.('select,input,button')){
   const live=document.querySelector('#liveJournal');if(live)live.innerHTML=journal()
  }
  const pane=document.querySelector('#allocation')
  if(pane&&!document.activeElement?.closest?.('#planform,#allocation')){
   const p=preview()
   if(pane.innerHTML!==allocation(p))pane.innerHTML=allocation(p)
   const timeline=document.querySelector('#agenda10')
   if(timeline&&!timeline.querySelector('details[open]'))timeline.innerHTML=agenda(p)+message()
  }
  const strip=document.querySelector('.planstrip,.singlePlan')
  if(strip&&strip.outerHTML!==teaser())strip.outerHTML=teaser()
 }
 if(typeof window!=='undefined')setInterval(refresh,60000)
 document.addEventListener('visibilitychange',refresh)
 return {savedTerms:()=>({...cfg}),ranges,openJournal,renderPage,teaser,recap,subscribed:()=>!!cfg.anchor,stale,journal,operations,publicRows,personalRows,validBackup,calendar,test,sizing,at,enter,studyDates,context,limit:()=>count(cfg),strategy:()=>cfg.route,budget:()=>({...cfg,...(!err?draft:{})})}
})()
