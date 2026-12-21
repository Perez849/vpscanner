// Las señales se publican desde Python. Aquí solo se dimensiona una simulación local en USD.
const Strategies=(()=>{
 const routes=['Selector','Consenso','Tendencia 10','Selector defensivo','Consenso defensivo']
 const assets={GLD:'Oro',IEF:'Tesoro 7–10 años',TLT:'Tesoro 20+ años',DBC:'Materias primas'}
 const memory=new WeakMap()
 const labels=['Selector','Consenso','Tendencia 10','Selector def.','Consenso def.']
 const color=['#f1c47b','#73d6b7','#8ab8fc','#dfa4ff','#f09787','#becdc8']
 const money=x=>fmt(x,2)+' $'
 function picks(p,i,key){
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
 // Solo cierres disponibles en la decisión. Cada condición aporta un cuarto de la parte.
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
 // Las posiciones llegan valoradas en la apertura. Una coincidencia conserva
 // sus unidades y la base de coste original. El efectivo procede solo de las bajas.
 function rotate(held,target,c,q,cash=0){
  const keep=held.filter(t=>target.includes(t.sym)),sold=[],bought=[]
  let fees=0
  for(const t of held)if(!target.includes(t.sym)){
   const fee=Costs.charge(c,t.value,q)
   cash+=t.value-fee;fees+=fee
   sold.push({...t,sale:t.value,feeOut:fee})
  }
  const add=target.filter(s=>!keep.some(t=>t.sym===s))
  const amount=add.length?Costs.ticket(c,cash/add.length,q):0
  const blocked=!!add.length&&!(Costs.proceeds(c,amount,q)>0)
  if(!blocked&&add.length){
   const feeIn=Costs.charge(c,amount,q)
   for(const sym of add)bought.push({sym,amount,value:amount,feeIn,buyFX:q})
   fees+=feeIn*add.length;cash=0
  }
  return {held:keep.concat(bought),keep,bought,sold,fees,cash,blocked,orders:sold.length+bought.length}
 }
 function continuous(p,c,from,to){
  let cash=c.cash,held=[],peak=cash,net=cash,orders=0,fees=0,dd=0,closed=0,wins=0,blocked=0,avoided=0,shortfall=false
  const curve=[100],book=[]
  for(let i=from+1;i<=to;i++){
   const prices=p.entryPrices[i],q=Costs.fx(p,i)
   if((i-from-1)%15===0){
    const target=picks(p,i-1,'Selector')
    if(target?.length!==2||!prices)return null
    const before=held.map(t=>({...t,value:t.value*prices[t.sym]?.[0]/t.open}))
    if(before.some(t=>!(t.value>0)))return null
    const move=rotate(before,target,c,q,cash)
    cash=move.cash;fees+=move.fees;orders+=move.orders;blocked+=+move.blocked
    avoided+=2*move.keep.length
    held=move.held.map(t=>({...t,open:prices[t.sym]?.[0]}))
    if(held.some(t=>!(t.open>0)))return null
    book.push({signal:i-1,start:i,end:i+14,items:held,cap:net,move})
   }
   net=cash
   for(const t of held){
    const value=t.value*prices?.[t.sym]?.[1]/t.open
    if(!(value>0))return null
    net+=Costs.proceeds(c,value,q)
   }
   if(!Number.isFinite(net))return null
   // El valor de liquidación puede ser negativo por los mínimos. La venta
   // es hipotética y no cambia la posición antes de la revisión.
   if(net<0)shortfall=true
   const leg=book.at(-1)
   if(i===leg.end){
    leg.value=net;closed++;if(net>leg.cap)wins++
   }
   curve.push(100*net/c.cash);peak=Math.max(peak,net);dd=Math.min(dd,net/peak-1)
  }
  return {curve,book,total:net/c.cash-1,net,dd,fees,orders,avoided,shortfall,closed,wins,blocked,cashTurns:0,refTrades:0,roll:true}
 }
 function flowHistory(p,x){
  const list=a=>a.map(t=>esc(t.sym)).join(' · ')||'—'
  return '<details class="evidencenote"><summary>'+x.book.length+' decisiones · '+x.orders+' órdenes · '+x.avoided+' órdenes evitadas por coincidencias</summary><p class="note">El valor de la cartera descuenta una venta hipotética. El recuento y los gastos solo incluyen órdenes simuladas en apertura. La revisión de la sesión 15 no supone vender.</p><div class="table scrollbook"><table><thead><tr><th>Decisión</th><th>Apertura</th><th>Mantener</th><th>Vender</th><th>Comprar</th><th>Gastos</th><th>Saldo al revisar</th></tr></thead><tbody>'+
   x.book.slice().reverse().map(({move:m,signal,start,value})=>'<tr><td>'+date(p.days[signal],true)+'</td><td>'+date(p.days[start])+'</td><td>'+list(m.keep)+'</td><td>'+list(m.sold)+'</td><td>'+(m.blocked?'Saldo insuficiente':list(m.bought))+'</td><td>'+money(m.fees)+'</td><td>'+(value==null?'En curso':money(value))+'</td></tr>').join('')+'</tbody></table></div></details>'
 }
 function simulate(p,c,from,to,key,share=0,mode='full'){
  if(!p.plus||from<199||to<=from+3)return null
  if(key==='Selector'&&mode==='full'&&!share&&c.parts!==3)return continuous(p,c,from,to)
  const n=c.parts===3?3:1,step=15/n,parts=Array(n).fill(c.cash/n),curve=[100],book=[]
  let net=c.cash,peak=net,dd=0,orders=0,fees=0,cashTurns=0,closed=0,wins=0,refTrades=0,blocked=0
  for(let i=from+1;i<=to;i++){
   const j=i-1
   if(j>=from&&(j-from)%step===0){
    const q=Costs.fx(p,i),slot=(j-from)/step%n,cap=parts[slot],tickers=picks(p,j,key)
    if(!tickers||typeof cap!=='number')return null
    const basket={cap,signal:j,start:i,end:i+14,items:[],slot,left:cap}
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
    parts[slot]=basket;book.push(basket)
   }
   net=0
   for(let h=0;h<n;h++){
    const leg=parts[h]
    if(typeof leg==='number'){net+=leg;continue}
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
  if(x.roll)return flowHistory(p,x)
  return '<details class="evidencenote"><summary>Ver las '+x.book.length+' decisiones simuladas</summary><div class="table scrollbook"><table><thead><tr><th>Decisión</th><th>Exposición</th><th>Valores e importes</th><th>Entrada</th><th>Salida</th><th>Resultado</th></tr></thead><tbody>'+
   x.book.slice().reverse().map(b=>'<tr><td>'+date(p.days[b.signal],true)+'</td><td>'+fmt(100*b.weight,0)+' % RV</td><td>'+(b.items.map(t=>esc(t.sym)+' · '+money(t.amount)+(t.safe?' al cierre':'')).join('<br>')||(b.blocked?'Saldo insuficiente':'Liquidez'))+'</td><td>'+date(p.days[b.start])+'</td><td>'+(b.end<p.days.length&&b.value!=null?date(p.days[b.end]):'En curso')+'</td><td>'+(b.value==null?'—':money(b.value-b.cap))+'</td></tr>').join('')+'</tbody></table></div></details>'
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
  return (key==='Selector'?'Revisa al cierre 15 y opera en la apertura siguiente. Mantiene los valores repetidos sin comisión y sin reajustar sus pesos. ':'')+(key==='Tendencia 10'?'Conserva los dos líderes de Tendencia de hace nueve sesiones.':key.startsWith('Consenso')?'Suma los puntos de los dos rankings y elige los dos mejor situados, de grupos diferentes si es posible.':'Usa consenso o los dos candidatos que más se han rezagado. Decide según el resultado de las últimas 126 cestas ya vencidas de cada regla.')+
    (key.endsWith('defensivo')?' Si SPY no supera su media de 200 sesiones, el saldo queda en efectivo durante el ciclo.':'') 
 }
 function stability(p,c,a,b,keys,share=0){
  if(b-a<20)return ''
  const n=c.parts===3?5:15,m=(n-1)/2,annual=b-a>=252+n-1,reference=Array.from({length:n},(_,h)=>benchmark(p,a+h,b))
  const returns=(x,h)=>annual?(1+x.total)**(252/(b-a-h))-1:x.total
  const assets=keys.map(k=>[k,k,0])
  if(share)assets.push(['Con refugios',keys[0],share])
  assets.push(['SPY','SPY',0])
  const entries=assets.map(([name,k,weight])=>{
   const outcomes=reference.map((s,h)=>k==='SPY'?s:simulate(p,c,a+h,b,k,weight))
   if(outcomes.some(x=>!x||annual&&x.total < -1))return ''
   const results=outcomes.map(returns).sort((x,y)=>x-y)
   const drawdowns=outcomes.map(x=>x.dd).sort((x,y)=>x-y)
   const wins=outcomes.filter((x,h)=>x.total>reference[h].total).length
   return '<tr><td>'+name+'</td><td>'+pct(results[0])+'</td><td>'+pct(results[m])+'</td><td>'+pct(results[n-1])+'</td><td>'+pc(drawdowns[m])+'</td><td>'+(k==='SPY'?'—':wins+' / '+n)+'</td></tr>'
  }).join('')
  return '<details class="evidencenote"><summary>¿Y si empiezo otro día? · ' +n+' calendarios</summary><p class="note">Primera decisión entre el '+date(p.days[a],true)+' y el '+date(p.days[a+n-1],true)+'. Para cada modelo mostramos la rentabilidad '+(annual?'anualizada a 252 sesiones':'acumulada')+' neta del peor inicio, la mediana y el mejor. Caída máxima mediana. Se compara cada inicio con SPY desde esa misma sesión. Los periodos comparten casi todo el histórico.</p><div class="table"><table><thead><tr><th>Modelo</th><th>Peor</th><th>Mediana</th><th>Mejor</th><th>Caída</th><th>Supera a SPY</th></tr></thead><tbody>'+entries+'</tbody></table></div></details>'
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
  if(rows.some(y=>!y))return menu+'<p class="warning">Faltan precios o saldo suficiente para completar la comparación. Revisa el periodo, el capital y los gastos.</p>'
  const chart=plot([...rows,spy].map(y=>y.curve),p.days.slice(a,b+1),[...labels,'SPY'],color,labels[index])
  const cells=[...rows,spy].map((v,i)=>'<tr class="'+(index===i?'chosen':'')+'"><td>'+(i<5?'<button class="link" data-strategy="'+routes[i]+'" aria-pressed="'+(index===i)+'" style="color:'+color[i]+'">'+(index===i?'✓ ':'')+labels[i]+'</button>':'SPY')+'</td><td>'+pct(v.total)+'</td><td>'+pc(v.dd)+'</td><td>'+(i<5?money(v.fees):'—')+'</td></tr>').join('')
  const years=pr.filter(q=>q.label.startsWith('Año')).map(t=>{
   const y=simulate(p,c,t.from,t.to,c.route),z=benchmark(p,t.from,t.to)
   return y?'<tr><td>'+t.label.slice(4)+'</td><td>'+pct(y.total)+'</td><td>'+pct(z.total)+'</td><td>'+pc(y.dd)+'</td><td>'+money(y.fees)+'</td></tr>':''
  }).join('')
  return '<section class="card race"><div class="split charttitle"><h3>Una sola entrada · D+1</h3><div class="actions">'+menu+'</div></div><div class="racegrid"><div>'+chart+'</div><div class="topgrid"><table><thead><tr><th>Modelo</th><th>Neto</th><th>Caída</th><th>Gastos</th></tr></thead><tbody>'+cells+'</tbody></table><p class="note">Toca un modelo para ver su calendario. Selector conserva coincidencias en la apertura siguiente a cada revisión. Los demás cierran la cesta en la sesión 15. Rentabilidad acumulada desde el '+date(p.days[a],true)+' hasta el '+date(p.days[b],true)+'.</p></div></div>'+
   '<div class="picked"><div><small>Saldo simulado</small><b>'+money(x.net)+'</b></div><div><small>'+(b-a>=252?'Anualizada':'En el periodo')+'</small><b>'+(b-a>=252&&x.net<0?'—':pc(b-a>=252?(1+x.total)**(252/(b-a))-1:x.total))+'</b></div><div><small>Frente a SPY</small><b>'+signed((x.total-spy.total)*100)+' pp</b></div><div><small>Cestas positivas</small><b>'+x.wins+' / '+x.closed+'</b></div><div><small>En efectivo</small><b>'+x.cashTurns+' turnos</b></div></div>'+
   (x.shortfall?'<p class="warning">En alguna sesión, vender las posiciones habría costado más que el saldo de la cartera. El gráfico muestra el valor neto de esa liquidación hipotética. Revisa el capital y la comisión mínima.</p>':'')+
   '<p class="note">Se incluyen las posiciones abiertas a valor neto de venta. Los gastos reflejan órdenes ya efectuadas. SPY se mantiene sin comisiones. '+(x.blocked?x.blocked+' turnos sin saldo suficiente. ':'')+'Los importes admiten fracciones. Las posiciones repetidas pueden concentrar el riesgo. Rentabilidad anualizada con 252 sesiones. El mínimo en euros se convierte a dólares. Sin impuestos, coste de divisa ni deslizamiento adicional. El universo actual tiene sesgo de supervivencia.</p>'+repeats(x)+stability(p,c,a,b,routes)+history(p,x)+'</section>'+
   '<details class="card simulation"><summary>Rentabilidad por años y validación histórica</summary><div class="table"><table><thead><tr><th>Año</th><th>'+c.route+'</th><th>SPY</th><th>Caída</th><th>Gastos</th></tr></thead><tbody>'+years+'</tbody></table></div><p class="note">Cada año reinicia el capital y el calendario. Último año parcial. La gráfica superior mantiene una única cuenta continua.</p>'+evidence(c.route)+'</details>'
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
  const variants=[['100 %',key,'controlFull'],['75 % de control',key,'control'],['Dinámica',key,'dynamic'],['Filtro 200',base,'full']]
  const values=variants.map(([,k,mode])=>simulate(p,c,a,b,k,0,mode))
  if(values.some(x=>!x||x.blocked))return '<p class="warning">Faltan precios o saldo suficiente para evaluar la exposición.</p>'
  const state=dynamic(p,b),vary=values[2],annual=b-a>=252
  const lines=values.map((v,i)=>'<tr><td>'+variants[i][0]+'</td><td>'+pct(v.total)+'</td><td>'+(annual?pc((1+v.total)**(252/(b-a))-1):'—')+'</td><td>'+pc(v.dd)+'</td><td>'+money(v.fees)+'</td></tr>').join('')
  const vote=['SPY por encima de su media de 50 sesiones','SPY por encima de su media de 200 sesiones','Subida en 63 sesiones','Volatilidad anualizada de las últimas 21 sesiones inferior al 25 %'].map((t,i)=>'<li>'+(state.tests[i]?'✓ ':'✗ ')+t+'</li>').join('')
  return '<section class="card race space"><div class="kicker">Experimental · '+key+' · Solo simulación</div><h2>¿Cuánto invertir en cada entrada?</h2><p>El 100 % sigue siendo la regla del plan. Este ensayo de exposición liquida cada cesta al cierre 15, también en Selector, para que todas las reglas tengan el mismo calendario. Aquí aislamos el efecto de variar la exposición con los mismos valores, calendario, gastos y efectivo sin remunerar. Sin refugios.</p>'+
   '<div class="picked"><div><small>Dinámica al '+date(p.days[b],true)+'</small><b>'+fmt(state.weight*100,0)+' %</b></div><div><small>Media por turno</small><b>'+fmt(100*vary.book.reduce((n,x)=>n+x.weight,0)/vary.book.length,1)+' %</b></div><div><small>Diferencia neta vs. 100 %</small><b>'+signed(100*(vary.total-values[0].total))+' pp</b></div><div><small>Caída máxima evitada</small><b>'+signed(100*(vary.dd-values[0].dd))+' pp</b></div></div>'+
   graph(values.map(v=>v.curve),p.days.slice(a,b+1),variants.map(x=>x[0]))+
   '<div class="table"><table><thead><tr><th>Exposición</th><th>Neto acumulado</th><th>Anualizada</th><th>Caída máxima</th><th>Gastos</th></tr></thead><tbody>'+lines+'</tbody></table></div>'+
   '<p class="note">Del '+date(p.days[a],true)+' al '+date(p.days[b],true)+'. El porcentaje se fija al cierre y se aplica en D+1 durante 15 sesiones. El filtro de 200 usa todo o nada. La prueba dinámica suma 25 puntos por cada condición cumplida.</p><ul class="note">'+vote+'</ul>'+
   '<p class="note">La primera cifra indica qué pasaría si hubiera una decisión ese día. La prueba no cambia tu suscripción ni tiene en cuenta el porcentaje de refugios. Las reglas se han elegido después de observar datos históricos y pueden fallar.</p>'+history(p,vary)+'</section>'
 }
 function labPage(){
  if(!base)base=homeModel().startsWith('Consenso')?routes[4]:routes[3]
  const p=d.plan,c={...Plan.budget(),parts:1},last=p.days.length-1
  const heading=title('Exposición y refugios','Dos pruebas independientes. Compara cuánto invertir en cada turno y qué hacer con el efectivo de un turno defensivo. Ninguna cambia tu suscripción.')
  let end=last
  const hasReserve=!!p.reserve
  if(hasReserve)while(end>=199&&!rank(p,end))end--
  if(end<199)end=last
  const menu=periods(p,Math.max(0,end)),s=menu.find(x=>x.label===period)||menu[0]
  if(!s||!p.plus)return heading+'<section class="card">Faltan series completas de los cuatro activos. Se mantiene la comparación en pausa.</section>'
  const a=s.from,b=s.to,spy=benchmark(p,a,b)
  const controls='<section class="card labtools"><div class="actions"><label class="srperiod">Familia de modelos<select id="labBase">'+routes.slice(3).map(k=>'<option value="'+k+'" '+(base===k?'selected':'')+'>'+k.replace(' defensivo','')+'</option>').join('')+'</select></label>'+periodPicker(menu,s,'labPeriod')+'<label class="srperiod">Solo refugios · % del efectivo<select id="labShare">'+[25,50,75,100].map(n=>'<option value="'+n+'" '+(n===portion?'selected':'')+'>'+n+' %</option>').join('')+'</select></label></div><p class="note">'+money(c.cash)+' · '+Costs.label(c)+'. Se aplican el capital y los gastos de '+go('Plan','Mi plan')+'.</p></section>'
  const study=riskLab(p,c,a,b)
  if(!rank(p,b))return heading+controls+study+'<p class="warning">Refugios en pausa por falta de datos.</p>'
  const x=simulate(p,c,a,b,base),y=simulate(p,c,a,b,base,portion/100)
  if(!x||!y||!rank(p,b))return heading+controls+study+'<p class="warning">Serie incompleta en el intervalo seleccionado.</p>'
  if(y.blocked||x.blocked)return heading+controls+study+'<p class="warning">El saldo de algún turno no cubre los gastos. Revisa el capital y la tarifa del simulador.</p>'
  const list=rank(p,b),top=list[0],frac=p.plus[b][3] ? 0 : 1
  const stats=(name,v)=>'<tr><td>'+name+'</td><td>'+pct(v.total)+'</td><td>'+pc(v.dd)+'</td><td>'+(v.orders!=null?v.orders:'—')+'</td><td>'+(v.orders!=null?money(v.fees):'—')+'</td></tr>'
  const annual=menu.filter(q=>q.label.startsWith('Año')).map(q=>{
   const z=simulate(p,c,q.from,q.to,base),w=simulate(p,c,q.from,q.to,base,portion/100)
   return z&&w?'<tr><td>'+q.label.slice(4)+'</td><td>'+pct(z.total)+'</td><td>'+pct(w.total)+'</td><td>'+signed(100*(w.total-z.total))+' pp</td><td>'+pc(z.dd)+' / '+pc(w.dd)+'</td></tr>':''
  }).join('')
  return heading+controls+study+(end<last?'<p class="warning">Las cuatro series coinciden hasta el '+date(p.days[end],true)+'.</p>':'')+'<section class="card race space"><div class="kicker">Experimental · '+base+'</div><div class="split"><h3>Efectivo frente a rotación</h3>'+tag(date(p.days[a],true)+' – '+date(p.days[b],true))+'</div>'+
    '<div class="picked"><div><small>Saldo con rotación</small><b>'+money(y.net)+'</b></div><div><small>Ventaja neta</small><b>'+signed((y.total-x.total)*100)+' pp</b></div><div><small>Caída máxima evitada</small><b>'+signed((y.dd-x.dd)*100)+' pp</b></div><div><small>Compras de refugio</small><b>'+y.refTrades+'</b></div></div>'+
    graph([x.curve,y.curve,spy.curve],p.days.slice(a,b+1),['Reserva en efectivo','Con refugios','SPY'])+
    '<div class="table"><table><thead><tr><th>Reserva</th><th>Neto acumulado</th><th>Caída máxima</th><th>Órdenes</th><th>Gastos</th></tr></thead><tbody>'+stats('Efectivo',x)+stats('Con refugios',y)+stats('SPY',spy)+'</tbody></table></div><p class="note">Una diferencia negativa en caída evitada indica más pérdidas desde máximos. Cartera valorada al cierre, neta de liquidación. Gastos de órdenes ya ejecutadas. SPY sin costes. Efectivo sin remunerar.</p>'+stability(p,c,a,b,[base],portion/100)+history(p,y)+'</section>'+
    '<section class="card space"><div class="kicker">Hipótesis al cierre del '+date(p.days[b],true)+'</div><h2>'+(!frac?'Sin efectivo para rotar':top.ok?top.key+' · '+top.name:'Mantener el efectivo')+'</h2><p>Si se iniciara un turno en esta fecha y hubiese saldo suficiente, '+(!frac?'el filtro permitiría invertir todo el capital en renta variable.':top.ok?'se destinaría el '+fmt(frac*portion,2)+' % del capital a '+top.key+' y quedaría un '+fmt(frac*(100-portion),2)+' % en efectivo antes de redondeos.':'ningún activo superaría los dos filtros.')+' La renta variable ocuparía el '+fmt((1-frac)*100,0)+' %.</p>'+
    '<div class="table"><table><thead><tr><th>Activo</th><th>63 sesiones</th><th>126 sesiones</th><th>Volatilidad anual</th><th>Puntuación</th></tr></thead><tbody>'+list.map(t=>'<tr><td>'+t.key+' · '+t.name+'</td><td>'+pct(t.x)+'</td><td>'+pct(t.y)+'</td><td>'+fmt(100*t.vol)+' %</td><td>'+(t.ok?fmt(t.score,2):'Descartado')+'</td></tr>').join('')+'</tbody></table></div>'+
    '<p class="note">La cartera se revisa cada 15 sesiones. Se exige rentabilidad positiva a 63 y 126 sesiones. Gana la media de ambas dividida por la volatilidad anualizada de las últimas 63 sesiones. Sin candidato, se conserva efectivo. Acciones a la apertura de D+1. Solo si el filtro deja el saldo en efectivo, el refugio puede entrar al cierre de D+1. Venta de ambos al cierre de la sesión 15. Se pagan ambas órdenes incluso si se repite el activo. Precios ajustados en USD, sin impuestos, cambio de moneda ni deslizamiento adicional. Oro, renta fija y materias primas también pueden perder valor.</p></section>'+
    '<section class="card space"><h3>Año a año · reiniciando la cartera</h3><div class="table"><table><thead><tr><th>Año</th><th>Efectivo</th><th>Refugios</th><th>Diferencia</th><th>Caída de ambos</th></tr></thead><tbody>'+annual+'</tbody></table></div><p class="note">Último año parcial. Prueba exploratoria. Cambiar parámetros después de ver los resultados aumenta el riesgo de sobreajuste.</p></section>'
 }
 return {rotate,periods,history,routes,panel,picks,rank,dynamic,simulate,benchmark,explainer,labPage,change}
})()
