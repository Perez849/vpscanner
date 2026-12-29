class SaintsAudit extends HTMLElement{
 connectedCallback(){
 if(this.shadowRoot)return
 const root=this.attachShadow({mode:'open'}),$=s=>root.querySelector(s)
 const p=d.plan,days=p.days,b=+this.getAttribute('end'),idx=s=>days.findIndex(t=>t>=s)
 const model=this.getAttribute('model')
 if(!Family.active.includes(model))return
 const c={route:model,cash:+this.getAttribute('cash'),rate:+this.getAttribute('rate'),flat:+this.getAttribute('flat'),minEUR:+this.getAttribute('minimum'),parts:1,lag:1}
 const start=idx('2020'),max=b-18
 let a=+this.getAttribute('start')||start,tab=0,zoom='all',n=5,z,focus=0,sort='gain',filter='',compare=false,renderChart,cache,first,last
 if(a<start||a>max)a=start
 const gold='#efc280',green='#74dfbc',light='#b8c8c4',red='#ff9788',blue='#88b8ff',violet='#d29bfd'
 const fmt=(v,k=2)=>Number(v).toLocaleString('es-ES',{minimumFractionDigits:k,maximumFractionDigits:k})
 const usd=(v,k=2)=>fmt(v,k)+' $',pct=(v,k=2)=>(v>0?'+':'')+fmt(v*100,k)+' %',tone=v=>v<0?'down':'up'
 const date=(i,year=true)=>{if(!days[i])return 'En curso';let [y,m,r]=days[i].split('-');return +r+' '+'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ')[+m-1]+(year?' '+y:'')}
 const cash=v=>usd(v,0), badge=(name,value,note,cls='')=>'<div class="stat"><small>'+name+'</small><strong class="'+cls+'">'+value+'</strong><small>'+note+'</small></div>'
 const table=(cols,rows)=>'<div class="scroll"><table><thead><tr>'+cols.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'
 const tr=(cols,active=false)=>'<tr class="'+(active?'active':'')+'">'+cols.map(t=>'<td>'+t+'</td>').join('')+'</tr>'
 const sign=v=>'<span class="'+tone(v)+'">'+pct(v)+'</span>'
 const choice=(key,id,label,on)=>'<button data-'+key+'="'+id+'" class="'+(on?'on':'')+'" aria-pressed="'+on+'">'+label+'</button>'
 const opts=(pairs,current)=>pairs.map(([v,t])=>'<option value="'+v+'" '+(String(current)===String(v)?'selected':'')+'>'+t+'</option>').join('')
 const line=(label,values,color,dashed=false,offset=0)=>({label,values,color,dashed,offset})
 const series=()=>[line(model,z.nav,gold),line('SPY',z.spy,light,true)]
 const log=(items)=>table(['Valor','Entrada','Salida','Resultado neto','Sobre inversión'],items.map(t=>tr([t.s,date(t.start),t.open?'Abierta':date(t.end),'<span class="'+tone(t.pnl)+'">'+usd(t.pnl)+'</span>',sign(t.pnl/t.budget)])))
 function restart(){
  cache=null;zoom='all';focus=0;filter=''
  try{z=Robust.analysis(p,c,a,b);draw()}catch(error){root.innerHTML='<style>'+SaintsAudit.css+'</style><p id="err"></p><button id="reset">Volver a enero de 2020</button>';$('#err').textContent=error.message;$('#reset').onclick=()=>{a=start;restart()}}
 }
 function draw(){
  renderChart=null
  const years=Array.from({length:+days[max].slice(0,4)-2019},(_,i)=>String(2020+i))
  const quick=years.find(y=>idx(y)===a)||''
  root.innerHTML='<style>'+SaintsAudit.css+'</style><section class="title row"><div><div class="tag">Simulación histórica · D+1</div><h1>'+model+'</h1><p>Dos valores · Revisión cada 15 sesiones · '+cash(c.cash)+' iniciales</p></div><div class="tools"><label>Simular desde<select id="quick">'+opts([["","Fecha propia"],...years.map(y=>[y,y])],quick)+'</select></label><label>Primera decisión<input id="anchor" type="date" min="'+days[start]+'" max="'+days[max]+'" value="'+days[a]+'"></label></div></section>'+
  '<nav aria-label="Análisis" role="tablist">'+['Cartera','15 inicios','Caídas','Valores','Estrés'].map((l,i)=>'<button role="tab" data-tab="'+i+'" aria-selected="'+(tab===i)+'">'+l+'</button>').join('')+'</nav><div id="view" role="tabpanel"></div>'+
  '<div class="footer"><p>Hasta el '+date(b)+' · Comisión del '+fmt(c.rate)+' %'+(c.flat?' + '+usd(c.flat):'')+' por orden'+(c.minEUR?', mínimo '+fmt(c.minEUR,0)+' € al cambio de cada sesión':'')+'. SPY sin comisiones.</p><details><summary>Datos y límites de la prueba</summary><p>Datos del estudio y de las ediciones de Saints. Los saldos descuentan la venta hipotética de posiciones abiertas. Se permiten fracciones y se excluyen impuestos, deslizamiento y costes de cambio. La primera decisión se toma al cierre. La ejecución se simula a la siguiente apertura. Si una posición se repite conserva sus unidades y su peso puede cambiar.</p><p>Se usa el universo actual de activos. El sesgo de supervivencia y el ajuste de reglas al pasado pueden favorecer la simulación. Las fechas comparten datos. No equivalen a pruebas independientes ni a resultados reales. La auditoría comprueba la contabilidad diaria, no la calidad de origen de cada precio o señal.</p></details></div>'
  $('#quick').onchange=e=>{if(e.target.value){a=idx(e.target.value);restart()}else {e.target.value=quick;$('#anchor').focus();$('#anchor').showPicker?.()}}
  $('#anchor').onchange=e=>{let i=idx(e.target.value);if(i<start||i>max){e.target.value=days[a];return}a=i;restart()}
  ;[portfolio,sensitivity,drawdowns,contributions,stress][tab]()
 }
 const view=s=>$('#view').innerHTML=s
 const plot='<div class="legend"></div><canvas aria-label="Gráfico interactivo. Usa el control inferior para consultar cada sesión."></canvas><input id="scrub" aria-label="Recorrer sesiones" type="range"><div class="read"></div>'
 function portfolio(){
  const y=z.years.find(t=>t.year===zoom||"from"+t.year===zoom)
  first=zoom==='window'?+this.getAttribute('first'):y?y.from:a;last=y&&!zoom.startsWith("from")?y.to:b
  const l=first-a,r=last-a,v=z.nav,ret=v[r]/v[l]-1,ref=z.spy[r]/z.spy[l]-1
  const risk=Robust.falls(v.slice(l,r+1))
  const seriesAll=series()
  if(compare)(Family.is(model)?Family.active:Family.original.filter(k=>Strategies.routes.includes(k))).filter(k=>k!==model).forEach((k,i)=>{const x=z.simulate(a,k);if(x)seriesAll.splice(seriesAll.length-1,0,line(k,z.usd(x),[green,blue,violet,red][i]))})
  view('<div class="row"><div><h2>Calendario fijo</h2><p>El zoom mantiene las posiciones. Solo cambiar el inicio de la simulación recalcula las decisiones.</p></div><div class="tools"><label>Zoom del gráfico<select id="zoom">'+opts([['all','Todo el histórico'],...(zoom==='window'?[['window','Tramo visible']]:[]),...z.years.slice(1).map(t=>['from'+t.year,'Desde '+t.year]),...z.years.map(t=>[t.year,'Solo '+t.year])],zoom)+'</select></label>'+choice('compare',1,'Comparar modelos',compare)+'</div></div>'+
   '<div class="stats">'+badge('Saldo al cierre',cash(v[r]),date(last),'gold')+badge(model,pct(ret),'Neto del tramo',tone(ret))+badge('SPY',pct(ref),'Mismas fechas',tone(ref))+badge('Caída máxima',pct(risk.worst),'Dentro del tramo','down')+'</div>'+
   '<div class="box"><div class="row"><h3>Evolución del capital</h3><span class="mono soft" style="font-size:12px">'+date(first)+' — '+date(last)+'</span></div>'+plot+'<div class="hint"><p id="held"></p></div></div>'+
   '<div class="box"><h3>Cartera continua · Año a año</h3><p>Selecciona un año para verlo sin reiniciar la cartera. El año inicial y el último pueden ser parciales.</p>'+table(['Año',model,'SPY','Caída','Saldo final'],z.years.map(t=>tr(['<button class="link" data-year="'+t.year+'">'+t.year+'</button>',sign(t.total),sign(t.spy),pct(t.dd),cash(t.last*c.cash/100)],t.year===zoom)))+'</div>'+
   '<details><summary>Revisiones y cambios · '+z.base.book.length+' decisiones</summary>'+table(['Decisión','Apertura','Conserva','Sale','Entra'],z.base.book.slice().reverse().map(t=>tr([date(t.signal),date(t.start),...[t.move.keep,t.move.sold,t.move.bought].map(l=>l.map(m=>m.sym).join(' · ')||'—')])) )+'</details>')
  $('#zoom').onchange=e=>{zoom=e.target.value;portfolio()}
  chart(seriesAll,first,last,false,i=>{
   const t=z.base.book[Math.floor((i-a-1)/15)],w=z.original.weights[i-a-1]
   $('#held').innerHTML=t?'<b>'+t.syms.join(' · ')+'</b> &nbsp; Decisión del '+date(t.signal)+'. Mayor peso al cierre · '+w.s+' '+fmt(100*w.w,1)+' %.':'Primera decisión al cierre. Entrada en la siguiente apertura.'
  })
 }
 function sensitivity(){
  const m=z.shifts,q=z.ordered,h=m[focus]||m[0],wins=m.filter(u=>u.ret>u.ref).length
  view('<h2>¿Y si empiezas otro día?</h2><p>Una cartera por fecha de decisión, con el mismo capital y cierre. Las líneas finas representan los '+m.length+' calendarios.</p>'+
  '<div class="stats">'+badge('Peor inicio',pct(q[0].ret,1),date(q[0].start),'soft')+badge('Mediana final',pct(Robust.median(q.map(u=>u.ret)),1),'Neto acumulado',tone(Robust.median(q.map(u=>u.ret))))+badge('Mejor inicio',pct(q.at(-1).ret,1),date(q.at(-1).start),'gold')+badge('Superan a SPY',wins+' / '+m.length,'Desde su propia fecha')+'</div>'+
  '<div class="box"><div class="row"><h3>Los '+m.length+' calendarios</h3><label>Resaltar primera decisión<select id="focus">'+opts(m.map((u,j)=>[j,date(u.start)]),focus)+'</select></label></div>'+plot+'<p>La mediana diaria arranca cuando están activas todas las simulaciones. Es una referencia estadística, no una cartera invertible.</p></div>'+
  '<div class="box"><h3>Resultado por arranque</h3>'+table(['Decisión',model,'Caída máx.','SPY','Saldo'],m.map((t,i)=>tr(['<button class="link" data-shift="'+i+'">'+date(t.start)+'</button>',sign(t.ret),pct(t.dd),sign(t.ref),cash(t.net)],i===focus)))+'</div>')
  $('#focus').onchange=e=>{focus=+e.target.value;sensitivity()}
  chart([...m.filter(x=>x!==h).map(t=>line('',t.line,'#83b1c577',false,t.h)),line('Mediana',z.middle,green),line('SPY desde '+date(a,false),z.spy,light,true),line(date(h.start),h.line,gold,false,h.h)],a,b)
 }
 function drawdowns(){
  const r=z.risk,t=r.periods[0],k=t?.recovery,v=z.nav
  view('<h2>Caídas desde máximos</h2><p>Una caída termina cuando el saldo neto recupera el máximo anterior. El cambio de año no borra las pérdidas pendientes.</p>'+
  (t?'<div class="stats">'+badge('Máximo previo',cash(v[t.peak]),date(a+t.peak))+badge('Mínimo posterior',cash(v[t.trough]),date(a+t.trough),'down')+badge('Caída máxima',pct(t.dd),cash(v[t.trough]-v[t.peak]),'down')+badge('Bajo el máximo',((k??(b-a))-t.peak)+' ses.',k?'Hasta '+date(a+k):'Sin recuperar','gold')+'</div>':'')+
  '<div class="box"><h3>Distancia al máximo</h3>'+plot+'</div><div class="box"><h3>Las mayores caídas</h3><p>Duración en sesiones desde el máximo hasta recuperarlo o hasta la última fecha disponible.</p>'+table(['Caída','Máximo','Mínimo','Recuperación','Sesiones'],r.periods.slice(0,12).map(u=>tr([sign(u.dd),date(a+u.peak),date(a+u.trough),u.recovery==null?'Pendiente':date(a+u.recovery),(u.recovery??b-a)-u.peak])))+'</div>')
  chart([line('SPY',Robust.falls(z.spy).path,light,true),line(model,r.path,red)],a,b,true,null,t?a+t.trough:b)
 }
 function contributions(){
  const stocks=z.stocks,high=z.original.weights.reduce((l,r)=>r.w>l.w?r:l)
  const best=stocks.slice(0,5).filter(g=>g.pnl>0),worst=stocks.slice(-5).reverse().filter(g=>g.pnl<0)
  const scale=Math.max(...stocks.map(g=>Math.abs(g.pnl)),1)
  const bars=list=>list.map(g=>'<div class="bar"><b>'+g.s+'</b><div class="track"><i style="width:'+100*Math.abs(g.pnl)/scale+'%;background:'+(g.pnl>0?green:red)+'"></i></div><span class="mono '+tone(g.pnl)+'">'+cash(g.pnl)+'</span></div>').join('')
  view('<h2>Contribución por valor</h2><p>Resultado neto de cada posición, agrupado por símbolo. Las posiciones abiertas se valoran al último cierre, descontando una venta hipotética.</p>'+
   '<div class="stats">'+badge('Beneficio neto',cash(z.base.net-c.cash),'Suma de todos los valores','gold')+badge('Cinco mayores aportes',cash(best.reduce((s,t)=>s+t.pnl,0)),'Suma por símbolo','up')+badge('Mayor peso diario',fmt(high.w*100,1)+' %',high.s+' · '+date(high.i))+badge('Valores distintos',stocks.length,z.trades.length+' posiciones')+'</div>'+
   '<div class="pair"><div class="box"><h3>Mayores aportes</h3>'+bars(best)+'</div><div class="box"><h3>Mayores pérdidas</h3>'+bars(worst)+'</div></div>'+
   '<div class="box"><div class="row"><h3>Detalle por símbolo</h3><div class="tools"><label>Buscar<input id="find" type="search" placeholder="ASTS, RKLB…" size="12"></label><label>Ordenar<select id="order">'+opts([['gain','Mayor aporte'],['loss','Menor aporte'],['alpha','Símbolo']],sort)+'</select></label></div></div><p>Toca un símbolo para ver sus operaciones. Los puntos porcentuales se calculan sobre el capital inicial. El asterisco indica una posición abierta.</p><div id="stocks"></div></div><div class="box" id="detail"></div>')
  function detail(g){
   $('#detail').innerHTML=g?'<div class="row"><h3>'+g.s+'</h3><b class="'+tone(g.pnl)+'">'+usd(g.pnl)+'</b></div>'+log(g.ops.slice().sort((x,y)=>x.start-y.start)):'No hay coincidencias.'
  }
  function list(){
   const groups=stocks.filter(g=>g.s.includes(filter.toUpperCase().trim()))
   if(sort==='loss')groups.reverse()
   if(sort==='alpha')groups.sort((x,y)=>x.s.localeCompare(y.s))
   $('#stocks').innerHTML=table(['Símbolo','Posiciones','Neto','Aporte','Costes'],groups.map(g=>tr(['<button class="link" data-stock="'+g.s+'">'+g.s+(g.open?' *':'')+'</button>',g.ops.length,'<span class="'+tone(g.pnl)+'">'+usd(g.pnl)+'</span>',fmt(100*g.pnl/c.cash)+' pp',usd(g.fees)])))
   detail(groups[0])
   $('#stocks').onclick=e=>{if(e.target.dataset.stock){detail(groups.find(t=>t.s===e.target.dataset.stock));$('#detail').scrollIntoView({block:'nearest'})}}
  }
  $('#find').value=filter;$('#find').oninput=e=>{filter=e.target.value;list()}
  $('#order').onchange=e=>{sort=e.target.value;list()};list()
 }
 function stress(){
  if(!cache)cache=z.shifts.map(u=>u.h?Robust.analysis(p,c,u.start,b,true):z)
  const results=cache.map((g,i)=>{const x=g.stress(n);return {...z.shifts[i],net:x.net,ret:x.net/c.cash-1,dd:x.risk.worst,line:x.line,removed:Math.min(n,g.wins.length)}})
  const t=results[0],wins=results.filter(y=>y.ret>y.ref).length,active=z.wins.slice(0,n)
  view('<div class="row"><div><h2>Sin las mejores operaciones</h2><p>Se retiran las posiciones cerradas con mayor beneficio neto en dólares.</p></div><div class="chips">'+[1,3,5,10].map(v=>choice('n',v,'Quitar '+v,n===v)).join('')+'</div></div>'+
  '<div class="stats">'+badge(model+' original',pct(z.base.total),cash(z.base.net),'gold')+badge('Sin '+t.removed+' aciertos',pct(t.ret),cash(t.net),tone(t.ret))+badge('SPY',pct(t.ref),cash(z.spy.at(-1)))+badge('Superan a SPY',wins+' / '+results.length,'Tras la exclusión','gold')+'</div>'+
  '<div class="box"><h3>Capital tras la exclusión</h3>'+plot+'<div class="hint"><p>Se reserva en efectivo sin interés el importe de cada compra omitida hasta su salida, sin comisión. Se mantienen las demás señales y se recalcula el capital disponible para las siguientes compras.</p></div></div>'+
  '<div class="box"><h3>Operaciones retiradas</h3><p>Desde el '+date(a)+'. Cada posición se sigue desde la apertura de compra hasta la de venta, aunque se renueve. Un símbolo puede aparecer más de una vez. Si faltan ganancias cerradas se retiran solo las disponibles.</p>'+log(active)+'<p>El efecto total incluye la reinversión posterior. Esta prueba elige los ganadores a posteriori y no representa una estrategia ejecutable.</p></div>'+
  '<div class="box"><h3>Estrés en los '+results.length+' calendarios</h3><p>Cada inicio excluye sus propios ganadores. Mediana tras el ajuste · <b>'+pct(Robust.median(results.map(t=>t.ret)))+'</b>.</p>'+table(['Decisión','Original','Sin aciertos','SPY','Caída ajustada','Excluidas'],results.map((r,j)=>tr([date(r.start),pct(z.shifts[j].ret),'<span class="'+(r.ret>r.ref?'up':'down')+'">'+pct(r.ret)+'</span>',pct(r.ref),pct(r.dd),r.removed],!j)))+'<p>Verde si supera a SPY desde su fecha de inicio. Rojo en caso contrario.</p></div>')
  chart([...series(),line('Sin '+t.removed,t.line,green)],a,b)
 }
 function chart(lines,lo,hi,percent=false,after=null,initial=hi){
  const can=$('canvas'),scrub=$('#scrub'),read=$('.read'),leg=$('.legend'),ctx=can.getContext('2d')
  let day=initial,w,h,L,R,low=Infinity,top=-Infinity
  const get=(s,i)=>s.values[i-a-s.offset]
  for(let s of lines)for(let i=lo;i<=hi;i++){let v=get(s,i);if(Number.isFinite(v)){low=Math.min(low,v);top=Math.max(top,v)}}
  const pad=(top-low||1)*.045;low=percent?low-pad:Math.max(0,low-pad);top+=percent?0:pad
  const labeled=lines.filter(t=>t.label)
  leg.innerHTML=labeled.map(t=>'<span style="color:'+t.color+'"><i class="dot" style="background:'+t.color+'"></i>'+t.label+'</span>').join('')
  scrub.min=lo;scrub.max=hi;scrub.value=day
  let buffer
  function paint(){
   const ratio=Math.min(window.devicePixelRatio||1,2)
   w=can.clientWidth;h=can.clientHeight;if(!w||!h)return
   can.width=Math.round(w*ratio);can.height=Math.round(h*ratio)
   L=percent?46:54;R=w-10
   buffer=document.createElement('canvas');buffer.width=can.width;buffer.height=can.height
   const g=buffer.getContext('2d');g.scale(ratio,ratio)
   g.font='11px monospace';g.fillStyle=light
   const bottom=h-29
   const xx=i=>L+(i-lo)*(R-L)/(hi-lo||1),yy=v=>10+(top-v)*(bottom-10)/(top-low)
   for(let j=0;j<=4;j++){
    const v=low+(top-low)*j/4,y=yy(v)
    g.textAlign='right';g.fillText(percent?fmt(v*100,1)+'%':Math.abs(v)>=10000?fmt(v/1000,0)+'k $':fmt(v,0)+' $',L-7,y+3)
    g.strokeStyle='#2c4441';g.setLineDash([3,5]);g.beginPath();g.moveTo(L,y);g.lineTo(R,y);g.stroke()
   }
   const ticks=Math.min(w<490?3:6,hi-lo+1)
   for(let j=0;j<ticks;j++){
    let i=lo+Math.round((hi-lo)*j/(ticks-1||1))
    g.textAlign=j===0?'left':j===ticks-1?'right':'center'
    g.fillText(hi-lo<450?date(i,false):date(i).split(' ').slice(1).join(' '),xx(i),h-6)
   }
   for(let s of lines){
    g.beginPath();g.setLineDash(s.dashed?[5,5]:[]);g.lineJoin='round';g.lineWidth=s.label?(s.color===gold?2.15:1.75):1
    let started=false
    for(let i=lo;i<=hi;i++){const v=get(s,i);if(!Number.isFinite(v))continue
     if(!started){g.moveTo(xx(i),yy(v));started=true}else g.lineTo(xx(i),yy(v))}
    g.strokeStyle=s.color;g.stroke()
    if(s.color===gold||s.color===red&&percent){let fill=g.createLinearGradient(0,10,0,bottom);fill.addColorStop(0,s.color+'22');fill.addColorStop(1,s.color+'04')
     g.lineTo(R,percent?10:bottom);g.lineTo(xx(Math.max(lo,a+s.offset)),percent?10:bottom);g.closePath();g.fillStyle=fill;g.fill()}
   }
   function cursor(i){
    day=i;scrub.value=i;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,can.width,can.height);ctx.drawImage(buffer,0,0);ctx.scale(ratio,ratio)
    ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(xx(i),7);ctx.lineTo(xx(i),bottom);ctx.strokeStyle='#bad0c577';ctx.stroke()
    let html='<b>'+date(i)+'</b>'
    for(let s of labeled){
     const v=get(s,i);if(!Number.isFinite(v))continue
     ctx.beginPath();ctx.arc(xx(i),yy(v),3.7,0,2*Math.PI);ctx.fillStyle=s.color;ctx.fill();ctx.strokeStyle='#071614';ctx.stroke()
     html+='<span style="color:'+s.color+'">'+s.label+' · '+(percent?pct(v):usd(v))+'</span>'
    }
    read.innerHTML=html;after?.(i)
   }
   const move=e=>{const x=e.clientX-can.getBoundingClientRect().left;cursor(Math.max(lo,Math.min(hi,lo+Math.round((x-L)/(R-L)*(hi-lo)))))}
   can.onpointermove=move;can.onpointerdown=move;scrub.oninput=()=>cursor(+scrub.value);cursor(day)
  }
  renderChart=paint;paint()
 }
 root.addEventListener("click",e=>{
  const u=e.target.dataset;if(!u)return
  if('tab'in u){tab=+u.tab;draw();root.querySelector('[aria-selected=true]').focus({preventScroll:true})}
  else if('compare'in u){compare=!compare;portfolio()}
  else if('year'in u){zoom=u.year;portfolio();$('#view').scrollIntoView({block:'start'})}
  else if('shift'in u){focus=+u.shift;sensitivity();$('#view').scrollIntoView({block:'start'})}
  else if('n'in u){n=+u.n;stress()}
 })
 this.observer=new ResizeObserver(()=>renderChart?.());this.observer.observe(this)
 restart()
 const left=+this.getAttribute('first')
 if(left>a&&z){
  const piece=z.years.find(t=>t.from===left)
  zoom=piece?'from'+piece.year:'window'
  portfolio()
 }
 }
 disconnectedCallback(){this.observer?.disconnect()}
}
SaintsAudit.css=":host{display:block;color-scheme:dark;--bg:#0e201f;--line:#29413e;--soft:#a5bbb5;--cream:#f6f1e4;--gold:#eec384;--mint:#73d8b7;--pink:#ff9788;--blue:#8eb8fc;color:var(--cream);font:15px/1.5 system-ui,-apple-system,sans-serif;letter-spacing:0;text-align:left;container-type:inline-size}\n*{box-sizing:border-box} .mono,b,td,button,select,input,.tag,strong{font-family:ui-monospace,'SFMono-Regular',Consolas,monospace;font-variant-numeric:tabular-nums}\nh1,h2,h3,p{margin:0}h1,h2,h3{font-family:Georgia,serif;font-weight:400;line-height:1.13}\nh1{font-size:clamp(34px,4.4cqw,54px);letter-spacing:-.04em}h2{font-size:clamp(24px,3cqw,34px);letter-spacing:-.025em}h3{font-size:22px}\np{color:var(--soft);font-size:14px;max-width:85ch}b,strong{font-weight:500}b{color:var(--cream)}\n.row,.tools,.legend,.bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.row{justify-content:space-between}.tools{align-items:flex-end;gap:9px}\nsmall,.tag,label,.label{display:block;color:var(--soft);font-size:12px}.tag{color:var(--gold);font-size:11px;letter-spacing:.13em;text-transform:uppercase;margin-bottom:8px}\nbutton,input,select{background:#0b1c1b;border:1px solid #38534d;color:var(--cream);border-radius:8px;font-size:13px;padding:9px 11px;cursor:pointer;min-height:39px;max-width:100%}select,input{display:block;margin-top:4px}button:hover,select:hover{border-color:var(--gold)}:focus-visible{outline:2px solid var(--gold);outline-offset:3px}\nbutton.on{color:#102321;background:var(--gold);border-color:var(--gold);font-weight:bold}button.link{color:var(--gold);background:none;border:0;text-decoration:underline;text-underline-offset:4px;padding:2px 0}\n.title{padding:10px 0 18px}.title p{margin-top:8px}\nnav{display:flex;gap:6px;border-bottom:1px solid var(--line);margin:7px 0 19px}\nnav button{padding:13px 15px;border:none;border-bottom:2px solid transparent;border-radius:0;color:var(--soft);font:500 15px system-ui;background:transparent}\nnav button[aria-selected=true]{border-color:var(--gold);color:var(--gold)}\n.stats{display:grid;grid-template-columns:repeat(4,1fr);margin:17px 0;gap:1px;background:var(--line);border:1px solid var(--line);overflow:hidden;border-radius:13px}\n.stat{background:var(--bg);padding:16px 18px}.stat strong{font-size:clamp(20px,2.4cqw,28px);display:block;letter-spacing:-.05em;line-height:1.6}.stat small{font-size:12px}\n.up{color:var(--mint)}.down{color:var(--pink)}.gold{color:var(--gold)}.soft{color:var(--soft)}\n.box{background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:22px;margin-top:16px;min-width:0}\n.box p{margin-top:7px}.box p:first-child{margin-top:0}.box h3+small{margin-top:6px}\n.legend{gap:7px 17px;margin:17px 0 7px;font:13px ui-monospace,monospace}.dot{display:inline-block;width:9px;height:9px;border-radius:100%;margin-right:6px}\ncanvas{display:block;width:100%;height:clamp(235px,29cqw,355px);touch-action:pan-y;cursor:crosshair}\n.read{padding:11px 0 0;display:flex;flex-wrap:wrap;gap:5px 16px;font:13px/1.6 ui-monospace,monospace}.read b{width:100%}\ninput[type=range]{accent-color:var(--gold);padding:0;width:100%;min-height:24px;margin:3px 0 0}.hint{margin-top:13px;border-left:2px solid var(--gold);padding:3px 0 3px 14px}\ntable{width:100%;border-collapse:collapse;white-space:nowrap;font-size:13px}th,td{padding:11px 10px;text-align:right;border-bottom:1px solid var(--line)}th{font-size:12px;color:var(--soft);font-weight:500}td:first-child,th:first-child{text-align:left;padding-left:1px}td:last-child,th:last-child{padding-right:1px}tr:last-child td{border-bottom:0}tr.active{background:#efc5860e}td button{min-height:27px}.scroll{overflow:auto;max-height:430px;margin-top:12px}thead{position:sticky;top:0;background:var(--bg);z-index:1}\ndetails{margin-top:14px}summary{cursor:pointer;color:var(--gold);padding:7px 0}details p{margin:8px 0}\n.bar{margin:10px 0;flex-wrap:nowrap;gap:8px}.bar b{width:55px}.track{flex:1;background:#183331;height:8px;border-radius:5px;overflow:hidden}.track i{display:block;height:100%;border-radius:5px}.bar span{min-width:115px;text-align:right;font-size:14px}\n.pair{display:grid;gap:16px;grid-template-columns:1fr 1fr}.pair .box{margin-top:16px}\n.chips{display:flex;gap:6px;flex-wrap:wrap}.chips button{font-size:12px;padding:6px 11px;min-height:34px}\n.footer{padding:18px 0 4px;margin-top:15px;border-top:1px solid var(--line)}.footer p{font-size:13px}\n@container(max-width:740px){.stat{padding:10px 12px}.stats{grid-template-columns:1fr 1fr}.box{padding:15px}.pair{display:block}nav{gap:0;justify-content:space-between}nav button{font-size:13px;padding:11px 4px}td,th{font-size:12px;padding:9px 6px}.row{gap:10px}p{font-size:13px} .stat strong{font-size:clamp(17px,5.3cqw,23px)}.tools,.title>.tools{width:100%}.tools label{flex:1}label select,label input{width:100%}.title>.tools label{min-width:132px}.title{padding-bottom:8px}button,select,input{padding:8px 7px}.box h3{font-size:20px}.tag{font-size:10px}.stat small{font-size:11px}.legend{font-size:12px}.read{font-size:12px}.scroll{max-height:380px} }\n@container(max-width:345px){nav button{font-size:11.5px;padding:9px 2px}.stat{padding:10px 8px}.box{padding:11px}.bar span{min-width:95px;font-size:12px}}\n";
customElements.define('saints-audit',SaintsAudit)
