const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
for(const n of ['delay','strategies'])vm.runInThisContext(fs.readFileSync('saints/'+n+'.js','utf8'))
const p=JSON.parse(fs.readFileSync('saints/latest.json')).plan
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
const example=Delay.years({days:['2025-12-30','2025-12-31','2026-01-02','2026-01-05'],spy:[100,110,115,121]},0,
 {curve:[100,120,90,132],book:[{start:2,move:{fees:23,orders:1}}]})
close(example[0].total,.2);close(example[1].total,.1);close(example[1].dd,-.25)
close(example[1].spy,.1);close(example[1].fees,23);close(example[0].fees,0)
const end=p.days.length-1,begin=p.days.findIndex(t=>t>='2020-01-01')
for(const route of [...Strategies.routes,'Adaptativo','Tendencia']){
 const c={route,cash:30000,rate:.2,minEUR:23,flat:0,lag:1,parts:1,limit:0}
 for(let i=0;i<15;i++){
  const a=begin+i
  const x=Strategies.routes.includes(route)?Strategies.simulate(p,c,a,end,route):Delay.portfolio(p,c,{start:p.days[a],end:p.days[end]},1,1)
  const rows=Delay.years(p,a,x)
  close(rows.reduce((v,r)=>v*(1+r.total),1),1+x.total)
  close(rows.reduce((v,r)=>v*(1+r.spy),1),p.spy[end]/p.spy[a])
  close(rows.reduce((v,r)=>v+r.fees,0),x.fees)
  close(rows.reduce((v,r)=>v+r.orders,0),x.orders)
  assert.equal(rows.at(-1).last,x.curve.at(-1))
  assert.equal(rows[0].from,a)
  for(let j=1;j<rows.length;j++)assert.equal(rows[j].first,rows[j-1].last)
 }
}
console.log('105 curvas continuas conciliadas con sus años, saldos, órdenes, gastos y SPY')
