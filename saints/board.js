// Portada. La selección publicada y las cotizaciones pueden tener fechas diferentes.
let focusedSymbol='',view='',spanView='Desde 2024',compare='Tendencia'
const viewField={Selector:null,Consenso:null,'Tendencia 10':null,'Selector defensivo':null,'Consenso defensivo':null,Adaptativo:'score',Tendencia:'trend',Giros:'turn',ETF:'score'}
const radarModels=()=>Object.keys(viewField).filter(k=>!['Giros','ETF'].includes(k)).map(k=>k==='Tendencia 10'&&Plan.subscribed()&&Plan.strategy()==='Tendencia 12'?'Tendencia 12':k)
const homeModel=()=>Plan.subscribed()?Plan.strategy():'Selector'
function radarSignal(key){
 const p=d.plan,advanced=!['Adaptativo','Tendencia'].includes(key)
 const day=advanced&&d.stage==='Intradiaria'&&p?.days?.at(-1)<d.date?p.days.at(-1):d.date
 const snap=p?.confirmed?.[day],raw=snap?.[key]??(key==='Tendencia 10'?snap?.['Tendencia 12']:null)
 const locked=Array.isArray(raw)
 const names=locked?raw:advanced?[]:p?.candidates?.[key]||(key==='Adaptativo'?d.picks:d.rows.slice().sort((x,y)=>y.trend-x.trend).slice(0,4).map(x=>x.s))
 const cash=locked&&!names.length&&key.endsWith('defensivo')
 const pending=!names.length&&!cash
 const status=cash?'Liquidez':pending?'Pendiente':locked?'Cierre confirmado':'Provisional'
 return {key,day,names,cash,pending,locked,advanced,status,rec:snap?.research}
}
function radarExplanation(x){
 if(x.pending)return 'Falta la lista confirmada de este modelo. Se mostrará cuando se publique el cierre.'
 if(x.cash)return 'SPY no superó su media de 200 sesiones. Este modelo mantiene en efectivo la nueva parte. Las posiciones anteriores conservan sus salidas.'
 if(!x.locked)return 'La lista puede cambiar hasta que se confirme el cierre.'
 const origin=x.rec?.sourceDay?' del '+date(x.rec.sourceDay):''
 if(x.key.startsWith('Selector'))return x.rec?.row?.[5]?'Retroceso · Los dos candidatos más rezagados de las listas'+origin+'.':'Consenso · El Selector utiliza la clasificación conjunta de las listas'+origin+'.'
 if(x.key.startsWith('Consenso'))return 'Combinación de las posiciones en los rankings de Adaptativo y Tendencia'+origin+'.'
 if(x.advanced)return 'Los dos primeros de la lista de Tendencia'+origin+'.'
 return x.key==='Tendencia'?'Avance a 20 y 60 sesiones ajustado por volatilidad.':'Clasificación conjunta de los cinco factores de Adaptativo.'
}
function radarTabs(){
 const buttons=radarModels().map(k=>{
  const x=radarSignal(k),mine=Plan.subscribed()&&Plan.strategy()===k
  const label=x.pending||x.cash?x.status:x.names.length<=2?x.names.join(' · '):x.names.length+' valores'
  return '<button type="button" data-view="'+k+'" aria-pressed="'+(k===view)+'" class="'+(k===view?'active':'')+'"><b>'+k+'</b><small>'+(mine?'Mi plan · ':'')+esc(label)+'</small></button>'
 }).join('')
 return '<div class="shead"><h2>En el radar</h2><div class="radarExplore"><span class="label">Explorar</span>'+toggle('view',['Giros','ETF'],view)+'</div></div><div class="radarModels" role="group" aria-label="Modelos">'+buttons+'</div>'
}
const factorNames={Tendencia:'impulso a 20 y 60 sesiones',Persistencia:'constancia del avance',Rotación:'liderazgo sectorial y aceleración',Retroceso:'corrección dentro de una tendencia',Aprendizaje:'patrones históricos del modelo estadístico'}
function strength(r,high=true){
 return Object.entries(r.experts).sort((a,b)=>(high?-1:1)*(a[1]-b[1]))[0]
}
function focusPanel(r){
 let [key,pts]=strength(r),[weak,low]=strength(r,false)
 const stamp=radarModels().includes(view)?radarSignal(view):null
 const alert=stamp?stamp.status+' · '+date(stamp.day):'Vigilancia'
 let a=[r.line,ref().line].map(y=>y.slice(-21)).map(v=>v.map(q=>q*100/v[0]))
 return '<div class="split"><div class="tag">En detalle · 20 sesiones</div>'+tag(alert,stamp?.locked?'':'warn')+'</div><div class="split namebar"><h3>'+esc(r.name)+'</h3><span class="num">'+fmt(r.price,2)+' $</span></div>'+graph(a,d.dates.slice(-21),[r.s,d.ref])+
 '<div class="split line"><small>Diferencia frente a SPY</small><span class="num '+(r.excess>=0?'up':'down')+'">'+signed(100*r.excess,2)+' pp</span></div><p class="note"><b class="gold">Mayor respaldo</b> · '+factorNames[key]+' ('+fmt(pts,0)+'/100). <br><b class="dim">Menor respaldo</b> · '+factorNames[weak]+' ('+fmt(low,0)+'/100).</p><button class="link" data-s="'+r.s+'">Abrir tesis, niveles y riesgos ↗</button>'
}
function board(){
 if(!view)view=homeModel()
 const model=radarModels().includes(view)?radarSignal(view):null
 const f=viewField[view],mine=model&&Plan.subscribed()&&view===Plan.strategy()
 const rows=model?model.names.map(pick).filter(Boolean):view==='ETF'?sectors('score').slice(0,5):d.rows.filter(r=>r.week>0&&r.week>r.month).sort((a,b)=>b.turn-a.turn).slice(0,5)
 if(!rows.some(x=>x.s===focusedSymbol))focusedSymbol=rows[0]?.s||''
 const note=model?view+' · '+model.status+' · '+date(model.day,true):view==='Giros'?'Aceleración semanal tras tres semanas negativas':'ETF sectoriales · Ranking de Adaptativo'
 const hint=model?'<p class="note radarHint">'+radarExplanation(model)+' '+(model.day!==d.date?'Lista del último cierre. Precios del '+date(d.date)+'. ':'')+Plan.context(view,model.day,model.cash,model.pending)+'</p>':'<p class="note radarHint">Exploración del mercado · Esta vista no modifica las señales de tu plan.</p>'
 const header='<div class="section">'+radarTabs()+hint
 const missing=model?.names.filter(s=>!pick(s))||[]
 const unavailable=missing.length?'<p class="note">Sin cotización en esta edición · '+esc(missing.join(' · '))+'</p>':''
 const title='<div class="split"><span class="label">'+note+'</span>'+go('Radar','Todo el radar')+'</div>'
 if(!rows.length)return header+'<div class="card radarEmpty">'+title+'<h3>'+(model?.cash?'Mantener en efectivo':model?.pending?'Esperando confirmación':model?'Faltan cotizaciones':'Sin resultados')+'</h3>'+unavailable+go('Plan','Ver mi calendario')+'</div></div>'
 const body=rows.map(r=>{
  const pos=model?model.names.indexOf(r.s)+1:0
  const rank=model?'<span class="opscore">#'+pos+'</span>':'<span class="opscore">'+fmt(r[f]*(f==='score'?1:100),1)+'</span>'
  return '<div class="oprow '+(r.s===focusedSymbol?'focused':'')+'">'+star(r.s)+'<button class="opmain" data-focus="'+r.s+'" aria-pressed="'+(r.s===focusedSymbol)+'"><span class="opasset"><b>'+r.s+'</b><small>'+(mine&&pos<=Plan.limit()?'Mi Top · ':'')+esc(r.group)+'</small></span><span class="opasset opfactor">'+strength(r)[0]+'<small>'+Object.values(r.experts).filter(v=>v>=75).length+' de 5 en cuartil alto</small></span><span class="opspark">'+spark(r.line,79,31)+'</span><span class="num opday">'+pct(r.week,1)+'</span>'+rank+'</button><button aria-label="Abrir '+r.s+'" class="gold" data-s="'+r.s+'">↗</button></div>'
 }).join('')
 return header+'<div class="desk card"><div class="oplist">'+title+'<div class="opmain ophead label"><span>Activo</span><span class="opfactor">Factor destacado</span><span class="opspark">1 mes</span><span>5 días</span><span>'+(model?'Puesto':'Puntos')+'</span></div>'+body+unavailable+
 '<p class="note">Toca un activo para compararlo con SPY. '+(model?'El puesto sigue el orden de '+view+'. La fecha de tu próxima entrada está en Mi plan.':'')+'</p>'+go('Plan','Ver mi plan')+'</div><div id="focusbox">'+focusPanel(pick(focusedSymbol))+'</div></div></div>'
}
function digest(){
 const v=index('^VIX'),tn=index('^TNX'),r=ref(),q=index('QQQ'),hy=index('HYG'),usd=index('EURUSD=X')
 let n=d.rows.filter(x=>x.day>0).length
 const cell=(title,number,txt)=>'<div class="quick"><span class="label">'+title+'</span><b>'+number+'</b><small>'+txt+'</small></div>'
 return '<div class="summary">'+cell('Amplitud · '+regimes(),fmt(100*d.rows[0].breadth,0)+' %','Sobre la media de 50 sesiones · '+n+' al alza')+
 (q?cell('Nasdaq 100',pct(q.day,2),signed((q.day-r.day)*100,2)+' pp frente al S&P 500'):'')+
 (v?cell('Volatilidad · VIX',fmt(v.level,2),pc(v.day)+' en la sesión'):'')+
 (tn?cell('Tesoro EE. UU. · 10 años',fmt(tn.level,2)+' %',signed(100*(tn.level-tn.level/(1+tn.day)),1)+' pb en el día'):'')+
 (usd?cell('EUR / USD',fmt(usd.level,4),pc(usd.day,2)+' en la sesión'):'')+'</div>'
}
function overview(){
 const r=d.reports.recent,stats=r.stats[d.route],spy=r.stats.SPY
 const groups=[...new Set(d.picks.map(s=>pick(s).group))]
 let max=-2,pair=''
 d.risk.corr.forEach((v,i)=>v.forEach((x,j)=>{if(j<i&&x>max){max=x;pair=d.picks[j]+' y '+d.picks[i]}}))
 return '<div class="section duo"><div class="card"><div class="split"><h3>Riesgo conjunto</h3>'+tag(groups.length+' grupos','warn')+'</div><p class="note">La pareja más correlacionada es '+pair+' ('+fmt(max,2)+'). '+(max>.75?'Sus movimientos se parecen mucho.':'La correlación puede variar en una caída.')+' La volatilidad anualizada de la cesta equiponderada en las últimas 60 sesiones es del '+fmt(d.risk.vol*100,1)+' %.</p>'+go('Seguimiento','Registro de señales')+'</div><div class="card"><div class="split"><h3>Prueba histórica</h3>'+tag('Desde 2024','warn')+'</div><p class="note">Rentabilidad simulada de '+pct(stats.total)+' frente al '+pct(spy.total)+' de SPY. Entrada en la primera apertura tras cada señal. '+(r.ladder?'Con entradas escalonadas obtuvo '+pct(r.ladder.Adaptativo.total)+'. ':'')+(r.ci[0]<=0?'La ventaja estadística no está demostrada.':'Resultado exploratorio sujeto a sesgos.')+'</p>'+go('Modelo','Comparar estrategias')+'</div></div>'
}
function samples(r){
 let a=r.cases
 if(!a)return ''
 return '<div class="rule"></div><h4>Qué pasó en situaciones parecidas</h4><p class="note">'+a.win+' de '+a.n+' casos acabaron en positivo. '+a.better+' superaron a SPY. Rendimientos netos a 15 sesiones.</p><div class="stats">'+stat('Percentil 10',pct(a.quantiles[0]))+stat('Mediana',pct(a.quantiles[1]))+stat('Percentil 90',pct(a.quantiles[2]))+'</div><details><summary>Cómo se eligen los casos</summary><p>Desde 2018 se busca un activo por cada bloque de 15 sesiones ya terminado. Se comparan diez rasgos de precio, volatilidad, amplitud, beta y ranking. Se conservan hasta los 60 perfiles más cercanos en total. Pueden ser empresas o ETF distintos. Es una descripción histórica elegida por similitud, sin probabilidades calibradas ni garantías de repetición.</p></details>'
}
function thesis(r){
 let [k,high]=strength(r),[weak,low]=strength(r,false)
 return '<h3>Lectura de los modelos</h3><p class="note">Destaca por '+factorNames[k]+' ('+fmt(high,1)+'/100). El menor respaldo procede de '+factorNames[weak]+' ('+fmt(low,1)+'/100). '+reason(r)+'</p>'+
 '<div class="stats">'+stat('Percentil adaptativo',fmt(r.score))+stat('Vol. anual',fmt(r.volatility*100)+' %')+stat('Beta 60 días',fmt(r.beta,2))+'</div>'+
 '<h4>Qué vigilar</h4><p class="note">El mínimo de diez sesiones está a '+pc(r.support,2)+' (≈ '+fmt(r.price*(1+r.support),2)+' USD). '+(r.volatility>.5?'La volatilidad anualizada supera el 50 %. ':'')+'Los niveles son referencias y no activan órdenes.</p>'+
 samples(r)+'<h4 class="space">Factores de Adaptativo</h4><p class="note">Peso en el modelo y percentil del activo en cada estrategia.</p>'+Object.entries(r.experts).map(([k,x])=>'<div class="line split"><span>'+k+' <small> · '+fmt(100*d.weights[k])+' %</small></span><span class="score">'+fmt(x)+'<span class="track"><span style="width:'+x+'%"></span></span></span></div>').join('')+
 '<p class="note">El aprendizaje automático sitúa al activo en el percentil '+fmt(100*r.mlRank,0)+' por retorno relativo y '+fmt(100*r.mlHit,0)+' por posibilidad de terminar en positivo. Son posiciones en el ranking, no probabilidades.'+(r.delta!=null?' Cambio de '+signed(r.delta)+' puntos desde la edición anterior.':'')+'</p><div class="actions">'+go('Modelo','Ver validación')+'<a class="link" href="https://finance.yahoo.com/quote/'+encodeURIComponent(r.s)+'/">Cotización y noticias ↗</a></div>'
}

