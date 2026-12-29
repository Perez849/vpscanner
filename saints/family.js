// Los datos de investigación solo alimentan simulaciones. Las carteras usan confirmed.
const Family=(()=>{
 const active=['Selector','Pulso','Baluarte','Centinela']
 const is=k=>active.indexOf(k)>0
 // El orden de active corresponde a las columnas de family.rows y no depende del menú.
 const original=['Selector','Consenso','Tendencia 10','Selector defensivo','Consenso defensivo','Adaptativo','Tendencia']
 const experiments=active.slice(1)
 const catalog=[...original,...experiments]
 const menu=()=>catalog
 const colors=['#f1c47b','#73d6b7','#8ab8fc','#dfa4ff','#f09787','#eee995','#71d9f5','#ffaf63','#b0e08b','#f996cf']
 const ink=k=>colors[catalog.indexOf(k)]||'#becdc8'
 const warning='<p class="note"><b>Simulación retrospectiva.</b> Elegimos Pulso, Baluarte y Centinela tras comparar variantes en este histórico. Sus cifras tienen sesgo de selección y no demuestran una ventaja. El universo actual introduce sesgo de supervivencia.</p>'
 const summary={
  Pulso:'Volatilidad · Usa Fuerza cuando la volatilidad anualizada de SPY de las últimas 21 sesiones está por debajo del 20 %. En otro caso usa Selector.',
  Baluarte:'Defensivos · Usa Fuerza si más de la mitad de las acciones supera su media de 50 sesiones y los sectores defensivos no baten a los cíclicos a 63 sesiones. En otro caso usa Selector.',
  Centinela:'Persistencia · Usa Fuerza si más de la mitad de las acciones supera su media de 50 sesiones y no hay veto. Con tres o más avisos activa el veto, con uno o ninguno lo levanta y con dos mantiene el estado de hace 15 sesiones. Con veto o poca amplitud usa Selector.'
 }
 const strength='Fuerza ordena 101 acciones por el promedio de sus puestos de impulso a 63 y 126 sesiones, omitiendo las cinco más recientes. Entre las diez primeras elige una pareja de grupos distintos si es posible. Penaliza las caídas simultáneas durante 63 sesiones.'
 const alerts='Los cinco avisos son una media de 200 sesiones de SPY descendente en 21 sesiones, al menos un 2 % de mínimos de 63 sesiones en promedio durante diez días, liderazgo defensivo, un aumento del diferencial de crédito de alto rendimiento de al menos 25 puntos básicos en 21 sesiones con dos de retraso y SPY un 10 % o más bajo su máximo de 200 sesiones en al menos diez de las últimas 21.'
 const groups='Compara la media de los retornos medianos de consumo básico, servicios públicos y salud con la de consumo cíclico, finanzas e industria.'
 function describe(x){
  const flag=d.plan.confirmed[x.day]?.family?.row?.[active.indexOf(x.key)]
  return (flag===1?'Se aplicó Fuerza. ':flag===0?'Se aplicó Selector. ':'')+summary[x.key]
 }
 function history(p,h){
  if(p.family||!h||h.days?.length!==h.rows?.length||!h.days.every((day,i)=>day===p.days[i]))return
  for(const [i,table] of Object.entries(h.prices)){
   for(const [symbol,price] of Object.entries(table))p.entryPrices[i][symbol]??=price
  }
  p.family=h.rows
 }
 let seed
 async function prepare(p){
  if(p.family)return
  try{
   seed??=fetch('saints/family-history.json?v=1',{signal:AbortSignal.timeout(10000)}).then(r=>r.json())
   history(p,await seed)
  }catch{seed=null}
 }
 function end(p){
  if(!p.family?.length)return p.days.length-1
  const gap=p.family.findIndex((r,i)=>i>=220&&i<p.family.length-1&&(!r||r.slice(1,4).includes(null)))
  return gap<0?p.family.length-1:gap
 }
 function note(p){
  if(!p.family)return '<p class="warning">Falta el histórico de las tres nuevas parejas. Las listas confirmadas siguen disponibles.</p>'
  if(p.family.length===p.days.length&&end(p)<p.days.length-1)return '<p class="note">Comparación común hasta el '+date(p.days[end(p)],true)+'. Falta información para una decisión posterior. Las listas confirmadas se consultan en el historial.</p>'
  return end(p)<p.days.length-1?'<p class="note">Comparación hasta el '+date(p.days[end(p)],true)+'. El estudio termina aquí. Las nuevas listas se mostrarán al confirmarse en un cierre posterior al lanzamiento.</p>':''
 }
 function audit(c,a,b,left=a){
  if(!active.includes(c.route))return ''
  if(b-a<18)return '<p class="note">Para comparar los 15 calendarios elige al menos 19 sesiones.</p>'
  return '<section class="card space"><div class="kicker">Análisis de robustez</div><p class="note">Usa el zoom para ver un tramo sin cambiar la cartera. Cambiar la primera decisión sí recalcula el calendario. Estos controles afectan solo a este análisis.</p><saints-audit first="'+left+'" start="'+a+'" end="'+b+'" model="'+c.route+'" cash="'+c.cash+'" rate="'+c.rate+'" minimum="'+(c.minEUR||0)+'" flat="'+(c.flat||0)+'"></saints-audit></section>'
 }
 return {active,original,experiments,ink,warning,is,menu,summary,strength,alerts,groups,describe,history,prepare,end,note,audit}
})()
