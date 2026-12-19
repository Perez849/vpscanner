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
function hero(){
 const a=currentBrief()
 const title=a.title.replace('Una subida amplia, una recuperación incompleta','Rebote amplio, recuperación incompleta')
 return '<section class="hero daily"><div class="art">'+(cacheArt??=skyline())+'</div><div class="copy"><div class="kicker">'+esc(a.label)+' &nbsp; / &nbsp; '+time(a.stamp)+'</div><h1>'+headline(title)+'</h1><p>'+esc(a.lead)+'</p><div class="actions"><button class="primary" data-tab="Mercados">Leer la crónica <span>→</span></button><button class="link" data-tab="Radar">Explorar el radar ↗</button></div></div></section>'
}
function front(){
 if(!view)view=Plan.strategy()==='Tendencia'?'Tendencia':'Selección'
 return (Plan.subscribed()?Plan.teaser()+hero():hero()+Plan.teaser())+'<section id="board">'+board()+'</section>'+
 '<details class="moreinfo"><summary>Riesgo e historial de la selección adaptativa</summary>'+changes()+overview()+'</details>'
}
function reading(){
 const archive=[...(d.briefs||[])].reverse()
 const a=archive.find(r=>r.stamp===briefChoice)||currentBrief()
 const older=a.stamp!==currentBrief().stamp
 const picker=archive.length>1?'<select id="editionPicker" aria-label="Ediciones anteriores">'+archive.map((x,i)=>'<option value="'+esc(x.stamp)+'" '+(a.stamp===x.stamp?'selected':'')+'>'+(i?'':'Última · ')+esc(x.label)+' · '+time(x.stamp).replace(' Madrid','')+'</option>').join('')+'</select>':''
 const block=p=>'<section><h2>'+esc(p.title)+'</h2><p>'+esc(p.text)+'</p>'+(!older?'<div class="quotes">'+p.syms.map(s=>{
  const x=index(s)||pick(s)
  return x?'<button data-s="'+esc(s)+'">'+esc(x.s)+' '+pct(x.day,2)+' ↗</button>':''
 }).join('')+'</div>':'')+'</section>'
 return '<article class="morning"><div class="split"><div class="kicker">'+esc(a.label)+' · '+time(a.stamp)+'</div>'+picker+'</div>'+
 (older?'<div class="warning">Edición archivada. Las cotizaciones de la cabecera corresponden a la edición actual. <button data-latest="1" class="link">Volver a la última</button></div>':'')+
 '<h1>'+esc(a.title)+'</h1><p class="standfirst">'+esc(a.lead)+'</p>'+
 '<div class="byline">THE MANY SAINTS OF WALL ST. &nbsp; / &nbsp; Sesión de EE. UU. del '+date(a.session,true)+'</div>'+
 a.parts.map(block).join('')+'<aside><div class="tag">Qué vigilar</div><p>'+esc(a.watch)+'</p></aside>'+
 '<div class="note">Crónica generada automáticamente con precios de Yahoo Finance y cálculos propios. SPY, QQQ e IWM representan a sus índices. La muestra incluye acciones y ETF, algunos con exposición común. Las cotizaciones pueden llevar retraso.</div>'+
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
 if(b.dataset.tab==='Mercados'){marketPage='Crónica';briefChoice=''}
 if(b.dataset.marketpage||b.dataset.latest){
  if(b.dataset.latest)briefChoice=''
  else marketPage=b.dataset.marketpage
  render();scrollTo(0,0)
 }
})
