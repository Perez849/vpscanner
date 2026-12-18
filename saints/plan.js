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
  if(ready)return ['Cesta confirmada','Entrada simulada en la apertura del '+time(at(upcoming.entry,true))+'.'+(active.length?' Los tramos ya abiertos mantienen su fecha de salida.':'')]
  if(upcoming.signal<today||upcoming.signal===today&&Date.now()>=at(today))return ['Esperar la lista de cierre','La edición de las 23:17 de Madrid registra la lista definitiva. Si no está confirmada antes de la apertura, este tramo se queda en efectivo.']
  if(active.length)return ['Mantener hasta el vencimiento','Hay '+active.length+(active.length===1?' tramo en curso.':' tramos en curso.')+' El cambio del ranking no adelanta la salida. Próxima señal del '+date(upcoming.signal,true)+'.']
  return ['Esperar al cierre','La próxima cesta se fija en la edición de cierre del '+date(upcoming.signal,true)+'. Hasta entonces, los candidatos pueden cambiar.']
 }
 const calendarData=()=>d.plan||{days:d.dates,confirmed:Object.fromEntries(d.tracking.snapshots.filter(x=>x.confirmed&&x.route==='Adaptativo').map(x=>[x.date,{stamp:x.stamp,Adaptativo:x.picks}]))}
 function teaser(){

  const cal=calendar(calendarData(),cfg)
  const [status,desc]=notice(cal)
  if(!cfg.anchor)return '<div class="planstrip"><div><div class="tag">Simulación · sin iniciar · '+cfg.route+'</div><b>'+status+'</b><p>'+desc+(cal&&!cal.stale&&!cal.ready?' La primera compra se simularía el '+time(at(cal.upcoming.entry,true))+' si se confirma la lista.':'')+'</p></div>'+go('Plan',cfg.configured?'Ver mi calendario':'Crear mi plan en 3 pasos')+'</div>'
  return '<div class="planstrip"><div><div class="tag">Plan · '+cfg.route+' · '+label(cfg.parts)+'</div><b>'+status+'</b><p>'+desc+'</p></div>'+go('Plan','Ver mi calendario')+'</div>'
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
  const dates=[['Se fija la lista al cierre',time(at(u.signal))],['Compra simulada · apertura',time(at(u.entry,true))],['Venta simulada · cierre 15',time(at(u.exit))]]
  return '<section class="card space planstatus"><div class="split"><div class="tag">'+(cfg.anchor?'Calendario iniciado · '+date(cfg.anchor,true):'Vista previa · sin iniciar')+'</div>'+tag('Simulación','warn')+'</div><h2>'+status+'</h2><p>'+desc+'</p>'+current+
   '<div class="tag">Próximo tramo '+u.part+' de '+cfg.parts+' · '+cfg.route+'</div><div class="plansteps">'+dates.map(([t,v],i)=>'<div><small>'+('0'+(i+1))+' &nbsp; '+t+'</small><b>'+v+'</b></div>').join('')+'</div>'+
   (ready&&!stale&&ok?'<div class="tag">Lista confirmada para este tramo</div><h3>'+u.syms.map(s=>pick(s)?'<button class="gold" data-s="'+esc(s)+'">'+esc(s)+' ↗</button>':esc(s)).join(' · ')+'</h3>':'')+
   '<p class="note">'+(ok?'Presupuesto inicial de '+usd(part)+' por tramo, con '+k+' posiciones iguales de '+usd(ticket)+' tras gastos de entrada. Al renovar, se usa el saldo disponible del tramo.':'Los costes no dejan saldo invertible.')+' Horas de Madrid. La compra de cada tramo cuenta como sesión 1. Los cambios en el listado no adelantan la venta.</p>'+
   (cfg.anchor?'<button class="link" data-plan="stop">Finalizar calendario local</button>':ok&&!stale?'<button class="primary" data-plan="start">Iniciar seguimiento simulado</button>':'')+
   '<p class="note">'+(cfg.anchor?'Seguimiento simulado en este dispositivo. La selección de un tramo abierto se mantiene hasta su vencimiento.':'Hasta que pulses iniciar, las fechas son una vista previa. Iniciar fija el calendario en este navegador, sin enviar órdenes.')+'</p></section>'+
   '<details id="agendaDetails" class="dayhelp" '+(cfg.anchor?'open':'')+'><summary>Calendario completo · '+interval(cfg.parts)+'</summary>'+
   '<div class="table planagenda"><table><thead><tr><th>Tramo</th><th>Estado</th><th>Señal</th><th>Apertura</th><th>Cierre 15</th><th>Cesta confirmada</th></tr></thead><tbody>'+
   rows.map(x=>'<tr><td data-key="Tramo">'+x.part+'</td><td data-key="Estado" class="'+(x.state==='En curso'?'up':'gold')+'">'+x.state+(active.includes(x)?' · '+x.age+'/15':'')+'</td><td data-key="Señal">'+date(x.signal)+'</td><td data-key="Apertura">'+time(at(x.entry,true)).replace(' Madrid','')+'</td><td data-key="Cierre 15">'+time(at(x.exit)).replace(' Madrid','')+'</td><td data-key="Cesta">'+esc(x.syms?.join(' · ')||'—')+'</td></tr>').join('')+
   '</tbody></table></div>'+(same.length?'<p class="note gold">Exposición repetida en '+esc(same.join(', '))+'. Cada tramo conserva su vencimiento.</p>':'')+
   (missed.length?'<p class="note down">Falta confirmación antes de la apertura en '+missed.length+' tramo(s). Se omiten hasta la siguiente rotación.</p>':'')+
   '<p class="note">Horas de Madrid · <a class="gold" href="https://www.nyse.com/trade/hours-calendars">Calendario NYSE ↗</a>. Fechas previstas, sujetas a cambios. El registro general agrupa señales repetidas, mientras que el plan permite que un mismo activo aparezca en varios tramos.</p></details>'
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
  const shift=active.tests.length>1?'<div class="planvariants">'+active.tests.map((v,j)=>'<button data-offset="'+j+'" aria-pressed="'+(j===i)+'" class="'+(v.total>v.ref?'up':'down')+'"><small>D+'+j+'</small>'+pc(v.total)+'</button>').join('')+'</div>':''
  const diff=(gross.at(-1)-base.at(-1))
  const other=cfg.route==='Adaptativo'?'Tendencia':'Adaptativo'
  const rival=scenarios(p,{...cfg,route:other},range,n)
  return '<div class="planreview"><h3>'+label(n)+' · efecto de la fecha de inicio</h3>'+
   '<p class="note">'+(shift?'Cada botón cambia únicamente la prueba histórica. Toca un inicio para comparar. El color indica si superó a SPY.':'Hay una sola secuencia al escalonar a diario.')+' La simulación empieza con efectivo hasta la entrada.</p>'+shift+
   historicalDates(range,i)+'<div class="tag">'+result.orders+' órdenes en el periodo</div>'+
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
   '<p class="note">El día 0 es el primer cierre del intervalo. Desplazar el arranque cambia toda la secuencia de cestas. Un bloque tiene 15 inicios posibles, tres tramos tienen cinco y el reparto diario uno. Escoger el mejor después de verlo introduce sesgo. Los inicios se solapan.</p>'+
   explanation(p,range,active)+
   '<details><summary>Cómo se calculan estas cifras</summary><p>Cada periodo empieza en efectivo. Se entra en la apertura posterior a la señal y se reinvierte cada tramo por separado. Todas las variantes terminan el mismo día, con las posiciones abiertas valoradas al cierre descontando una salida teórica. Cada año se reinicia desde su primera sesión disponible. Las caídas se miden a cierres diarios.</p><p>El precio de compra se ajusta al presupuesto descontando los gastos. Cada venta paga el fijo y el porcentaje sobre su importe. Estos importes sustituyen los 20 puntos básicos estándar de Modelo, que usa bloques completos para los inicios alternativos. SPY incorpora dividendos, sin costes. No hay impuestos, efecto EUR/USD ni restricción por acciones enteras. Hay sesgo de supervivencia y las señales reconstruidas pueden diferir de las publicadas.</p></details></section>'
 }
 let step=cfg.anchor||cfg.configured?4:1,draft={...cfg},showTests=false
 const guideButton=(to,caption,cls='link')=>'<button type="button" class="'+cls+'" data-guide="'+to+'">'+caption+'</button>'
 const dayHelp=()=>'<details class="dayhelp"><summary>¿Es mejor empezar el día +3?</summary><p>D+0 es el primer cierre del intervalo que estás comparando. Por ejemplo, en «Desde 2024» es el 2 de enero de 2024. D+3 es el 5 de enero de 2024 y su compra se simula en la apertura del 8 de enero. El día +3 prueba qué habría pasado al empezar tres sesiones después. Cambian los valores elegidos y todas las fechas siguientes. Saber qué calendario ganó al final no permite elegirlo de antemano.</p><p>En el plan se usa la cesta de la fecha indicada, con entrada simulada a la apertura siguiente. Esperar tres días para comprar la lista antigua sería otra estrategia.</p></details>'
 function guide(){
  const k=counts[draft.route]
  const steps=['Modelo','Reparto','Gastos']
  const choice=(value,t,ex,sub,selected)=>'<button type="button" data-choice="'+value+'" aria-pressed="'+selected+'" class="option"><span class="dot"></span><span><b>'+t+'</b><span>'+ex+'</span><small>'+sub+'</small></span></button>'
  const times=n=>n===1?'Sesión 1':n===3?'Sesiones 1, 6 y 11':'Sesiones 1 a 15'
  const example=n=>n===1?'Todo a la vez':n===3?'Un tercio cada 5 sesiones':'Una parte cada sesión'
  let block=''
  if(step===1){
   block='<h1>¿Cómo quieres elegir los activos?</h1><p>Elige una regla para la simulación. Cada lista se mantiene 15 sesiones de bolsa, unas tres semanas.</p><div class="guideopts">'+
    choice('Adaptativo','Adaptativo','Combina tendencia, persistencia, rotación sectorial, retrocesos y aprendizaje automático.','5 activos · 20 % del dinero de cada entrada por activo',draft.route==='Adaptativo')+
    choice('Tendencia','Tendencia','Busca los activos que más han subido en 20 y 60 sesiones en relación con lo que fluctúan.','4 activos · 25 % del dinero de cada entrada por activo',draft.route==='Tendencia')+
    '</div><p class="note">Ninguno gana siempre. La diferencia está en cómo elige los activos y cuántos incluye.</p>'
  }else if(step===2){
   block='<h1>¿Todo de golpe o por partes?</h1><p>Un tramo es una parte del dinero con su propia fecha de entrada y salida. Cada vez se usa la lista de ese momento. Los puntos dorados marcan los días de entrada.</p><div class="guideopts">'+modes.map(n=>choice(n,example(n),
    '<span class="sessions" aria-hidden="true">'+Array.from({length:15},(_,j)=>'<i class="'+(j%(15/n)===0?'on':'')+'"></i>').join('')+'</span>'+times(n),
    label(n)+' · '+(k*n*2)+' órdenes de compra y venta por ciclo',draft.parts===n)).join('')+
    '</div><p class="note">'+(draft.parts===1?'Compras una sola cesta y la renuevas al vencer. Es la opción con menos comisiones fijas.':draft.parts===3?'Ejemplo con 9000 $ — la primera parte de 3000 $ entra el día 1 y sale al cierre del 15. La segunda entra el 6 y sale el 20. La tercera entra el 11 y sale el 25.':'Cada sesión se invierte 1/15 del capital inicial hasta completar la ronda. Desde la sesión 16 se reinvierte el saldo de la parte que acaba de vencer. Las tarifas fijas pueden absorber las ganancias.')+'</p>'
  }else{
   block='<h1>¿Cuánto cuesta simularlo?</h1><p>'+draft.route+' · '+label(draft.parts)+' · '+k+' activos por entrada. Prueba con las cifras de ejemplo o escribe las tuyas en dólares.</p>'+
    '<div class="guidefees">'+moneyField('cash','Capital total en USD',1e9,1)+moneyField('flat','Fijo por orden en USD',1e6)+moneyField('rate','Variable por operación (%)',20)+'</div>'+
    '<p class="note">Si pagas 1 $ por compra y 1 $ por venta, escribe 1 en el fijo. Si la parte variable es del 0,10 % por compra o venta, escribe 0,10. Incluye el cambio de divisa si se aplica por orden.</p><div id="previewCost" aria-live="polite">'+costPreview(draft)+'</div>'
  }
  const next=calendar(calendarData(),draft)
  const intro=step===1?'<div class="audit space"><div class="tag">La regla para ambos modelos</div><p class="note">Al cierre se eligen los activos. La compra se simula en la apertura siguiente y la venta al cierre de la sesión 15. Si la lista sigue provisional al abrir, se omite esa entrada.'+(next&&!next.stale?' Para esta simulación, la primera entrada posible sería el '+time(at(next.upcoming.entry,true))+'.':'')+'</p></div>':''
  return '<div class="guide"><div class="split"><div class="kicker">Mi plan · Paso '+step+' de 3</div>'+guideButton(4,cfg.configured?'Volver a mi plan':'Ver ejemplo ↗')+'</div><div class="steps">'+steps.map((s,i)=>'<span class="'+(i<step?'filled':'')+'">'+s+'</span>').join('')+'</div><form id="planform" class="card">'+block+intro+'<div class="actions">'+(step>1?guideButton(step-1,'← Atrás','secondary'):'')+'<button type="submit" class="primary">'+['Elegir reparto','Calcular gastos','Ver mi calendario'][step-1]+' →</button></div></form>'+dayHelp()+'<div class="note">Simulación sin órdenes reales. Los ajustes se guardan en este navegador.</div></div>'
 }
 const moneyField=(k,title,max,min=0)=>'<label>'+title+'<input type="number" step="any" min="'+min+'" max="'+max+'" required inputmode="decimal" id="budget-'+k+'" value="'+Number(draft[k])+'"></label>'
 function costPreview(c){
  const s=sizing(c)
  if(!s.ok)return '<p class="down">Los gastos agotan este presupuesto. Revisa las cifras o reduce el número de tramos.</p>'
  return '<div class="estimate"><div class="tag">Primera entrada · '+usd(s.part)+'</div><b>'+usd(s.ticket)+' por activo</b><p>Tras los gastos de compra, repartes el dinero entre '+s.k+' activos. A precios constantes, un ciclo completo de '+s.orders+' órdenes cuesta '+usd(s.cost*c.parts)+' ('+fmt(s.burden*100,2)+' % del capital).</p></div>'
 }
 function fees(){
  const get=k=>Number(document.querySelector('#budget-'+k).value)
  return {...draft,cash:get('cash'),rate:get('rate'),flat:get('flat')}
 }
 function openStep(n,scroll=true){
  if((n===1&&step===4)||n===4)draft={...cfg}
  step=n
  render()
  if(scroll)scrollTo(0,0)
 }
 function renderPage(){
  if(step<4)return '<div class="plan">'+guide()+'</div>'
  const cal=calendar(calendarData(),cfg)
  const topline='<div class="split planbar"><div><h2>'+cfg.route+' · '+label(cfg.parts)+'</h2><p class="note">'+usd(cfg.cash)+' · '+counts[cfg.route]+' activos · '+interval(cfg.parts)+'</p></div>'+guideButton(cfg.anchor?3:1,cfg.anchor?'Ajustar gastos':'Editar plan','secondary')+'</div>'
  return '<div class="plan">'+topline+(saved?'':'<p class="warning">El navegador no ha podido guardar los cambios.</p>')+
   '<div id="liveplan">'+agenda(cal)+'</div>'+dayHelp()+
   '<div class="split compareline"><div><h3>¿Merece la pena escalonar?</h3><p class="note">Compara las tres formas de entrar con el mismo capital y tus gastos.</p></div>'+guideButton(5,showTests?'Ocultar comparación ↑':'Comparar resultados ↓','secondary')+'</div>'+
   (showTests?'<div id="testregion">'+costs()+results()+'</div>':'')+rules()+'</div>'
 }
 function rules(){
  return '<details class="dayhelp"><summary>Cómo se mantiene y renueva cada tramo</summary>'+
   '<p><b>Al entrar.</b> Se usa la selección confirmada del cierre y se divide el presupuesto por igual entre los activos. Si falta la confirmación antes de la apertura, se omite ese tramo. Si pierdes la apertura, la simulación deja de representar tu operación.</p>'+
   '<p><b>Mientras tanto.</b> La primera sesión es la de entrada. Aunque cambie la lista diaria, el tramo sigue abierto. Pueden coincidir valores en varios tramos. El modelo no ha validado salidas anticipadas por precio o por cambios en el ranking.</p>'+
   '<p><b>Al salir.</b> El tramo vence al cierre de su sesión 15. La nueva lista llega más tarde y se simula la siguiente entrada en la próxima apertura. Se contabilizan los gastos de entrada y salida incluso si se repite un valor.</p>'+
   '<p>La simulación asume fracciones de acciones. Comprueba riesgos, restricciones del intermediario y normas de operativa personal. No hay órdenes ni avisos externos.</p></details>'
 }
 document.addEventListener('input',e=>{
  if(e.target.form?.id==='planform'&&step===3){
   e.target.form.dataset.edited='1'
   document.querySelector('#previewCost').innerHTML=e.target.form.checkValidity()?costPreview(fees()):'<p>Revisa los importes para ver el cálculo.</p>'
  }
 })
 document.addEventListener('submit',e=>{
  if(e.target.id!=='planform')return
  e.preventDefault()
  if(step<3){openStep(step+1);return}
  draft=fees()
  if(!sizing(draft).ok)return
  cfg={...draft,configured:true}
  phase=0;showTests=false;save();openStep(4)
 })
 document.addEventListener('change',e=>{
  if(e.target.id==='planrange'){span=e.target.value;phase=0;render()}
 })
 document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  const {guide:g,choice,offset,plan}=b.dataset
  if(g==='5'){
   showTests=!showTests;render()
   if(showTests)document.querySelector('#testregion')?.scrollIntoView({block:'start'})
   return
  }
  if(g){
   if(step===3&&document.querySelector('#planform')?.checkValidity())draft=fees()
   openStep(Number(g));return
  }
  if(choice){
   if(step===1&&routes.includes(choice))draft.route=choice
   if(step===2&&modes.includes(+choice))draft.parts=+choice
   render()
   document.querySelector('[data-choice="'+choice+'"]')?.focus({preventScroll:true})
   return
  }
  if(offset!=null){phase=Number(offset);render();return}
  if(plan==='start'){
   const cal=calendar(calendarData(),cfg)
   if(!cal||cal.stale||!sizing(cfg).ok)return
   cfg.anchor=cal.start;cfg.configured=true
  }else if(plan==='stop'){
   if(!confirm('¿Finalizar el seguimiento simulado en este navegador? Se conservarán el capital y las tarifas del ejemplo.'))return
   cfg.anchor=''
  }else return
  save();openStep(4)
 })
 function enter(compare=false){
  if(compare){step=4;showTests=true}
  else if(cfg.anchor||cfg.configured){step=4;showTests=false}
  else{step=1;draft={...cfg}}
 }
 function refresh(){
  if(!d||document.hidden||dialog.open)return
  const box=document.querySelector('#liveplan')
  if(box&&!document.querySelector('#planform')?.dataset?.edited){const html=agenda(calendar(calendarData(),cfg));if(box.dataset.last!==html){const open=document.querySelector('#agendaDetails')?.open;box.innerHTML=html;box.dataset.last=html;const next=document.querySelector('#agendaDetails');if(next&&open!=null)next.open=open}}
  const strip=document.querySelector('.planstrip')
  if(strip&&strip.outerHTML!==teaser())strip.outerHTML=teaser()
 }
 if(typeof window!=='undefined')setInterval(refresh,60000)
 document.addEventListener('visibilitychange',refresh)
 return {renderPage,teaser,calendar,test,scenarios,sizing,at,enter,strategy:()=>cfg.route}
})()
