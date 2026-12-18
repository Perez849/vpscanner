// Plan local. Ni las tarifas ni la fecha elegida viajan al servidor.
const Plan=(()=>{
 const routes=['Adaptativo','Tendencia'], modes=[1,3,15], counts={Adaptativo:5,Tendencia:4}
 const defaults={lag:1,route:routes[0],parts:1,cash:10000,flat:1,rate:0.1,anchor:''}
 const id='saints-plan-v1'
 let cfg={...defaults},saved=true,span='Desde 2024',phase=3,historyStart=''
 try{
  const c=JSON.parse(localStorage.getItem(id))
  if(c && routes.includes(c.route)&&modes.includes(c.parts)&&[c.cash,c.flat,c.rate].every(Number.isFinite)&&c.cash>0&&c.flat>=0&&c.rate>=0&&c.rate<=99&&(!c.anchor||/^20\d\d-\d\d-\d\d$/.test(c.anchor)))cfg={...c,lag:Number.isInteger(c.lag)&&c.lag>=1&&c.lag<=15?c.lag:1}
 }catch{}
 const save=()=>{try{localStorage.setItem(id,JSON.stringify(cfg));saved=true}catch{saved=false}}
 const usd=(v,n=2)=>fmt(v,n)+' $'
 const label=n=>({1:'Todo a la vez',3:'En 3 partes',15:'En 15 partes'})[n]
 const interval=n=>n===15?'cada sesión':'cada '+15/n+' sesiones'
 function sizing(c,n=c.parts){
  const k=counts[c.route],part=c.cash/n,r=c.rate/100
  const ticket=Math.max(0,(part/k-c.flat)/(1+r))
  const cost=2*k*(c.flat+ticket*r)
  return {k,part,ticket,cost,orders:2*k*n,burden:cost/part,ok:cost<part}
 }
 const test=Delay.portfolio
 const shortDays=new Set(['2026-11-27','2026-12-24','2027-11-26','2028-07-03','2028-11-24'])
 // https://www.nyse.com/trade/hours-calendars — no inventar sesiones más allá de la tabla.
 const holidays=new Set(('2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 '+
 '2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24 '+
 '2028-01-17 2028-02-21 2028-04-14 2028-05-29 2028-06-19 2028-07-04 2028-09-04 2028-11-23 2028-12-25').split(' '))
 const ny=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 const hourNY=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'})
 const dayNY=ms=>{const p=Object.fromEntries(ny.formatToParts(ms).map(k=>[k.type,k.value]));return p.year+'-'+p.month+'-'+p.day}
 function at(day,open=false){
  const noon=Date.parse(day+'T12:00Z')
  return noon+((open?9.5:shortDays.has(day)?13:16)-Number(hourNY.format(noon)))*36e5
 }
 function calendar(data,c,now=Date.now()){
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
  const items=[],step=15/c.parts,balances=Array(c.parts).fill(c.cash/c.parts)
  const versions=c.versions||[]
  function current(x){
   x.age=Math.max(0,Math.min(15,1+i-days.indexOf(x.entry)-Number(today!==days[i]||at(days[i],true)>now)))
   if(now>=at(x.exit))x.state=x.syms?'Cerrado':'Omitido'
   else if(now>=at(x.entry,true))x.state=!x.syms?'Omitido':today===x.exit?'Salida al cierre':'En curso'
   else x.state=x.syms?'Preparado':x.signal===today?'Esperar edición':'Pendiente'
   return x
  }
  for(const old of c.carry||[]){
   const x=current({...old,legacy:true})
   const mark=(x.lag||1)===1?data.confirmed[x.signal]?.marks?.[x.route]:Delay.settled(data,x.signal,x.entry,x.exit,x.syms)
   if(x.syms&&x.ticket!=null&&mark?.asof===x.exit&&Number.isFinite(mark.gross)){
    x.settled=counts[x.route]*(x.ticket*(1+mark.gross)*(1-x.rate/100)-x.flat)
   }
   if(x.blocked)x.state='Sin saldo'
   items.push(x)
  }
  const last=Math.max(i,origin)+30
  for(let j=origin;j<=last&&days[j+lag+14];j+=step){
   const signal=days[j],entry=days[j+lag],exit=days[j+lag+14]
   const v=versions.findLast(x=>x.from<=signal)||c
   const slot=((j-origin)%15)/step
   const snap=data.confirmed[signal]
   const syms=(snap&&Date.parse(snap.stamp)<at(entry,true))?snap[v.route]:null
   const mark=lag===1?snap?.marks?.[v.route]:Delay.settled(data,signal,entry,exit,syms)
   const capital=balances[slot]
   const size=capital==null?null:sizing({...v,cash:capital},1)
   const blocked=size&&!size.ok
   const settled=syms&&size?.ok&&mark?.asof===exit&&Number.isFinite(mark.gross)
     ?size.k*(size.ticket*(1+mark.gross)*(1-v.rate/100)-v.flat):null
   if(size?.ok&&syms)balances[slot]=settled==null?null:Math.max(0,settled)
   else if(now<at(entry,true)&&!blocked)balances[slot]=null
   const x=current({signal,entry,exit,lag,syms:blocked?null:syms,part:slot+1,route:v.route,flat:v.flat,rate:v.rate,
    capital,ticket:size?.ok?size.ticket:null,blocked,settled,repeat:j>=origin+15})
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
 const fields=['lag','route','parts','cash','flat','rate']
 const terms=c=>({route:c.route,flat:c.flat,rate:c.rate})
 const change=(c,from)=>({...terms(c),from})
 let draft={...cfg},pickDay='',historyMode=false,err='',noticeText='',probe=null
 const dirty=()=>!!pickDay||fields.some(k=>draft[k]!==cfg[k])
 function preview(now=Date.now()){
  const data=calendarData(),active=cfg.anchor?calendar(data,cfg,now):null
  const same=active&&draft.cash===cfg.cash&&draft.parts===cfg.parts&&draft.lag===cfg.lag&&!pickDay
  const fresh=calendar(data,{...draft,anchor:'',versions:[],carry:[]},now)
  if(!fresh||cfg.anchor&&!active)return {}
  const carry=active?.active||[]
  const archive=active?.items.filter(x=>['Cerrado','Omitido','Sin saldo'].includes(x.state)&&at(x.entry,true)<=now)||[]
  const pending=active?.upcoming.signal
  const proposed=pending&&fresh.days[fresh.days.indexOf(pending)+draft.lag]
  const unfilled=active&&!carry.length&&!archive.length&&proposed&&at(proposed,true)>now?pending:fresh.start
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
   c.carry=[...archive,...carry]
  }
  return {active,options,fresh,c,reset:!!active&&!same,cal:calendar(data,c,now)}
 }
 const fullTime=(day,open=false)=>time(at(day,open))
 const names=syms=>syms.map(s=>pick(s)?'<button class="link" data-s="'+esc(s)+'">'+esc(s)+' ↗</button>':esc(s)).join(' · ')
 const short=x=>x.route+' · '+label(x.parts)+' · D+'+(x.lag||1)
 function status(cal){
  if(!cal)return ['Calendario pendiente','Comprueba la fecha del dispositivo y espera la siguiente edición.']
  const {upcoming:u,due,active,ready,stale}=cal
  if(due)return ['Vence la parte '+due.part+' al cierre',esc(due.syms.join(' · '))+' · '+fullTime(due.exit)+'. Las otras partes conservan sus fechas.']
  if(stale)return ['Faltan datos de cierre','Revisa las fechas de salida y espera la actualización antes de interpretar una entrada.']
  if(u.blocked)return ['Saldo insuficiente','La parte '+u.part+' no cubre los gastos de las órdenes.']
  if(ready)return ['Lista del '+date(u.signal)+' · '+u.route,esc(u.syms.join(' · '))+' · D+'+u.lag+' en la apertura del '+fullTime(u.entry,true)+'. '+(u.ticket==null?'Importe pendiente del cierre anterior.':usd(u.ticket)+' por activo tras los gastos de compra.')]
  if(active.length&&u.signal>cal.today)return ['Mantener las cestas abiertas','La lista de hoy no cambia tus posiciones. Próximo cierre de selección el '+date(u.signal,true)+'.']
  return [u.signal<=cal.today?'Esperar la lista de cierre':'Esperar al '+date(u.signal),'Solo cuenta el cierre del '+date(u.signal,true)+'. La edición se programa a las 23:17 de Madrid. Si falta la confirmación al abrir, se omite esa entrada.']
 }
 function teaser(){
  const cal=calendar(calendarData(),cfg)
  const [title,note]=status(cal)
  const live=cfg.anchor&&cal?.active.length?'<p>En curso · '+cal.active.map(x=>esc(x.syms.join(' · '))+' hasta el '+date(x.exit)).join(' / ')+'</p>':''
  const text=cfg.anchor?note:'Elige modelo, reparto y capital en Mi plan. Las listas diarias se aplican solo en las fechas de tu calendario.'
  return '<div class="planstrip"><div><div class="tag">'+(cfg.anchor?'Mi plan · '+short(cfg)+' · '+usd(cfg.cash):'Simulación · sin iniciar')+'</div><b>'+(cfg.anchor?title:'Configura tus próximas señales')+'</b><p>'+text+'</p>'+live+'</div>'+go('Plan',cfg.anchor?'Ver mi calendario':'Elegir mi plan')+'</div>'
 }
 function context(route){
  if(!cfg.anchor)return 'Sin plan activo. El radar se actualiza a diario. '
  if(route!==cfg.route)return 'Estás explorando otro modelo. Tu plan sigue en '+cfg.route+'. '
  const cal=calendar(calendarData(),cfg)
  if(!cal)return ''
  if(cal.upcoming.signal===d.date)return 'Esta selección corresponde a la próxima entrada de tu plan. Las cestas abiertas mantienen su vencimiento. '
  const pending=cal.items.find(x=>x.signal===d.date&&at(x.entry,true)>Date.now()&&x.route===route)
  if(pending)return 'Esta lista corresponde a la apertura del '+date(pending.entry,true)+'. '
  return 'Tu próxima entrada usa la lista del '+date(cal.upcoming.signal,true)+'. '
 }
 function ledger(rows){
  if(!rows.length)return ''
  return '<div class="table planagenda"><table><thead><tr><th>Parte</th><th>Presupuesto</th><th>Por activo</th><th>Selección</th><th>Compra</th><th>Venta</th><th>Lista confirmada</th></tr></thead><tbody>'+
   rows.map(x=>{
    const cell=(key,txt)=>'<td data-key="'+key+'">'+txt+'</td>'
    return '<tr>'+cell('Parte',x.part+' · '+esc(x.route)+(x.legacy?' · anterior':'')+'<small>'+x.state+(x.age?' · '+x.age+'/15':'')+'</small>')+
     cell('Presupuesto',x.capital==null?'Saldo al vencer':usd(x.capital)+(x.settled!=null?'<small>Final '+usd(x.settled)+'</small>':''))+
     cell('Por activo',x.ticket==null?'Pendiente':counts[x.route]+' × '+usd(x.ticket))+
     cell('Lista al cierre',date(x.signal))+cell('Apertura',fullTime(x.entry,true).replace(' Madrid',''))+
     cell('Cierre 15',fullTime(x.exit).replace(' Madrid',''))+cell('Cesta',x.syms?names(x.syms):'—')+'</tr>'
   }).join('')+'</tbody></table></div>'
 }
 function agenda(p){
  const cal=p.cal
  if(!cal)return '<p class="warning">'+(p.invalid?'Esa apertura ya no está disponible. Elige otra fecha.':'Calendario no disponible. Revisa la hora del dispositivo.')+'</p>'
  const {upcoming:u,active,ready,stale,items}=cal
  const [title,note]=status(cal)
  const rows=items.slice(items.indexOf(u),items.indexOf(u)+draft.parts)
  const history=items.filter(x=>x.state==='Cerrado'||x.state==='Omitido'||(x.state==='Sin saldo'&&at(x.entry,true)<=Date.now()))
  const held=active.flatMap(x=>x.syms)
  const same=[...new Set(held.filter((x,i)=>held.indexOf(x)!==i||u.syms?.includes(x)))]
  const dates=[['D+0 · Lista fija',fullTime(u.signal)],['D+'+u.lag+' · Compra',fullTime(u.entry,true)],['Venta al cierre 15',fullTime(u.exit)]]
  return '<section class="card planstatus" data-next-entry="'+u.entry+'"><div class="split"><div class="tag">'+(cfg.anchor&&!dirty()?'Plan activo · simulación':'Vista previa · sin aplicar')+'</div>'+tag(u.route,'warn')+'</div>'+
   '<h2>'+title+'</h2><p>'+note+'</p>'+
   (active.length?'<div class="nowbox"><div class="tag">Ya en cartera · seguimiento simulado</div>'+active.map(x=>'<div class="held"><div>'+names(x.syms)+'<small>'+esc(x.route)+' · Parte '+x.part+' · Sesión '+x.age+'/15'+(x.capital!=null?' · '+usd(x.capital):'')+'</small></div><div>Salida <br>'+fullTime(x.exit)+'</div></div>').join('')+'</div>':'')+
   '<div class="tag">Próxima entrada · Parte '+u.part+' de '+draft.parts+'</div><div class="plansteps">'+dates.map(([t,v])=>'<div><small>'+t+'</small><b>'+v+'</b></div>').join('')+'</div>'+
   (ready&&!stale?'<div class="allocation">'+u.syms.map(s=>'<div>'+names([s])+'<span>'+(u.ticket!=null?usd(u.ticket):'Pendiente')+'</span></div>').join('')+'</div>':'')+
   '<p class="note">'+(u.ticket==null?'El importe de la renovación depende del saldo al vencimiento.':usd(u.capital)+' disponibles para '+counts[u.route]+' activos de '+usd(u.ticket)+' y '+usd(u.capital-counts[u.route]*u.ticket)+' de gastos de compra.')+'</p></section>'+
   '<section class="card"><div class="split"><h3>Calendario de tu capital</h3>'+tag(usd(draft.cash)+' iniciales')+'</div>'+
   '<p class="note">Cada fila corresponde a una parte de tu dinero. El día de compra es la sesión 1. Horas de Madrid.</p>'+ledger([...active,...rows])+
   (same.length?'<p class="note gold">'+esc(same.join(', '))+' se repite. Cada compra mantiene su propia fecha de venta.</p>':'')+
   '<p class="note">La lista se fija al cierre indicado y se mantiene hasta la apertura elegida. Una parte puede tener la siguiente lista preparada mientras sigue invertida. Su saldo se reutiliza solo después de vender. Si falta confirmación en la apertura, se omite esa entrada.</p>'+
   (history.length?'<details><summary>Entradas anteriores · '+history.length+'</summary>'+ledger(history.slice().reverse())+'</details>':'')+'</section>'
 }
 function ranges(p){
  const last=p.days.at(-1)
  const out={'Desde 2024':{start:d.reports.recent.start,end:last},'2018–2023':{start:d.reports.control.start,end:p.days.findLast(day=>day<'2024-01-01')},'Desde 2018':{start:d.reports.full.start,end:last}}
  const years=[...new Set(p.days.map(x=>x.slice(0,4)))].reverse()
  for(const yr of years){
   const ds=p.days.filter(x=>x.startsWith(yr))
   if(ds.length>30)out['Año '+yr]={start:ds[0],end:ds.at(-1)}
  }
  return out
 }
 function pctHit(n,t){return t?fmt(n/t*100,1)+' %':'—'}
 function summaryNums(x,c){
  return '<div class="summarynums">'+[
   ['Capital final',usd(c.cash*(1+x.total))],['Rentabilidad neta',pct(x.total)],['Frente a SPY',signed((x.total-x.ref)*100)+' pp'],
   ['Caída máxima',pc(x.dd)],['Cestas positivas',pctHit(x.won,x.closed)],['Aciertos por activo',pctHit(x.hits,x.trades)],
   ['Gastos totales',usd(x.fees)],['Órdenes',x.orders],['Cestas vencidas',x.closed]
  ].map(([k,v])=>stat(k,v)).join('')+'</div>'
 }
 function analysis(){
  const p=d.plan,c=draft
  if(!p?.entryPrices)return '<section class="card">Pendiente de la edición con precios por apertura. Recarga la página en unos minutos.</section>'
  const periods=ranges(p),preset=periods[span]||periods['Desde 2024']
  const range={...preset,start:historyStart||preset.start}
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end),v=phase
  const menu='<div class="split"><h3>¿Compensa esperar?</h3><select id="planrange" aria-label="Periodo de simulación">'+Object.keys(periods).map(k=>'<option '+(span===k?'selected':'')+'>'+k+'</option>').join('')+'</select></div>'
  const filter='<label class="datepick">Primera señal del estudio <input type="date" id="historyDay" min="'+preset.start+'" max="'+p.days[b-29]+'" value="'+range.start+'"></label>'
  const m=Delay.compare(p,c,range,v)
  if(!m)return '<section class="card">'+menu+filter+'<p>Faltan señales con las 15 alternativas completas. Elige un periodo más amplio.</p></section>'
  const comparison=m.arms[v-1],baseCase=m.arms[0]
  const choose='<div class="planvariants">'+m.arms.map(t=>'<button data-offset="'+t.lag+'" aria-pressed="'+(t.lag===v)+'" class="'+(t.mean>=0?'up':'down')+'"><small>D+'+t.lag+'</small>'+pc(t.mean,2)+'</button>').join('')+'</div>'
  const cal=preview().cal,u=cal?.upcoming
  const signal=u?cal.days.indexOf(u.signal):-1
  const example=signal>=0&&cal.days[signal+v+14]?'<div class="entrybudget"><small>Ejemplo de tu calendario · '+date(u.signal,true)+' · D+0</small><b>'+(u.syms?esc(u.syms.join(' · ')):'Lista pendiente de confirmar')+'</b><p>Se mantienen los mismos títulos. '+(v===1?'':'D+1 sería el '+date(cal.days[signal+1])+'. ')+'En D+'+v+' la compra sería el '+fullTime(cal.days[signal+v],true)+' y la venta el '+fullTime(cal.days[signal+v+14])+'.</p></div>':''
  const note=v===1?'D+1 es la primera apertura tras la selección. Los demás botones prueban esa misma cesta más tarde.':
    'D+'+v+' frente a D+1 · '+signed(m.diff*100,3)+' puntos de diferencia media por cesta. '+(m.interval?'Intervalo aproximado del 95 % de '+signed(100*m.interval[0],3)+' a '+signed(100*m.interval[1],3)+' puntos. '+(m.interval[0]<=0&&m.interval[1]>=0?'Los datos son compatibles con una diferencia nula.':'Es una comparación exploratoria entre muchas posibles.'):'La muestra es corta para estimar la incertidumbre.')
  const pair='<div class="summarynums">'+stat('D+1 · media neta',pct(baseCase.mean,2))+(v===1?'':stat('D+'+v+' · media neta',pct(comparison.mean,2)))+stat('Cestas positivas',pctHit(comparison.win,1))+
    (v===1?'':stat('Compra más barata',pctHit(comparison.cheap,1))+stat('Precio medio vs. D+1',pc(comparison.move,2))+stat('Mejor retorno que D+1',pctHit(comparison.better,1)))+'</div>'
  const byYear=v===1?'':'<details><summary>Comparar por año de señal</summary><div class="table"><table><thead><tr><th>Año</th><th>Listas</th><th>D+1</th><th>D+'+v+'</th><th>Diferencia</th></tr></thead><tbody>'+Object.entries(m.byYear).map(([yr,x])=>'<tr><td>'+yr+'</td><td>'+x.n+'</td><td>'+pct(x.base/x.n,2)+'</td><td>'+pct(x.selected/x.n,2)+'</td><td>'+signed(100*(x.selected-x.base)/x.n,3)+' pp</td></tr>').join('')+'</tbody></table></div></details>'
  const hd='<section class="card simulation">'+menu+'<div class="sim-switch">'+choices('strategy',[['Adaptativo','Adaptativo','5 valores'],['Tendencia','Tendencia','4 valores']],c.route)+choices('parts',[[1,'Todo','1 parte'],[3,'Tercios','3 partes'],[15,'Diario','15 partes']],c.parts)+'</div>'+
   '<p class="note">'+c.route+' · Se congelan los '+counts[c.route]+' valores de cada cierre. Comparamos las siguientes 15 aperturas y mantenemos la cesta 15 sesiones desde cada compra.</p>'+
   '<div class="tag">Media neta por cesta · '+m.rows.length+' señales diarias</div>'+choose+example+
   '<p class="note">'+note+'</p>'+pair+'<p class="note">Del '+date(range.start,true)+' al '+date(range.end,true)+'. Las señales se solapan. Esta media por operación se calcula con el mismo presupuesto inicial por parte, sin capitalizar.</p>'+
   byYear+'<details><summary>Fechas, precios y método</summary>'+filter+
   '<p>Se incluyen las listas reconstruidas entre '+date(p.days[m.indices[0]],true)+' y '+date(p.days[m.indices.at(-1)],true)+' con tiempo para que venza incluso D+15. Se excluyeron '+m.missing+' listas por precios incompletos. Si la fecha elegida no tiene sesión se usa la siguiente.</p><p>Compra más barata mide cuántas veces bajó el precio medio relativo de los mismos títulos frente a la primera apertura, con igual peso inicial y ajuste por dividendos y desdoblamientos. La rentabilidad usa pesos iguales en cada compra. También cambia la fecha de salida. El intervalo de la diferencia emplea Newey-West con 29 retardos, sin ajuste por probar múltiples demoras.</p></details>'+
   '<div class="actions space"><button class="secondary" data-use-delay="'+v+'">Ver D+'+v+' en mi calendario →</button></div><p class="note">Probar fechas no cambia el plan guardado. Revisa la vista previa antes de aplicar.</p></section>'
  const base=[100],gross=[100],first=[100],book=[]
  const x=test(p,c,range,c.parts,v,base,book)
  if(!x)return hd+'<p class="warning">El saldo de alguna parte no cubre los gastos de la cartera. Revisa el reparto o las tarifas.</p>'
  const y=test(p,c,range,c.parts,1,first)
  const rival=c.route==='Tendencia'?'Adaptativo':'Tendencia'
  const other=test(p,{...c,route:rival},range,c.parts,v)
  const g=test(p,{...c,flat:0,rate:0},range,c.parts,v,gross)
  const spy=p.spy.slice(a,b+1).map(z=>100*z/p.spy[a])
  const lines=[base,spy],labels=[c.route+' D+'+v,'SPY']
  if(y&&v!==1){lines.push(first);labels.push('Mismas cestas D+1')}
  if(g&&(c.flat||c.rate)){lines.push(gross);labels.push('D+'+v+' sin gastos')}
  const dates=p.days.slice(a,b+1)
  probe={dates,lines,labels,cash:c.cash}
  const compare=modes.map(n=>{
   const t=n===c.parts?x:test(p,c,range,n,v)
   return '<tr class="'+(n===c.parts?'prime':'')+'"><td><button class="link" data-parts="'+n+'">'+label(n)+'</button></td>'+(t?'<td>'+pct(t.total)+'</td><td>'+usd(t.fees)+'</td><td>'+pc(t.dd)+'</td><td>'+pctHit(t.won,t.closed)+'</td><td>'+t.orders+'</td>':'<td colspan="5">Saldo insuficiente</td>')+'</tr>'
  }).join('')
  const detail='<details><summary>Ver las '+book.length+' cestas y sus fechas</summary><div class="table scrollbook"><table><thead><tr><th>Señal</th><th>Valores fijos</th><th>Compra D+1</th><th>Compra D+'+v+'</th><th>Venta D+'+v+'</th><th>Parte</th><th>Inicial</th><th>Final</th><th>Neto</th></tr></thead><tbody>'+
    book.reverse().map(t=>'<tr><td>'+p.days[t.signal]+'</td><td>'+esc(t.syms.join(' · '))+'</td><td>'+p.days[t.signal+1]+'</td><td>'+p.days[t.start]+'</td><td>'+p.days[t.end]+'</td><td>'+t.part+'</td><td>'+usd(t.capital)+'</td><td>'+usd(t.value)+'</td><td>'+pct(t.value/t.capital-1)+'</td></tr>').join('')+'</tbody></table></div></details>'
  return hd+'<section class="card simulation"><h3>Tu cartera · D+'+v+'</h3><p class="note">'+usd(c.cash)+' · '+short(c)+' · Una señal '+interval(c.parts)+'. Solo usa las '+x.closed+' cestas que le tocan al plan. Cada parte vuelve a invertirse tras su venta.</p><div class="chartbox" id="planplot">'+graph(lines,dates,labels).replace('id="pointer"','id="planpointer"')+
   '<div class="quotestrip" id="quotestrip">'+quote(dates.length-1)+'</div><input id="scrub" aria-label="Recorrer los saldos diarios" type="range" min="0" max="'+(dates.length-1)+'" value="'+(dates.length-1)+'"></div>'+
   summaryNums(x,c)+'<p class="note">SPY '+pct(x.ref)+(y&&v!==1?' · Misma cartera en D+1 '+pct(y.total):'')+(other?' · '+rival+' en D+'+v+' '+pct(other.total):'')+' · '+x.won+' de '+x.closed+' cestas ganan. '+x.hits+' de '+x.trades+' posiciones individuales ganan.</p>'+
   '<h4>Repartos · D+'+v+'</h4><div class="table"><table class="ranktable"><thead><tr><th>Reparto</th><th>Neto</th><th>Gastos</th><th>Caída máx.</th><th>Cestas +</th><th>Órdenes</th></tr></thead><tbody>'+compare+'</tbody></table></div>'+detail+
   '<details><summary>Cómo se simula la cartera</summary><p>Se fijan las mismas fechas de selección en todas las demoras. Las compras se separan 15 sesiones para cada parte. La siguiente señal puede llegar mientras la parte sigue invertida. Solo se usa al liberarse el dinero. Hay '+x.missing+' señales sin precio completo en este calendario.</p><p>El capital espera en efectivo antes de entrar y después de la última venta. Solo cuentan cestas completas en las 15 alternativas. SPY se mantiene durante todo el intervalo, con dividendos y sin gastos. La gráfica parte de 100 y el cursor muestra dólares. Se descuentan las comisiones elegidas en ambos sentidos, con fracciones y sin impuestos ni cambio de moneda. El universo tiene sesgo de supervivencia. Elegir la mejor demora a posteriori no predice la siguiente.</p></details></section>'
 }
 function quote(i){
  return '<b>'+date(probe.dates[i],true)+'</b>'+probe.lines.map((l,j)=>'<span>'+probe.labels[j]+' · '+usd(probe.cash*l[i]/100)+'</span>').join('')
 }
 function cursor(i){
  if(!probe)return
  const p=document.querySelector('#planpointer')
  if(!p)return
  const j=Math.min(probe.dates.length-1,Math.max(0,Math.round(i)))
  p.setAttribute('d','M'+(50+543*j/(probe.dates.length-1))+' 19v169')
  document.querySelector('#quotestrip').innerHTML=quote(j)
  document.querySelector('#scrub').value=j
 }
 function delayLink(){
  const route=draft.route
  const bounds=d.plan&&ranges(d.plan)[spanView]
  const m=!err&&sizing(draft).ok&&d.plan?.entryPrices&&Delay.compare(d.plan,draft,bounds,3)
  return '<section class="card space">'+head('La misma cesta, otra apertura',tag(route))+
   '<p>La lista queda fijada al cierre D+0. En D+1 se compra en la primera apertura y en D+3 en la tercera. Cada compra se mantiene 15 sesiones.</p>'+
   (m?'<div class="stats">'+stat('D+1 · media neta',pct(m.arms[0].mean,2))+stat('D+3 · media neta',pct(m.arms[2].mean,2))+stat('D+3 más barato',pc(m.arms[2].cheap))+'</div><p class="note">'+m.rows.length+' listas históricas solapadas · Gastos de Mi plan · Media por operación. La referencia de abajo usa la primera apertura y costes estándar.</p>':'')+
   '<button class="link" data-tab="Plan" data-compare="cost">Comparar las 15 aperturas en Mi plan ↗</button></section>'
 }
 function choices(field,values,selected){
  return '<div class="pchoices">'+values.map(([k,name,caption])=>'<button type="button" aria-pressed="'+(k===selected)+'" data-'+field+'="'+k+'">'+name+'<small>'+caption+'</small></button>').join('')+'</div>'
 }
 const field=(k,txt,min,max)=>'<label>'+txt+'<input id="budget-'+k+'" name="'+k+'" type="number" inputmode="decimal" step="any" min="'+min+'" max="'+max+'" required value="'+Number(draft[k])+'"></label>'
 function editor(){
  return '<form id="planform" class="card planedit">'+
   '<h3>Elige tu modelo</h3>'+choices('strategy',[['Adaptativo','Adaptativo','5 valores · 20 %'],['Tendencia','Tendencia','4 valores · 25 %']],draft.route)+
   '<p class="note">'+(draft.route==='Adaptativo'?'Combina tendencia, persistencia, rotación, retrocesos y aprendizaje automático.':'Ordena por las subidas a 20 y 60 sesiones, ajustadas por volatilidad.')+'</p>'+
   '<div class="tag">Cómo entra tu dinero</div>'+choices('parts',[[1,'Todo junto','Cada 15 sesiones'],[3,'En 3 partes','Cada 5 sesiones'],[15,'En 15 partes','Cada sesión']],draft.parts)+
   '<div class="moneygrid">'+field('cash','Capital inicial en USD',.01,1e9)+field('flat','Fijo por orden ($)',0,1e6)+field('rate','Variable por orden (%)',0,99)+'</div>'+
   '<div id="allocation"></div></form>'
 }
 function allocation(p){
  const c=draft,s=sizing(c)
  if(err||!s.ok)return '<p class="warning" role="alert">'+(err||'Este reparto no cubre los gastos. Revisa las comisiones o elige menos partes.')+'</p>'
  const timing=c.parts===1?'Se invierte todo en la apertura elegida.':c.parts===3?'Tres partes iguales, separadas por cinco sesiones.':'Se divide el dinero en 15 partes iguales. Entra una por sesión durante 15 sesiones.'
  const delayMenu='<label class="datepick">Cuándo comprar la lista fija<select id="entryLag">'+Array.from({length:15},(_,j)=>'<option value="'+(j+1)+'" '+(draft.lag===j+1?'selected':'')+'>D+'+(j+1)+' · '+(j+1)+'.ª apertura tras la señal</option>').join('')+'</select></label>'
  const dateMenu=p.options?'<label class="datepick">Cierre que elige los valores<select id="startDay"><option value="">'+(cfg.anchor&&p.active&&!p.reset?'Mantener · '+date(p.active.upcoming.signal,true):'Primer cierre disponible')+'</option>'+p.options.filter(day=>at(p.fresh.days[p.fresh.days.indexOf(day)+draft.lag],true)>Date.now()).map(day=>'<option value="'+day+'" '+(day===pickDay?'selected':'')+'>'+date(day,true)+'</option>').join('')+'</select></label>':''
  const changeText=p.reset?'Se inicia un nuevo calendario con el capital indicado. '+(p.active.active.length?'Se conservan las compras abiertas hasta la última venta. Después empieza el nuevo reparto. ':''):'El cambio se aplica desde la próxima entrada. Las compras anteriores mantienen modelo, importe y fecha de venta.'
  const update=cfg.anchor&&dirty()?'<p class="note gold">'+changeText+'</p>':''
  const ctrl=cfg.anchor&&!dirty()?'<div class="split"><span class="up">Plan activo en este navegador</span><button type="button" class="link" data-plan="stop">Finalizar</button></div>':'<div class="actions"><button type="submit" data-open-date="'+(p.cal?.upcoming.entry||'')+'" class="primary" '+(!p.cal||p.cal.stale?'disabled':'')+'>'+(cfg.anchor?'Aplicar cambios':'Activar mi plan')+'</button>'+(dirty()?'<button type="button" class="link" data-plan="discard">Deshacer</button>':'')+'</div>'
  return '<div class="entrybudget"><small>Por entrada · '+usd(s.part)+'</small><b>'+s.k+' × '+usd(s.ticket)+'</b><p>'+timing+' Cada parte mantiene sus '+s.k+' valores durante 15 sesiones.</p>'+
   '<details><summary>Gastos de las '+s.orders+' órdenes</summary><p>Un ciclo a precios constantes cuesta '+usd(s.cost*c.parts)+'. Incluye compras y ventas. El reparto ya descuenta los gastos de compra. Cada parte vuelve a invertir su propio saldo al vencer.</p></details></div>'+
   (historyMode?'<button type="button" class="secondary" data-mode="agenda">Volver al calendario · D+'+c.lag+'</button>':dateMenu+delayMenu+update+ctrl)+'<p class="note">'+(noticeText||'Simulación local en este navegador. La web no envía órdenes ni alertas externas.')+'</p>'
 }
 function top(){
  const changed=dirty()||!!err
  const heading=changed?'Vista previa · sin aplicar':cfg.anchor?'Seguimiento simulado':'Explorar un plan'
  return '<div><div class="kicker">'+heading+'</div>'+
   '<h2>'+(changed||cfg.anchor?short(draft):'Mi plan')+'</h2>'+
   (cfg.anchor?'<p class="note">'+(changed?'Sigue activo · '+short(cfg)+' · ':'')+usd(cfg.cash)+' de partida · '+counts[cfg.route]+' valores por entrada · '+interval(cfg.parts)+'.</p>':'')+'</div>'+
   '<div class="pchoices"><button data-mode="agenda" aria-pressed="'+!historyMode+'">Calendario</button><button data-mode="history" aria-pressed="'+historyMode+'">¿Cuándo entrar?</button></div>'
 }
 function journal(){
  if(!cfg.anchor)return teaser()
  const cal=calendar(calendarData(),cfg)
  if(!cal)return teaser()
  const entries=cal.items.filter(x=>x.entry<=cal.today&&at(x.entry,true)<=Date.now()).reverse()
  return teaser()+'<section class="card space"><div class="split"><h3>Mis entradas simuladas</h3>'+go('Plan','Ver calendario')+'</div>'+
   (entries.length?'<p class="note">Cada fila conserva el modelo y los valores de su fecha de entrada.</p>'+ledger(entries):'<p class="note">El seguimiento está activo. La primera apertura prevista es el '+fullTime(cal.upcoming.entry,true)+'.</p>')+'</section>'
 }
 function message(){
  return '<div class="ruletext"><b>¿Y si mañana cambia la lista?</b> Mantienes cada compra hasta el cierre de su sesión 15. '+(draft.parts===1?'Mientras tanto, las listas nuevas no generan otra entrada.':draft.parts===3?'Cada cinco sesiones entra únicamente la parte a la que le toca, con la lista de su propio cierre.':'La lista siguiente se usa para otra parte del dinero. La primera sigue invertida.')+'</div>'
 }
 function output(p){
  if(err||!sizing(draft).ok)return '<section class="card"><h3>Revisa los importes</h3><p class="note">Ajusta los campos para volver a calcular la simulación. El plan guardado sigue igual.</p></section>'
  return historyMode?analysis():agenda(p)+message()
 }
 function redraw(){
  const p=preview()
  document.querySelector('#allocation').innerHTML=allocation(p)
  document.querySelector('#planbody').innerHTML=output(p)
  document.querySelector('#planheading').innerHTML=top()
 }
 function renderPage(){
  const p=preview()
  return '<div class="plan"><div class="split planbar" id="planheading">'+top()+'</div>'+
   (saved?'':'<p class="warning">El navegador no ha podido guardar el plan. Al recargar se perderán los cambios.</p>')+
   '<div class="workplan">'+editor().replace('<div id="allocation"></div>','<div id="allocation">'+allocation(p)+'</div>')+
   '<div id="planbody">'+output(p)+'</div></div></div>'
 }
 function inputAmounts(){
  const form=document.querySelector('#planform')
  if(!form.checkValidity()){
   err='Introduce capital positivo y gastos no negativos. El porcentaje debe estar entre 0 y 99.'
   return false
  }
  for(const key of ['cash','flat','rate'])draft[key]=Number(document.querySelector('#budget-'+key).value)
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
  if(!historyMode||!probe||!e.target.closest?.('#planplot svg'))return
  const box=e.target.closest('svg').getBoundingClientRect()
  cursor(((e.clientX-box.left)*605/box.width-50)*(probe.dates.length-1)/543)
 })
 document.addEventListener('submit',e=>{
  if(e.target.id!=='planform')return
  e.preventDefault()
  if(historyMode)return
  if(!inputAmounts()||!sizing(draft).ok){redraw();return}
  const p=preview()
  if(!p.cal||p.cal.stale){redraw();return}
  if(document.querySelector('[data-open-date]')?.dataset.openDate!==p.cal.upcoming.entry){
   noticeText='Ha cambiado la fecha de entrada. Revisa el calendario y vuelve a aplicar el plan.'
   redraw()
   return
  }
  cfg=p.c
  save()
  draft={...cfg};pickDay='';historyMode=false;view='';focusedSymbol=''
  noticeText='Plan aplicado. La portada y las próximas señales siguen este calendario en este navegador.'
  render()
  scrollTo(0,0)
 })
 document.addEventListener('change',e=>{
  if(e.target.id==='planrange'){span=e.target.value;historyStart='';redraw()}
  if(e.target.id==='entryLag'){
   draft.lag=Number(e.target.value)
   noticeText='Revisa la fecha de la lista, la apertura y el cierre de venta.'
   historyMode=false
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
   historyMode=false
   redraw()
  }
 })
 document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  const {mode,parts,strategy,offset,plan,useDelay}=b.dataset
  if(useDelay){
   draft.lag=Number(useDelay)
   historyMode=false
   noticeText='Vista previa de D+'+draft.lag+'. El plan solo se guarda al confirmar.'
   redraw()
   document.querySelector('#planheading')?.scrollIntoView?.({block:'start'})
   return
  }
  if(!mode&&!parts&&!strategy&&offset==null&&!plan)return
  if(err&&(strategy||parts)){document.querySelector('#planform')?.reportValidity();return}
  noticeText=''
  if(mode){
   historyMode=mode==='history'
   redraw()
   if(typeof innerWidth!=='undefined'&&innerWidth<=850)document.querySelector('#planbody')?.scrollIntoView({block:'start'})
   return
  }
  if(offset!=null){phase=Number(offset);redraw();document.querySelector('[data-offset="'+phase+'"]')?.focus({preventScroll:true});return}
  if(plan==='stop'){
   if(!confirm('¿Finalizar el seguimiento local de todas las cestas? Se conservarán el modelo y los importes. No se envían órdenes.'))return
   cfg={...cfg,anchor:'',versions:[],carry:[]};save()
  }
  if(plan){draft={...cfg};pickDay='';err='';historyMode=false}
  if(routes.includes(strategy))draft.route=strategy
  if(modes.includes(+parts))draft.parts=+parts
  render()
 })
 function enter(compare=false){
  historyMode=compare
  if(compare){phase=3;span=spanView;historyStart=''}
 }
 function refresh(){
  if(!d||document.hidden||dialog.open)return
  const box=document.querySelector('#planbody')
  if(box&&!historyMode&&!document.activeElement?.closest('#planform')){
   const p=preview()
   const html=output(p)
   if(box.dataset.last!==html){
    const open=Array.from(box.querySelectorAll('details'),x=>x.open)
    box.innerHTML=html;box.dataset.last=html
    box.querySelectorAll('details').forEach((x,i)=>x.open=!!open[i])
    document.querySelector('#allocation').innerHTML=allocation(p)
   }
  }
  const strip=document.querySelector('.planstrip')
  if(strip&&strip.outerHTML!==teaser())strip.outerHTML=teaser()
 }
 if(typeof window!=='undefined')setInterval(refresh,60000)
 document.addEventListener('visibilitychange',refresh)
 return {renderPage,teaser,journal,calendar,test,sizing,at,enter,delayLink,context,strategy:()=>cfg.route}
})()
