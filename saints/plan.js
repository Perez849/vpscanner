// Plan local. Ni las tarifas ni la fecha elegida viajan al servidor.
const Plan=(()=>{
 const routes=['Adaptativo','Tendencia'], modes=[1,3,15], counts={Adaptativo:5,Tendencia:4}
 const defaults={route:routes[0],parts:1,cash:10000,flat:1,rate:0.1,anchor:''}
 const id='saints-plan-v1'
 let cfg={...defaults},saved=true,span='Desde 2024',phase=0
 try{
  const c=JSON.parse(localStorage.getItem(id))
  if(c && routes.includes(c.route)&&modes.includes(c.parts)&&[c.cash,c.flat,c.rate].every(Number.isFinite)&&c.cash>0&&c.flat>=0&&c.rate>=0&&c.rate<=20&&(!c.anchor||/^20\d\d-\d\d-\d\d$/.test(c.anchor)))cfg=c
 }catch{}
 const save=()=>{try{localStorage.setItem(id,JSON.stringify(cfg));saved=true}catch{saved=false}}
 const usd=(v,n=2)=>fmt(v,n)+' $'
 const median=v=>v.slice().sort((x,y)=>x-y)[(v.length-1)/2]
 const label=n=>({1:'1 bloque',3:'3 tramos',15:'15 tramos'})[n]
 const interval=n=>n===15?'cada sesión':'cada '+15/n+' sesiones'
 function sizing(c,n=c.parts){
  const k=counts[c.route],part=c.cash/n,r=c.rate/100
  const ticket=Math.max(0,(part/k-c.flat)/(1+r))
  const cost=2*k*(c.flat+ticket*r)
  return {k,part,ticket,cost,orders:2*k*n,burden:cost/part,ok:cost<part}
 }
 // Portfolios start in cash. Each sleeve reinvests its own liquidation value.
 // Mark net of both sides daily, subtract each order fee only once.
 function test(p,c,range,n,offset,curve=null){
  const {days,paths,spy}=p, a=days.indexOf(range.start),b=days.indexOf(range.end)
  if(a<0||b<=a)return null
  const r=c.rate/100, fee=counts[c.route]*c.flat, step=15/n
  const parts=Array(n).fill(c.cash/n)
  let peak=c.cash,dd=0,net=c.cash,fees=0,orders=0
  for(let i=a+1;i<=b;i++){
   const j=i-a-1-offset
   if(j<0){curve?.push(100);continue}
   const age=j%step,slot=Math.floor(j/step)%n
   if(!age){
    const capital=parts[slot],buy=(capital-fee)/(1+r)
    if(buy*(1-r)<=fee)return null
    const path=paths[c.route][i-1]
    parts[slot]={buy,path,start:i,capital}
    fees+=fee+buy*r
    orders+=counts[c.route]
   }
   net=0
   for(let h=0;h<n;h++){
    const leg=parts[h]
    if(typeof leg==='number'){net+=leg;continue}
    const elapsed=i-leg.start,sale=leg.buy*(1+leg.path[elapsed]/1e7)
    const value=sale*(1-r)-fee
    if(!Number.isFinite(value)||value<=0)return null
    if(elapsed===14||i===b){
     fees+=fee+sale*r
     orders+=counts[c.route]
     parts[h]=value
    }
    net+=value
   }
   curve?.push(100*net/c.cash)
   peak=Math.max(peak,net)
   dd=Math.min(dd,net/peak-1)
  }
  return {total:net/c.cash-1,dd,fees,orders,ref:spy[b]/spy[a]-1}
 }
 function scenarios(p,c,range,n){
  const tests=Array.from({length:15/n},(_,j)=>test(p,c,range,n,j))
  return tests.some(x=>!x)?null:{tests,med:median(tests.map(x=>x.total)),wins:tests.filter(x=>x.total>x.ref).length}
 }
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
  const today=dayNY(now)
  if(today<'2026-01-02'||today>'2028-12-31')return null
  const days=data.days.slice()
  for(let t=Date.parse(days.at(-1))+86400000;t<=Math.min(now+100*86400000,Date.parse('2028-12-31'));t+=86400000){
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
  if(origin<0)return null
  const items=[],step=15/c.parts
  for(let j=origin;j<=i+30;j+=step){
   if(j+15<i)continue
   const signal=days[j],entry=days[j+1],exit=days[j+15]
   const snap=data.confirmed[signal]
   const syms=(snap&&Date.parse(snap.stamp)<at(entry,true))?snap[c.route]:null
   const state=now>=at(exit)?(syms?'Cerrado':'Omitido'):now>=at(entry,true)?
    (!syms?'Omitido':today===exit?'Salida al cierre':'En curso'):
    syms?'Preparado':signal===today?'Esperar edición':'Pendiente'
   items.push({signal,entry,exit,syms,state,part:1+((j-origin)%15)/step,
    age:Math.max(0,Math.min(15,i-j-Number(today!==days[i]||at(days[i],true)>now)))})
  }
  const active=items.filter(x=>x.state==='En curso'||x.state==='Salida al cierre')
  const upcoming=items.find(x=>at(x.entry,true)>now)
  const due=active.find(x=>x.exit===today)
  const ready=upcoming?.state==='Preparado'
  const first=due|| (ready?upcoming:null) ||active[0]||upcoming
  if(!first||!upcoming)return null
  const stale=days[i-1]>data.days.at(-1)
  return {items,active,upcoming,due,ready,first,stale,start:days[origin],today}
 }
 function notice(cal){
  if(!cal)return ['Fuera de calendario','Comprueba la fecha del dispositivo y el calendario bursátil.']
  const {stale,due,ready,active,upcoming,today}=cal
  if(due)return ['Salida prevista al cierre','Termina el tramo '+due.part+' · '+time(at(due.exit))+'. La siguiente cesta depende de una nueva edición confirmada.']
  if(stale)return ['Datos pendientes','Faltan cierres recientes. Revisa los vencimientos y espera a que se actualice la edición.']
  if(!sizing(cfg).ok)return ['Revisar gastos','Las comisiones agotan el presupuesto del tramo.']
  if(ready)return ['Cesta confirmada','Entrada simulada en la apertura del '+time(at(upcoming.entry,true))+'. Conserva el resto de tramos hasta su vencimiento.']
  if(upcoming.signal<today||upcoming.signal===today&&Date.now()>=at(today))return ['Esperar confirmación','Sin lista confirmada para la próxima apertura. Si sigue faltando al abrir, este tramo se queda en efectivo.']
  if(active.length)return ['Mantener el calendario','Hay '+active.length+(active.length===1?' tramo en curso.':' tramos en curso.')+' El cambio del ranking no adelanta la salida. Próxima señal del '+date(upcoming.signal,true)+'.']
  return ['Esperar al cierre','La próxima cesta se fija en la edición de cierre del '+date(upcoming.signal,true)+'. Hasta entonces, los candidatos pueden cambiar.']
 }
 const calendarData=()=>d.plan||{days:d.dates,confirmed:Object.fromEntries(d.tracking.snapshots.filter(x=>x.confirmed&&x.route==='Adaptativo').map(x=>[x.date,{stamp:x.stamp,Adaptativo:x.picks}]))}
 function teaser(){
  const cal=calendar(calendarData(),cfg)
  const [status,desc]=notice(cal)
  return '<div class="planstrip"><div><div class="tag">Plan · '+cfg.route+' · '+label(cfg.parts)+'</div><b>'+status+'</b><p>'+desc+'</p></div>'+go('Plan','Ver calendario y costes')+'</div>'
 }
 const field=(k,title,max,min=0)=>'<label>'+title+'<input type="number" step="any" min="'+min+'" max="'+max+'" required inputmode="decimal" id="budget-'+k+'" value="'+Number(cfg[k])+'"></label>'
 const choose=(k,title,vals,f)=>'<label>'+title+'<select id="budget-'+k+'" '+(cfg.anchor?'disabled':'')+'>'+vals.map(v=>'<option value="'+v+'" '+(cfg[k]===v?'selected':'')+'>'+f(v)+'</option>').join('')+'</select></label>'
 function editor(){
  return '<form id="planform" class="card"><div class="planfields">'+
   choose('route','Modelo',routes,x=>x)+choose('parts','Distribución',modes,x=>label(x))+
   field('cash','Capital en USD',1e9,1)+field('flat','Fijo por orden · $',1e6)+field('rate','Variable por lado · %',20)+
   '<button class="primary" type="submit">Recalcular</button></div><p class="note">Ejemplo editable en dólares. Incluye en el porcentaje la comisión variable, el deslizamiento y el cambio si se aplica en cada orden. Un 0,10 equivale a 10 puntos básicos por lado. Solo se guarda en este navegador.'+
   (saved?'':' Almacenamiento bloqueado, los cambios se perderán al salir.')+(cfg.anchor?' Para cambiar de estrategia o frecuencia, termina primero el calendario local.':'')+'</p></form>'
 }
 function agenda(cal){
  if(!cal)return '<section class="card space">Sin calendario disponible. Comprueba el reloj del dispositivo y el calendario de NYSE.</section>'
  const {upcoming:u,active,items,stale,ready}=cal
  const {k,ticket,part,ok}=sizing(cfg)
  const [status,desc]=notice(cal)
  const missed=items.filter(x=>x.state==='Omitido')
  const rows=items.slice(0,items.indexOf(u)+cfg.parts+1)
  const held=active.flatMap(x=>x.syms)
  const same=[...new Set(held.filter((x,i)=>held.indexOf(x)!==i||u.syms?.includes(x)))]
  const live=cal.due||active[0]
  const current=live?'<div class="nowbox"><div class="tag">'+(cal.due?'Vence hoy':'Próximo vencimiento')+' · tramo '+live.part+' · sesión '+live.age+' de 15</div><b>'+esc(live.syms.join(' · '))+'</b><p class="note">Salida prevista el '+time(at(live.exit))+'.</p></div>':''
  const dates=[['Señal · cierre',time(at(u.signal))],['Entrada · apertura',time(at(u.entry,true))],['Salida · sesión 15',time(at(u.exit))]]
  return '<section class="card space planstatus"><div class="split"><div class="tag">'+(cfg.anchor?'Calendario iniciado · '+date(cfg.anchor,true):'Vista previa · sin iniciar')+'</div>'+tag('Simulación','warn')+'</div><h2>'+status+'</h2><p>'+desc+'</p>'+current+
   '<div class="tag">Próximo tramo '+u.part+' de '+cfg.parts+' · '+cfg.route+'</div><div class="plansteps">'+dates.map(([t,v],i)=>'<div><small>'+('0'+(i+1))+' &nbsp; '+t+'</small><b>'+v+'</b></div>').join('')+'</div>'+
   (ready&&!stale&&ok?'<h3>'+u.syms.map(s=>pick(s)?'<button class="gold" data-s="'+esc(s)+'">'+esc(s)+' ↗</button>':esc(s)).join(' · ')+'</h3>':'')+
   '<p class="note">'+(ok?'Presupuesto inicial de '+usd(part)+' por tramo, con '+k+' posiciones iguales de '+usd(ticket)+' tras gastos de entrada. Al renovar, se usa el saldo disponible del tramo.':'Los costes no dejan saldo invertible.')+' Las horas son de mercado. La edición de cierre se programa a las 23:17 de Madrid en días laborables.</p>'+
   (cfg.anchor?'<button class="link" data-plan="stop">Finalizar calendario local</button>':ok&&!stale?'<button class="primary" data-plan="start">Iniciar seguimiento simulado</button>':'')+
   '<p class="note">La vista previa se desplaza con el mercado. Iniciar fija la fecha de señal en este dispositivo. Sin conexión al bróker, órdenes ni avisos externos.</p></section>'+
   '<section class="card">'+head('Agenda de tramos',tag(interval(cfg.parts)))+
   '<div class="table planagenda"><table><thead><tr><th>Tramo</th><th>Estado</th><th>Señal</th><th>Apertura</th><th>Cierre 15</th><th>Cesta confirmada</th></tr></thead><tbody>'+
   rows.map(x=>'<tr><td data-key="Tramo">'+x.part+'</td><td data-key="Estado" class="'+(x.state==='En curso'?'up':'gold')+'">'+x.state+(active.includes(x)?' · '+x.age+'/15':'')+'</td><td data-key="Señal">'+date(x.signal)+'</td><td data-key="Apertura">'+time(at(x.entry,true)).replace(' Madrid','')+'</td><td data-key="Cierre 15">'+time(at(x.exit)).replace(' Madrid','')+'</td><td data-key="Cesta">'+esc(x.syms?.join(' · ')||'—')+'</td></tr>').join('')+
   '</tbody></table></div>'+(same.length?'<p class="note gold">Exposición repetida en '+esc(same.join(', '))+'. Cada tramo conserva su vencimiento.</p>':'')+
   (missed.length?'<p class="note down">Falta confirmación antes de la apertura en '+missed.length+' tramo(s). Se omiten hasta la siguiente rotación.</p>':'')+
   '<p class="note">Horas de Madrid · <a class="gold" href="https://www.nyse.com/trade/hours-calendars">Calendario NYSE ↗</a>. Fechas previstas, sujetas a cambios. El registro general agrupa señales repetidas, mientras que el plan permite que un mismo activo aparezca en varios tramos.</p></section>'
 }
 function costs(){
  const {k}=sizing(cfg)
  return '<section class="card">'+head('El coste de escalonar',tag('15 sesiones'))+
  '<div class="plansteps">'+modes.map(n=>{
   const s=sizing(cfg,n)
   return '<div class="'+(cfg.parts===n?'chosen':'')+'"><small>'+label(n)+' · '+s.orders+' órdenes</small><b>'+(s.ok?usd(s.cost*n)+' · '+fmt(s.burden*100,2)+' %':'Sin saldo')+'</b><p class="note">'+interval(n)+' · '+usd(s.ticket)+' por activo</p></div>'
  }).join('')+'</div><p class="note">Coste inicial de una rotación completa a precios constantes. Con '+k+' valores, cada tramo implica '+k+' compras y '+k+' ventas. La parte fija se multiplica con los tramos. La proporcional apenas varía para el mismo capital. Sin compensar órdenes ni redondear a títulos enteros.</p></section>'
 }
 function explanation(p,range,active){
  if(!active)return ''
  const a=p.days.indexOf(range.start),b=p.days.indexOf(range.end)
  const n=cfg.parts
  const i=Math.min(phase,active.tests.length-1)
  const result=active.tests[i],base=[100],gross=[100]
  test(p,cfg,range,n,i,base)
  test(p,{...cfg,flat:0,rate:0},range,n,i,gross)
  const spy=p.spy.slice(a,b+1).map(x=>100*x/p.spy[a])
  const shift=active.tests.length>1?'<div class="planvariants">'+active.tests.map((v,j)=>'<button data-offset="'+j+'" aria-pressed="'+(j===i)+'" class="'+(v.total>v.ref?'up':'down')+'"><small>Día +'+j+'</small>'+pc(v.total)+'</button>').join('')+'</div>':''
  const diff=(gross.at(-1)-base.at(-1))
  const other=cfg.route==='Adaptativo'?'Tendencia':'Adaptativo'
  const rival=scenarios(p,{...cfg,route:other},range,n)
  return '<div class="planreview"><h3>'+label(n)+' · efecto de la fecha de inicio</h3>'+
   '<p class="note">'+(shift?'Toca una fecha para comparar. El color indica si superó a SPY.':'Hay una sola secuencia al escalonar a diario.')+' La simulación empieza con efectivo hasta la entrada.</p>'+shift+
   '<div class="tag">Primera señal · '+date(p.days[a+i],true)+' · '+result.orders+' órdenes</div>'+
   '<div class="plansteps"><div><small>Saldo final neto</small><b>'+usd(cfg.cash*(1+result.total))+'</b></div><div><small>Gastos acumulados</small><b>'+usd(result.fees)+'</b></div><div><small>Caída máxima</small><b>'+pc(result.dd)+'</b></div></div>'+
   '<div class="chartbox">'+graph([base,spy,gross],p.days.slice(a,b+1),[cfg.route+' neto','SPY','Sin gastos'])+'</div>'+
   '<p class="note">Los gastos reducen el resultado en '+fmt(Math.max(0,diff),2)+' puntos, incluido el efecto de reinvertir menos capital.'+(rival?' Con el mismo reparto, la mediana de '+other+' fue '+pc(rival.med)+' frente a '+pc(active.med)+' de '+cfg.route+'.':'')+'</p></div>'
 }
 function results(){
  const p=d.plan
  if(!p)return '<section class="card"><h3>Histórico pendiente</h3><p>El próximo cálculo completo de trayectorias permitirá comparar las tres frecuencias con gastos. El simulador de costes por ciclo ya está disponible.</p>'+go('Modelo','Ver resultados con costes estándar')+'</section>'
  const ranges={'Desde 2024':d.reports.recent,'2018–2023':d.reports.control,'Desde 2018':d.reports.full}
  const years=[...new Set(p.days.map(x=>x.slice(0,4)))].reverse()
  for(const yr of years){
   const ds=p.days.filter(x=>x.startsWith(yr))
   if(ds.length>30)ranges['Año '+yr]={start:ds[0],end:ds.at(-1)}
  }
  const range=ranges[span]||ranges['Desde 2024']
  const ref=p.spy[p.days.indexOf(range.end)]/p.spy[p.days.indexOf(range.start)]-1
  const rows=modes.map(n=>scenarios(p,cfg,range,n))
  const active=rows[modes.indexOf(cfg.parts)]
  const choice='<select id="planrange" aria-label="Periodo de costes">'+Object.keys(ranges).map(k=>'<option '+(span===k?'selected':'')+'>'+k+'</option>').join('')+'</select>'
  const eligible=rows.map((g,i)=>g&&{n:modes[i],med:g.med}).filter(Boolean).sort((a,b)=>b.med-a.med)
  const best=eligible[0]
  const lead=best?'<p class="note">'+(best.med>ref?'La mayor mediana neta de este periodo corresponde a '+label(best.n)+' ('+pc(best.med)+').':'Ninguna de las medianas calculadas superó a SPY.')+' El resultado depende del periodo y de las tarifas. No identifica el mejor día futuro.</p>':''
  return '<section class="card">'+head('Después de gastos',choice)+
   '<p>'+cfg.route+' · '+date(range.start,true)+' — '+date(range.end,true)+' · SPY mantenido '+pct(ref)+'</p>'+
   '<div class="table"><table class="ranktable"><thead><tr><th>Plan</th><th>Neto día 0</th><th>Gastos día 0</th><th>Caída máx. día 0</th><th>Mediana neta</th><th>Inicios que baten a SPY</th></tr></thead><tbody>'+
   rows.map((g,i)=>'<tr class="'+(cfg.parts===modes[i]?'prime':'')+'"><td>'+label(modes[i])+'</td>'+(g?'<td>'+pct(g.tests[0].total)+'</td><td>'+usd(g.tests[0].fees,0)+'</td><td>'+pc(g.tests[0].dd)+'</td><td>'+pct(g.med)+'</td><td>'+g.wins+' de '+g.tests.length+'</td>':'<td colspan="5">Saldo insuficiente en algún inicio</td>')+'</tr>').join('')+'</tbody></table></div>'+
   lead+(active?'<div class="audit"><div class="tag">'+label(cfg.parts)+' · '+active.tests[0].orders+' órdenes en el periodo desde el día 0</div><p>La mediana de los inicios '+(active.med>ref?'superó':'no superó')+' a SPY. '+(active.tests.length>1?'Los resultados van de '+pc(Math.min(...active.tests.map(x=>x.total)))+' a '+pc(Math.max(...active.tests.map(x=>x.total)))+'.':'Con un tramo por sesión solo queda una fase del calendario.')+'</p></div>':'')+
   '<p class="note">Día 0 es el primer cierre del intervalo. Desplazar el arranque cambia toda la secuencia de cestas. Un bloque tiene 15 inicios posibles, tres tramos tienen cinco y el reparto diario uno. Escoger el mejor después de verlo introduce sesgo. Los inicios se solapan.</p>'+
   explanation(p,range,active)+
   '<details><summary>Cómo se calculan estas cifras</summary><p>Cada periodo empieza en efectivo. Se entra en la apertura posterior a la señal y se reinvierte cada tramo por separado. Todas las variantes terminan el mismo día, con las posiciones abiertas valoradas al cierre descontando una salida teórica. Cada año se reinicia desde su primera sesión disponible. Las caídas se miden a cierres diarios.</p><p>El precio de compra se ajusta al presupuesto descontando los gastos. Cada venta paga el fijo y el porcentaje sobre su importe. Estos importes sustituyen los 20 puntos básicos estándar de Modelo, que usa bloques completos para los inicios alternativos. SPY incorpora dividendos, sin costes. No hay impuestos, efecto EUR/USD ni restricción por acciones enteras. Hay sesgo de supervivencia y las señales reconstruidas pueden diferir de las publicadas.</p></details></section>'
 }
 function renderPage(){
  const cal=calendar(calendarData(),cfg)
  return '<div class="plan">'+title('Mi plan de seguimiento','Simulación de 15 sesiones · '+cfg.route+' · '+label(cfg.parts)+' · '+interval(cfg.parts))+
  editor()+'<div id="liveplan" aria-live="polite">'+agenda(cal)+'</div>'+costs()+results()+
  '<section class="card">'+head('Reglas del plan',go('Modelo','Ver metodología'))+
  [['01 · Antes de la entrada','Adaptativo combina cinco estrategias y escoge cinco activos al 20 % del tramo. Tendencia toma cuatro al 25 %. El reparto entre activos es igual, aunque las puntuaciones difieran. Un percentil alto no indica probabilidad de ganar.'],
   ['02 · Al abrir el mercado','Solo cuenta la cesta publicada tras el cierre de la señal. Si falta la edición, se omite ese tramo. Si se pierde la apertura, el modelo no justifica perseguir el precio. Comprueba el capital disponible, la liquidez, los solapamientos, las restricciones de los ETF y las normas de operativa personal.'],
   ['03 · Mientras sigue abierto','La sesión de entrada cuenta como la primera. Los cambios intradía son informativos. El modelo no ha validado salidas por ranking, stop ni objetivo. Si el riesgo no encaja, no inicies una posición por seguir la simulación.'],
   ['04 · Al vencer','Se simula la venta al cierre de la sesión 15. El nuevo listado se conoce más tarde y se simula la compra en la apertura siguiente. Un valor repetido también suma gastos. Si no puedes replicar la cesta, la rentabilidad de ese tramo deja de ser comparable.']].map(([t,v])=>'<div class="line"><b>'+t+'</b><p class="note">'+v+'</p></div>').join('')+'</section></div>'
 }
 document.addEventListener('input',e=>{
  if(e.target.form?.id==='planform'){
   e.target.form.dataset.edited='1'
   const start=document.querySelector('[data-plan="start"]')
   if(start)start.textContent='Aplicar cambios antes de iniciar'
  }
 })
 document.addEventListener('submit',e=>{
  if(e.target.id!=='planform')return
  e.preventDefault()
  const get=k=>document.querySelector('#budget-'+k).value
  cfg={...cfg,route:get('route'),parts:+get('parts'),cash:+get('cash'),flat:+get('flat'),rate:+get('rate')}
  phase=0;save();render()
 })
 document.addEventListener('change',e=>{
  if(e.target.id==='planrange'){span=e.target.value;phase=0;render()}
  if(e.target.id==='budget-route'||e.target.id==='budget-parts')e.target.form.requestSubmit()
 })
 document.addEventListener('click',e=>{
  const offset=e.target.closest('button[data-offset]')
  if(offset){phase=Number(offset.dataset.offset);render();return}
  const btn=e.target.closest('button[data-plan]')
  if(!btn)return
  if(btn.dataset.plan==='start'){
   const form=document.querySelector('#planform')
   if(!form.reportValidity())return
   if(form.dataset.edited){form.requestSubmit();return}
   const cal=calendar(calendarData(),cfg)
   if(!cal||cal.stale||!sizing(cfg).ok)return
   cfg.anchor=cal.start
  }else if(btn.dataset.plan==='stop'){
   if(!confirm('¿Finalizar el seguimiento simulado en este navegador? Se conservarán el capital y las tarifas del ejemplo.'))return
   cfg.anchor=''
  }else return
  save();render()
 })
 function refresh(){
  if(!d||document.hidden||dialog.open)return
  const box=document.querySelector('#liveplan')
  if(box&&!document.querySelector('#planform')?.dataset?.edited){const html=agenda(calendar(calendarData(),cfg));if(box.innerHTML!==html)box.innerHTML=html}
  const strip=document.querySelector('.planstrip')
  if(strip&&strip.outerHTML!==teaser())strip.outerHTML=teaser()
 }
 if(typeof window!=='undefined')setInterval(refresh,60000)
 document.addEventListener('visibilitychange',refresh)
 return {renderPage,teaser,calendar,test,scenarios,sizing,at}
})()
