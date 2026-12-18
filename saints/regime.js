// Laboratorio de regímenes. El resultado nunca se escribe en la configuración del plan.
const Regime=(()=>{
 const A='Adaptativo',T='Tendencia',H=15,history=1260,minObs=12
 const memo=new WeakMap()
 const mean=x=>x.reduce((a,b)=>a+b,0)/x.length
 function volatility(r){
  const m=mean(r)
  return Math.sqrt(r.reduce((a,x)=>a+(x-m)**2,0)/(r.length-1))
 }
 function construct(p){
  if(memo.has(p))return memo.get(p)
  const {days,paths,spy}=p
  const returns=spy.map((x,i)=>i?x/spy[i-1]-1:0)
  const states=days.map((day,i)=>{
   if(i<252)return null
   const high=spy[i]>mean(spy.slice(i-199,i+1))
   const noisy=volatility(returns.slice(i-19,i+1))>volatility(returns.slice(i-251,i+1))
   return {high,noisy,key:Number(high)*2+Number(noisy)}
  })
  // Los tramos de aprendizaje se anclan al primer cierre del histórico.
  const done=[]
  for(let i=0;i+H<days.length;i+=H){
   if(!states[i])continue
   const gap=(paths[A][i]?.[H-1]-paths[T][i]?.[H-1])/1e7
   if(Number.isFinite(gap))done.push({i,key:states[i].key,gap})
  }
  function decide(i){
   const state=states[i]
   if(!state)return {pick:null,n:0}
   const group=done.filter(t=>t.i+H<i&&t.i>=i-history&&t.key===state.key)
   const n=group.length,wins=group.filter(t=>t.gap>0).length,loss=group.filter(t=>t.gap<0).length
   const diff=n?mean(group.map(t=>t.gap)):0
   let pick=null
   if(n>=minObs){
    if(wins/n>=.60&&diff>0)pick=A
    if(loss/n>=.60&&diff<0)pick=T
   }
   return {state,pick,n,wins,loss,diff,until:n?days[group.at(-1).i+H]:null}
  }
  // 15 inicios. En ausencia de preferencia se mantiene el modelo anterior.
  function audit(start,end,initial,offset=0){
   const first=days.indexOf(start)+offset,last=days.indexOf(end)
   let base=1,other=1,cash=1,active=initial,turns=0,n=0,signals=0,wins=0,peak=1,drawdown=0
   for(let j=first;j+H<=last;j+=H){
    const vote=decide(j).pick
    if(vote){
     if(vote!==active)turns++
     active=vote
     signals++
     if(paths[vote][j][H-1]>paths[vote===A?T:A][j][H-1])wins++
    }
    const ratio=(name,k)=>1+paths[name][j][k]/1e7-.002
    for(let k=0;k<H;k++){
     const x=cash*ratio(active,k)
     peak=Math.max(peak,x)
     drawdown=Math.min(drawdown,x/peak-1)
    }
    cash*=ratio(active,H-1)
    base*=ratio(initial,H-1)
    other*=ratio(initial===A?T:A,H-1)
    n++
   }
   return {total:cash-1,base:base-1,other:other-1,drawdown,turns,n,signals,wins}
  }
  const lab={decide,audit}
  memo.set(p,lab)
  return lab
 }
 return {construct}
})()

