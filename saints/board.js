// Portada. La selección publicada y las cotizaciones pueden tener fechas diferentes.
let focusedSymbol='',view='',spanView='',compare='Tendencia'
const viewField={Selector:null,Consenso:null,'Tendencia 10':null,'Selector defensivo':null,'Consenso defensivo':null,Adaptativo:'score',Tendencia:'trend',Giros:'turn',ETF:'week'}
const radarModels=()=>typeof Family!=='undefined'?Family.menu(Plan.subscribed()?Plan.strategy():''):Object.keys(viewField).filter(k=>!['Giros','ETF'].includes(k)).map(k=>k==='Tendencia 10'&&Plan.subscribed()&&Plan.strategy()==='Tendencia 12'?'Tendencia 12':k)
const homeModel=()=>Plan.subscribed()?Plan.strategy():typeof Strategies==='undefined'?'Adaptativo':'Selector'
function radarSignal(key,fromDay=''){
 const p=d.plan,advanced=!['Adaptativo','Tendencia'].includes(key)
 const day=fromDay||(advanced&&d.stage==='Intradiaria'&&p?.days?.at(-1)<d.date?p.days.at(-1):d.date)
 const snap=p?.confirmed?.[day],raw=snap?.[key]
 const locked=Array.isArray(raw)&&(!advanced||Number.isFinite(Date.parse(snap?.research?.stamp)))
 const names=locked?raw:advanced||fromDay?[]:p?.candidates?.[key]||(key==='Adaptativo'?d.picks||[]:[])
 const cash=locked&&!names.length&&key.endsWith('defensivo')
 const pending=!names.length&&!cash
 const status=cash?'Liquidez':pending?'Pendiente':locked?(snap.recovered?'Cierre recuperado':'Cierre confirmado'):'Provisional'
 return {key,day,names,cash,pending,locked,advanced,status,rec:snap?.research}
}
function radarExplanation(x){
 if(x.pending)return 'Falta la lista confirmada de este modelo. Se mostrará cuando se publique el cierre.'
 if(typeof Family!=='undefined'&&Family.is(x.key))return Family.describe(x)
 if(x.cash)return 'SPY no superó su media de 200 sesiones. Si es tu fecha de decisión, el capital permanece en efectivo durante 15 sesiones.'
 if(!x.locked)return 'La lista puede cambiar hasta que se confirme el cierre.'
 const origin=x.rec?.sourceDay?' del '+date(x.rec.sourceDay):''
 if(x.key.startsWith('Selector')&&x.rec?.row?.[5]==null)return 'Pareja confirmada. Falta el detalle de la regla aplicada.'
 if(x.key.startsWith('Selector'))return x.rec?.row?.[5]?'Retroceso · Los dos candidatos más rezagados de las listas'+origin+'.':'Consenso · El Selector utiliza la clasificación conjunta de las listas'+origin+'.'
 if(x.key.startsWith('Consenso'))return 'Combinación de las posiciones en los rankings de Adaptativo y Tendencia'+origin+'.'
 if(x.advanced)return 'Los dos primeros de la lista de Tendencia'+origin+'.'
 return x.key==='Tendencia'?'Avance a 20 y 60 sesiones ajustado por volatilidad.':'Clasificación conjunta de los cinco factores de Adaptativo.'
}
// Las posiciones vienen del calendario local, nunca de la clasificación del día.
function radarPortfolio(x){
 if(!Plan.subscribed()||Plan.strategy()!==x.key||!d.plan)return ''
 const cfg=Plan.savedTerms()
 if(!cfg.anchor)return ''
 const cal=Plan.calendar(d.plan,cfg)
 if(!cal)return '<p class="note">Calendario pendiente. El radar solo muestra la lista del modelo.</p>'
 const u=cal.upcoming
 const lots=[...(cal.held||[])]
 for(const row of cal.active||[]){
  if(row.roll&&!row.closeOnExit)continue
  if(row.held?.length)lots.push(...row.held.map(t=>({...t,part:row.part,old:true})))
  else for(const sym of row.syms||[])lots.push({sym,entry:row.entry,part:row.part,old:!!row.legacy})
 }
 const groups=new Map()
 for(const t of lots){
  const key=(t.old?'Anterior · ':'')+'Desde '+date(t.entry)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(t.sym)
 }
 const held=[...groups].map(([label,syms])=>'<div class="radarLot"><b>'+esc(syms.join(' · '))+'</b><small>'+esc(label)+'</small></div>').join('')
 const unresolved=cal.items.filter(r=>r.roll&&r.unknown&&r.actions&&r.entry<=cal.today)
 const pending=unresolved.map(r=>'<p>Revisión del '+date(r.entry)+' pendiente de precios. Lista prevista · '+esc(r.syms?.join(' · ')||'Liquidez')+'.</p>').join('')
 const turn='Lista del '+date(u.signal)+' · Apertura del '+date(u.entry)+' (D+'+u.lag+')'
 const message=cal.stale||cal.waiting?'Faltan datos. Consulta el historial antes de interpretar el radar.':
  u.signal!==x.day?'Esta lista diaria no cambia tu cartera.':
  cal.ready?'Esta lista corresponde a tu próxima revisión. Consulta los cambios simulados en Hoy.':'Tu turno está pendiente de confirmación.'
 return '<aside class="radarPortfolio" aria-label="Cartera simulada y calendario"><div><div class="label">'+
    (cal.waiting?'Última cartera simulada registrada':'Cartera simulada · Entrada única')+'</div>'+
    (held||'<p>Sin posiciones registradas.</p>')+pending+'</div><div><div class="label">Próxima revisión</div><p>'+turn+'</p><p>'+message+'</p></div></aside>'
}
function radarTabs(){
 const buttons=radarModels().map(k=>{
  const x=radarSignal(k)
  const names=selectedNames(x),label=x.pending||x.cash?x.status:names.length<=2?names.join(' · '):names.length+' valores'
  return '<button type="button" data-view="'+k+'" aria-pressed="'+(k===view)+'" class="'+(k===view?'active':'')+'"><b>'+k+'</b><small>'+(x.locked&&!x.cash?'Lista · ':'')+esc(label)+'</small></button>'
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
 return '<div class="split"><div class="tag">En detalle · 20 sesiones</div>'+tag(alert,stamp?.locked?'':'warn')+'</div><div class="split namebar"><h3>'+esc(r.name)+'</h3><span class="num">'+fmt(r.price,2)+' $</span></div>'+(stamp&&typeof Methods!=='undefined'?Methods.explain(stamp,r.s):'')+graph(a,d.dates.slice(-21),[r.s,d.ref])+
 '<div class="split line"><small>Diferencia frente a SPY</small><span class="num '+(r.excess>=0?'up':'down')+'">'+signed(100*r.excess,2)+' pp</span></div>'+(stamp?'':'<p class="note"><b class="gold">Factor más alto</b> · '+factorNames[key]+' ('+fmt(pts,0)+'/100). <br><b class="dim">Factor más bajo</b> · '+factorNames[weak]+' ('+fmt(low,0)+'/100).</p>')+'<button class="link" data-s="'+r.s+'">Abrir ficha y niveles ↗</button>'
}
function boardContents(){
 if(!view)view=homeModel()
 const model=radarModels().includes(view)?radarSignal(view):null
 const f=viewField[view],mine=model&&Plan.subscribed()&&view===Plan.strategy()
 const visible=model?selectedNames(model):[]
 const rows=model?visible.map(pick).filter(Boolean):view==='ETF'?sectors('week').slice(0,5):d.rows.filter(r=>r.week>0&&r.week>r.month).sort((a,b)=>b.turn-a.turn).slice(0,5)
 if(!rows.some(x=>x.s===focusedSymbol))focusedSymbol=rows[0]?.s||''
 const note=model?'Lista del modelo · '+view+(mine?' · Top '+Plan.limit():'')+' · '+model.status+' · '+date(model.day,true):view==='Giros'?'Giros · Subida en 5 sesiones tras un descenso en las 15 anteriores · '+date(d.date):'ETF sectoriales · Mayor rentabilidad a 5 sesiones · '+date(d.date)
 const hint=model?'<p class="note radarHint">'+radarExplanation(model)+' '+(model.day!==d.date?'Lista del último cierre. Precios del '+date(d.date)+'. ':'')+(mine?'':Plan.context(view,model.day,model.cash,model.pending))+' '+(typeof Methods==='undefined'?'':Methods.guideLink(view,'Guía de los métodos'))+'</p>':'<p class="note radarHint">Exploración del mercado · Esta vista no modifica las señales de tu plan.</p>'
 const header='<div class="section">'+radarTabs()+(mine?radarPortfolio(model):'')+hint
 const missing=visible.filter(s=>!pick(s))
 const unavailable=missing.length?'<p class="note">Sin cotización en esta edición · '+esc(missing.join(' · '))+'</p>':''
 const title='<div class="split"><span class="label">'+note+'</span>'+(model?'<button class="link" data-tab="Radar" data-radar="'+view+'">Abrir en Radar ↗</button>':go('Radar','Todo el radar'))+'</div>'
 if(!rows.length)return header+'<div class="card radarEmpty">'+title+'<h3>'+(model?.cash?'Mantener en efectivo':model?.pending?'Esperando confirmación':model?'Faltan cotizaciones':'Sin resultados')+'</h3>'+unavailable+go('Plan','Ver mi calendario')+'</div></div>'
 const body=rows.map(r=>{
  const pos=model?model.names.indexOf(r.s)+1:0
  const rank=model?'<span class="opscore">#'+pos+'</span>':'<span class="opscore">'+(view==='ETF'?pct(r.day):fmt(r[f]*100,1))+'</span>'
  return '<div class="oprow '+(r.s===focusedSymbol?'focused':'')+'">'+star(r.s)+'<button class="opmain" data-focus="'+r.s+'" aria-pressed="'+(r.s===focusedSymbol)+'"><span class="opasset"><b>'+r.s+'</b><small>'+esc(r.group)+'</small></span><span class="opasset opfactor">'+strength(r)[0]+'<small>'+Object.values(r.experts).filter(v=>v>=75).length+' de 5 en cuartil alto</small></span><span class="opspark">'+spark(r.line,79,31)+'</span><span class="num opday">'+pct(r.week,1)+'</span>'+rank+'</button><button aria-label="Abrir '+r.s+'" class="gold" data-s="'+r.s+'">↗</button></div>'
 }).join('')
 return header+'<div class="desk card"><div class="oplist">'+title+'<div class="opmain ophead label"><span>Activo</span><span class="opfactor">Perfil del activo</span><span class="opspark">1 mes</span><span>5 días</span><span>'+(model?'Puesto':view==='ETF'?'1 día':'Giro')+'</span></div>'+body+unavailable+
 '<p class="note">Toca un activo para ver por qué se eligió y compararlo con SPY. '+(model?'El puesto sigue el orden de '+view+'. Consulta el calendario de revisiones en Mi plan.':'')+'</p>'+go('Plan','Ver mi plan')+'</div><div id="focusbox">'+focusPanel(pick(focusedSymbol))+'</div></div></div>'
}
function digest(){
 const v=index('^VIX'),tn=index('^TNX'),r=ref(),q=index('QQQ'),hy=index('HYG'),usd=index('EURUSD=X')
 let n=d.rows.filter(x=>x.day>0).length
 const cell=(title,number,txt)=>'<div class="quick"><span class="label">'+title+'</span><b>'+number+'</b><small>'+txt+'</small></div>'
 return '<div class="summary">'+cell('Amplitud · '+regimes()+' · '+date(d.date),fmt(100*d.rows[0].breadth,0)+' %','Sobre la media de 50 sesiones · '+n+' al alza')+
 (q&&q.date===r.date?cell('Nasdaq 100 · '+date(q.date),pct(q.day,2),signed((q.day-r.day)*100,2)+' pp frente al S&P 500'):'')+
 (v?cell('VIX · '+date(v.date),fmt(v.level,2),pc(v.day)+' en la sesión'):'')+
 (tn?cell('Tesoro a 10 años · '+date(tn.date),fmt(tn.level,2)+' %',signed(100*(tn.level-tn.level/(1+tn.day)),1)+' pb en el día'):'')+
 (usd?cell('EUR / USD · '+date(usd.date),fmt(usd.level,4),pc(usd.day,2)+' en la sesión'):'')+'</div>'
}
function selectedNames(x){
 return Plan.subscribed()&&Plan.strategy()===x.key?x.names.slice(0,Plan.limit()):x.names
}
function basketRisk(rows){
 const n=Math.min(60,d.dates.length-1,...rows.map(r=>(r?.line?.length||0)-1))
 if(!rows.length||n<60)return null
 const prices=rows.map(r=>r.line.slice(-n-1))
 if(prices.some(a=>a.some(x=>!Number.isFinite(x)||x<=0)))return null
 const returns=prices.map(a=>a.slice(1).map((v,i)=>v/a[i]-1))
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
 const center=a=>{const m=mean(a);return a.map(x=>x-m)}
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
 const basket=center(returns[0].map((_,i)=>mean(returns.map(a=>a[i]))))
 const series=returns.map(center)
 let pair=null
 for(let i=0;i<series.length;i++)for(let j=0;j<i;j++){
  const a=series[i],b=series[j],den=Math.sqrt(dot(a,a)*dot(b,b))
  if(den>0){
   const corr=dot(a,b)/den
   if(!pair||corr>pair.corr)pair={corr,names:rows[j].s+' y '+rows[i].s}
  }
 }
 return {vol:Math.sqrt(252*dot(basket,basket)/(n-1)),groups:new Set(rows.map(r=>r.group)).size,pair}
}
function overview(x){
 const mine=Plan.subscribed()&&Plan.strategy()===x.key,names=selectedNames(x)
 const risk=basketRisk(names.map(pick))
 const msg=x.pending?'Falta la señal. El riesgo de esta cesta todavía no se puede calcular.':x.cash?'Esta señal deja el capital en efectivo durante el ciclo.':!risk?'Faltan precios para calcular el riesgo de toda la cesta.':''
 const stats=msg?'<p class="note">'+msg+'</p>':
  '<div class="stats">'+stat('Vol. anualizada',fmt(100*risk.vol,1)+' %')+stat('Peso por valor',fmt(100/names.length,1)+' %')+stat('Grupos',risk.groups)+'</div><p class="note">'+
  (risk.pair?'Mayor correlación entre '+risk.pair.names+' ('+fmt(risk.pair.corr,2)+'). ':names.length===1?'Un solo valor concentra toda la cartera. ':'Correlación no disponible. ')+
  'Estimación con pesos iguales y 60 variaciones diarias hasta el '+date(d.dates.at(-1),true)+'. '+(d.stage==='Intradiaria'?'La última es parcial. ':'')+'Solo mide esta lista. Las posiciones de otras fechas se siguen en Mi historial.</p>'
 const history=Object.entries(d.plan.confirmed).filter(([day,r])=>day<=x.day&&Array.isArray(r[x.key])&&(!x.advanced||Number.isFinite(Date.parse(r.research?.stamp))))
  .sort(([a],[b])=>b.localeCompare(a)).slice(0,5).map(([day,r])=>({day,names:selectedNames({key:x.key,names:r[x.key]})}))
 const [last,prior]=history
 let change=history.length?'Primer cierre registrado. Aún no hay otro cierre para comparar.':'Todavía no hay cierres registrados para este modelo.'
 if(prior){
  const diff=(a,b)=>a.names.filter(s=>!b.names.includes(s)).join(' · ')
  const add=diff(last,prior),out=diff(prior,last)
  change=[add?'Altas · '+add:'',out?'Bajas · '+out:''].filter(Boolean).join('. ')||(last.names.join()===prior.names.join()?'La lista se mantiene':'Cambia el orden de la lista')
  change+=' respecto al '+date(prior.day,true)+'.'
 }
 return '<details id="selectionRisk" class="moreinfo"><summary>Riesgo e historial · '+esc(x.key)+(mine?' · Top '+Plan.limit():'')+'</summary><div class="duo section"><section class="card"><div class="kicker">'+x.status+' · '+date(x.day,true)+'</div><h3>'+esc(names.join(' · ')||x.status)+'</h3>'+stats+'</section>'+
  '<section class="card"><h3>Últimos cierres · '+esc(x.key)+'</h3><p class="note">'+esc(change)+'</p>'+history.map(h=>'<div class="split line"><small>'+date(h.day,true)+'</small><b>'+esc(h.names.join(' · ')||(x.key.endsWith('defensivo')?'Liquidez':'Sin valores'))+'</b></div>').join('')+
  '<p class="note">'+(mine?'Se aplica tu Top actual a cada lista. ':'')+'Las listas diarias solo generan entradas cuando toca según el calendario.</p><div class="actions"><button class="link" data-tab="Seguimiento" data-public-model="'+x.key+'">Ver registro ↗</button><button class="link" data-tab="Modelo" data-study="'+x.key+'">Ver simulación ↗</button></div></section></div></details>'
}
function board(){
 const content=boardContents()
 return content+(radarModels().includes(view)?overview(radarSignal(view)):'')
}
function samples(r){
 let a=r.cases
 if(!a)return ''
 return '<div class="rule"></div><h4>Qué pasó en situaciones parecidas</h4><p class="note">'+a.win+' de '+a.n+' casos acabaron en positivo. '+a.better+' superaron a SPY. Rendimientos netos a 15 sesiones.</p><div class="stats">'+stat('Percentil 10',pct(a.quantiles[0]))+stat('Mediana',pct(a.quantiles[1]))+stat('Percentil 90',pct(a.quantiles[2]))+'</div><details><summary>Cómo se eligen los casos</summary><p>Desde 2018 se busca un activo por cada bloque de 15 sesiones ya terminado. Se comparan diez rasgos de precio, volatilidad, amplitud, beta y ranking. Se conservan hasta los 60 perfiles más cercanos en total. Pueden ser empresas o ETF distintos. Es una descripción histórica elegida por similitud, sin probabilidades calibradas ni garantías de repetición.</p></details>'
}
function thesis(r,route,snap){
 let [k,high]=strength(r),[weak,low]=strength(r,false)
 return '<h3>Perfil del activo</h3><p class="note">Destaca por '+factorNames[k]+' ('+fmt(high,1)+'/100). Su factor más bajo es '+factorNames[weak]+' ('+fmt(low,1)+'/100). '+reason(r)+'</p>'+
 '<div class="stats">'+(snap?stat('Puesto · '+esc(route),'#'+(snap.names.indexOf(r.s)+1)):stat('Frente a SPY · 20 sesiones',pct(r.excess)))+stat('Vol. anual',fmt(r.volatility*100)+' %')+stat('Beta 60 días',fmt(r.beta,2))+'</div>'+
 '<h4>Qué vigilar</h4><p class="note">El mínimo de diez sesiones está a '+pc(r.support,2)+' (≈ '+fmt(r.price*(1+r.support),2)+' USD). '+(r.volatility>.5?'La volatilidad anualizada supera el 50 %. ':'')+'Los niveles son referencias y no activan órdenes.</p>'+
 samples(r)+(route==='Adaptativo'?'<h4 class="space">Factores de Adaptativo</h4><p class="note">Peso en el modelo y percentil del activo en cada estrategia.</p>'+Object.entries(r.experts).map(([k,x])=>'<div class="line split"><span>'+k+' <small> · '+fmt(100*d.weights[k])+' %</small></span><span class="score">'+fmt(x)+'<span class="track"><span style="width:'+x+'%"></span></span></span></div>').join('')+
 '<p class="note">El aprendizaje automático sitúa al activo en el percentil '+fmt(100*r.mlRank,0)+' por retorno relativo y '+fmt(100*r.mlHit,0)+' por posibilidad de terminar en positivo. Son posiciones en el ranking, no probabilidades.'+(r.delta!=null?' Cambio de '+signed(r.delta)+' puntos desde la edición anterior.':'')+'</p>':'')+'<div class="actions">'+(route?'<button class="link" data-tab="Modelo" data-study="'+route+'">Simular '+route+' ↗</button>':'')+'<a class="link" href="https://finance.yahoo.com/quote/'+encodeURIComponent(r.s)+'/">Cotización y noticias ↗</a></div>'
}

let studyKey='',studyDraft=false,studyStart=''
const studyRoute=()=>radarModels().includes(studyKey)?studyKey:homeModel()
// Las curvas comparten fechas y tarifa. Nunca mezclar los calendarios de inicio.
function compareModels(p,c,a,b,x,spy,left=a){
 const dates=p.days.slice(left,b+1),range={start:p.days[a],end:p.days[b]}
 const colors=['#f1c47b','#73d6b7','#8ab8fc','#dfa4ff','#f09787','#eee995','#71d9f5','#becdc8']
 const rows=(typeof Family!=='undefined'?Family.menu(c.route):[...Strategies.routes,'Adaptativo','Tendencia']).map((route,i)=>{
  const terms=route===c.route?c:{...c,route,limit:0,lag:1}
  const full=route===c.route?x:Strategies.routes.includes(route)?Strategies.simulate(p,terms,a,b,route):
   p.members?.[route]?Delay.portfolio(p,terms,range,1,1):null
  const run=left===a?full:Strategies.segment(full,a,left,b,c.cash)
  return {route,run,color:typeof Family!=='undefined'?Family.ink(route):colors[i],label:route+' · Top '+Plan.sizing(terms).k+' · D+'+terms.lag}
 })
 const valid=rows.filter(r=>r.run?.curve.length===dates.length)
 const unavailable=rows.filter(r=>!valid.includes(r))
 valid.push({route:'SPY',label:'SPY',run:spy,color:colors.at(-1)})
 const chart=graph(valid.map(r=>r.run.curve),dates,valid.map(r=>r.route),false,{models:true,selected:c.route,colors:valid.map(r=>r.color)})
 const entries=valid.map(({route,run,color,label})=>'<tr class="'+(route===c.route?'chosen':'')+'"><td style="color:'+color+'">'+label+'</td><td data-label="Neto">'+pct(run.total)+'</td><td data-label="Caída máxima">'+pc(run.dd)+'</td><td data-label="Órdenes">'+(run.orders??'—')+'</td><td data-label="Gastos">'+(run.fees==null?'—':fmt(run.fees,2)+' $')+'</td></tr>').join('')
 return '<details class="moreinfo" id="modelComparison"><summary>Comparar modelos y SPY · Entrada única</summary>'+
  (typeof Family!=='undefined'?Family.warning:'')+'<p class="note">'+date(dates[0],true)+' — '+date(range.end,true)+' · '+fmt(c.cash,2)+' $ al iniciar cada cartera el '+date(p.days[a],true)+'. La línea destacada usa los ajustes de arriba. Los demás modelos usan la lista completa en D+1 con la misma tarifa. SPY se mantiene sin comisiones.</p>'+
  chart+'<div class="table"><table><thead><tr><th>Modelo</th><th>Neto</th><th>Caída máxima</th><th>Órdenes</th><th>Gastos</th></tr></thead><tbody>'+entries+'</tbody></table></div>'+
  (unavailable.length?'<p class="note">Sin simulación completa para estas fechas y presupuesto · '+unavailable.map(r=>r.route).join(', ')+'.</p>':'')+'</details>'
}
function model(){
 const key=studyRoute(),route=key==='Tendencia 12'?'Tendencia 10':key
 const p=d.plan,advanced=Strategies.routes.includes(route)
 const saved=Plan.savedTerms(),prior=saved.minEUR==null||advanced&&saved.parts!==1
 const base=studyDraft||!Plan.subscribed()?Plan.budget():prior?{...saved,rate:.2,flat:0,minEUR:23,parts:1}:saved
 const same=base.route===route
 const c={...base,route,parts:1,lag:advanced||!same?1:base.lag,limit:advanced||!same?0:base.limit}
 const experimental=typeof Family!=='undefined'&&Family.is(route)
 const last=experimental?Family.end(p):p.days.length-1
 const periods=advanced?Strategies.periods(p,last).map(x=>[x.label,x.from,x.to]):
  Object.entries(Plan.ranges(p)).map(([label,r])=>[label,p.days.indexOf(r.start),p.days.indexOf(r.end)])
 const chosenPeriod=spanView||Plan.studyDates(route).period
 const selected=periods.find(t=>t[0]===chosenPeriod)||periods[0]
 if(!selected)return '<p class="note">Sin historial suficiente para '+esc(route)+'.</p>'
 const w=advanced&&typeof Family!=='undefined'?Strategies.timeline(p,chosenPeriod,studyStart,last):null
 const [period,first,b]=w?[w.selected.label,w.min,w.b]:selected
 const a=w?w.a:studyStart?p.days.findIndex(t=>t>=studyStart):first,left=w?w.left:a,dates=p.days.slice(left,b+1)
 const k=Plan.sizing(c).k
 const pickMenu=(id,caption,keys,chosen)=>'<label>'+caption+' <select id="'+id+'">'+keys.map(v=>'<option '+(chosen===v?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'
 const intro=(experimental?Family.warning+Family.note(p):'')+title('Modelos y pruebas','Simulación histórica con SPY como referencia. Cambiar de modelo aquí conserva tu suscripción.')+
  '<div class="tools">'+pickMenu('studyModel','Modelo',radarModels(),key)+(w?Strategies.windowMenu(p,w,'studyPeriod','studyDay'):pickMenu('studyPeriod','Recalcular desde',periods.map(t=>t[0]),period))+'</div>'+
  '<section class="card"><div class="kicker">'+(studyDraft?'Vista previa de Mi plan':Plan.subscribed()&&!prior&&same&&c.lag===base.lag?'Ajustes de mi suscripción':'Simulación de referencia')+'</div><h2>'+esc(route)+' · Top '+k+'</h2>'+
  '<p>'+(advanced?Strategies.explainer(route):route==='Adaptativo'?'Combina tendencia, persistencia, rotación, retroceso y aprendizaje estadístico. Ajusta el peso de cada factor con operaciones ya vencidas.':'Ordena por el avance a 60 y 20 sesiones, con pesos del 65 % y 35 %, ajustado por la volatilidad de 20 sesiones.')+'</p>'+
  '<p class="note">'+fmt(c.cash,2)+' $ iniciales · '+Costs.label(c)+' · Entrada única · Apertura D+'+c.lag+' · '+'Cada 15 sesiones solo se operan los cambios en la apertura elegida. Los valores repetidos conservan sus unidades.'+'</p>'+
  '<div class="actions">'+Methods.guideLink(key,'Guía de los métodos')+'<button class="link" data-tab="Plan" data-preview="'+route+'">Probar '+route+' en Mi plan ↗</button><button class="link" data-tab="Seguimiento" data-public-model="'+route+'">Señales confirmadas ↗</button></div></section>'
 if(a<first||a>=b)return intro+'<p class="note">Revisa la fecha de inicio.</p>'
 const curve=[100],book=[]
 const x=advanced?Strategies.simulate(p,c,a,b,route):Delay.portfolio(p,c,{start:p.days[a],end:p.days[b]},c.parts,c.lag,curve,book)
 if(!x||!Plan.sizing(c).ok)return intro+'<p class="warning">Revisa el saldo, los gastos o la cobertura de precios para este periodo.</p>'
 const spy=Strategies.benchmark(p,left,b),wins=advanced?x.wins:x.won
 const v=w?Strategies.segment(x,a,left,b,c.cash):x
 if(!v)return intro+'<p class="warning">El saldo al comienzo del tramo no permite calcular la rentabilidad.</p>'
 const rangeStats=w?Strategies.sensitivity(Strategies.scenarios(p,c,w,route,x),b):null
 const log=Strategies.savings(x)+Strategies.history(p,x)
 return intro+'<section class="card space">'+head(route+' frente a SPY',tag('Base 100'))+
  (w?Strategies.windowHint(p,w):'')+'<p class="note">'+date(dates[0],true)+' — '+date(dates.at(-1),true)+(w?' · '+fmt(v.initial,2)+' $ → '+fmt(v.net,2)+' $':' · El inicio elegido fija la primera señal. El calendario continúa al cambiar de año.')+'</p>'+
  '<div class="stats">'+stat('Neto acumulado',pct(v.total))+stat('SPY',pct(spy.total))+stat('Diferencia',signed((v.total-spy.total)*100,1)+' pp')+'</div>'+
  graph([v.curve||curve,spy.curve],dates,[route,'SPY'])+
  '<div class="stats">'+stat('Caída máxima',pc(v.dd))+(rangeStats?stat('Mediana · 15 calendarios',pc(rangeStats.median)):w?stat('Órdenes',v.orders):stat('Ciclos positivos',x.closed?wins+' / '+x.closed:'—'))+stat('Gastos',fmt(v.fees,2)+' $')+'</div>'+
  '<p class="note">'+((x.cashTurns?x.cashTurns+' turnos en efectivo. ':'')+(x.blocked?x.blocked+' turnos sin saldo suficiente. ':''))+
  'SPY se mantiene sin comisiones. El universo actual tiene sesgo de supervivencia. Los resultados son hipotéticos.</p>'+compareModels(p,c,a,b,x,spy,left)+(w?'<h3>Historial completo</h3>':'')+Delay.annualTable(p,a,x,c)+log+'</section>'+(typeof Family!=='undefined'?Family.audit(c,a,b,left):'')+
  (key==='Adaptativo'&&['Desde 2024','Desde 2018','2018–2023'].includes(period)&&!studyStart?'<details class="moreinfo" id="adaptiveStudy"><summary>Estudio de referencia · Adaptativo completo · D+1 · Coste fijo total del 0,20 %</summary>'+adaptiveReference()+'</details>':'')+
  (!advanced?'<details class="moreinfo"><summary>Prueba independiente · Alternar entre Adaptativo y Tendencia</summary>'+regimePanel()+'</details>':'')
}
function adaptiveReference(){
 const keys={'Desde 2024':'recent','2018–2023':'control','Desde 2018':'full'}
 const r=d.reports[keys[spanView]||'recent'],s=r.stats, a=r.periods, dates=[r.start,...a.map(x=>x.end)]
 const pro=s['Adaptativo'],spy=s.SPY,pp=100*(pro.total-spy.total)
 const legend=['Adaptativo','SPY',compare]
 const trades=a.flatMap(row=>row.returns),win=trades.filter(x=>x>0),loss=trades.filter(x=>x<=0)
 const avg=x=>x.reduce((i,y)=>i+y,0)/(x.length||1)
 const weights=Object.entries(d.weights).sort((a,b)=>b[1]-a[1])
 const exp=[
 ['¿Cómo se eligen los cinco valores?', 'Cada estrategia ordena los activos elegibles. El modelo adaptativo pondera los cinco percentiles y vuelve a ordenar. Los cinco primeros pesan un 20 % cada uno. No se veta un sector repetido. Una concentración alta puede amplificar pérdidas. Las fichas muestran los puntos fuertes y débiles de cada activo.'],
 ['¿Qué aporta cada estrategia?', 'Tendencia clasifica por el 65 % de la rentabilidad de 60 sesiones más el 35 % de la de 20, dividido por la desviación diaria de las últimas 20. La referencia simula cuatro posiciones. En Mi plan puedes cambiar el número de valores de ambos modelos. Persistencia busca trayectorias estables a 6 y 12 meses. Rotación busca aceleración, fortaleza del grupo y presión compradora. Retroceso busca debilidad de uno a cinco días dentro de una tendencia larga. Aprendizaje combina el rango esperado con la posibilidad de cerrar en positivo. Estas cuatro estrategias toman cinco activos cada una.'],
 ['¿Qué aprende y cuándo?', 'Cada 63 sesiones se estiman una regresión Ridge y dos modelos de árboles de gradiente con 26 variables, incluyendo régimen de mercado. Se emplean hasta cinco años de historia con una muestra cada cinco sesiones. Se excluyen operaciones cuyo resultado no se conocía antes del entrenamiento. Un 60 % del componente de aprendizaje responde al rango de rentabilidad previsto y un 40 % al orden del clasificador de ganancias. Las salidas son percentiles, no probabilidades calibradas.'],
 ['¿Cómo se actualizan los pesos?', 'Cada estrategia gana peso si mejora el exceso frente a SPY, los aciertos y el control de pérdidas en las últimas 504 sesiones con operaciones vencidas. La medida se ajusta por la dispersión del exceso. Un cuarto de la ponderación se reparte por igual para limitar el dominio de un único modelo. Las observaciones de los pesos se solapan.'],
 ['¿Qué significan los periodos?', 'El diseño usó como referencia resultados previos de 2024 en adelante. Las reglas se fijaron antes de evaluar el periodo 2018–2023, con entrenamiento móvil sobre datos anteriores a cada predicción. Los tres intervalos arrancan en sus propias fechas y se rebalancean cada 15 sesiones. El intervalo largo no equivale a encadenar los dos cortos. Solo Seguimiento recoge señales publicadas en su momento.'],
 ['¿Qué mide la prueba de referencia?', 'Con la señal del cierre se entra en la apertura siguiente y se sale en el cierre de la sesión 15. Cesta equiponderada con 0,20 % de coste completo, sin apalancamiento. SPY se mantiene de cierre a cierre sin costes. Universo reparte el mismo capital entre todos los activos elegibles y aplica el mismo coste que la selección. Todas las series se expresan en USD y se ajustan por dividendos y desdoblamientos. Las caídas máximas se calculan a cierre diario. Las variaciones de la portada pueden incluir la sesión parcial.'],
 ['¿Dónde puede fallar?', 'El universo se fijó con empresas conocidas en la actualidad y excluye empresas desaparecidas. Este sesgo de supervivencia puede inflar los resultados, especialmente frente a SPY. La liquidez mínima de cinco millones de dólares al día se recalcula por fecha con la mediana de 20 sesiones. Se exigen precio superior a dos dólares y 126 observaciones consecutivas. No se estiman impuestos, cambio EUR/USD, huecos de ejecución ni impacto real de mercado. Las distintas demoras sobre la misma señal comparten sesiones y no son experimentos independientes.'],
 ]
 return '<p class="note">'+date(r.start,true)+' — '+date(r.end,true)+' · '+a.length+' periodos de 15 sesiones · Referencia en USD con cestas completas, independiente de Mi plan</p>'+
 '<div class="compare">'+'<select id="compare" aria-label="Comparar estrategia">'+['Universo',...Object.keys(d.weights)].map(k=>'<option '+(k===compare?'selected':'')+' value="'+k+'">Comparar con '+k+'</option>').join('')+'</select></div>'+
 '<section class="card space">'+head('Crecimiento de 100 dólares',tag('Referencia · D+1','warn'))+
 '<p>La cesta adaptativa '+(pp>=0?'superó a SPY':'quedó por debajo de SPY')+' por '+fmt(Math.abs(pp),1)+' puntos acumulados. '+(r.ci[0]<=0?'No se ha demostrado una ventaja estadística positiva.':'El exceso medio de la muestra es positivo. El sesgo de selección limita la conclusión.')+'</p>'+
 '<div class="stats">'+stat('Adaptativo',pct(pro.total))+stat('SPY continuo',pct(spy.total))+stat('Aciertos',fmt(pro.hit*100)+' %')+'</div>'+
 '<div class="chartbox">'+graph(legend.map(k=>r.curve.map(v=>v[r.names.indexOf(k)]*100)),dates,legend)+'</div>'+
 '<div class="table"><table class="ranktable"><thead><tr><th>Estrategia</th><th>Acumulado</th><th>Caída máx.</th><th>Aciertos</th><th>Ciclos +</th><th>Mejor que SPY</th></tr></thead><tbody>'+r.names.map(k=>{
  const t=s[k]
  return '<tr class="'+(k==='Adaptativo'?'prime':'')+'"><td>'+k+'</td><td>'+pct(t.total)+'</td><td>'+pct(t.dailyDD)+'</td><td>'+(k==='SPY'||k==='Universo'?'—':fmt(100*t.hit)+' %')+'</td><td>'+fmt(100*t.positive)+' %</td><td>'+(k==='SPY'?'—':fmt(100*t.beat)+' %')+'</td></tr>'}).join('')+'</tbody></table></div>'+
 '<p class="note">'+win.length+' de '+trades.length+' posiciones adaptativas con beneficio. Ganancia media de los aciertos '+pct(avg(win))+', pérdida media del resto '+pct(avg(loss))+'. La frecuencia de batir a SPY se calcula por ciclos completos.</p><p class="note">Una cesta equiponderada de todo el universo elegible obtuvo '+pct(s.Universo.total)+'. La diferencia de la selección fue de '+signed((pro.total-s.Universo.total)*100,1)+' puntos frente a esa cesta.</p></section>'+
 '<section class="card"><h3>Pesos de la edición actual</h3><p class="note">Los pesos varían con los resultados ya conocidos en cada fecha.</p>'+weights.map(([k,w])=>'<div class="split line"><span>'+k+'</span><span class="score">'+fmt(100*w)+' %<span class="track"><span style="width:'+100*w+'%"></span></span></span></div>').join('')+'</section>'+
 '<div class="card space">'+head('Cómo funciona')+exp.map(([k,v])=>'<details><summary>'+k+'</summary><p>'+v+'</p></details>').join('')+'</div>'+
 '<div class="card">'+head('Ciclos de Adaptativo · D+1')+'<div class="table"><table><thead><tr><th>Señal</th><th>Valores y rentabilidad neta</th><th>Cesta</th><th>SPY</th><th>Exceso</th></tr></thead><tbody>'+[...a].reverse().map(v=>'<tr><td>'+v.date+'</td><td><details><summary>'+v.syms.join(' · ')+'</summary>'+v.syms.map((s,i)=>'<p>'+s+' '+pct(v.returns[i],2)+'</p>').join('')+'</details></td><td>'+pct(v.results[0])+'</td><td>'+pct(v.results[1])+'</td><td>'+pct(v.results[0]-v.results[1])+'</td></tr>').join('')+'</tbody></table></div></div>'
}
