// Lectura de las señales publicadas. Una reconstrucción nunca sustituye a la cesta registrada.
const Methods=(()=>{
 const family=typeof Family!=='undefined'?Family:null
 const basic=k=>k==='Adaptativo'||k==='Tendencia'
 const norm=k=>k==='Tendencia 12'?'Tendencia 10':k
 const plain=k=>norm(k).replace(' defensivo','')
 const names=['Selector','Consenso','Tendencia 10','Selector defensivo','Consenso defensivo','Adaptativo','Tendencia']
 const guideLink=(k,label='Cómo funciona')=>'<button type="button" class="link methodLink" data-method="'+esc(k)+'">'+label+' ↗</button>'
 const pctRank=r=>fmt(r.score,2)
 const trend=r=>(.65*r.r60+.35*r.month)*Math.sqrt(252)/r.volatility
 const info=(title,body)=>'<details><summary>'+title+'</summary>'+body+'</details>'
 const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((s,i)=>s===b[i])
 const codeOrder=(a,b)=>a.s<b.s?-1:a.s>b.s?1:0
 const rankText=i=>i?'n.º '+i:'fuera de la lista'
 const weight=(r,k)=>r.experts[k]*d.weights[k]
 const total=r=>Object.keys(d.weights).reduce((a,k)=>a+weight(r,k),0)
 function trace(x){
  const key=plain(x.key),p=d.plan,i=p.days.indexOf(x.day),rec=x.rec
  if(family?.is(key))return null
  if(x.pending)return null
  if(basic(key)){
   if(x.day!==d.date)return null
   const field=key==='Tendencia'?'trend':'score'
   const rows=d.rows.slice().sort((a,b)=>b[field]-a[field]||codeOrder(a,b))
   if(!same(x.names,rows.slice(0,x.names.length).map(r=>r.s)))return null
   return {type:key,rows,full:rows.length}
  }
  if(!rec?.row||i<9||rec.sourceDay!==p.days[i-9])return null
  const j=i-9,snap=p.confirmed[rec.sourceDay]
  const source=k=>snap?.[k]?.length?snap[k]:p.members?.[k]?.[j]
  const t=source('Tendencia'),a=source('Adaptativo')
  if(!t?.length||!a?.length)return null
  const type=key==='Selector'?(rec.row[5]?'Retroceso':'Consenso'):key
  const candidates=type==='Tendencia 10'?t:[...new Set([...t,...a])]
  const rows=candidates.map(s=>{
   const ti=t.indexOf(s)+1,ai=a.indexOf(s)+1
   const op=p.entryPrices?.[j+1]?.[s]?.[0],close=p.entryPrices?.[i]?.[s]?.[1]
   const ts=ti?1-(ti-1)/t.length:0,as=ai?1-(ai-1)/a.length:0
   return {s,ti,ai,ts,as,points:ts+as,group:pick(s)?.group,move:op>0&&close>0?close/op-1:null}
  })
  if(type==='Retroceso'&&rows.some(r=>r.move==null))return null
  if(type!=='Tendencia 10'){
   if(rows.some(r=>!r.group))return null
   rows.sort((a,b)=>(type==='Retroceso'?a.move-b.move:b.points-a.points)||codeOrder(a,b))
  }
  const first=rows[0],second=type==='Tendencia 10'?rows[1]:rows.find(r=>r.group!==first.group)||rows[1]
  const winners=[first.s,second?.s]
  const expected=x.cash?rec.row[type==='Retroceso'?1:0]:x.names
  if(!same(winners,expected)||x.key.endsWith('defensivo')&&x.cash===Boolean(rec.row[3]))return null
  return {type,rows,origin:rec.sourceDay,from:p.days[j+1],winners,full:rows.length}
 }
 function gate(x){
  if(!x.key.endsWith('defensivo')||x.pending)return ''
  const p=d.plan,i=p.days.indexOf(x.day),v=p.spy[i]
  const avg=i>=199?p.spy.slice(i-199,i+1).reduce((a,b)=>a+b,0)/200:null
  const figures=avg>0&&v>0&&(v>avg)===!x.cash?' ('+fmt(v,2)+' frente a '+fmt(avg,2)+', serie ajustada)':''
  return 'Al cierre del '+date(x.day)+', SPY '+(x.cash?'no superó':'superó')+' su media de 200 sesiones'+figures+'. '+(x.cash?'El capital queda en efectivo durante 15 sesiones.':'El filtro permitió usar todo el saldo disponible.')
 }
 function decision(x){
  if(!x.key.startsWith('Selector')||x.pending)return ''
  const edge=x.rec?.row?.[4],dip=x.rec?.row?.[5]
  if(!Number.isFinite(edge)||typeof dip!=='boolean')return ''
  return 'En las 126 comparaciones ya resueltas, la diferencia media de Retroceso frente a Consenso fue de '+signed(edge*100,2)+' puntos porcentuales tras limitar los extremos. '+(dip?'Al ser positiva, se aplicó Retroceso.':'Al no ser positiva, se aplicó Consenso.')+' Es una comparación histórica, no una previsión.'
 }
 function profile(x,t,s,limit){
  const list=x.cash?t.winners:x.names
  const n=limit||list.length
  const chosen=list.slice(0,n),target=t.rows.find(r=>r.s===s)
  if(!target||!list.includes(s))return null
  const inTop=chosen.includes(s),rival=t.rows.find(r=>inTop?!chosen.includes(r.s):r.s===chosen.at(-1))
  return {target,rival,inTop,chosen,rank:list.indexOf(s)+1,n}
 }
 function verdict(x,t,p){
  const {target:r,rival:b,rank,inTop,n}=p
  if(!inTop)return r.s+' está en el puesto '+rank+'. El Top '+n+' corta la lista en '+b.s+'. Queda fuera de la cesta.'
  if(!b)return 'Se incluye por su puesto en la lista. No hay un candidato adicional con datos comparables.'
  if(t.type==='Tendencia 10')return 'En el cierre del '+date(t.origin)+', '+r.s+' fue '+rankText(r.ti)+' en Tendencia. '+b.s+' fue '+rankText(b.ti)+'. Se conservan los dos primeros de entonces, aunque hoy el orden haya cambiado.'
  if(t.type==='Consenso'||t.type==='Retroceso'){
   const dip=t.type==='Retroceso',first=t.rows[0]
   const measure=z=>dip?pc(z.move,2):fmt(z.points,2)+(z.points===1?' punto':' puntos')
   const source=[r.ti?'n.º '+r.ti+' de Tendencia':'',r.ai?'n.º '+r.ai+' de Adaptativo':''].filter(Boolean).join(' y ')
   const origin=r.s+' entró en la comparación por ser '+source+' el '+date(t.origin)+'. '
   const text=origin+(dip?'Desde la apertura del '+date(t.from)+' hasta el cierre del '+date(x.day)+', '+r.s+' registró '+measure(r)+' y '+b.s+' '+measure(b)+'. ':r.s+' sumó '+measure(r)+' y '+b.s+' '+measure(b)+'. ')
   if(rank===2&&t.rows.indexOf(b)<t.rows.indexOf(r))return text+b.s+' comparte grupo con '+first.s+' ('+first.group+'). La segunda plaza pasa a '+r.s+' para diversificar.'
   if(dip?r.move===b.move:r.points===b.points)return text+'Empataron. Se eligió '+r.s+' porque su símbolo va antes por orden alfabético.'+(rank===2&&b.group===first.group?' Además, '+b.s+' comparte grupo con '+first.s+'.':'')
   return text+(dip?'Se prioriza al más rezagado de la lista original, buscando un posible rebote.':'Se premia la suma de puestos altos en ambas listas.')+(rank===2?' '+r.s+' pertenece a un grupo distinto de '+first.s+'.':'')
  }
  if(t.type==='Tendencia'){
   const a=trend(r),c=trend(b)
   if(!Number.isFinite(a+c)||a<=c)return 'El orden publicado sitúa a '+r.s+' por delante de '+b.s+'. Las cifras redondeadas no permiten atribuir la diferencia.'
   return r.s+' obtuvo '+fmt(a,2)+' frente a '+fmt(c,2)+' de '+b.s+' al ajustar las subidas de 20 y 60 sesiones por sus oscilaciones diarias. '+(r.volatility<b.volatility?'Su menor volatilidad le ayudó en la comparación.':'Su impulso ponderado compensó la volatilidad.')
  }
  const drivers=Object.keys(d.weights).map(k=>[k,weight(r,k)-weight(b,k)]).sort((a,b)=>b[1]-a[1])
  const [k,v]=drivers[0],[weak,loss]=drivers.at(-1)
  if(total(r)<=total(b))return 'El percentil publicado de '+r.s+' es '+pctRank(r)+' frente a '+pctRank(b)+' de '+b.s+'. El redondeo impide explicar el margen exacto.'
  return 'El factor que más favoreció a '+r.s+' frente a '+b.s+' fue '+k+' (+'+fmt(v,2)+' puntos en la suma ponderada). '+(loss<0?'Su mayor desventaja fue '+weak+' ('+fmt(loss,2)+'). ':'')+'El conjunto de los cinco factores le dio una ventaja aproximada de '+fmt(total(r)-total(b),2)+' puntos.'
 }
 const grid=(cols,rows)=>'<div class="table methodTable"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([on,...cells])=>'<tr'+(on?' class="prime"':'')+'>'+cells.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 function evidence(t,p){
  const {target:r,rival:b,chosen}=p
  if(!b)return ''
  if(t.type==='Adaptativo')return grid(['Factor','Peso',r.s,b.s,'Ventaja'],Object.keys(d.weights).map(k=>[false,k,fmt(100*d.weights[k],1)+' %',fmt(r.experts[k]),fmt(b.experts[k]),signed(weight(r,k)-weight(b,k),2)]))+
   '<p>La ventaja es la diferencia entre ambos percentiles multiplicada por el peso del factor. Con los datos redondeados, la suma da '+fmt(total(r),2)+' para '+r.s+' y '+fmt(total(b),2)+' para '+b.s+'. Al volver a ordenar el universo quedan en los percentiles '+pctRank(r)+' y '+pctRank(b)+'.</p>'
  if(t.type==='Tendencia')return grid(['Valor','60 ses.','20 ses.','Vol. diaria','Puntos'],t.rows.slice(0,Math.max(5,p.n+1)).map(z=>[chosen.includes(z.s),z.s,pc(z.r60,2),pc(z.month,2),fmt(100*z.volatility/Math.sqrt(252),2)+' %',fmt(trend(z),2)]))+'<p>Se divide el avance ponderado por la volatilidad diaria. Los puntos son aproximados por redondeo.</p>'
  const lag=t.type==='Tendencia 10',dip=t.type==='Retroceso'
  const columns=lag?['Valor','Puesto original','Grupo']:['Valor','Tendencia','Adaptativo',dip?'Variación':'Suma','Grupo']
  return '<p>Listas del '+date(t.origin,true)+'. '+(lag?'Se conserva su orden original.':dip?'Se ordenan por variación desde la apertura del '+date(t.from)+'.':'Cada posición aporta puntos. La última columna permite comprobar la regla de grupos.')+'</p>'+
   grid(columns,t.rows.map(z=>[chosen.includes(z.s),z.s,...(lag?['#'+z.ti]:[z.ti?'#'+z.ti+(dip?'':' · '+fmt(z.ts,2)):'—',z.ai?'#'+z.ai+(dip?'':' · '+fmt(z.as,2)):'—',dip?pc(z.move,2):fmt(z.points,2)]),z.group||'—']))+
   '<p>El color marca los dos elegidos por la regla. La raya indica que el valor no figuraba en esa lista.</p>'
 }
 function explain(x,s,limit=selectedNames(x).length){
  if(!x||!x.names.includes(s))return ''
  if(family?.is(x.key))return '<h4>¿Por qué '+esc(s)+'?</h4><p>'+esc(Family.describe(x))+'</p>'+guideLink(x.key)
  const t=trace(x),p=t&&profile(x,t,s,Math.min(x.names.length,limit||x.names.length))
  const detail=p?verdict(x,t,p):basic(x.key)&&x.day!==d.date?
   s+' ocupaba el puesto '+(x.names.indexOf(s)+1)+' el '+date(x.day,true)+'. '+(x.names.indexOf(s)<limit?'Estaba dentro':'Quedaba fuera')+' del Top '+limit+' de '+x.key+'. El registro conserva la lista, pero faltan las puntuaciones de los demás candidatos de ese día.':
   'La lista publicada conserva su orden. Faltan datos coincidentes para reconstruir el motivo de este puesto con seguridad.'
  const heading=p?.inTop&&p.rival?'¿Por qué '+s+' y no '+p.rival.s+'?':'¿Por qué '+s+'?'
  return '<section class="choiceWhy"><h4>'+esc(heading)+'</h4><p>'+esc(detail)+'</p>'+
   (p?info('Ver los cálculos de '+esc(x.key),evidence(t,p)+'<p>'+esc([decision(x),gate(x)].filter(Boolean).join(' '))+'</p>'):'')+guideLink(x.key,'Entender '+x.key)+'</section>'
 }
 const summaries={
  Selector:'¿Qué ha funcionado mejor últimamente, buscar coincidencias o buscar rezagados?',
  Consenso:'¿Qué valores quedaron mejor situados al combinar dos clasificaciones?',
  'Tendencia 10':'¿Quiénes encabezaban Tendencia hace nueve sesiones?',
  Adaptativo:'¿Quién reúne más señales favorables al dar más peso a las que mejor han funcionado?',
  Tendencia:'¿Quién ha avanzado más en relación con sus altibajos?'
 }
 const caveats={
  Selector:'Puede insistir en una regla justo cuando deja de funcionar. Los retrocesos pueden continuar y las 126 comparaciones se solapan. Una media positiva no implica 126 aciertos independientes.',
  Consenso:'Las dos listas comparten información de precios. Coincidir no equivale a recibir dos confirmaciones independientes. Una noticia posterior al cierre de origen puede haber cambiado la situación.',
  'Tendencia 10':'El retraso puede evitar una entrada impulsiva o hacer que llegues tarde. Un líder de la lista original puede haber perdido fuerza y seguir apareciendo aquí.',
  Adaptativo:'Los pesos reaccionan con retraso. Varios factores pueden premiar la misma tendencia y concentrar la cesta en un sector. Los patrones del pasado pueden desaparecer.',
  Tendencia:'Un avance estable puede terminar bruscamente. La volatilidad de las últimas 20 sesiones puede infravalorar el siguiente movimiento y varios líderes pueden pertenecer al mismo grupo.'
 }
 const factorGuide=[
  ['Tendencia','Mide el avance por unidad de oscilación. Combina el 65 % del retorno de 60 sesiones y el 35 % del de 20. Divide esa suma por la volatilidad diaria de las últimas 20 sesiones.'],
  ['Persistencia','Premia una trayectoria sostenida. Combina impulso a medio plazo (35 %), impulso largo (25 %), avance con pocos rodeos en 60 sesiones (20 %) y cercanía al máximo de 126 sesiones (20 %). El impulso medio omite las últimas 10 sesiones y el largo las últimas 21.'],
  ['Rotación','Busca grupos fuertes y aceleración. Pesa el grupo un 25 %, la fortaleza descontando el movimiento del mercado un 20 %, la aceleración semanal un 20 %, la presión de compra aproximada con precios y volumen un 15 %, la reducción de volatilidad un 10 % y la ventaja dentro del grupo un 10 %.'],
  ['Retroceso','Busca un descenso corto en una trayectoria fuerte. Pondera el impulso medio (30 %), el largo (20 %), el retroceso semanal (20 %), la caída diaria (15 %) y la cercanía a máximos (15 %). Este factor de Adaptativo es distinto de la regla de rezagados del Selector.'],
  ['Aprendizaje','Cada 63 sesiones se vuelven a entrenar modelos con hasta cinco años de datos y resultados conocidos. La posición prevista por retorno relativo pesa un 60 % y el puesto por probabilidad estimada de acabar en positivo un 40 %. La primera combina árboles de decisión y regresión lineal regularizada. El resultado final es un puesto, no una probabilidad de ganar.']
 ]
 function lessons(key){
  const k=plain(key),def=key.endsWith('defensivo')
  const steps=[]
  if(def)steps.push(['Comprueba el mercado','Compara el cierre ajustado de SPY con la media de los últimos 200 cierres, incluido ese día. Solo si la supera se utiliza el saldo disponible. Si queda igual o por debajo, todo el saldo se mantiene en efectivo durante el ciclo. El filtro se revisa en la siguiente decisión.'])
  if(family?.is(k)){
   steps.push(['Decide con el mercado',family.summary[k]])
   if(k!=='Pulso')steps.push(['Mide el liderazgo sectorial',family.groups])
   if(k==='Centinela')steps.push(['Cuenta los avisos',family.alerts])
   steps.push(['Si toca Fuerza',family.strength],['Si toca Selector','Elige entre consenso y retroceso con las 126 últimas comparaciones vencidas. La guía de Selector detalla este cálculo.'])
  }else if(k==='Tendencia'){
   steps.push(['Mide dos recorridos','Calcula cuánto ha subido o bajado cada valor en 60 y en 20 sesiones. El recorrido más largo pesa un 65 % y el reciente un 35 %.'],
    ['Ajusta por los altibajos','Divide el resultado por la desviación típica de los cambios diarios en las últimas 20 sesiones, con un mínimo del 0,3 % diario. Con avances positivos parecidos tiene ventaja el valor más estable.'],
    ['Ordena de mayor a menor','La lista completa incluye cuatro valores. Si eliges Top 2, te quedas con los dos primeros. Pueden coincidir en sector. Incluso si todos caen, la regla conserva a los mejor clasificados.'])
  }else if(k==='Adaptativo'){
   steps.push(['Da cinco notas a cada valor','Cada factor ordena los activos elegibles y les asigna un percentil. Un 90 sitúa al activo aproximadamente en el 10 % superior de ese factor. No significa que tenga un 90 % de posibilidades de subir.'],
    ['Decide cuánto vale cada nota','El modelo mira hasta 504 sesiones de resultados ya conocidos. Premia las cestas que superaron a SPY y cerraron en positivo. Penaliza las pérdidas y tiene en cuenta lo irregular que fue la ventaja. El 75 % del peso se reparte según ese análisis y el otro 25 % se distribuye por igual entre los cinco factores. Son pesos de las notas, sin reservar efectivo.'],
    ['Suma y vuelve a ordenar','Multiplica cada percentil por su peso, suma los cinco resultados y ordena los activos. Conserva hasta cinco. Un valor puede quedar primero sin liderar cada factor.'])
  }else if(k==='Tendencia 10'){
   steps.push(['Recupera una lista pasada','Busca los cuatro primeros de Tendencia al cierre de hace nueve sesiones de bolsa. Tendencia combina el avance a 60 y 20 sesiones y lo divide por la volatilidad diaria.'],
    ['Conserva las dos primeras posiciones','Usa el primero y el segundo de aquella lista. No vuelve a ordenarlos por lo ocurrido después ni exige grupos distintos.'],
    ['Cuenta las aperturas','Desde el cierre de origen pasan nueve sesiones hasta la decisión. La primera apertura después de decidir es la décima desde el origen. De ahí sale el 10 del nombre. Para la señal publicada sigue siendo D+1.'])
  }else{
   steps.push(['Reúne las dos listas de partida','Retrocede nueve sesiones de bolsa desde el cierre de decisión. Recupera los cuatro primeros de Tendencia y los cinco de Adaptativo de aquel día. Un valor repetido solo ocupa una fila. Los que no estaban en ninguna de esas dos listas quedan fuera.'],
    ['Calcula el Consenso','Tendencia reparte 1,00 / 0,75 / 0,50 / 0,25 puntos según el puesto. Adaptativo reparte 1,00 / 0,80 / 0,60 / 0,40 / 0,20. Si falta en una lista suma cero por esa vía. Se ordena por la suma. Estar en ambas ayuda, pero se puede entrar figurando solo en una.'])
   if(k==='Selector')steps.push(['Calcula también Retroceso','Usa los mismos candidatos y mide el cambio de precio ajustado desde la apertura posterior al cierre de origen hasta el cierre de decisión. Ordena de menor a mayor rendimiento. Puede elegir al que menos subió si todos subieron.'],
    ['Elige una de las dos parejas','Compara las 126 últimas parejas de resultados ya vencidos antes del cierre de decisión. A cada resultado de Retroceso le resta el de Consenso y limita la diferencia a un máximo de 12 puntos porcentuales en cada dirección. Si la media supera cero usa Retroceso. Si es cero o negativa usa Consenso. La comparación interna mide 15 sesiones desde la tercera apertura posterior a la señal (D+3). La cartera de Selector aplica los cambios en la primera apertura (D+1).'])
   steps.push(['Resuelve los empates y la segunda plaza','En cada clasificación, a igualdad exacta de puntuación o variación, gana el símbolo que va primero alfabéticamente. Entra el líder y se busca al siguiente de otro grupo. Si todos comparten grupo se acepta al segundo.'])
  }
  return steps.map(([h,p],i)=>'<section class="lesson"><span>'+(i+1)+'</span><div><h4>'+h+'</h4><p>'+p+'</p></div></section>').join('')
 }
 function example(x){
  const t=trace(x)
  let html='<div class="kicker">'+esc(x.status)+' · '+date(x.day,true)+'</div>'
  if(x.pending)return html+'<p>Falta la señal de este modelo. La guía seguirá disponible mientras se publica.</p>'
  if(family?.is(x.key))return html+'<h4>'+esc(x.names.join(' · '))+'</h4><p>'+esc(family.describe(x))+'</p>'
  if(x.key.endsWith('defensivo'))html+='<p>'+esc(gate(x))+'</p>'
  if(!t)return html+'<p>La información disponible no permite reconstruir la clasificación completa de esta fecha.</p>'
  if(decision(x))html+='<p>'+esc(decision(x))+'</p>'
  const list=x.cash?t.winners:selectedNames(x)
  html+='<h4>'+(x.cash?'Pareja que el filtro dejó fuera':'Valores de la lista')+' · '+esc(list.join(' · '))+'</h4>'
  if(t.origin)html+='<p>Las listas de partida son del '+date(t.origin,true)+'. La decisión corresponde al '+date(x.day,true)+'.</p>'
  const profiles=list.map(s=>profile(x,t,s,list.length)).filter(Boolean)
  html+=profiles.map(p=>'<p><b>'+esc(p.target.s)+'</b> · '+esc(verdict(x,t,p))+'</p>').join('')
  if(profiles.length)html+=info(t.type==='Adaptativo'?'Ver el cálculo de la última plaza':'Ver la clasificación y los cálculos',evidence(t,profiles.at(-1)))
  return html
 }
 function guide(key){
  const k=plain(key),x=radarSignal(key),def=key.endsWith('defensivo')
  const opts=(family?radarModels():names).map(name=>'<option '+(name===norm(key)?'selected':'')+'>'+name+'</option>').join('')
  const schedule=basic(key)?'Puedes ajustar el número de valores y la apertura. Toda la cesta entra en una única sesión.':'Cada 15 sesiones se elige una pareja. Si hay entrada, se invierte todo de una vez. En la primera compra cada valor recibe la mitad del saldo, con la comisión de compra incluida.'
  return '<article class="methodBook"><div class="modalhead"><div class="kicker">Guía de los modelos</div><h2>'+esc(key)+'</h2></div>'+
   '<label>Cambiar de método <select id="methodPicker">'+opts+'</select></label><p class="guideLead">'+(def?'Primero comprueba si el mercado permite entrar. ':'')+(family?.is(k)?'Alterna entre dos parejas según las condiciones del mercado. Mantiene una única cesta hasta la siguiente decisión.':summaries[k])+'</p>'+
   '<div class="methodSteps">'+lessons(key)+'</div>'+
   (k==='Adaptativo'?'<h3>Los cinco factores</h3><p>Pesos en la edición del '+date(d.date,true)+'. Toca cada factor para ver cómo se calcula.</p>'+factorGuide.map(([name,body])=>info(name+' · '+fmt(100*d.weights[name],1)+' %','<p>'+body+'</p>')).join(''):'')+
   '<section class="methodExample"><h3>Ejemplo de esta edición</h3>'+example(x)+'</section>'+
   '<h3>Cómo pasa de lista a cartera</h3><p>'+schedule+' El cierre de selección es D+0. D+1 es la siguiente apertura. El plan vuelve a comparar la cartera con la nueva lista 15 sesiones después. Si un valor sigue en ella, mantienes las mismas unidades aunque cambie de puesto. Solo vendes los que salen y repartes el efectivo neto entre las incorporaciones. Si no hay cambios, no pagas comisión.</p><p>La simulación supone que puedes reinvertir lo vendido en esa misma apertura. Mantener durante la noche añade riesgo y los pesos pueden concentrarse. Si falta una lista, la cartera se conserva hasta la siguiente revisión.'+(def?' Una señal confirmada de efectivo sí implica vender las posiciones y esperar.':'')+'</p>'+
   (key==='Tendencia 12'?'<p>Tendencia 12 es el nombre anterior de esta lista. Su simulación actual utiliza Tendencia 10 con una entrada en D+1.</p>':'')+
   '<h3>Qué puede salir mal</h3><p>'+(family?.is(k)?'Las dos reglas pueden sufrir pérdidas simultáneas. El cambio puede llegar tarde. Estos modelos se eligieron después de comparar alternativas históricas y comparten señales con Selector.':caveats[k])+(def?' El filtro puede reaccionar tarde a las caídas o mantener dinero en efectivo durante un rebote.':'')+'</p>'+
   (family?.is(k)?'<p class="note">Fuerza exige 127 cierres consecutivos dentro del universo fijo. La muestra actual tiene sesgo de supervivencia.</p>':info('¿De dónde salen los candidatos?','<p>La web parte de una lista de acciones y ETF. Para las clasificaciones de partida exige un precio superior a 2 $, una mediana diaria de negociación superior a 5 millones de dólares en las 20 sesiones anteriores, 126 cierres consecutivos y datos de volumen y sensibilidad al mercado. El universo actual puede favorecer a empresas que han sobrevivido. Los resultados históricos son simulaciones.</p>'))+
   '<p class="note">Consultar esta guía conserva tu suscripción. Las fechas concretas de tu próxima entrada están en Mi plan.</p><div class="actions"><button type="button" class="link" data-tab="Modelo" data-study="'+esc(key)+'">Ver resultados de '+esc(key)+' ↗</button><button type="button" class="link" data-action="close">Cerrar guía</button></div></article>'
 }
 return {guideLink,guide,explain,trace,gate}
})()