// Esta vista solo lee la edición. No inserta órdenes ni cambia la estrategia seleccionada.
function regimePanel(){
 const p=d.plan,r=d.reports.recent
 if(!p?.paths||p.days.indexOf(r.start)<0)return ''
 const model=Regime.construct(p),i=p.days.length-1,now=model.decide(i)
 if(!now.state)return ''
 const test=['Adaptativo','Tendencia'].map(initial=>{
  const paths=Array.from({length:15},(_,j)=>model.audit(r.start,p.days[i],initial,j))
  return {initial,...paths[0],winsBoth:paths.filter(x=>x.total>Math.max(x.base,x.other)).length}
 })
 const a=test[0],b=test[1]
 const rows=test.map(x=>'<tr><td>'+x.initial+'</td><td>'+pct(x.base)+'</td><td>'+pct(x.total)+'</td><td>'+x.turns+'</td><td>'+x.winsBoth+' de 15</td></tr>').join('')
 const sample=now.n?'En '+now.n+' periodos anteriores de 15 sesiones con ese perfil, Adaptativo ganó '+now.wins+' veces y Tendencia '+now.loss+'. La diferencia media de Adaptativo frente a Tendencia fue de '+signed(now.diff*100,2)+' puntos.':'No se han observado suficientes casos anteriores.'
 const record=a.signals?'El selector identificó al ganador en '+a.wins+' de los '+a.signals+' periodos en que tomó partido. En los restantes '+(a.n-a.signals)+' mantuvo el modelo anterior.':'El selector no ha emitido preferencias en el periodo.'
 return '<section class="card space"><div class="split"><h3>¿Conviene cambiar de modelo?</h3>'+tag('Experimento','warn')+'</div>'+
 '<p class="note"><b class="gold">'+(now.pick?'La regla favorece a '+now.pick:'Sin preferencia clara')+'</b> · Datos al '+date(p.days[i],true)+'. '+(Math.max(a.total,b.total)<=Math.max(a.base,b.base)?'Desde 2024, el selector quedó por detrás del mejor modelo fijo en el calendario D+0. ':'')+'Tu plan conserva el modelo que elegiste.</p>'+
 '<details><summary>Ver la evidencia y los cambios simulados</summary>'+
 '<p>SPY está '+(now.state.high?'por encima':'por debajo o al nivel')+' de su media de 200 sesiones. Su volatilidad de 20 sesiones es '+(now.state.noisy?'mayor':'igual o inferior')+' a la de 252 sesiones. '+sample+' Estos recuentos no son probabilidades de éxito.</p>'+
 '<p><b>Prueba fija desde 2024 · D+0.</b> Del '+date(r.start,true)+' al '+date(r.end,true)+', un solo bloque. '+record+' SPY mantenido obtuvo '+pc(r.stats.SPY.total)+'.</p>'+
 '<div class="table"><table><thead><tr><th>Modelo inicial</th><th>Fijo</th><th>Con cambios</th><th>Cambios</th><th>Supera a ambos¹</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
 '<p>¹ Número de inicios en que el selector superó a los dos modelos fijos. Cada uno de los 15 calendarios acaba en su último bloque completo. Se solapan. Las demás cifras de la tabla corresponden al primer calendario. Se descuentan 0,20 % de ida y vuelta por posición, sin tarifa fija ni impuestos.</p>'+
 '<p>En cada cierre de señal se revisan hasta 1260 sesiones previas. Solo se usan bloques de 15 sesiones ya vencidos antes del cierre, sin solapar y con el mismo perfil de mercado. Se exige un mínimo de 12 ejemplos, ganar al menos el 60 % de ellos y tener mejor retorno medio. Si falta alguna condición se mantiene el modelo anterior. Las reglas se han diseñado después de ver el histórico y aún no están validadas en tiempo real.</p></details></section>'
}
function historicalDates(range,offset){
 const days=d.plan?.days
 const i=days?.indexOf(range.start)
 if(!(i>=0)||!days[i+offset+15])return ''
 const start=i+offset
 const day=j=>new Date(days[j]+'T12:00Z').toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Madrid'})
 return '<div class="audit space"><div class="tag">Solo simulación histórica · D+'+offset+'</div><p class="note">D+0 corresponde al '+day(i)+'. '+(offset?'D+'+offset+' vuelve a elegir los activos y desplaza todas las fechas posteriores. ':'')+'Tu calendario actual queda igual.</p></div><div class="plansteps">'+
  [['Lista al cierre',start],['Compra en apertura',start+1],['Venta al cierre',start+15]].map(([label,j])=>'<div><small>'+label+'</small><b>'+day(j)+'</b></div>').join('')+'</div>'
}
function signalLabel(s){
 const published=d.plan?.confirmed?.[d.date]
 const matches=['Adaptativo','Tendencia'].filter(m=>published?.[m]?.includes(s))
 if(matches.length)return 'Cierre · '+matches.join(' y ')
 return published?'Fuera del cierre':'Lista provisional'
}
function signalHint(route){
 const recorded=d.plan?.confirmed?.[d.date]?.[route]
 const day=date(d.date,true)
 if(recorded)return 'Lista confirmada de '+route+' del '+day+' · '+esc(recorded.join(' · '))+'. Solo se usa si ese cierre coincide con la fecha de señal de tu tramo.'
 if(d.stage==='Preapertura'||d.stage==='Último cierre')return 'Últimos precios del '+day+'. Sin lista confirmada para esa sesión. Consulta el calendario antes de interpretar este ranking.'
 return 'Lista provisional del '+day+'. Los precios y el volumen pueden cambiar hasta el cierre. La web espera al menos hasta las 16:20 de Nueva York para confirmar la lista. La edición de cierre está programada para las 23:17 de Madrid.'
}
