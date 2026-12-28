// Cabecera de cinco destinos. Conserva los enlaces a las vistas históricas.
const mainSections={Portada:'Hoy',Mercados:'Morning',Radar:'Radar',Plan:'Mi plan',...(typeof Strategies==='undefined'?{}:{Experimental:'Experimental'})}
let briefChoice='',marketPage='Crónica'
function navigation(){
 const active=['Seguimiento','Modelo'].includes(section)?'Plan':section
 return Object.entries(mainSections).map(([k,name])=>'<button data-tab="'+k+'" '+(active===k?'class="active" aria-current="page"':'')+'>'+name+'</button>').join('')
}
function myLinks(){
 return '<div class="chapters">'+[['Plan','Comparar planes'],['Seguimiento','Mi historial'],['Modelo','Modelos y pruebas']].map(([k,v])=>'<button data-tab="'+k+'" class="'+(k===section?'active':'')+'">'+v+'</button>').join('')+'</div>'
}
function currentBrief(){
 return d.briefs?.at(-1)||{title:'La sesión en cifras',label:d.stage,session:d.date,stamp:d.stamp,lead:'SPY registra '+pc(ref().day,2)+'. Suben '+d.rows.filter(x=>x.day>0).length+' de los '+d.rows.length+' activos del radar.',parts:[],watch:'La crónica completa estará disponible con la siguiente edición.'}
}
function headline(t){
 const words=t.split(' '),m=words.findIndex((w,i)=>words.slice(0,i+1).join(' ').length>=t.length*.44)
 return esc(words.slice(0,m+1).join(' '))+'<br><i>'+esc(words.slice(m+1).join(' '))+'</i>'
}
// Nota editorial posterior, separada del texto automático y de la hora original.
const editorialNotes=[{
 edition:'2026-12-28T07:17+00:00',label:'Morning',source:'Casa Blanca',
 at:'2026-12-24T17:30:00Z',url:'https://www.whitehouse.gov/fact-sheets/2026/12/fact-sheet-president-donald-j-trump-protects-american-workers-from-the-corporate-offshoring-of-white-collar-jobs/',
 title:'El riesgo que se esconde en un contrato a precio fijo',
 fact:'Trump ha pedido estudiar qué margen tiene el Gobierno para limitar el traslado de empleos de oficina al extranjero. El memorando incluye a contratistas y subcontratistas federales. Por ahora es un encargo de evaluación.',
 analysis:'Imagina dos consultoras con el mismo cliente público. Una factura por horas y puede renegociar tarifas. La otra prometió mantener un sistema durante cinco años por un precio cerrado. Si tuviera que trasladar trabajo a EE. UU. a un coste mayor, la segunda podría perder margen antes de poder subir precios.',
 watch:'La primera pista sería un cambio en los requisitos de las licitaciones federales. Para medir el impacto en una empresa habría que saber qué contratos están afectados, dónde trabaja su equipo y cuándo se renuevan.'
}]
function storiesFor(a){
 const notes=editorialNotes.filter(x=>x.edition===a.stamp&&x.label===a.label)
 const rows=Array.isArray(a.stories)?a.stories:notes
 return rows.filter(x=>x&&/^https:\/\/www\.(whitehouse\.gov|federalreserve\.gov|bls\.gov|ecb\.europa\.eu|bea\.gov)\//.test(x.url)&&Date.parse(x.at)<=Date.parse(a.stamp)&&Date.parse(a.stamp)-Date.parse(x.at)<=4*86400000).slice(0,2)
}
function dispatches(a){
 return storiesFor(a).map((x,i)=>{
  const source='<a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.source)+' ↗</a>'
  const text='<p>'+esc(x.fact)+'</p><p>'+esc(x.analysis)+'</p><p class="testcase"><b>Qué vigilar</b> '+esc(x.watch)+'</p>'
  const sign='<div class="dispatchMeta">'+source+'<span>'+time(x.at)+'</span></div>'
  return '<section class="dispatch"><div class="kicker">'+(x.edition?'Nota editorial posterior a la edición':'Contexto · '+(i+1))+'</div>'+
    (i?'<details><summary>'+esc(x.title)+'</summary>'+sign+text+'</details>':'<h2>'+esc(x.title)+'</h2>'+sign+text)+'</section>'
 }).join('')
}
function hero(){
 const a=currentBrief()
 const story=storiesFor(a)[0]
 const title=a.title.replace('Una subida amplia, una recuperación incompleta','Rebote amplio, recuperación incompleta')
 return '<section class="hero daily"><div class="art">'+(cacheArt??=skyline())+'</div><div class="copy"><div class="kicker">'+esc(a.label)+' &nbsp; / &nbsp; '+time(a.stamp)+'</div><h1>'+headline(title)+'</h1><p>'+esc(a.lead)+'</p>'+(story?'<button class="contextLink" data-tab="Mercados" data-story="1">En contexto · '+esc(story.title)+' ↗</button>':'')+'<div class="actions"><button class="primary" data-tab="Mercados">Leer la crónica <span>→</span></button><button class="link" data-tab="Radar">Explorar el radar ↗</button></div></div></section>'
}
function front(){
 if(!view)view=homeModel()
 return (Plan.subscribed()?Plan.teaser()+hero():hero()+Plan.teaser())+'<section id="board">'+board()+'</section>'
}
function reading(){
 const archive=[...(d.briefs||[])].reverse()
 const key=r=>[r.stamp,r.session,r.label].join('|')
 const a=archive.find(r=>key(r)===briefChoice)||currentBrief()
 const older=key(a)!==key(currentBrief())
 const picker=archive.length>1?'<select id="editionPicker" aria-label="Ediciones anteriores">'+archive.map((x,i)=>'<option value="'+esc(key(x))+'" '+(key(a)===key(x)?'selected':'')+'>'+(i?'':'Última · ')+esc(x.label)+(x.label==='Cierre recuperado'?' del '+date(x.session)+' · publicado':'')+' · '+time(x.stamp).replace(' Madrid','')+'</option>').join('')+'</select>':''
 const block=p=>'<section><h2>'+esc(p.title)+'</h2><p>'+esc(p.text)+'</p>'+(!older?'<div class="quotes">'+p.syms.map(s=>{
  const x=index(s)||pick(s)
  return x&&(!x.date||x.date===(p.quoteDay||(p.title==='Antes de la apertura'?new Date(a.stamp).toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'}):a.session)))?'<button data-s="'+esc(s)+'">'+esc(x.s)+' '+pct(x.day,2)+' ↗</button>':''
 }).join('')+'</div>':'')+'</section>'
 return '<article class="morning"><div class="split"><div class="kicker">'+esc(a.label)+' · Publicado el '+time(a.stamp)+'</div>'+picker+'</div>'+
 (older?'<div class="warning">Edición archivada. Las cotizaciones de la cabecera corresponden a la edición actual. <button data-latest="1" class="link">Volver a la última</button></div>':'')+
 '<h1>'+esc(a.title)+'</h1><p class="standfirst">'+esc(a.lead)+'</p>'+
 '<div class="byline">THE MANY SAINTS OF WALL ST. &nbsp; / &nbsp; Última sesión de EE. UU. incluida · '+date(a.session,true)+'</div>'+
 dispatches(a)+
 (storiesFor(a).length?'<p class="note">Las fuentes documentan los hechos. El posible impacto es una hipótesis y no demuestra qué ha movido la cotización.</p>':'')+
 a.parts.map(block).join('')+'<aside><div class="tag">Qué vigilar</div><p>'+esc(a.watch)+'</p></aside>'+
 '<div class="note">Crónica automática con cálculos propios y precios de Yahoo Finance, con Market History como respaldo. SPY, QQQ e IWM son ETF de referencia y pueden diferir de sus índices. La muestra incluye acciones y ETF, algunos con exposición común. Las cotizaciones pueden llevar retraso.</div>'+
 '<div class="actions space"><button class="primary" data-marketpage="Mercados">Ver las cifras actuales →</button>'+go('Radar','Explorar activos')+'</div></article>'
}
function markets(){
 const top='<div class="split readnav"><h2>Morning</h2>'+toggle('marketpage',['Crónica','Mercados','Sectores'],marketPage)+'</div>'
 return top+(marketPage==='Crónica'?reading():marketPage==='Sectores'?'<div id="heat">'+heat()+'</div>'+turns():marketData())
}
document.addEventListener('change',e=>{
 if(e.target.id==='editionPicker'){briefChoice=e.target.value;render();scrollTo(0,0)}
})
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.tab==='Mercados'){marketPage='Crónica';briefChoice='';if(b.dataset.story)requestAnimationFrame(()=>document.querySelector('.dispatch')?.scrollIntoView({block:'start'}))}
 if(b.dataset.marketpage||b.dataset.latest){
  if(b.dataset.latest)briefChoice=''
  else marketPage=b.dataset.marketpage
  render();scrollTo(0,0)
 }
})
