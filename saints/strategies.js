// Las señales se publican desde Python. Aquí solo se dimensiona una simulación local en USD.
const Strategies=(()=>{
 const routes=['Selector','Consenso','Tendencia 10','Selector defensivo','Consenso defensivo']
 const family=typeof Family!=='undefined'?Family:null
 if(family)routes.push(...family.active.slice(1))
 const assets={GLD:'Oro',IEF:'Tesoro 7–10 años',TLT:'Tesoro 20+ años',DBC:'Materias primas'}
 const memory=new WeakMap()
 const color=['#f1c47b','#73d6b7','#8ab8fc','#dfa4ff','#f09787','#becdc8']
 const money=x=>fmt(x,2)+' $'
 function picks(p,i,key){
  const fixed=p.confirmed?.[p.days?.[i]]?.[key]
  if(Array.isArray(fixed))return fixed
  const k=key.replace(' defensivo','')
  if(family?.is(k)){
   if(k!==key)return p.plus?.[i]?.[3]?picks(p,i,k):[]
   const r=p.family?.[i],use=r?.[family.active.indexOf(k)]
   return use===1?r[0]:use===0?picks(p,i,'Selector'):null
  }
  const row=p.plus?.[i]
  if(!row)return null
  const [a,b,t,on,,dip]=row
  if(key.endsWith('defensivo')&&!on)return []
  if(key==='Tendencia 10')return t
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
 // Solo cierres disponibles en la decisión. cada condición aporta un cuarto del saldo.
 function dynamic(p,j){
  if(j<199||!p.spy)return null
  const v=p.spy,mean=n=>v.slice(j-n+1,j+1).reduce((a,b)=>a+b,0)/n
  let sum=0,sq=0
  for(let i=j-20;i<=j;i++){
   const r=v[i]/v[i-1]-1
   sum+=r;sq+=r*r
  }
  const vol=Math.sqrt(Math.max(0,(sq-sum*sum/21)/20)*252)
  if(!Number.isFinite(vol)||!(v[j-199]>0))return null
  const tests=[v[j]>mean(50),v[j]>mean(200),v[j]>v[j-63],vol<.25]
  return {weight:tests.filter(Boolean).length/4,tests,vol}
 }
 const rotate=Delay.rotate
 function savings(x){
  const n=x.avoided||0
  return '<div class="rollsummary"><div><small>Órdenes ejecutadas</small><strong>'+x.orders+'</strong></div><div><small>Órdenes evitadas</small><strong>'+n+'</strong></div><div><small>Comisiones pagadas</small><strong>'+money(x.fees)+'</strong></div></div><p class="note">Cada coincidencia evita una venta y una compra. Se conservan las unidades, así que los pesos pueden variar. El saldo incluye una venta final hipotética. Las órdenes y comisiones contabilizan solo movimientos efectuados.</p>'
 }
 function flowHistory(p,x){
  const list=a=>a.map(t=>esc(t.sym)).join(' · ')||'—'
  return '<details class="evidencenote"><summary>'+x.book.length+' decisiones · '+x.orders+' órdenes · '+x.avoided+' órdenes evitadas por coincidencias</summary><p class="note">El valor de la cartera descuenta una venta hipotética. El recuento y los gastos solo incluyen órdenes simuladas en apertura. La revisión de la sesión 15 no supone vender.</p><div class="table scrollbook"><table><thead><tr><th>Decisión</th><th>Apertura</th><th>Mantener</th><th>Vender</th><th>Comprar</th><th>Gastos</th><th>Saldo al revisar</th></tr></thead><tbody>'+
   x.book.slice().reverse().map(({move:m,signal,start,value,part})=>'<tr><td>'+date(p.days[signal],true)+'</td><td>'+date(p.days[start])+'</td><td>'+list(m.keep)+'</td><td>'+list(m.sold)+'</td><td>'+(m.blocked?'Saldo insuficiente':!m.held.length?'Efectivo':list(m.bought))+'</td><td>'+money(m.fees)+'</td><td>'+(value==null?'En curso':money(value))+'</td></tr>').join('')+'</tbody></table></div></details>'
 }
 function simulate(p,c,from,to,key,share=0,mode='full'){
  if(!p.plus||from<199||to<=from+3)return null
  if(mode==='full'&&!share)return Delay.continuous(p,c,from,to,1,1,j=>picks(p,j,key),2,key.endsWith('defensivo'))
  const step=15,curve=[100],book=[]
  let leg=null
  let net=c.cash,peak=net,dd=0,orders=0,fees=0,cashTurns=0,closed=0,wins=0,refTrades=0,blocked=0
  for(let i=from+1;i<=to;i++){
   const j=i-1
   if(j>=from&&(j-from)%step===0){
    const q=Costs.fx(p,i),cap=net,tickers=picks(p,j,key)
    if(!tickers||typeof cap!=='number')return null
    const basket={cap,signal:j,start:i,end:i+14,items:[],left:cap}
    function add(sym,budget,safe){
     const amount=Costs.ticket(c,budget,q)
     const open=safe?p.reserve[sym][i]:p.entryPrices[i]?.[sym]?.[0]/1e6
     if(!(open>0))return false
     basket.items.push({sym,amount,open,safe})
     basket.left-=budget;fees+=Costs.charge(c,amount,q);orders++
     return true
    }
    const equity=!tickers.length?0:mode==='dynamic'?dynamic(p,j)?.weight:mode==='control' ? .75 : 1
    if(!Number.isFinite(equity))return null
    basket.weight=equity
    const allocation=cap*equity/2
    if(equity&&Costs.proceeds(c,Costs.ticket(c,allocation,q),q)<=0){blocked++;basket.blocked=true}
    else{
     if(equity)for(const sym of tickers)if(!add(sym,allocation,false))return null
     if(!equity)cashTurns++
     if(share&&equity<1){
      const top=rank(p,j)?.[0]
      if(!top)return null
      const budget=cap*(1-equity)*share
      if(top.ok&&Costs.proceeds(c,Costs.ticket(c,budget,q),q)>0){
       if(!add(top.key,budget,true))return null
       refTrades++
      }
     }
    }
    leg=basket;book.push(basket)
   }
   let value=leg.left
   for(const t of leg.items){
    const price=t.safe?p.reserve[t.sym][i]:p.entryPrices[i]?.[t.sym]?.[1]/1e6
    if(!(price>0))return null
    const sale=t.amount*price/t.open
    const fee=Costs.charge(c,sale,Costs.fx(p,i))
    value+=sale-fee
    if(i===leg.end){fees+=fee;orders++}
   }
   if(!Number.isFinite(value)||value<0)return null
   if(i===leg.end){
    if(leg.items.length){closed++;if(value>leg.cap)wins++}
    leg.value=value
   }
   net=value
   curve.push(100*net/c.cash)
   peak=Math.max(peak,net);dd=Math.min(dd,net/peak-1)
  }
  return {curve,book,total:net/c.cash-1,net,dd,fees,orders,cashTurns,closed,wins,blocked,refTrades}
 }
 function history(p,x){
  if(x.roll)return flowHistory(p,x)
  return '<details class="evidencenote"><summary>Ver las '+x.book.length+' decisiones simuladas</summary><div class="table scrollbook"><table><thead><tr><th>Decisión</th><th>Exposición</th><th>Valores e importes</th><th>Entrada</th><th>Salida</th><th>Resultado</th></tr></thead><tbody>'+
   x.book.slice().reverse().map(b=>'<tr><td>'+date(p.days[b.signal],true)+'</td><td>'+fmt(100*b.weight,0)+' % RV</td><td>'+(b.items.map(t=>esc(t.sym)+' · '+money(t.amount)+(t.safe?' al cierre':'')).join('<br>')||(b.blocked?'Saldo insuficiente':'Liquidez'))+'</td><td>'+date(p.days[b.start])+'</td><td>'+(b.end<p.days.length&&b.value!=null?date(p.days[b.end]):'En curso')+'</td><td>'+(b.value==null?'—':money(b.value-b.cap))+'</td></tr>').join('')+'</tbody></table></div></details>'
 }
 function periods(p,end){
  const result={'Desde 2020':'2020','Desde 2024':'2024','Desde marzo de 2026':'2026-03'}
  for(let yr=Number(p.days[end].slice(0,4));yr>=2020;yr--)result['Desde '+yr]=String(yr)
  return Object.entries(result).flatMap(([label,day])=>{
   const from=p.days.findIndex(t=>t>=day)
   const to=end
   return from>=199&&to>from+3?[{label,from,to}]:[]
  })
 }
 function benchmark(p,a,b){
  const curve=p.spy.slice(a,b+1).map(x=>100*x/p.spy[a])
  let high=100,dd=0
  for(const x of curve){high=Math.max(high,x);dd=Math.min(dd,x/high-1)}
  return {curve,total:curve.at(-1)/100-1,dd}
 }
 const periodPicker=(pr,s,id)=>'<label class="srperiod">Periodo de simulación <select id="'+id+'">'+pr.map(x=>'<option '+(x===s?'selected':'')+'>'+x.label+'</option>').join('')+'</select></label>'
 function explainer(key){
  if(family?.is(key))return family.summary[key]
  return (key==='Tendencia 10'?'Conserva los dos líderes de Tendencia de hace nueve sesiones.':key.startsWith('Consenso')?'Suma los puntos de los dos rankings y elige los dos mejor situados, de grupos diferentes si es posible.':'Usa consenso o los dos candidatos que más se han rezagado. Decide según el resultado de las últimas 126 cestas ya vencidas de cada regla.')+
    (key.endsWith('defensivo')?' Si SPY no supera su media de 200 sesiones, el saldo queda en efectivo durante el ciclo.':'') 
 }
 function stability(p,c,a,b,keys,share=0){
  if(b-a<20)return ''
  const n=15,m=(n-1)/2,annual=b-a>=252+n-1,reference=Array.from({length:n},(_,h)=>benchmark(p,a+h,b))
  const returns=(x,h)=>annual?(1+x.total)**(252/(b-a-h))-1:x.total
  const assets=keys.map(k=>[k,k,0])
  if(share)assets.push(['Con refugios',keys[0],share])
  assets.push(['SPY','SPY',0])
  let sensitivity=''
  const entries=assets.map(([name,k,weight])=>{
   const outcomes=reference.map((s,h)=>k==='SPY'?s:simulate(p,c,a+h,b,k,weight,share?'controlFull':'full'))
   if(outcomes.some(x=>!x||annual&&x.total < -1))return ''
   const results=outcomes.map(returns).sort((x,y)=>x-y)
   if(!share&&k===c.route){
    const net=outcomes.map(x=>x.total).sort((a,b)=>a-b)
    sensitivity='<p class="note"><b>Influencia de la fecha de inicio · '+k+'</b> Con las primeras '+n+' fechas posibles, la rentabilidad acumulada va de '+pc(net[0],2)+' a '+pc(net.at(-1),2)+'. Mediana '+pc(net[m],2)+'. Son simulaciones con periodos solapados. No permiten saber qué fecha funcionará mejor en el futuro.</p>'
   }
   const drawdowns=outcomes.map(x=>x.dd).sort((x,y)=>x-y)
   const wins=outcomes.filter((x,h)=>x.total>reference[h].total).length
   return '<tr><td>'+name+'</td><td>'+pct(results[0])+'</td><td>'+pct(results[m])+'</td><td>'+pct(results[n-1])+'</td><td>'+pc(drawdowns[m])+'</td><td>'+(k==='SPY'?'—':wins+' / '+n)+'</td></tr>'
  }).join('')
  return sensitivity+'<details class="evidencenote"><summary>¿Y si empiezo otro día? · ' +n+' fechas de inicio</summary><p class="note">Cada prueba utiliza todo el saldo en una entrada. Primera decisión entre el '+date(p.days[a],true)+' y el '+date(p.days[a+n-1],true)+'. Para cada modelo mostramos la rentabilidad '+(annual?'anualizada a 252 sesiones':'acumulada')+' neta del peor inicio, la mediana y el mejor. Caída máxima mediana. Se compara cada inicio con SPY desde esa misma sesión. Los periodos comparten casi todo el histórico.</p><div class="table"><table><thead><tr><th>Modelo</th><th>Peor</th><th>Mediana</th><th>Mejor</th><th>Caída</th><th>Supera a SPY</th></tr></thead><tbody>'+entries+'</tbody></table></div></details>'
 }
 function repeats(x){
  const tally=[0,0,0]
  for(let i=1;i<x.book.length;i++){
   const current=x.book[i].items,prev=x.book[i-1].items
   if(current.length!==2||prev.length!==2)continue
   tally[current.filter(t=>prev.some(v=>t.sym===v.sym)).length]++
  }
  const n=tally.reduce((a,b)=>a+b,0)
  return n?'<p class="note"><b>¿Se repiten los valores?</b> En '+n+' revisiones consecutivas de parejas, cambiaron los dos en '+tally[0]+', se repitió uno en '+tally[1]+' y se repitieron ambos en '+tally[2]+'. '+(x.roll?'Si se repite, se mantiene sin comisión.':'Cada ciclo se cierra aunque se repita un valor.')+'</p>':''
 }
 // El origen determina las órdenes. El tramo solo cambia la base de lectura.
 function timeline(p,period,start,b=family?family.end(p):p.days.length-1){
  const choices=periods(p,b)
  if(!choices.length)return null
  const min=choices[0].from,requested=start?p.days.findIndex(t=>t>=start):min
  const a=requested>=min&&requested<=b-4?requested:min
  const spans=[{label:'Todo el histórico',from:a},...choices.filter(q=>q.from>a).sort((l,r)=>l.from-r.from)]
  const selected=spans.find(q=>q.label===period)||spans[0]
  // Incluir la primera sesión del año midiendo desde el cierre anterior.
  const left=Math.max(a,selected.from-1)
  return {a,left,b,spans,selected,min}
 }
 function windowMenu(p,w,id,day){
  const {a,b,min,spans,selected}=w
  return '<label class="srperiod">Tramo visible<select id="'+id+'">'+spans.map(q=>'<option '+(selected===q?'selected':'')+'>'+q.label+'</option>').join('')+'</select></label>'+
   '<label class="srperiod">Primera decisión<input type="date" id="'+day+'" min="'+p.days[min]+'" max="'+p.days[b-4]+'" value="'+p.days[a]+'"></label>'
 }
 function windowHint(p,w){
  return '<p class="note">Cartera desde el '+date(p.days[w.a],true)+'. El tramo visible conserva la cartera y sus revisiones cada 15 sesiones. Cambiar la primera decisión inicia otra simulación.'+(w.left>w.a?' El tramo parte del cierre anterior a la primera sesión visible.':'')+'</p>'
 }
 function segment(run,a,left,b,cash){
  if(!run||left<a||b<left||b-a>=run.curve.length)return null
  const base=run.curve[left-a]
  if(!(base>0))return null
  let peak=base,dd=0,fees=0,orders=0
  const curve=run.curve.slice(left-a,b-a+1).map(v=>{
   peak=Math.max(peak,v);dd=Math.min(dd,v/peak-1)
   return 100*v/base
  })
  for(const t of run.book||[]){
   if(t.start<=left||t.start>b)continue
   fees+=t.move.fees;orders+=t.move.orders
  }
  return {curve,total:run.curve[b-a]/base-1,net:run.curve[b-a]*cash/100,initial:base*cash/100,dd,fees,orders}
 }
 // Mismo cierre para todas las alternativas. Si hay zoom, también la misma base temporal.
 function scenarios(p,c,w,key,run){
  const {a,b,left}=w
  if(b-a<18)return []
  return Array.from({length:15},(_,h)=>{
   const start=a+h,from=Math.max(left,start)
   const x=h?simulate(p,c,start,b,key):run
   return x&&!x.shortfall&&!x.blocked&&x.curve[from-start]>0?{from,base:x.curve[from-start],start,values:x.curve}:null
  })
 }
 function sensitivity(paths,end){
  if(paths.length!==15||paths.some(t=>!t||t.from>=end))return null
  const v=paths.map(t=>t.values[end-t.start]/t.base-1)
  const first=v[0]
  v.sort((l,r)=>l-r)
  return {median:v[7],min:v[0],max:v[14],best:first===v[14]&&first>v[0]}
 }
 function panel(p,c,period,start,plot){
  if(!p.plus)return '<p class="warning">Esperando la primera edición de los nuevos modelos. Las suscripciones anteriores se conservan.</p>'
  const experimental=family?.is(c.route)
  const w=timeline(p,period,start,experimental?family.end(p):p.days.length-1)
  if(!w)return '<p>Sin muestra suficiente.</p>'
  const {a,left,b}=w
  const menu=windowMenu(p,w,'plusPeriod','plusDay')
  const labels=routes.filter(k=>experimental||!family?.is(k)),rows=[],missing=[]
  for(const key of labels){
   const run=simulate(p,c,a,b,key),view=segment(run,a,left,b,c.cash)
   if(!view){missing.push(key);continue}
   rows.push({key,run,view,paths:scenarios(p,c,w,key,run),ink:family?family.ink(key):color[labels.indexOf(key)]})
  }
  const picked=rows.find(r=>r.key===c.route)
  if(!picked)return menu+'<p class="warning">Faltan precios o saldo suficiente para completar la comparación. Revisa la fecha, el capital y los gastos.</p>'
  const x=picked.run,spy=benchmark(p,a,b)
  rows.push({key:'SPY',run:spy,view:segment(spy,a,left,b,c.cash),ink:color.at(-1)})
  function read(j){
   const end=left+j,ref=rows.at(-1).view.curve[j]/100-1
   const data=rows.map(({key,run,paths,ink})=>{
    const v=segment(run,a,left,end,c.cash),s=paths&&sensitivity(paths,end)
    const name=paths?'<button class="link" data-strategy="'+key+'" aria-pressed="'+(c.route===key)+'" style="color:'+ink+'">'+(c.route===key?'✓ ':'')+key.replace(' defensivo',' def.')+'</button>':'SPY'
    return '<tr class="'+(c.route===key?'chosen':'')+'"><td>'+name+(s?.best?'<small class="bestStart">Mejor de 15</small>':'')+'</td><td>'+pct(v.total)+'</td><td>'+(s?pc(s.median):'—')+'</td><td>'+pc(v.dd)+'</td></tr>'
   }).join('')
   const v=segment(x,a,left,end,c.cash),annual=j>=252&&v.net>0
   const badge=(k,val)=>'<div><small>'+k+'</small><b>'+val+'</b></div>'
   return {date:date(p.days[end],true),data,stats:badge('Saldo inicial del tramo',money(v.initial))+badge('Saldo al cursor',money(v.net))+
    badge(annual?'Anualizada':'En el tramo',pc(annual?(1+v.total)**(252/j)-1:v.total))+badge('Frente a SPY',signed((v.total-ref)*100)+' pp')+badge('Gastos · '+v.orders+' órdenes',money(v.fees))}
  }
  const last=read(b-left)
  const chart=plot(rows.map(r=>r.view.curve),p.days.slice(left,b+1),rows.map(r=>r.key),rows.map(r=>r.ink),c.route,rows.map(r=>r.view.initial),read)
  const fees=rows.slice(0,-1).map(r=>{
   const range=sensitivity(r.paths,b)
   return '<tr><td>'+r.key+'</td><td>'+money(r.view.fees)+'</td><td>'+(range?pc(range.min):'—')+'</td><td>'+(range?pc(range.median):'—')+'</td><td>'+(range?pc(range.max):'—')+'</td></tr>'
  }).join('')
  return '<section class="card race"><div class="split charttitle"><h3>Cartera continua · D+1</h3><div class="actions">'+menu+'</div></div>'+
   (experimental?family.warning+family.note(p):'<p class="note"><b>Simulación retrospectiva de las parejas originales.</b> Las listas históricas se reconstruyen con el universo actual, con sesgo de supervivencia. Esta curva no mide resultados publicados en su día.</p>')+windowHint(p,w)+(missing.length?'<p class="note">Sin serie completa · '+missing.join(' · ')+'</p>':'')+
   '<div class="racegrid"><div><div class="kicker">Índice · Base 100 al inicio del tramo</div>'+chart+'</div><div class="topgrid">'+
   '<p class="note">Del '+date(p.days[left],true)+' al <b id="through">'+last.date+'</b></p>'+
   '<table class="windowReturns"><thead><tr><th>Modelo</th><th>Neto</th><th>Mediana</th><th>Caída</th></tr></thead><tbody id="windowRows">'+last.data+'</tbody></table>'+
   '<p class="note">Neto acumulado hasta el cursor. '+(b-a<18?'Selecciona una primera decisión anterior para comparar los 15 calendarios.':'La mediana compara 15 calendarios con primeras decisiones del '+date(p.days[a],true)+' al '+date(p.days[a+14],true)+'. Se mide desde el inicio del tramo o desde cada arranque si es posterior. Se muestra cuando hay 15 resultados.')+'</p></div></div>'+
   '<div class="kicker">'+c.route+' · Hasta el cursor</div><div class="picked" id="windowStats">'+last.stats+'</div>'+
   '<p class="note">Los saldos en dólares conservan el capital acumulado antes del tramo. Las curvas parten de 100 para comparar porcentajes. El saldo incluye el coste estimado de vender al cierre. Los gastos recogen solo órdenes ejecutadas en la simulación. SPY sin gastos.</p>'+
   '<details class="evidencenote"><summary>Gastos y 15 calendarios hasta el '+date(p.days[b],true)+'</summary><p class="note">Gastos de la cartera elegida y rentabilidades acumuladas alternativas para el tramo completo.</p><div class="table"><table><thead><tr><th>Modelo</th><th>Gastos</th><th>Peor</th><th>Mediana</th><th>Mejor</th></tr></thead><tbody>'+fees+'</tbody></table></div></details>'+
   (x.shortfall?'<p class="warning">En alguna sesión los gastos de venta habrían superado el saldo disponible.</p>':'')+
   '<div class="rule"></div><h3>Historial completo de '+c.route+'</h3><p class="note">'+date(p.days[a],true)+' — '+date(p.days[b],true)+'. El cursor solo afecta al gráfico, la comparativa y el resumen superior. '+(x.blocked?x.blocked+' turnos sin saldo suficiente. ':'')+
   x.wins+' de '+x.closed+' ciclos positivos. '+x.cashTurns+' turnos en efectivo. Se admiten fracciones y se mantienen las unidades repetidas. Anualización con 252 sesiones. Sin impuestos, coste de divisa ni deslizamiento. Resultados hipotéticos sobre un universo con sesgo de supervivencia. Los modelos se eligieron después de comparar alternativas históricas.</p>'+
   savings(x)+repeats(x)+history(p,x)+'</section>'+(family?family.audit(c,a,b,left):'')+
   '<section class="card simulation">'+Delay.annualTable(p,a,x,c)+'<details><summary>Cómo se hizo la simulación</summary>'+evidence(c.route)+'</details></section>'
 }
 function evidence(key){
  return '<p class="note">La comparación mantiene la regla original de selección y cambia la ejecución a la primera apertura. '+(key.startsWith('Selector')?'Para elegir la regla, el Selector compara las últimas 126 cestas vencidas de cada alternativa, simuladas con tres sesiones de demora. La compra del plan se simula en D+1. ':'')+'Cada entrada utiliza el 100 % del saldo, gastos incluidos. Resultados hipotéticos sobre el universo actual. Consulta Experimental para comparar el riesgo de modificar la exposición.</p>'
 }
 let base='',portion=50,period='Desde 2020'
 function change(el){
  if(el.id==='labBase')base=el.value
  else if(el.id==='labShare')portion=Number(el.value)
  else if(el.id==='labPeriod')period=el.value
  else return
  render()
 }
 function riskLab(p,c,a,b){
  const key=base.replace(' defensivo','')
  const variants=[['100 %',key,'controlFull'],['75 % de control',key,'control'],['Dinámica',key,'dynamic'],['Filtro 200',base,'controlFull']]
  const values=variants.map(([,k,mode])=>simulate(p,c,a,b,k,0,mode))
  if(values.some(x=>!x||x.blocked))return '<p class="warning">Faltan precios o saldo suficiente para evaluar la exposición.</p>'
  const state=dynamic(p,b),vary=values[2],annual=b-a>=252
  const lines=values.map((v,i)=>'<tr><td>'+variants[i][0]+'</td><td>'+pct(v.total)+'</td><td>'+(annual&&v.total>=-1?pc((1+v.total)**(252/(b-a))-1):'—')+'</td><td>'+pc(v.dd)+'</td><td>'+money(v.fees)+'</td></tr>').join('')
  const vote=['SPY por encima de su media de 50 sesiones','SPY por encima de su media de 200 sesiones','Subida en 63 sesiones','Volatilidad anualizada de las últimas 21 sesiones inferior al 25 %'].map((t,i)=>'<li>'+(state.tests[i]?'✓ ':'✗ ')+t+'</li>').join('')
  return '<section class="card race space"><div class="kicker">Experimental · '+key+' · Solo simulación</div><h2>¿Cuánto invertir en cada entrada?</h2><p>En el plan, cuando se invierte, se emplea el 100 % del capital disponible. Este ensayo de exposición liquida cada cesta al cierre de la decimoquinta sesión, también en los modelos defensivos, para que todas las reglas tengan el mismo calendario. Aquí aislamos el efecto de variar la exposición con los mismos valores, calendario, gastos y efectivo sin remunerar. Sin refugios.</p>'+
   '<div class="picked"><div><small>Dinámica al '+date(p.days[b],true)+'</small><b>'+fmt(state.weight*100,0)+' %</b></div><div><small>Media por turno</small><b>'+fmt(100*vary.book.reduce((n,x)=>n+x.weight,0)/vary.book.length,1)+' %</b></div><div><small>Diferencia neta vs. 100 %</small><b>'+signed(100*(vary.total-values[0].total))+' pp</b></div><div><small>Mejora en caída máxima</small><b>'+signed(100*(vary.dd-values[0].dd))+' pp</b></div></div>'+
   graph(values.map(v=>v.curve),p.days.slice(a,b+1),variants.map(x=>x[0]))+
   '<div class="table"><table><thead><tr><th>Exposición</th><th>Neto acumulado</th><th>Anualizada</th><th>Caída máxima</th><th>Gastos</th></tr></thead><tbody>'+lines+'</tbody></table></div>'+
   '<p class="note">Del '+date(p.days[a],true)+' al '+date(p.days[b],true)+'. El porcentaje se fija al cierre y se aplica en D+1 durante 15 sesiones. El filtro de 200 usa todo o nada. La prueba dinámica suma 25 puntos porcentuales por cada condición cumplida.</p><ul class="note">'+vote+'</ul>'+
   '<p class="note">La primera cifra indica qué pasaría si hubiera una decisión ese día. La prueba no cambia tu suscripción ni tiene en cuenta el porcentaje de refugios. Las reglas se han elegido después de observar datos históricos y pueden fallar.</p>'+history(p,vary)+'</section>'
 }
 function labPage(){
  if(!base&&family?.is(homeModel()))base=homeModel()+' defensivo'
  if(!base)base=homeModel().startsWith('Consenso')?routes[4]:routes[3]
  const p=d.plan,c={...Plan.budget(),parts:1},last=family?family.end(p):p.days.length-1
  const heading=title('Exposición y refugios','Dos pruebas independientes. Compara cuánto invertir en cada turno y qué hacer con el efectivo de un turno defensivo. Ninguna cambia tu suscripción.')
  let end=last
  const hasReserve=!!p.reserve
  if(hasReserve)while(end>=199&&!rank(p,end))end--
  if(end<199)end=last
  const menu=periods(p,Math.max(0,end)),s=menu.find(x=>x.label===period)||menu[0]
  if(!s||!p.plus)return heading+'<section class="card">Faltan series completas de los cuatro activos. Se mantiene la comparación en pausa.</section>'
  const a=s.from,b=s.to,spy=benchmark(p,a,b)
  const controls=(family?family.warning+family.note(p):'')+'<section class="card labtools"><div class="actions"><label class="srperiod">Familia de modelos<select id="labBase">'+(family?['Selector','Consenso',...family.experiments].map(k=>k+' defensivo'):routes.slice(3)).map(k=>'<option value="'+k+'" '+(base===k?'selected':'')+'>'+k.replace(' defensivo','')+'</option>').join('')+'</select></label>'+periodPicker(menu,s,'labPeriod')+'<label class="srperiod">Solo refugios · % del efectivo<select id="labShare">'+[25,50,75,100].map(n=>'<option value="'+n+'" '+(n===portion?'selected':'')+'>'+n+' %</option>').join('')+'</select></label></div><p class="note">'+money(c.cash)+' · '+Costs.label(c)+'. Se aplican el capital y los gastos de '+go('Plan','Mi plan')+'.</p></section>'
  const study=riskLab(p,c,a,b)
  if(!rank(p,b))return heading+controls+study+'<p class="warning">Refugios en pausa por falta de datos.</p>'
  const x=simulate(p,c,a,b,base,0,'controlFull'),y=simulate(p,c,a,b,base,portion/100)
  if(!x||!y||!rank(p,b))return heading+controls+study+'<p class="warning">Serie incompleta en el intervalo seleccionado.</p>'
  if(y.blocked||x.blocked)return heading+controls+study+'<p class="warning">El saldo de algún turno no cubre los gastos. Revisa el capital y la tarifa del simulador.</p>'
  const list=rank(p,b),top=list[0],frac=p.plus[b][3] ? 0 : 1
  const stats=(name,v)=>'<tr><td>'+name+'</td><td>'+pct(v.total)+'</td><td>'+pc(v.dd)+'</td><td>'+(v.orders!=null?v.orders:'—')+'</td><td>'+(v.orders!=null?money(v.fees):'—')+'</td></tr>'
  const alt=Delay.years(p,a,y)
  const annual=Delay.years(p,a,x).map((z,i)=>{
   const w=alt[i]
   const valid=z.total!=null&&w.total!=null
   return '<tr><td>'+z.year+'</td><td>'+(z.total==null?'—':pct(z.total,2))+'</td><td>'+(w.total==null?'—':pct(w.total,2))+'</td><td>'+(valid?signed(100*(w.total-z.total),2)+' pp':'—')+'</td><td>'+pc(z.dd)+' / '+pc(w.dd)+'</td></tr>'
  }).join('')
  return heading+controls+study+(end<last?'<p class="warning">Las cuatro series coinciden hasta el '+date(p.days[end],true)+'.</p>':'')+'<section class="card race space"><div class="kicker">Experimental · '+base+'</div><div class="split"><h3>Efectivo frente a rotación</h3>'+tag(date(p.days[a],true)+' – '+date(p.days[b],true))+'</div>'+
    '<div class="picked"><div><small>Saldo con rotación</small><b>'+money(y.net)+'</b></div><div><small>Ventaja neta</small><b>'+signed((y.total-x.total)*100)+' pp</b></div><div><small>Mejora en caída máxima</small><b>'+signed((y.dd-x.dd)*100)+' pp</b></div><div><small>Compras de refugio</small><b>'+y.refTrades+'</b></div></div>'+
    graph([x.curve,y.curve,spy.curve],p.days.slice(a,b+1),['Reserva en efectivo','Con refugios','SPY'])+
    '<div class="table"><table><thead><tr><th>Reserva</th><th>Neto acumulado</th><th>Caída máxima</th><th>Órdenes</th><th>Gastos</th></tr></thead><tbody>'+stats('Efectivo',x)+stats('Con refugios',y)+stats('SPY',spy)+'</tbody></table></div><p class="note">Una mejora negativa significa una caída mayor desde máximos. Cartera valorada al cierre, neta de liquidación. Gastos de órdenes ya ejecutadas. SPY sin costes. Efectivo sin remunerar.</p>'+stability(p,c,a,b,[base],portion/100)+history(p,y)+'</section>'+
    '<section class="card space"><div class="kicker">Hipótesis al cierre del '+date(p.days[b],true)+'</div><h2>'+(!frac?'Sin efectivo para rotar':top.ok?top.key+' · '+top.name:'Mantener el efectivo')+'</h2><p>Si se iniciara un turno en esta fecha y hubiese saldo suficiente, '+(!frac?'el filtro permitiría invertir todo el capital en renta variable.':top.ok?'se destinaría el '+fmt(frac*portion,2)+' % del capital a '+top.key+' y quedaría un '+fmt(frac*(100-portion),2)+' % en efectivo antes de redondeos.':'ningún activo superaría los dos filtros.')+' La renta variable ocuparía el '+fmt((1-frac)*100,0)+' %.</p>'+
    '<div class="table"><table><thead><tr><th>Activo</th><th>63 sesiones</th><th>126 sesiones</th><th>Volatilidad anual</th><th>Puntuación</th></tr></thead><tbody>'+list.map(t=>'<tr><td>'+t.key+' · '+t.name+'</td><td>'+pct(t.x)+'</td><td>'+pct(t.y)+'</td><td>'+fmt(100*t.vol)+' %</td><td>'+(t.ok?fmt(t.score,2):'Descartado')+'</td></tr>').join('')+'</tbody></table></div>'+
    '<p class="note">La cartera se revisa cada 15 sesiones. Se exige rentabilidad positiva a 63 y 126 sesiones. Gana la media de ambas dividida por la volatilidad anualizada de las últimas 63 sesiones. Sin candidato, se conserva efectivo. Acciones a la apertura de D+1. Solo si el filtro deja el saldo en efectivo, el refugio puede entrar al cierre de D+1. Venta de ambos al cierre de la sesión 15. Se pagan ambas órdenes incluso si se repite el activo. Precios ajustados en USD, sin impuestos, cambio de moneda ni deslizamiento adicional. Oro, renta fija y materias primas también pueden perder valor.</p></section>'+
    '<section class="card space"><h3>Año a año · Carteras continuas</h3><div class="table"><table><thead><tr><th>Año</th><th>Efectivo</th><th>Refugios</th><th>Diferencia</th><th>Caída · efectivo / refugios</th></tr></thead><tbody>'+annual+'</tbody></table></div><p class="note">Ambas curvas mantienen el saldo y las posiciones en enero. Los años extremos pueden ser parciales. Prueba exploratoria. Cambiar parámetros después de ver los resultados aumenta el riesgo de sobreajuste.</p></section>'
 }
 return {timeline,windowMenu,windowHint,segment,scenarios,sensitivity,savings,rotate,periods,history,routes,panel,picks,rank,dynamic,simulate,benchmark,explainer,labPage,change}
})()
