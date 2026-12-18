'use strict'
const $=q=>document.querySelector(q), main=$('#main'), tabs=['Portada','Mercados','Radar','Seguimiento','Modelo']
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=(x,n=1)=>Number(x).toLocaleString('es-ES',{minimumFractionDigits:n,maximumFractionDigits:n})
const signed=(x,n=1)=>(x>0?'+':'')+fmt(x,n)
const pc=(x,n=1)=>signed(100*x,n)+' %'
const pct=(x,n=1)=>'<span class="'+(x<0?'down':'up')+'">'+pc(x,n)+'</span>'
const date=(x,full=false)=>new Date(x.length===10?x+'T12:00Z':x).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:full?'long':'short',year:full?'numeric':undefined})
const time=x=>date(x)+' · '+new Date(x).toLocaleTimeString('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit'})+' Madrid'
const raw='https://raw.githubusercontent.com/Perez849/vpscanner/main/saints/latest.json'
let d,section='Portada',filter='Todo',query='',group='',sort='score',period='week',onlyFav=false,periodAsset=21,asset='',watch=new Set(),cacheArt,mini='Todo'
try{watch=new Set(JSON.parse(localStorage.getItem('saints-watch')||'[]'))}catch{}
const pick=s=>d.rows.find(r=>r.s===s),index=s=>d.tape.find(r=>r.s===s),ref=()=>index(d.ref)
const regimes=()=>d.rows[0].breadth<.4?'Defensivo':d.rows[0].breadth>.6?'Expansivo':'Mixto'
const tag=(txt,style='')=>'<span class="pill '+style+'">'+esc(txt)+'</span>'
const title=(t,p)=>'<div class="title"><div class="kicker">'+time(d.stamp)+'</div><h1>'+t+'</h1><p>'+p+'</p></div>'
const head=(t,a='')=>'<div class="shead"><h2>'+t+'</h2>'+a+'</div>'
const go=(t,label)=>'<button class="link" data-tab="'+t+'">'+label+' &nbsp;↗</button>'
const stat=(t,n)=>'<div class="stat"><small>'+t+'</small><b>'+n+'</b></div>'
const toggle=(key,values,selected)=>'<div class="tabs">'+values.map(x=>'<button data-'+key+'="'+x+'" class="'+(selected===x?'active':'')+'">'+x+'</button>').join('')+'</div>'
function spark(a,w=86,h=31){
 let v=a.slice(-22),lo=Math.min(...v),hi=Math.max(...v),color=v.at(-1)>=v[0]?'#75d9b4':'#f18c7e'
 let pts=v.map((y,i)=>(i*(w-3)/(v.length-1)+1).toFixed(1)+','+(h-3-(y-lo)/(hi-lo||1)*(h-6)).toFixed(1)).join(' ')
 return '<svg aria-hidden="true" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" style="max-width:100%;vertical-align:middle"><polygon points="1,'+h+' '+pts+' '+(w-2)+','+h+'" fill="'+color+'" opacity=".08"/><polyline points="'+pts+'" fill="none" stroke="'+color+'" stroke-linejoin="round" stroke-width="1.6"/></svg>'
}
function tape(){
 let a=[d.ref,'QQQ','^STOXX50E','^VIX','GLD','CL=F','EURUSD=X','IWM','TLT'].filter((s,i,a)=>a.indexOf(s)===i).map(index).filter(Boolean).slice(0,6)
 $('#tape').innerHTML='<div class="wrap tape">'+a.map(r=>'<button data-s="'+r.s+'" title="'+r.date+' · Variación diaria y gráfico de 22 sesiones" class="titem"><b>'+r.name+'</b>'+pct(r.day,2)+spark(r.line,47,24)+'</button>').join('')+'</div>'
}
function star(s){
 return '<button class="star '+(watch.has(s)?'active':'')+'" data-star="'+s+'" aria-label="Favorito '+s+'" aria-pressed="'+watch.has(s)+'">'+(watch.has(s)?'★':'☆')+'</button>'
}
function list(a,wide=false){
 if(!a.length)return '<p class="empty">No hay activos que cumplan estos filtros.</p>'
 return '<div class="list '+(wide?'wide':'')+'"><div class="row head label"><span style="width:16px"></span><span class="asset">Activo</span><span class="explain">Lectura</span><span class="spark">1 mes</span><span class="move">Día</span><span class="score">Puntos</span><span class="arrow"></span></div>'+a.map(r=>{
 let sub=r.pick?(d.stage==='Cierre'?'Seleccionado':'Candidato'):'Vigilancia'
 return '<div class="row">'+star(r.s)+'<button class="asset" data-s="'+r.s+'"><span class="seal '+(r.kind==='ETF'?'etf':'')+'">'+r.s.slice(0,2)+'</span><span><b>'+r.s+'</b><small>'+esc(r.name)+'</small></span></button><span class="explain"><span class="'+(r.pick?'up':'dim')+'">'+sub+'</span><small>'+esc(r.group)+'</small></span><span class="spark">'+spark(r.line)+'</span><span class="move num">'+pct(r.day)+'</span><span class="score">'+fmt(r.score,1)+'<span class="track"><span style="width:'+r.score+'%"></span></span></span><span class="arrow">›</span></div>'
 }).join('')+'</div>'
}
function ordered(){
 return [...d.rows.filter(x=>x.pick),...d.rows.filter(x=>!x.pick)]
}
function breadth(){
 let n=d.rows.filter(r=>r.above>0).length,f=n/d.rows.length,up=d.rows.filter(r=>r.day>0).length
 return '<aside class="card"><div class="split"><h3>Pulso del mercado</h3>'+tag(regimes(),f<.4?'warn':'')+'</div><div class="metric"><span class="big">'+fmt(100*f,0)+' %</span><small>sobre su media de 50 días</small></div><div class="meter '+(f<.4?'weak':'')+'">'+Array.from({length:36},(_,i)=>'<span class="'+(i<Math.round(36*f)?'lit':'')+'"></span>').join('')+'</div><p class="note">'+(f<.4?'La subida de unos pocos valores puede ocultar debilidad en el resto.':f>.6?'La tendencia alcista se extiende a la mayoría del universo.':'La participación es desigual. Conviene mirar qué sectores acompañan al índice.')+'</p><div class="line split"><span>Suben hoy</span><span class="num">'+up+' / '+d.rows.length+'</span></div><div class="line split"><span>Líder a 5 sesiones</span><button class="link" data-s="'+sectors()[0].s+'">'+sectors()[0].group+' ↗</button></div><div class="line split"><span>Modelo activo</span>'+go('Modelo',d.route)+'</div></aside>'
}
function sectors(p='week'){return d.rows.filter(r=>r.kind==='ETF').sort((a,b)=>b[p]-a[p])}
function heat(limit=100){
 const field={day:'1 día',week:'5 días',month:'20 días'}
 return '<div class="section">'+head('Rotación sectorial',toggle('period',Object.values(field),field[period]))+'<div class="sector">'+sectors(period).slice(0,limit).map(r=>'<button data-s="'+r.s+'" class="tile" style="background:rgba('+(r[period]<0?'184,74,60':'39,150,108')+','+Math.min(.57,.11+Math.abs(r[period])*5)+')"><small>'+r.s+' ↗</small><b>'+r.group+'</b><span class="num">'+pct(r[period],2)+'</span></button>').join('')+'</div></div>'
}
function hero(){
 let b=d.rows[0].breadth,r=ref(),lead=sectors()[0],hed=r.day>.012&&b<.45?'Rebote fuerte,|fondo frágil.':r.day<-.012&&b<.45?'La presión|se extiende.':b<.4?'Pocos valores|marcan el paso.':b>.6&&r.day>0?'Las subidas|ganan terreno.':r.day<0&&b>.6?'Pausa en la|tendencia alcista.':'El mercado|busca dirección.'
 const desc='El '+r.name+' '+(r.day>=0?'avanza':'retrocede')+' un '+fmt(Math.abs(r.day)*100,2)+' % y '+fmt(b*100,0)+' de cada 100 activos superan su media de 50 sesiones. '+lead.group+' encabeza la semana entre los ETF analizados ('+pc(lead.week)+').'
 return '<section class="hero"><div class="art">'+(cacheArt??=skyline())+'</div><div class="copy"><div class="kicker">'+d.stage+' &nbsp; / &nbsp; '+time(d.stamp)+'</div><h1>'+hed.split('|')[0]+'<br><i>'+hed.split('|')[1]+'</i></h1><p>'+desc+'</p><div class="actions"><button class="primary" data-tab="Mercados">Leer el informe <span>↗</span></button><button class="link" data-tab="Radar">Explorar el radar &nbsp;→</button></div></div></section>'
}
function news(){
 if(!d.news)return '<p class="text">El boletín editorial no está disponible en esta edición.</p>'
 let n=d.news
 return '<div class="news"><div class="tag">Crónica · '+time(n.stamp)+'</div><h3>'+esc(n.title)+'</h3><p class="text">'+esc(n.brief)+'</p><p class="note">Fuente editorial · <a class="gold" href="https://github.com/Perez849/vpscanner/blob/main/data/ideas.json">VP Scanner ↗</a>. Actualización independiente del modelo. Contrasta los titulares antes de operar.</p></div>'
}
function changes(){
 const [a,b]=[...d.tracking.snapshots].reverse()
 if(!b)return ''
 const add=a.picks.filter(s=>!b.picks.includes(s)),out=b.picks.filter(s=>!a.picks.includes(s))
 const message=[add.length?'Entran <span class="up">'+add.join(', ')+'</span>':'',out.length?'Salen <span class="down">'+out.join(', ')+'</span>':''].filter(Boolean).join(' &nbsp; · &nbsp; ')
 return '<div class="split changes"><div><span class="tag">Desde '+time(b.stamp).replace(' Madrid','')+'</span> &nbsp; '+(message||'La selección se mantiene')+'</div>'+go('Seguimiento','Historial')+'</div>'
}
function front(){
 let a=ordered().filter(r=>mini==='Todo'||r.kind===(mini==='ETF'?'ETF':'Acción')).slice(0,5)
 return hero()+changes()+'<section class="section grid"><div class="card">'+head('Selección de la mesa',toggle('mini',['Todo','Acciones','ETF'],mini))+'<div class="split"><span class="label">15 sesiones &nbsp; / &nbsp; '+(d.picks.length?d.picks.length+(d.stage==='Cierre'?' señales al cierre':' candidatos provisionales'):'Solo vigilancia')+'</span>'+go('Radar','Ver todos')+'</div>'+list(a)+'<div class="split line"><small>Puntuación relativa sobre 100 · Última sesión '+date(d.date)+'</small>'+go('Modelo','Ver validación')+'</div></div>'+breadth()+'</section><div class="section">'+head('Claves del día',go('Mercados','Informe completo'))+news()+'</div><div id="heat">'+heat(7)+'</div>'+turns()
}
function markets(){
 let a=sectors(),r=ref(),qq=index('QQQ'),tl=index('TLT'),vix=index('^VIX'),m=d.macro
 let blocks=[['Participación en la sesión','De los '+d.rows.length+' activos, '+d.rows.filter(x=>x.day>0).length+' avanzan. '+(qq?'El Nasdaq 100 '+(qq.day>r.day?'supera':'queda por detrás de')+' '+d.ref+' por '+fmt(Math.abs(qq.day-r.day)*100,2)+' puntos. ':'')+(r.day*r.month<0?'El movimiento diario va en sentido opuesto al mensual.':'El signo de la sesión coincide con el de las últimas 20.')],
 ['Liderazgo y rezagados',a[0].group+' ('+pc(a[0].week)+') y '+a[1].group+' ('+pc(a[1].week)+') lideran a cinco sesiones. '+a.at(-1).group+' queda en último lugar ('+pc(a.at(-1).week)+'). La distancia entre los extremos es de '+fmt((a[0].week-a.at(-1).week)*100)+' puntos.'],
 ['Riesgo y tipos',(vix?'El VIX marca '+fmt(vix.level,2)+' ('+pc(vix.day)+'). '+(vix.day>0?'Sube la volatilidad implícita de las opciones del S&P 500. ':'Cede la volatilidad implícita en el S&P 500. '):'')+(tl?'La deuda larga estadounidense (TLT) registra '+pc(tl.day)+'. '+(tl.day<0?'El descenso del bono es compatible con un repunte de rentabilidades, que encarece el descuento de flujos futuros.':'Las compras de duración favorecen al bono largo.'):'')]]
 return title('Informe de mercados',time(d.stamp)+' · Última sesión de '+d.ref+' del '+date(d.date,true))+news()+'<div class="section">'+blocks.map(([h,p],i)=>'<div class="story"><span class="num">0'+(i+1)+'</span><div><h3>'+h+'</h3><p>'+p+'</p></div></div>').join('')+'</div><div class="grid section"><div class="card">'+head('Mapa global')+'<div class="table"><table><thead><tr><th>Referencia</th><th>Nivel</th><th>1 día</th><th>5 días</th><th>20 días</th><th>Fecha</th></tr></thead><tbody>'+d.tape.map(t=>'<tr><td><button class="link" data-s="'+t.s+'">'+t.name+' ↗</button></td><td>'+fmt(t.level,t.s==='EURUSD=X'?4:2)+(t.s==='^TNX'?' %':'')+'</td><td>'+pct(t.day)+'</td><td>'+pct(t.week)+'</td><td>'+pct(t.month)+'</td><td>'+date(t.date)+'</td></tr>').join('')+'</tbody></table></div><p class="note">Variaciones relativas. SPY, QQQ, DIA, IWM, GLD, TLT y HYG son ETF de referencia. Los futuros pueden cambiar de contrato.</p></div><div>'+breadth()+(m?'<div class="card"><div class="tag">Reloj macro · '+esc(m.date)+'</div><h3 class="space">'+esc(m.phase)+'</h3><p class="note">Intensidad de la señal · '+esc(m.rating)+'. Estimación independiente del radar.</p>'+Object.entries(m.probs).map(([k,v])=>'<div class="line split">'+esc(k)+'<span class="num">'+fmt(100*v)+' %</span></div>').join('')+'<a class="link" href="https://perez849.github.io/reloj-inversion/">Abrir Reloj de Inversión ↗</a></div>':'')+'</div></div><div id="heat">'+heat()+'</div>'+turns()+'<section class="section">'+head('Catalizadores y agenda')+(d.news?.facts||[]).map(f=>'<details><summary>'+esc(f.titulo)+'</summary><p>'+esc(f.detalle)+'</p><p>'+esc(f.efecto)+'</p></details>').join('')+'<div class="actions space"><a class="link" href="https://www.bls.gov/schedule/news_release/">Empleo e inflación ↗</a><a class="link" href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm">Reuniones de la Fed ↗</a><a class="link" href="https://www.bea.gov/news/schedule">PIB y PCE ↗</a></div></section>'
}
function matches(q,r){return (r.s+' '+r.group+' '+r.name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim())}
function results(){
 let a=d.rows.filter(r=>matches(query,r)&&(!onlyFav||watch.has(r.s))&&(!group||r.group===group)&&(filter==='Todo'||filter===r.kind||filter==='Selección'&&r.pick))
 a.sort((a,b)=>sort==='volatility'?a[sort]-b[sort]:(b[sort]??-999)-(a[sort]??-999))
 return '<div class="split"><span class="tag">'+a.length+' activos</span><button class="link" data-action="reset">Limpiar filtros</button></div>'+list(a,true)
}
function turns(){
 let moves=d.rows.filter(r=>r.kind==='ETF'&&r.week>0&&r.week>r.month&&r.turn>=.65).sort((a,b)=>b.turn-a.turn).slice(0,3)
 return '<div class="card space"><div class="split"><h3>Giros sectoriales</h3>'+tag('Exploración','warn')+'</div><p class="note">ETF que suben esta semana tras tres semanas negativas en conjunto, con aceleración en el 35 % superior del universo. Detectan un posible cambio de tendencia antes de la confirmación.</p>'+(moves.length?moves.map(r=>'<button class="line split" style="width:100%" data-s="'+r.s+'"><span>'+r.s+' · '+esc(r.group)+'</span><span class="num">'+pct((1+r.month)/(1+r.week)-1)+' → '+pct(r.week)+' ↗</span></button>').join(''):'<p>Sin giros que cumplan las tres condiciones en esta edición.</p>')+'</div>'
}
function radar(){
 const options=(pairs,key)=>Object.entries(pairs).map(([v,n])=>'<option value="'+esc(v)+'" '+(key===v?'selected':'')+'>'+esc(n)+'</option>').join('')
 return title('Radar de oportunidades',d.rows.length+' de '+d.total+' activos · Horizonte de 15 sesiones · Precios en USD. Toca un nombre para ver la tesis y los riesgos.')+'<div class="split">'+toggle('filter',['Todo','Selección','Acción','ETF'],filter)+'<button class="secondary '+(onlyFav?'active':'')+'" data-action="marks">'+(onlyFav?'★':'☆')+' Favoritos ('+watch.size+')</button></div><div class="tools"><input type="search" aria-label="Buscar en radar" id="query" placeholder="Ticker, empresa o sector" value="'+esc(query)+'"><select id="group" aria-label="Sector">'+options({'':'Todos los sectores',...Object.fromEntries([...new Set(d.rows.map(r=>r.group))].sort().map(v=>[v,v]))},group)+'</select><select id="sort" aria-label="Ordenar por">'+options({score:'Mayor puntuación',combined:'Modelo combinado',turn:'Aceleración',day:'Variación diaria',week:'Última semana',month:'Último mes',volatility:'Menor volatilidad',delta:'Mejora de puntuación'},sort)+'</select></div><div class="card" id="results">'+results()+'</div>'
}
function graph(lines,dates,labels,interactive=false){
 let values=lines.flat().concat([100]),lo=Math.min(...values),hi=Math.max(...values),range=hi-lo||1
 let colors=['#e5bf7d','#75d9b4','#91a9e3','#e59282'],n=dates.length
 let x=i=>50+543*i/Math.max(n-1,1),y=v=>188-169*(v-lo)/range
 let out='<svg viewBox="0 0 605 224" role="img" aria-label="Evolución en base 100">'
 for(let i=0;i<5;i++){
  let v=lo+range*i/4
  out+='<path d="M50 '+y(v)+'h543" stroke="#324940" stroke-dasharray="3 4"/><text x="43" y="'+(y(v)+4)+'" text-anchor="end" fill="#abc0b6" font-size="12">'+fmt(v,0)+'</text>'
 }
 for(let i=0;i<=4;i++){
  const j=Math.round(i*(n-1)/4)
  out+='<text x="'+x(j)+'" y="214" text-anchor="'+(i===4?'end':i===0?'start':'middle')+'" font-size="12" fill="#abc0b6">'+date(dates[j])+(n>30&&dates[0].slice(0,4)!==dates.at(-1).slice(0,4)?' '+dates[j].slice(2,4):'')+'</text>'
 }
 lines.forEach((v,k)=>out+='<polyline stroke-linejoin="round" fill="none" stroke="'+colors[k]+'" stroke-width="'+(k===0?2.8:1.75)+'" points="'+v.map((q,i)=>x(i).toFixed(2)+','+y(q).toFixed(2)).join(' ')+'"/>')
 return '<div class="legend">'+labels.map((l,i)=>'<span style="color:'+colors[i]+'">● '+esc(l)+'</span>').join('')+'</div><div class="chart" '+(interactive?'id="plot"':'')+'>'+out+'<path id="pointer" stroke="#bacbc0" opacity=".65"/></svg></div>'
}
function tracking(){
 let p=d.tracking.positions,done=p.filter(x=>x.closed),ongoing=p.filter(x=>!x.closed),snaps=[...d.tracking.snapshots].reverse()
 let average=k=>done.reduce((sum,r)=>sum+r[k],0)/done.length
 let a=snaps[0],b=snaps[1],diff=(one,two)=>one.picks.filter(s=>!two.picks.includes(s)).join(', ')||'—'
 return title('Seguimiento','Registro prospectivo desde la publicación. Las ideas intradía pueden cambiar antes del cierre.')+
 '<div class="card">'+head('Desde la edición anterior')+(b?'<div class="text">Entran <b class="up">'+diff(a,b)+'</b> &nbsp; · &nbsp; Salen <b class="down">'+diff(b,a)+'</b><br>'+time(b.stamp)+' → '+time(a.stamp)+'</div>':'<p>Primera edición registrada.</p>')+
 '<div class="table space"><table><thead><tr><th>Hora en Madrid</th><th>Estado</th><th>Selección</th><th>Modelo</th></tr></thead><tbody>'+snaps.map(s=>'<tr><td>'+time(s.stamp)+'</td><td>'+(s.confirmed?'Cierre':'Provisional')+'</td><td>'+s.picks.map(t=>pick(t)?'<button data-s="'+t+'" class="link">'+t+'</button>':t).join(' · ')+'</td><td>'+(s.route||'Combinado')+'</td></tr>').join('')+'</tbody></table></div></div>'+
 '<div class="card">'+head('Cartera simulada','<button class="link" data-action="csv">Exportar CSV ↓</button>')+
 '<div class="stats">'+stat('En seguimiento',ongoing.length)+stat('Cerradas',done.length)+stat('Rentabilidad media',done.length?pct(average('net')):'—')+'</div>'+
 (p.length?'<div class="table"><table><thead><tr><th>Valor</th><th>Señal</th><th>Entrada</th><th>Sesiones</th><th>Neto</th><th>vs. '+d.ref+'</th><th>Estado</th></tr></thead><tbody>'+[...p].reverse().map(r=>'<tr><td>'+r.s+'</td><td>'+r.signal+'</td><td>'+(r.entry||'Pendiente')+'</td><td>'+(r.age||0)+' / 15</td><td>'+(r.age?pct(r.net):'—')+'</td><td>'+(r.age?pct(r.net-r.ref):'—')+'</td><td>'+(r.missing?'Sin actualizar':r.closed?'Cerrada':'Abierta')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="empty">Todavía no hay señales confirmadas al cierre.</p>')+
 '<p class="note">Entrada teórica en la apertura posterior a la señal y salida al cierre de la sesión 15. Coste total estimado de 20 puntos básicos. Cada valor tiene una sola posición simultánea. Las medias cuentan operaciones cerradas, sin ponderar por capital.</p></div><div class="card">'+head('Mis favoritos',go('Radar','Explorar'))+(watch.size?list(d.rows.filter(r=>watch.has(r.s)),true):'<p>Usa la estrella junto a un activo para guardarlo en este navegador.</p>')+'</div>'
}
function model(){
 const r=d.report, a=r.periods, last=r.curve.at(-1), names=['Selección',d.ref,'Tendencia sin filtros','Combinado'],n=a.reduce((q,x)=>q+x.syms.length,0),wins=a.reduce((q,x)=>q+x.wins,0)
 const dates=[...a.map(x=>x.date),r.end]
 const explain=[
 ['Qué decide el modelo','Compara la fuerza de 20 y 60 sesiones, con pesos del 35 % y 65 %, dividida por la volatilidad diaria de 20 sesiones. La vía de tendencia ordena ese cociente por percentil. El 100 corresponde al primer puesto. No representa una probabilidad de ganar.'],
 ['Cuándo interviene el aprendizaje automático','Ridge y árboles de gradiente estiman una combinación del exceso frente a '+d.ref+' (70 %) y retorno neto (30 %), recortada a ±20 %. Usan 13 variables, incluidas beta, amplitud, presión de volumen, cambio de ritmo y comportamiento residual. La puntuación combinada agrega percentiles de árboles (27 %), Ridge (23 %), tendencia (13 %), fuerza relativa (12 %), aceleración (9 %), flujo (8 %), compresión y resistencia (4 % cada una).'],
 ['Cómo se elige entre ambos','Para dar prioridad al combinado se exigen al menos 12 tramos anteriores. Se miran hasta 16, omitiendo el más reciente. Su ventaja media frente al mayor entre cero y la media de SPY y tendencia sin filtros debe superar un error estándar. En '+a.filter(x=>x.route==='Combinado').length+' de '+a.length+' tramos se usó el combinado. Es una regla experimental.'],
 ['Qué puede vetar una señal','Se exige puntuación ≥66, cotizar sobre la media de 50 sesiones, batir a la referencia en 20 sesiones, volatilidad anualizada inferior al 65 %, subida semanal inferior a 4,5 veces la volatilidad diaria y amplitud mínima del 25 %. El combinado exige además previsión media positiva. Máximo cuatro ideas, una por grupo y correlación absoluta de 60 sesiones inferior a 0,78. Puede quedarse en efectivo.'],
 ['Cómo se simula','Entrenamiento móvil de hasta 756 sesiones. La última etiqueta termina antes del periodo evaluado. Se reentrena cada 60 sesiones en la prueba y en cada edición para el radar. Cada 15 sesiones se equiponderan los seleccionados desde la siguiente apertura al cierre de la sesión 15, descontando 0,20 % de coste completo. La referencia usa las mismas ventanas sin costes. Tendencia sin filtros toma los cuatro primeros por tendencia. El dinero sin posiciones rinde cero.'],
 ['Qué queda fuera de la prueba','Universo actual y filtro de liquidez actual, con sesgo de supervivencia. Se revisó el diseño tras analizar una simulación preliminar. La evaluación histórica es exploratoria. Los precios recogen desdoblamientos, sin dividendos, impuestos ni conversión a euros. La caída máxima se mide al final de cada bloque y puede infravalorar las pérdidas intermedias. Las señales diarias se solapan y se evalúan aparte en Seguimiento.'],
 ['Fuentes y actualizaciones','Precios de Yahoo Finance y cálculos propios. El contexto macro y la crónica proceden de Reloj de Inversión y VP Scanner, con sus respectivas fechas. GitHub Actions programa tres ediciones de lunes a viernes a las 08:17, 16:17 y 23:17 de Madrid. Pueden llegar con retraso. La señal provisional incluye la barra parcial, cuyo volumen aún está incompleto.']
 ]
 return title('El modelo, a prueba',date(a[0].date,true)+' — '+date(r.end,true)+' · '+a.length+' tramos sin solapamiento · USD')+
 '<div class="card">'+head('Resultados históricos',tag('Simulación','warn'))+
 '<p>La selección '+(last[0]>last[1]?'superó a ':'quedó por debajo de ')+d.ref+' en '+fmt(Math.abs(last[0]-last[1])*100,1)+' puntos acumulados. '+(r.ci[0]<=0&&r.ci[1]>=0?'No hay evidencia clara de ventaja frente al índice.':'La diferencia histórica puede no persistir.')+'</p>'+
 '<div class="stats">'+stat('Selección neta',pct(last[0]-1))+stat('Referencia · '+d.ref,pct(last[1]-1))+stat('Aciertos',n?fmt(100*wins/n)+' %':'—')+'</div>'+
 '<div class="chartbox">'+graph(names.map((_,k)=>r.curve.map(v=>v[k]*100)),dates,names)+'</div><div class="table"><table><thead><tr><th>Estrategia</th><th>Acumulado</th><th>Caída máxima</th></tr></thead><tbody>'+names.map((x,j)=>'<tr><td>'+x+'</td><td>'+pct(last[j]-1)+'</td><td>'+pct(r.drawdown[j])+'</td></tr>').join('')+'</tbody></table></div>'+
 '<p class="note">'+wins+' de '+n+' posiciones con beneficio. Intervalo exploratorio del 95 % para el exceso medio por tramo frente a '+d.ref+' entre '+signed(100*r.ci[0],2)+' y '+signed(100*r.ci[1],2)+' puntos. Remuestreo de 2.000 series por bloques de tres tramos. La muestra y la selección del universo limitan la inferencia.</p></div>'+
 '<div class="card">'+head('Reglas y límites')+explain.map(([k,v])=>'<details><summary>'+k+'</summary><p>'+v+'</p></details>').join('')+'</div>'+
 '<div class="card">'+head('Cada periodo')+'<div class="table"><table><thead><tr><th>Fecha de señal</th><th>Selección</th><th>Neto</th><th>'+d.ref+'</th><th>Exceso</th></tr></thead><tbody>'+[...a].reverse().map(v=>'<tr><td>'+v.date+'</td><td>'+(v.syms.join(' · ')||'Liquidez')+'</td><td>'+pct(v.net)+'</td><td>'+pct(v.ref)+'</td><td>'+pct(v.net-v.ref)+'</td></tr>').join('')+'</tbody></table></div></div>'
}
const dialog=$('#detail'),body=$('#body')
function modal(html){
 body.innerHTML=html
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
function search(){
 modal('<h3 class="modalhead">Buscar un activo</h3><input class="search" type="search" placeholder="Nombre, ticker o sector" aria-label="Buscar" id="find"><div id="found">'+list(ordered().slice(0,7))+'</div>')
 $('#find').focus()
}
function reason(r){
 let lead=r.excess>0?'supera a ':'queda por debajo de '
 return esc(r.name)+' '+lead+d.ref+' en '+fmt(Math.abs(r.excess)*100,2)+' puntos a 20 sesiones. Cotiza un '+fmt(100*Math.abs(r.above),1)+' % '+(r.above>0?'por encima':'por debajo')+' de la media de 50 sesiones. '+(r.turn>.75?'El impulso semanal está entre los más fuertes del universo.':r.turn<.25?'El impulso semanal se ha debilitado frente al ritmo mensual.':'La aceleración semanal está en la zona intermedia.')+' '+(r.rawflow>0?'Los cierres ponderados por volumen se concentran en la mitad superior del rango diario.':'La presión de volumen no confirma una acumulación clara.')
}
function detail(s){
 let r=pick(s)||index(s)
 if(!r)return
 asset=s
 let isStock=!!r.kind,dates=(isStock?d.dates:r.dates).slice(-periodAsset),series=[r.line],labels=[s]
 if(isStock){series.push(ref().line);labels.push(d.ref)}
 series=series.map(a=>a.slice(-periodAsset)).map(a=>a.map(v=>v*100/a[0]))
 let factors={trend:'Tendencia ajustada por riesgo',relative:'Fuerza relativa',turn:'Aceleración',flow:'Presión de volumen',squeeze:'Compresión de volatilidad',resilience:'Resistencia frente al mercado'}
 modal('<div class="modalhead"><div class="tag">'+(r.kind?esc(r.kind)+' · '+esc(r.group):'Mercado')+' · '+date(r.date||d.date)+'</div><h2>'+esc(r.name)+' <i class="gold">'+esc(s)+'</i></h2><div class="split">'+(isStock?tag(r.pick?(d.stage==='Cierre'?'Señal al cierre':'Candidato provisional'):'Vigilancia',r.pick?'':'warn')+star(s):'<span class="num">'+fmt(r.level,2)+'</span>')+'</div></div>'+
 '<div class="stats">'+stat('Día',pct(r.day,2))+stat('5 sesiones',pct(r.week,2))+stat('20 sesiones',pct(r.month,2))+'</div>'+
 '<div class="split">'+toggle('range',['1S','1M','3M'],{6:'1S',21:'1M',64:'3M'}[periodAsset])+'<small>Base 100 · desliza sobre el gráfico</small></div><div class="chartbox">'+graph(series,dates,labels,true)+'<div class="chartoutput" id="readout"></div></div>'+
 (isStock?(r.price?'<div class="stats">'+stat('Último · USD',fmt(r.price,2))+stat('Media 50',fmt(r.average,2))+stat('Máx. 20 previas',fmt(r.resistance,2))+'</div>':'')+'<h3>Por qué aparece</h3><p class="note">'+reason(r)+'</p><div class="stats">'+stat('Puntos',fmt(r.score))+stat('Vol. anual',fmt(r.volatility*100)+' %')+stat('Beta 60 días',fmt(r.beta,2))+'</div>'+
 '<h4>'+(r.reasons.length?'Filtros que no supera':'Riesgo de la tesis')+'</h4><p class="note">'+(r.reasons.length?esc(r.reasons.join(' · '))+'. ':'Perder la media de 50 sesiones o dejar de superar al índice a 20 sesiones la sacaría de la selección. ')+'El mínimo de las últimas 10 sesiones está a '+pc(r.support,2)+' del último precio'+(r.price?' (≈ '+fmt(r.price*(1+r.support),2)+' USD)':'')+'. Este nivel es una referencia de riesgo, no una orden automática.</p>'+
 '<h4 class="space">Posición relativa en el universo</h4><p class="note">Percentiles del 0 al 100. Un rango alto indica mayor intensidad del factor.</p>'+Object.entries(factors).map(([k,l])=>'<div class="line split"><span>'+l+'</span><span class="score">'+fmt(100*r[k],0)+'<span class="track"><span style="width:'+100*r[k]+'%"></span></span></span></div>').join('')+
 '<p class="note">Modelo combinado · '+fmt(r.combined)+' puntos. '+(r.linear*r.trees<0?'El modelo lineal y los árboles discrepan sobre el signo.':'El modelo lineal y los árboles coinciden en el signo.')+(r.delta!=null?' Cambio desde la edición anterior de '+signed(r.delta)+' puntos en el modelo activo.':'')+'</p><div class="actions">'+go('Modelo','Ver validación')+'<a class="link" href="https://finance.yahoo.com/quote/'+encodeURIComponent(r.s)+'/">Cotización y noticias ↗</a></div>':'<p class="note">Última observación del '+date(r.date,true)+'. Fuente de precios · Yahoo Finance.</p>'))
 let plot=$('#plot')
 function cursor(i){
  $('#readout').textContent=date(dates[i])+' · '+series.map((v,k)=>labels[k]+' '+pc(v[i]/100-1,2)).join('  /  ')
  $('#pointer').setAttribute('d','M'+(50+543*i/(dates.length-1))+' 14V191')
 }
 cursor(dates.length-1)
 plot.onpointermove=e=>{let b=plot.getBoundingClientRect();cursor(Math.max(0,Math.min(dates.length-1,Math.round(((e.clientX-b.left)*605/b.width-50)/543*(dates.length-1)))))}
}
function csv(){
 let fields=['s','signal','score','entry','asof','age','net','ref','closed','missing']
 let text=[fields.join(','),...d.tracking.positions.map(r=>fields.map(k=>r[k]??'').join(','))].join('\n')
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));a.download='saints-'+d.date+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function render(){
 $('#nav').innerHTML=tabs.map(t=>'<button data-tab="'+t+'" '+(section===t?'class="active" aria-current="page"':'')+'>'+t+'</button>').join('')
 tape()
 const stale=Date.now()-Date.parse(d.stamp)>12*36e5
 main.innerHTML=(stale?'<div class="warning">Última edición disponible · '+time(d.stamp)+'. Han pasado más de 12 horas. <a href="https://github.com/Perez849/vpscanner/actions/workflows/saints.yml">Consultar actualización ↗</a></div>':'')+({Portada:front,Mercados:markets,Radar:radar,Seguimiento:tracking,Modelo:model})[section]()
}
function route(tab){
 if(dialog.open)dialog.close()
 section=tab
 if(location.hash!=='#'+tab)history.pushState(null,'','#'+tab)
 render();scrollTo(0,0)
}
function reset(){onlyFav=false;query=group='';sort='score';filter='Todo'}
document.addEventListener('click',e=>{
 let button=e.target.closest('button')
 if(e.target===dialog&&e.clientX!==0){
  let b=dialog.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()
 }
 if(!button||!d)return
 let v=button.dataset
 if(v.tab){if(v.tab==='Radar')reset();route(v.tab)}
 if(v.s){periodAsset=21;detail(v.s)}
 if(v.star){
  if(watch.has(v.star))watch.delete(v.star);else watch.add(v.star)
  try{localStorage.setItem('saints-watch',JSON.stringify([...watch]))}catch{}
  button.outerHTML=star(v.star)
  render()
 }
 if(v.action==='search')search()
 if(v.action==='close')dialog.close()
 if(v.action==='csv')csv()
 if(v.action==='favorites'){reset();onlyFav=true;route('Radar')}
 if(v.action==='marks'){onlyFav=!onlyFav;render()}
 if(v.action==='reset'){reset();render()}
 if(v.filter){filter=v.filter;render()}
 if(v.mini){mini=v.mini;render()}
 if(v.range){periodAsset={'1S':6,'1M':21,'3M':64}[v.range];detail(asset)}
 if(v.period){period={'1 día':'day','5 días':'week','20 días':'month'}[v.period];$('#heat').innerHTML=heat(section==='Portada'?7:100)}
})
document.addEventListener('input',e=>{
 if(e.target.id==='query'){query=e.target.value;$('#results').innerHTML=results()}
 if(e.target.id==='find')$('#found').innerHTML=list(d.rows.filter(r=>matches(e.target.value,r)).slice(0,12))
})
document.addEventListener('change',e=>{
 if(e.target.id==='group')group=e.target.value
 if(e.target.id==='sort')sort=e.target.value
 if($('#results'))$('#results').innerHTML=results()
})
document.addEventListener('keydown',e=>{if(d&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}})
addEventListener('popstate',()=>{if(!d)return;section=tabs.find(t=>location.hash==='#'+t)||'Portada';dialog.close();render()})
async function load(){
 let local=window.SAINTS_EDITION
 let sources=local?[]:['saints/latest.json',raw]
 if(!d&&local){d=local;section=tabs.find(t=>location.hash==='#'+t)||'Portada';render()}
 await Promise.allSettled(sources.map(async url=>{
  let res=await fetch(url+'?v='+Math.floor(Date.now()/120000),{cache:'no-store',signal:AbortSignal.timeout(13000)})
  if(!res.ok)return
  let value=await res.json()
  if(value.version!==2||!value.rows?.length||!value.route||!value.tape.some(x=>x.s===value.ref))return
  if(!d||Date.parse(value.stamp)>Date.parse(d.stamp)){
   if(dialog.open)return
   d=value
   section=tabs.find(t=>location.hash==='#'+t)||'Portada'
   render()
  }
 }))
 if(!d)main.innerHTML='<div class="empty">No se ha podido cargar la edición. <button class="link" onclick="load()">Reintentar</button></div>'
}
load()
setInterval(()=>{if(!document.hidden&&!dialog.open)load()},300000)
