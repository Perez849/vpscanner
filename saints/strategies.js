// Las señales se publican desde Python. Aquí solo se dimensiona una simulación local en USD.
const Strategies=(()=>{
 const routes=['Selector','Consenso','Tendencia 12','Selector defensivo','Consenso defensivo']
 const assets={GLD:'Oro',IEF:'Tesoro 7–10 años',TLT:'Tesoro 20+ años',DBC:'Materias primas'}
 const memory=new WeakMap()
 const labels=['Selector','Consenso','Tendencia 12','Selector def.','Consenso def.']
 const color=['#f1c47b','#73d6b7','#8ab8fc','#dfa4ff','#f09787','#becdc8']
 const money=x=>fmt(x,2)+' $'
 function picks(p,i,key){
  const row=p.plus?.[i]
  if(!row)return null
  const [a,b,t,on,,dip]=row
  if(key.endsWith('defensivo')&&!on)return []
  if(key==='Tendencia 12')return t
  return key.startsWith('Selector')&&dip?b:a
 }
 function rank(p,i){
  if(i<126||!p.reserve)return null
  if(!memory.has(p))memory.set(p,[])
  const memo=memory.get(p)
  if(memo[i])return memo[i]
  const choices=[]
  for(const [key,name] of Object.entries(assets)){
   const v=p.reserve[key]
   if(!v||!(v[i-126]>0))return null
   const x=v[i]/v[i-63]-1,y=v[i]/v[i-126]-1
   let sum=0,sq=0
   for(let j=i-62;j<=i;j++){
    if(!(v[j]>0&&v[j-1]>0))return null
    const r=v[j]/v[j-1]-1
    sum+=r;sq+=r*r
   }
   const vol=Math.sqrt(Math.max(0,(sq-sum*sum/63)/62)*252)
   choices.push({key,name,x,y,vol,score:(x+y)/2/Math.max(.01,vol),ok:x>0&&y>0})
  }
  choices.sort((a,b)=>Number(b.ok)-Number(a.ok)||b.score-a.score)
  return memo[i]=choices
 }
 function simulate(p,c,from,to,key,share=0){
  if(!p.plus||from<199||to<=from+3)return null
  const r=c.rate/100,f=c.flat,parts=Array(3).fill(c.cash/3),curve=[100],book=[]
  let net=c.cash,peak=net,dd=0,orders=0,fees=0,cashTurns=0,closed=0,wins=0,refTrades=0,blocked=0
  for(let i=from+1;i<=to;i++){
   const j=i-3
   if(j>=from&&(j-from)%5===0){
    const slot=(j-from)/5%3,cap=parts[slot],tickers=picks(p,j,key)
    if(!tickers||typeof cap!=='number')return null
    const basket={cap,signal:j,start:i,end:i+14,items:[],slot,left:cap}
    function add(sym,budget,safe){
     const amount=(budget-f)/(1+r)
     const open=safe?p.reserve[sym][i]:p.entryPrices[i]?.[sym]?.[0]/1e6
     if(!(open>0))return false
     basket.items.push({sym,amount,open,safe})
     basket.left-=budget;fees+=amount*r+f;orders++
     return true
    }
    const equity=tickers.length ? .75 : 0
    if(equity&&((cap*.375-f)/(1+r)<=2*f)){blocked++;basket.blocked=true}
    else{
     for(const sym of tickers)if(!add(sym,cap*.375,false))return null
     if(!equity)cashTurns++
     if(share){
      const top=rank(p,j)?.[0]
      if(!top)return null
      const budget=cap*(1-equity)*share
      if(top.ok&&(budget-f)/(1+r)>2*f){
       if(!add(top.key,budget,true))return null
       refTrades++
      }
     }
    }
    parts[slot]=basket;book.push(basket)
   }
   net=0
   for(let h=0;h<3;h++){
    const leg=parts[h]
    if(typeof leg==='number'){net+=leg;continue}
    let value=leg.left
    for(const t of leg.items){
     const price=t.safe?p.reserve[t.sym][i]:p.entryPrices[i]?.[t.sym]?.[1]/1e6
     if(!(price>0))return null
     const sale=t.amount*price/t.open
     value+=sale*(1-r)-f
     if(i===leg.end){fees+=sale*r+f;orders++}
    }
    if(!Number.isFinite(value)||value<0)return null
    if(i===leg.end){
     if(leg.items.length){closed++;if(value>leg.cap)wins++}
     parts[h]=value;leg.value=value
    }
    net+=value
   }
   curve.push(100*net/c.cash)
   peak=Math.max(peak,net);dd=Math.min(dd,net/peak-1)
  }
  return {curve,book,total:net/c.cash-1,net,dd,fees,orders,cashTurns,closed,wins,blocked,refTrades}
 }
 function history(p,x){
  return '<details class="evidencenote"><summary>Ver las '+x.book.length+' decisiones simuladas</summary><div class="table scrollbook"><table><thead><tr><th>Decisión</th><th>Parte</th><th>Valores e importes</th><th>Entrada</th><th>Salida</th><th>Resultado</th></tr></thead><tbody>'+
   x.book.slice().reverse().map(b=>'<tr><td>'+date(p.days[b.signal],true)+'</td><td>'+(b.slot+1)+'</td><td>'+(b.items.map(t=>esc(t.sym)+' · '+money(t.amount)+(t.safe?' al cierre':'')).join('<br>')||(b.blocked?'Saldo insuficiente':'Liquidez'))+'</td><td>'+date(p.days[b.start])+'</td><td>'+(b.end<p.days.length&&b.value!=null?date(p.days[b.end]):'En curso')+'</td><td>'+(b.value==null?'—':money(b.value-b.cap))+'</td></tr>').join('')+'</tbody></table></div></details>'
 }
 function periods(p,end){
  const result={'Desde 2020':'2020','Desde 2024':'2024','Desde marzo de 2026':'2026-03'}
  for(let yr=Number(p.days[end].slice(0,4));yr>=2020;yr--)result['Año '+yr]=String(yr)
  return Object.entries(result).flatMap(([label,day])=>{
   const from=p.days.findIndex(t=>t>=day)
   const to=label.startsWith('Año')?Math.min(end,p.days.findLastIndex(t=>t.startsWith(day))):end
   return from>=199&&to>from+3?[{label,from,to}]:[]
  })
 }
 function benchmark(p,a,b){
  const curve=p.spy.slice(a,b+1).map(x=>100*x/p.spy[a])
  let high=100,dd=0
  for(const x of curve){high=Math.max(high,x);dd=Math.min(dd,x/high-1)}
  return {curve,total:curve.at(-1)/100-1,dd}
 }
 const periodPicker=(pr,s,id)=>'<label class="srperiod">Periodo <select id="'+id+'">'+pr.map(x=>'<option '+(x===s?'selected':'')+'>'+x.label+'</option>').join('')+'</select></label>'
 function explainer(key){
  return (key==='Tendencia 12'?'Conserva los dos líderes de Tendencia de hace nueve sesiones.':key.startsWith('Consenso')?'Suma los puntos de los dos rankings y elige los dos mejor situados, de grupos diferentes si es posible.':'Usa consenso o los dos candidatos que más se han rezagado. Decide según el resultado de las últimas 126 cestas ya vencidas de cada regla.')+
    (key.endsWith('defensivo')?' Si SPY no supera su media de 200 sesiones, la nueva parte queda en efectivo durante el ciclo.':'') 
 }
 function stability(p,c,a,b,keys,share=0){
  if(b-a<20)return ''
  const annual=b-a>=256,reference=Array.from({length:5},(_,h)=>benchmark(p,a+h,b))
  const returns=(x,h)=>annual?(1+x.total)**(252/(b-a-h))-1:x.total
  const assets=keys.map(k=>[k,k,0])
  if(share)assets.push(['Con refugios',keys[0],share])
  assets.push(['SPY','SPY',0])
  const entries=assets.map(([name,k,weight])=>{
   const outcomes=reference.map((s,h)=>k==='SPY'?s:simulate(p,c,a+h,b,k,weight))
   if(outcomes.some(x=>!x))return ''
   const results=outcomes.map(returns).sort((x,y)=>x-y)
   const drawdowns=outcomes.map(x=>x.dd).sort((x,y)=>x-y)
   const wins=outcomes.filter((x,h)=>x.total>reference[h].total).length
   return '<tr><td>'+name+'</td><td>'+pct(results[0])+'</td><td>'+pct(results[2])+'</td><td>'+pct(results[4])+'</td><td>'+pc(drawdowns[2])+'</td><td>'+(k==='SPY'?'—':wins+' / 5')+'</td></tr>'
  }).join('')
  return '<details class="evidencenote"><summary>¿Y si empiezo otro día? · Cinco calendarios</summary><p class="note">Primera decisión entre el '+date(p.days[a],true)+' y el '+date(p.days[a+4],true)+'. Para cada modelo mostramos la rentabilidad '+(annual?'anualizada a 252 sesiones':'acumulada')+' neta del peor inicio, la mediana y el mejor. Caída máxima mediana. Se compara cada inicio con SPY desde esa misma sesión. Los cinco periodos comparten casi todo el histórico.</p><div class="table"><table><thead><tr><th>Modelo</th><th>Peor</th><th>Mediana</th><th>Mejor</th><th>Caída</th><th>Supera a SPY</th></tr></thead><tbody>'+entries+'</tbody></table></div></details>'
 }
 function panel(p,c,period,start,plot){
  if(!p.plus)return '<p class="warning">Esperando la primera edición de los nuevos modelos. Las suscripciones anteriores se conservan.</p>'
  const pr=periods(p,p.days.length-1)
  const s=pr.find(x=>x.label===period)||pr[0]
  if(!s)return '<p>Sin muestra suficiente.</p>'
  const a=start?p.days.findIndex(t=>t>=start):s.from,b=s.to
  const menu=periodPicker(pr,s,'plusPeriod')+'<label class="srperiod">Primera decisión <input type="date" id="plusDay" min="'+p.days[s.from]+'" max="'+p.days[b-4]+'" value="'+(p.days[a]||p.days[s.from])+'"></label>'
  if(a<s.from||a>b-4)return menu+'<p>Revisa la primera fecha.</p>'
  const rows=routes.map(key=>simulate(p,c,a,b,key)),spy=benchmark(p,a,b)
  const index=routes.indexOf(c.route),x=rows[index]
  if(rows.some(y=>!y))return menu+'<p class="warning">No hay cobertura completa para esta simulación.</p>'
  const chart=plot([...rows,spy].map(y=>y.curve),p.days.slice(a,b+1),[...labels,'SPY'],color,labels[index])
  const cells=[...rows,spy].map((v,i)=>'<tr class="'+(index===i?'chosen':'')+'"><td>'+(i<5?'<button class="link" data-strategy="'+routes[i]+'" aria-pressed="'+(index===i)+'" style="color:'+color[i]+'">'+(index===i?'✓ ':'')+labels[i]+'</button>':'SPY')+'</td><td>'+pct(v.total)+'</td><td>'+pc(v.dd)+'</td><td>'+(i<5?money(v.fees):'—')+'</td></tr>').join('')
  const years=pr.filter(q=>q.label.startsWith('Año')).map(t=>{
   const y=simulate(p,c,t.from,t.to,c.route),z=benchmark(p,t.from,t.to)
   return y?'<tr><td>'+t.label.slice(4)+'</td><td>'+pct(y.total)+'</td><td>'+pct(z.total)+'</td><td>'+pc(y.dd)+'</td><td>'+money(y.fees)+'</td></tr>':''
  }).join('')
  return '<section class="card race"><div class="split charttitle"><h3>Planes al 75 %</h3><div class="actions">'+menu+'</div></div><div class="racegrid"><div>'+chart+'</div><div class="topgrid"><table><thead><tr><th>Modelo</th><th>Neto</th><th>Caída</th><th>Gastos</th></tr></thead><tbody>'+cells+'</tbody></table><p class="note">Toca un modelo para ver su calendario. Rentabilidad acumulada desde el '+date(p.days[a],true)+' hasta el '+date(p.days[b],true)+'.</p></div></div>'+
   '<div class="picked"><div><small>Saldo simulado</small><b>'+money(x.net)+'</b></div><div><small>'+(b-a>=252?'Anualizada':'En el periodo')+'</small><b>'+pc(b-a>=252?(1+x.total)**(252/(b-a))-1:x.total)+'</b></div><div><small>Frente a SPY</small><b>'+signed((x.total-spy.total)*100)+' pp</b></div><div><small>Cestas positivas</small><b>'+x.wins+' / '+x.closed+'</b></div><div><small>En efectivo</small><b>'+x.cashTurns+' turnos</b></div></div>'+
   '<p class="note">Se incluyen las posiciones abiertas a valor neto de venta. Los gastos reflejan órdenes ya efectuadas. SPY se mantiene sin comisiones. '+(x.blocked?x.blocked+' turnos sin saldo suficiente. ':'')+'Los importes admiten fracciones. Las posiciones repetidas pueden concentrar el riesgo. Rentabilidad anualizada con 252 sesiones. Sin impuestos, cambio ni deslizamiento adicional. El universo actual tiene sesgo de supervivencia.</p>'+stability(p,c,a,b,routes)+history(p,x)+'</section>'+
   '<details class="card simulation"><summary>Rentabilidad por años y validación histórica</summary><div class="table"><table><thead><tr><th>Año</th><th>'+c.route+'</th><th>SPY</th><th>Caída</th><th>Gastos</th></tr></thead><tbody>'+years+'</tbody></table></div><p class="note">Cada año reinicia el capital y el calendario. Último año parcial. La gráfica superior mantiene una única cuenta continua.</p>'+evidence()+'</details>'
 }
 function evidence(){
  return '<p class="note"><b>Contraste en fechas anteriores · 2006–2017</b> En la reconstrucción con 110 acciones actuales, el selector al 75 % obtuvo un 10,8 % anualizado y una caída máxima del 53,2 %. Consenso al 75 % obtuvo un 12,6 % y cayó un 47,5 %. El selector superó al consenso en 6 de 63 variantes de antigüedad, demora y ventana de evaluación. Con filtro de 200 sesiones las caídas se redujeron al 24,7 % y 22,2 %, respectivamente. El filtro se probó tras examinar 2008. Muestra distinta, sin ETF sectoriales y con sesgo de supervivencia. Medianas de cinco calendarios con 10.000 USD y 1 USD + 0,10 % por orden. Cifras fijas que no dependen de tus ajustes. Ninguna regla tiene superioridad futura demostrada.</p>'
 }
 let base=routes[3],portion=50,period='Desde 2020'
 function change(el){
  if(el.id==='labBase')base=el.value
  else if(el.id==='labShare')portion=Number(el.value)
  else if(el.id==='labPeriod')period=el.value
  else return
  render()
 }
 function labPage(){
  const p=d.plan,c=Plan.budget(),last=p.days.length-1
  const heading=title('Refugios dinámicos','Experimental · ¿Qué pasa si una parte del efectivo también trabaja? Esta simulación está separada de tu suscripción.')
  let end=last
  while(end>=199&&!rank(p,end))end--
  const menu=periods(p,Math.max(0,end)),s=menu.find(x=>x.label===period)||menu[0]
  if(!s||!p.plus)return heading+'<section class="card">Faltan series completas de los cuatro activos. Se mantiene la comparación en pausa.</section>'
  const a=s.from,b=s.to,spy=benchmark(p,a,b)
  const controls='<section class="card labtools"><div class="actions"><label class="srperiod">Plan de referencia<select id="labBase">'+routes.slice(3).map(k=>'<option '+(base===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label>'+periodPicker(menu,s,'labPeriod')+'<label class="srperiod">Del efectivo disponible<select id="labShare">'+[25,50,75,100].map(n=>'<option value="'+n+'" '+(n===portion?'selected':'')+'>'+n+' %</option>').join('')+'</select></label></div><p class="note">'+money(c.cash)+' · '+money(c.flat)+' + '+fmt(c.rate,3)+' % por orden. Se aplican el capital y los gastos de '+go('Plan','Mi plan')+'.</p></section>'
  const x=simulate(p,c,a,b,base),y=simulate(p,c,a,b,base,portion/100)
  if(!x||!y||!rank(p,b))return heading+controls+'<p class="warning">Serie incompleta en el intervalo seleccionado.</p>'
  if(y.blocked||x.blocked)return heading+controls+'<p class="warning">El saldo de algún turno no cubre los gastos. Revisa el capital y la tarifa del simulador.</p>'
  const list=rank(p,b),top=list[0],frac=p.plus[b][3] ? .25 : 1
  const stats=(name,v)=>'<tr><td>'+name+'</td><td>'+pct(v.total)+'</td><td>'+pc(v.dd)+'</td><td>'+(v.orders!=null?v.orders:'—')+'</td><td>'+(v.orders!=null?money(v.fees):'—')+'</td></tr>'
  const annual=menu.filter(q=>q.label.startsWith('Año')).map(q=>{
   const z=simulate(p,c,q.from,q.to,base),w=simulate(p,c,q.from,q.to,base,portion/100)
   return z&&w?'<tr><td>'+q.label.slice(4)+'</td><td>'+pct(z.total)+'</td><td>'+pct(w.total)+'</td><td>'+signed(100*(w.total-z.total))+' pp</td><td>'+pc(z.dd)+' / '+pc(w.dd)+'</td></tr>':''
  }).join('')
  return heading+controls+(end<last?'<p class="warning">Las cuatro series coinciden hasta el '+date(p.days[end],true)+'.</p>':'')+'<section class="card race"><div class="split"><h3>Efectivo frente a rotación</h3>'+tag(date(p.days[a],true)+' – '+date(p.days[b],true))+'</div>'+
    '<div class="picked"><div><small>Saldo con rotación</small><b>'+money(y.net)+'</b></div><div><small>Ventaja neta</small><b>'+signed((y.total-x.total)*100)+' pp</b></div><div><small>Caída máxima evitada</small><b>'+signed((y.dd-x.dd)*100)+' pp</b></div><div><small>Compras de refugio</small><b>'+y.refTrades+'</b></div></div>'+
    graph([x.curve,y.curve,spy.curve],p.days.slice(a,b+1),['Solo efectivo','Con refugios','SPY'])+
    '<div class="table"><table><thead><tr><th>Reserva</th><th>Neto acumulado</th><th>Caída máxima</th><th>Órdenes</th><th>Gastos</th></tr></thead><tbody>'+stats('Efectivo',x)+stats('Con refugios',y)+stats('SPY',spy)+'</tbody></table></div><p class="note">Una diferencia negativa en caída evitada indica más pérdidas desde máximos. Cartera valorada al cierre, neta de liquidación. Gastos de órdenes ya ejecutadas. SPY sin costes. Efectivo sin remunerar.</p>'+stability(p,c,a,b,[base],portion/100)+history(p,y)+'</section>'+
    '<section class="card space"><div class="kicker">Hipótesis al cierre del '+date(p.days[b],true)+'</div><h2>'+(top.ok?top.key+' · '+top.name:'Mantener el efectivo')+'</h2><p>Si se iniciara un turno en esta fecha y hubiese saldo suficiente, '+(top.ok?'se destinaría el '+fmt(frac*portion,2)+' % de esa tercera parte a '+top.key+' y quedaría un '+fmt(frac*(100-portion),2)+' % en efectivo antes de redondeos.':'ningún activo superaría los dos filtros.')+' La renta variable ocuparía el '+fmt((1-frac)*100,0)+' %.</p>'+
    '<div class="table"><table><thead><tr><th>Activo</th><th>63 sesiones</th><th>126 sesiones</th><th>Volatilidad anual</th><th>Puntuación</th></tr></thead><tbody>'+list.map(t=>'<tr><td>'+t.key+' · '+t.name+'</td><td>'+pct(t.x)+'</td><td>'+pct(t.y)+'</td><td>'+fmt(100*t.vol)+' %</td><td>'+(t.ok?fmt(t.score,2):'Descartado')+'</td></tr>').join('')+'</tbody></table></div>'+
    '<p class="note">Cada cinco sesiones se revisa una de tres partes. Se exige rentabilidad positiva a 63 y 126 sesiones. Gana la media de ambas dividida por la volatilidad anualizada de las últimas 63 sesiones. Sin candidato, se conserva efectivo. Acciones a la apertura de D+3 y refugio al cierre de D+3. Venta de ambos al cierre de la sesión 15. Se pagan ambas órdenes incluso si se repite el activo. Precios ajustados en USD, sin impuestos, cambio de moneda ni deslizamiento adicional. Oro, renta fija y materias primas también pueden perder valor.</p></section>'+
    '<section class="card space"><h3>Año a año · reiniciando la cartera</h3><div class="table"><table><thead><tr><th>Año</th><th>Efectivo</th><th>Refugios</th><th>Diferencia</th><th>Caída de ambos</th></tr></thead><tbody>'+annual+'</tbody></table></div><p class="note">Último año parcial. Prueba exploratoria. Cambiar parámetros después de ver los resultados aumenta el riesgo de sobreajuste.</p></section>'
 }
 return {routes,panel,picks,rank,simulate,benchmark,explainer,labPage,change}
})()
