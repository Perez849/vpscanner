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
// Cada crónica pertenece a una franja de Madrid, aunque la última sesión sea anterior.
const editionsBySlot=new Map()
const madridDay=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'})
const madridMinute=t=>{
 const [h,m]=new Date(t).toLocaleTimeString('en-GB',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).split(':')
 return Number(h)*60+Number(m)
}
function slotKey(label,stamp){
 const t=Date.parse(stamp)
 if(!Number.isFinite(t))return ''
 const minute=madridMinute(t)
 if(label==='Al cierre'&&minute<2*60+17)return madridDay(t-3*3600000)+'|'+label
 const hour=({Morning:8,Intradiario:16,'Al cierre':23})[label]
 if(!Number.isInteger(hour)||minute<hour*60+17||minute>=({8:16*60+17,16:23*60+17,23:24*60})[hour])return ''
 return madridDay(t)+'|'+label
}
function storyFor(a){return editionsBySlot.get(slotKey(a.label,a.stamp))}
function acceptEditorial(data){
 if(data?.version!==1||!Array.isArray(data.items))return false
 let changed=false
 const valid=(s,n)=>typeof s==='string'&&s.trim().length&&s.length<=n
 const safeLink=s=>{
  if(!valid(s?.name,90)||!valid(s.url,2048)||!/^https:\/\//.test(s.url))return false
  try{const u=new URL(s.url);return u.hostname.includes('.')&&!u.username&&!u.password}catch{return false}
 }
 for(const x of data.items.slice(-16)){
  if(!valid(x?.updated,40)||!valid(x.day,10)||!valid(x.label,15)||!/(Z|[+-]\d\d:\d\d)$/.test(x.updated))continue
  const key=slotKey(x.label,x.updated)
  if(key!==x.day+'|'+x.label||Date.parse(x.updated)>Date.now())continue
  if(!valid(x.title,110)||!valid(x.lead,420)||!valid(x.watch,600))continue
  if(!Array.isArray(x.paragraphs)||x.paragraphs.length<2||x.paragraphs.length>5||!x.paragraphs.every(p=>valid(p,850)))continue
  if(!Array.isArray(x.sources)||x.sources.length<2||x.sources.length>4||!x.sources.every(safeLink)||new Set(x.sources.map(s=>s.url)).size!==x.sources.length)continue
  const prev=editionsBySlot.get(key)
  if(prev&&Date.parse(prev.updated)>=Date.parse(x.updated))continue
  editionsBySlot.set(key,x)
  changed=true
 }
 return changed
}
function dispatches(x){
 if(!x)return ''
 return '<section class="dispatch">'+x.paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')+
 '<aside><div class="tag">Qué vigilar</div><p>'+esc(x.watch)+'</p></aside>'+
 '<div class="dispatchMeta"><span>Fuentes</span>'+x.sources.map(s=>'<a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.name)+' ↗</a>').join('')+'</div></section>'
}
function hero(){
 const a=currentBrief(),story=storyFor(a)
 const title=story?.title||a.title.replace('Una subida amplia, una recuperación incompleta','Rebote amplio, recuperación incompleta')
 return '<section class="hero daily"><div class="art">'+(cacheArt??=skyline())+'</div><div class="copy"><div class="kicker">'+esc(a.label)+' &nbsp; / &nbsp; '+time(a.stamp)+'</div><h1>'+headline(title)+'</h1><p>'+esc(story?.lead||a.lead)+'</p>'+(story?'<div class="storyTime">Crónica actualizada · '+time(story.updated)+'</div>':'')+'<div class="actions"><button class="primary" data-tab="Mercados">Leer la crónica <span>→</span></button><button class="link" data-tab="Radar">Explorar el radar ↗</button></div></div></section>'
}
function front(){
 if(!view)view=homeModel()
 return (Plan.subscribed()?Plan.teaser()+hero():hero()+Plan.teaser())+'<section id="board">'+board()+'</section>'
}
function reading(){
 const archive=[...(d.briefs||[])].reverse()
 const key=r=>[r.stamp,r.session,r.label].join('|')
 const a=archive.find(r=>key(r)===briefChoice)||currentBrief()
 const story=storyFor(a)
 const older=key(a)!==key(currentBrief())
 const picker=archive.length>1?'<select id="editionPicker" aria-label="Ediciones anteriores">'+archive.map((x,i)=>'<option value="'+esc(key(x))+'" '+(key(a)===key(x)?'selected':'')+'>'+(i?'':'Última · ')+esc(x.label)+(x.label==='Cierre recuperado'?' del '+date(x.session)+' · publicado':'')+' · '+time(x.stamp).replace(' Madrid','')+'</option>').join('')+'</select>':''
 const block=p=>'<section><h2>'+esc(p.title)+'</h2><p>'+esc(p.text)+'</p>'+(!older?'<div class="quotes">'+p.syms.map(s=>{
  const x=index(s)||pick(s)
  return x&&(!x.date||x.date===(p.quoteDay||(p.title==='Antes de la apertura'?new Date(a.stamp).toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'}):a.session)))?'<button data-s="'+esc(s)+'">'+esc(x.s)+' '+pct(x.day,2)+' ↗</button>':''
 }).join('')+'</div>':'')+'</section>'
 return '<article class="morning"><div class="split"><div class="kicker">'+esc(a.label)+' · Publicado el '+time(a.stamp)+'</div>'+picker+'</div>'+
 (older?'<div class="warning">Edición archivada. Las cotizaciones de la cabecera corresponden a la edición actual. <button data-latest="1" class="link">Volver a la última</button></div>':'')+
 '<h1>'+esc(story?.title||a.title)+'</h1><p class="standfirst">'+esc(story?.lead||a.lead)+'</p>'+
 '<div class="byline">THE MANY SAINTS OF WALL ST. &nbsp; / &nbsp; '+(story?'Crónica actualizada · '+time(story.updated):'Última sesión de EE. UU. incluida · '+date(a.session,true))+'</div>'+
 dispatches(story)+
 (story?'<details class="marketNotes"><summary>Datos de la edición · '+time(a.stamp)+'</summary><section><h2>'+esc(a.title)+'</h2><p>'+esc(a.lead)+'</p></section>':'')+
 a.parts.map(block).join('')+(story?'':'<aside><div class="tag">Qué vigilar</div><p>'+esc(a.watch)+'</p></aside>')+
 '<div class="note">Cálculos propios con precios de Yahoo Finance y Market History como respaldo. SPY, QQQ e IWM son ETF de referencia y pueden diferir de sus índices. La muestra incluye acciones y ETF, algunos con exposición común. Las cotizaciones pueden llevar retraso.</div>'+
 (story?'</details>':'')+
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