function model(){
 const keys={'Desde 2024':'recent','2018–2023':'control','Desde 2018':'full'}
 const r=d.reports[keys[spanView]],s=r.stats, a=r.periods, dates=[r.start,...a.map(x=>x.end)]
 const pro=s[d.route],spy=s.SPY,pp=100*(pro.total-spy.total)
 const legend=[d.route,'SPY',compare]
 const trades=a.flatMap(row=>row.returns),win=trades.filter(x=>x>0),loss=trades.filter(x=>x<=0)
 const avg=x=>x.reduce((i,y)=>i+y,0)/(x.length||1)
 const weights=Object.entries(d.weights).sort((a,b)=>b[1]-a[1])
 const exp=[
 ['¿Cómo se eligen los cinco valores?', 'Cada estrategia ordena los activos elegibles. El modelo adaptativo pondera los cinco percentiles y vuelve a ordenar. Los cinco primeros pesan un 20 % cada uno. No se veta un sector repetido. Una concentración alta puede amplificar pérdidas. Las fichas muestran los puntos fuertes y débiles de cada activo.'],
 ['¿Qué aporta cada estrategia?', 'Tendencia clasifica por el 65 % de la rentabilidad de 60 sesiones más el 35 % de la de 20, dividido por la desviación diaria de las últimas 20. La referencia simula cuatro posiciones. En Mi plan puedes cambiar el número de valores de ambos modelos. Persistencia busca trayectorias estables a 6 y 12 meses. Rotación busca aceleración, fortaleza del grupo y presión compradora. Retroceso busca debilidad de uno a cinco días dentro de una tendencia larga. Aprendizaje combina el rango esperado con la posibilidad de cerrar en positivo. Estas cuatro estrategias toman cinco activos cada una.'],
 ['¿Qué aprende y cuándo?', 'Cada 63 sesiones se estiman una regresión Ridge y dos modelos de árboles de gradiente con 26 variables, incluyendo régimen de mercado. Se emplean hasta cinco años de historia con una muestra cada cinco sesiones. Se excluyen operaciones cuyo resultado no se conocía antes del entrenamiento. Un 60 % del componente de aprendizaje responde al rango de rentabilidad previsto y un 40 % al orden del clasificador de ganancias. Las salidas son percentiles, no probabilidades calibradas.'],
 ['¿Cómo se actualizan los pesos?', 'Cada estrategia gana peso si mejora el exceso frente a SPY, los aciertos y el control de pérdidas en las últimas 504 sesiones con operaciones vencidas. La medida se ajusta por la dispersión del exceso. Un cuarto de la ponderación se reparte por igual para limitar el dominio de un único modelo. Las observaciones de los pesos se solapan.'],
 ['¿Qué significan los periodos?', 'El diseño usó como referencia resultados previos de 2024 en adelante. Las reglas se fijaron antes de evaluar el tramo 2018–2023, con entrenamiento móvil sobre datos anteriores a cada predicción. Los tres intervalos arrancan en sus propias fechas y se rebalancean cada 15 sesiones. El intervalo largo no equivale a encadenar los dos cortos. Solo Seguimiento recoge señales publicadas en su momento.'],
 ['¿Qué mide la prueba de referencia?', 'Con la señal del cierre se entra en la apertura siguiente y se sale en el cierre de la sesión 15. Cesta equiponderada con 0,20 % de coste completo, sin apalancamiento. SPY se mantiene de cierre a cierre sin costes. Universo reparte el mismo capital entre todos los activos elegibles y aplica el mismo coste que la selección. Todas las series se expresan en USD y se ajustan por dividendos y desdoblamientos. Las caídas máximas se calculan a cierre diario. Las variaciones de la portada pueden incluir la sesión parcial.'],
 ['¿Dónde puede fallar?', 'El universo se eligió hoy y excluye empresas desaparecidas. Este sesgo de supervivencia puede inflar los resultados, especialmente frente a SPY. La liquidez mínima de cinco millones de dólares al día se recalcula por fecha con la mediana de 20 sesiones. Se exigen precio superior a dos dólares y 126 observaciones consecutivas. No se estiman impuestos, cambio EUR/USD, huecos de ejecución ni impacto real de mercado. Las distintas demoras sobre la misma señal comparten sesiones y no son experimentos independientes.'],
 ['¿Por qué ha cambiado la referencia anterior?', 'La versión original encadenaba tramos desde la apertura posterior hasta el cierre 15, omitiendo los huecos nocturnos entre tramos. Desde el 2 de enero de 2024 hasta el 7 de diciembre de 2026 dio +45,5 % en SPY. Mantener SPY de cierre a cierre, todavía sin dividendos, dio +52,6 %. La nueva referencia incluye también los dividendos. El universo elegible y los resultados pueden cambiar con las actualizaciones del proveedor.']
 ]
 return title('El modelo, a prueba',date(r.start,true)+' — '+date(r.end,true)+' · '+a.length+' periodos de 15 sesiones · Referencia en USD con cestas completas, independiente de Mi plan')+
 '<div class="compare">'+toggle('span',Object.keys(keys),spanView)+'<select id="compare" aria-label="Comparar estrategia">'+['Universo',...Object.keys(d.weights)].map(k=>'<option '+(k===compare?'selected':'')+' value="'+k+'">Comparar con '+k+'</option>').join('')+'</select></div>'+
 Plan.delayLink()+regimePanel()+
 '<section class="card space">'+head('Crecimiento de 100 dólares',tag('Referencia · D+1','warn'))+
 '<p>La cesta adaptativa '+(pp>=0?'superó a SPY':'quedó por debajo de SPY')+' por '+fmt(Math.abs(pp),1)+' puntos acumulados. '+(r.ci[0]<=0?'No se ha demostrado una ventaja estadística positiva.':'El exceso medio de la muestra es positivo. El sesgo de selección limita la conclusión.')+'</p>'+
 '<div class="stats">'+stat(d.route,pct(pro.total))+stat('SPY continuo',pct(spy.total))+stat('Aciertos',fmt(pro.hit*100)+' %')+'</div>'+
 '<div class="chartbox">'+graph(legend.map(k=>r.curve.map(v=>v[r.names.indexOf(k)]*100)),dates,legend)+'</div>'+
 '<div class="table"><table class="ranktable"><thead><tr><th>Estrategia</th><th>Acumulado</th><th>Caída máx.</th><th>Aciertos</th><th>Tramos +</th><th>Mejor que SPY</th></tr></thead><tbody>'+r.names.map(k=>{
  const t=s[k]
  return '<tr class="'+(k===d.route?'prime':'')+'"><td>'+k+'</td><td>'+pct(t.total)+'</td><td>'+pct(t.dailyDD)+'</td><td>'+(k==='SPY'||k==='Universo'?'—':fmt(100*t.hit)+' %')+'</td><td>'+fmt(100*t.positive)+' %</td><td>'+(k==='SPY'?'—':fmt(100*t.beat)+' %')+'</td></tr>'}).join('')+'</tbody></table></div>'+
 '<p class="note">'+win.length+' de '+trades.length+' posiciones adaptativas con beneficio. Ganancia media de los aciertos '+pct(avg(win))+', pérdida media del resto '+pct(avg(loss))+'. La frecuencia de batir a SPY se calcula por tramos completos.</p><p class="note">Una cesta equiponderada de todo el universo elegible obtuvo '+pct(s.Universo.total)+'. La diferencia de la selección fue de '+signed((pro.total-s.Universo.total)*100,1)+' puntos frente a esa cesta.</p></section>'+
 staggered(r)+'<div class="duo space"><section class="card"><h3>Pesos de la edición actual</h3><p class="note">Los pesos varían con los resultados ya conocidos en cada fecha.</p>'+weights.map(([k,w])=>'<div class="split line"><span>'+k+'</span><span class="score">'+fmt(100*w)+' %<span class="track"><span style="width:'+100*w+'%"></span></span></span></div>').join('')+'</section>'+
 '<section class="card"><h3>La operación que cambió el resultado</h3><p class="note">En la primera versión, tendencia sin filtros ganó un 78,9 % frente al 45,5 % de la referencia. Solo batió a SPY en 23 de 49 tramos.</p><div class="audit"><div class="tag">Señal · 31 oct 2024</div><p class="note">Rocket Lab subió un 105,4 % neto y pesaba el 25 %. Si hubiera quedado plana, la rentabilidad acumulada habría bajado al 43,6 %.</p></div><p class="note">Este ejemplo pertenece al cálculo original sin dividendos. <a class="gold" href="https://github.com/Perez849/vpscanner/blob/main/saints/original.json">Ver las 196 operaciones ↗</a></p></section></div>'+
 '<div class="card space">'+head('Cómo funciona')+exp.map(([k,v])=>'<details><summary>'+k+'</summary><p>'+v+'</p></details>').join('')+'</div>'+
 '<div class="card">'+head('Tramos del adaptativo · D+1')+'<div class="table"><table><thead><tr><th>Señal</th><th>Valores y rentabilidad neta</th><th>Cesta</th><th>SPY</th><th>Exceso</th></tr></thead><tbody>'+[...a].reverse().map(v=>'<tr><td>'+v.date+'</td><td><details><summary>'+v.syms.join(' · ')+'</summary>'+v.syms.map((s,i)=>'<p>'+s+' '+pct(v.returns[i],2)+'</p>').join('')+'</details></td><td>'+pct(v.results[0])+'</td><td>'+pct(v.results[1])+'</td><td>'+pct(v.results[0]-v.results[1])+'</td></tr>').join('')+'</tbody></table></div></div>'
}

