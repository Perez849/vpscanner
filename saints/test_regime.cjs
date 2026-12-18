const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
vm.runInThisContext(fs.readFileSync('saints/regime.js','utf8'))
const d=JSON.parse(fs.readFileSync('saints/latest.json')),p=d.plan,r=d.reports.recent
const lab=Regime.construct(p)
for(const name of ['Adaptativo','Tendencia']){
 for(let offset=0;offset<15;offset++){
  const out=lab.audit(r.start,p.days.at(-1),name,offset)
  assert.ok(Math.abs(out.base-r.stats[name].paths[offset])<1e-5)
  assert.ok(out.wins<=out.signals&&out.signals<=out.n)
 }
}
for(let i=p.days.indexOf(r.start);i<p.days.length;i+=15){
 const past={days:p.days.slice(0,i+1),spy:p.spy.slice(0,i+1),paths:{}}
 for (const [k,v] of Object.entries(p.paths))past.paths[k]=v.slice(0,i-15)
 const s=lab.decide(i)
 assert.deepEqual(Regime.construct(past).decide(i),s)
 assert.ok(!s.until||s.until<p.days[i])
 if(s.pick)assert.ok(s.n>=12&&Math.max(s.wins,s.loss)/s.n>=.60)
}
global.d=d
for(const [offset,signal,entry] of [[0,2,3],[3,5,8]]){
 const html=historicalDates({start:'2024-01-02'},offset)
 assert.ok(html.includes(' '+signal+' ene 2024')&&html.includes(' '+entry+' ene 2024'))
}
console.log('Selector · 15 calendarios por modelo, cortes históricos y fechas D+0 y D+3 verificados')