function staggered(r){
 if(!r.ladder)return ''
 const a=r.ladder.Adaptativo,b=r.ladder.Tendencia,s=r.stats.SPY
 return '<section class="card space">'+head('Entradas escalonadas',tag('Prueba adicional','warn'))+
 '<p>Se divide el capital inicial en 15 partes. Cada día se invierte una parte en los cinco candidatos y se mantiene 15 sesiones. Todas las partes terminan valoradas al mismo cierre, aunque haya operaciones abiertas.</p>'+
 '<div class="stats">'+stat('Adaptativo',pct(a.total))+stat('SPY continuo',pct(s.total))+stat('Caída máxima',pct(a.dailyDD))+'</div>'+
 '<div class="chartbox">'+graph([a.curve.map(v=>v*100),r.curve.map(v=>100*v[1]),b.curve.map(v=>100*v)], [r.start,...r.periods.map(p=>p.end)],['Adaptativo escalonado','SPY','Tendencia escalonada'])+'</div>'+
 '<div class="table"><table class="ranktable"><thead><tr><th>Estrategia</th><th>Acumulado</th><th>Caída máx.</th><th>Aciertos</th><th>Tramos +</th><th>Mejor que SPY</th></tr></thead><tbody>'+[['Adaptativo',a],['Tendencia',b],['SPY',s]].map(([k,x])=>'<tr><td>'+k+'</td><td>'+pct(x.total)+'</td><td>'+pct(x.dailyDD)+'</td><td>'+(k==='SPY'?'—':fmt(100*x.hit)+' %')+'</td><td>'+fmt(100*x.positive)+' %</td><td>'+(k==='SPY'?'—':fmt(x.beat*100)+' %')+'</td></tr>').join('')+'</tbody></table></div>'+
 '<p class="note">'+a.wins+' de '+a.trades+' posiciones vencidas en positivo. El '+fmt(100*a.positive)+' % de los tramos de la cartera acabó en beneficio. Las posiciones se solapan y pueden repetir activo. Los 20 puntos básicos se reservan al entrar. El intervalo exploratorio del exceso medio por tramo es de '+signed(a.ci[0]*100,2)+' a '+signed(a.ci[1]*100,2)+' puntos. Esta variante se diseñó tras observar la sensibilidad al calendario. Es una simulación adicional y no sustituye al registro diario.</p></section>'
}
