// Grabado vectorial de Manhattan. Las cotizaciones se dibujan por separado.
function skyline(){
let seed=24121929
const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296), int=n=>Math.floor(rnd()*n)
let s='<svg viewBox="0 0 760 366" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><defs><radialGradient id="glow"><stop stop-color="#b58a45" stop-opacity=".42"/><stop offset="1" stop-color="#244339" stop-opacity="0"/></radialGradient><linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffdea1"/><stop offset="1" stop-color="#a26532"/></linearGradient><pattern id="scr" width="4" height="3" patternUnits="userSpaceOnUse"><path d="M0 0h4" stroke="#67492c" stroke-width=".7"/></pattern><pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0v4" stroke="#dbc089" stroke-width=".55"/></pattern></defs>'
const path=(d,c,w=1,o=1,f="none")=>s+='<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" opacity="'+o+'" fill="'+f+'"/>'
const rect=(x,y,w,h,f,o=1)=>s+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+f+'" opacity="'+o+'"/>'
const gold='#ecc884',ink='#081513'
s+='<circle cx="460" cy="187" r="290" fill="url(#glow)"/>'
for(let i=0;i<140;i++){
 let a=Math.PI*(1+i/139),x=Math.cos(a),y=Math.sin(a),l=155+int(102)
 path('M'+(460+131*x)+' '+(187+131*y)+'L'+(460+l*x)+' '+(187+l*y),gold,i%6?.45:.9,.22)
}
for(let [r,c,w,o] of [[152,'none',.6,.47],[135,'none',1,.68],[126,'url(#sun)',1,1],[126,'url(#scr)',0,1]])
 s+='<circle cx="460" cy="187" r="'+r+'" stroke="'+gold+'" stroke-width="'+w+'" fill="'+c+'" opacity="'+o+'"/>'
for(let i=0;i<62;i++){
 const x=int(760),y=int(208)
 if(Math.hypot(x-460,y-187)<140)continue
 if(i%6===0)path('M'+x+' '+y+'l1-5 1 5 4 1-4 1-1 5-1-5-4-1Z',gold,.5,.88,gold)
 else rect(x,y,1.5,1.5,gold,.52)
}
for(let i=0;i<55;i++){let x=int(740),y=100+int(148);path('M'+x+' '+y+'h'+(24+int(112)),gold,.55,.42)}
const tower=(x,y,w,l,alt=0)=>{
 const color=['#88764f','#405449','#152f29','#0c221e',ink][l], dark=l<2?'#314337':ink
 let side=Math.round(w*.29)
 rect(x,y,w,316-y,color);rect(x,y,side,316-y,dark,.7)
 if(l===0)return
 path('M'+x+' 315V'+y+'h'+w+'V315',gold,.8,.62)
 if(alt===1)rect(x+side,y,w-side,315-y,'url(#hatch)',.64)
 else if(alt===2){for(let j=y+4;j<315;j+=5)rect(x+side,j,w-side,1,gold,.43)}
 else {
   for(let j=x+3;j<x+w-2;j+=5){
     rect(j,y+2,1,313-y,gold,.18)
     for(let k=y+5;k<315;k+=6)if(rnd()>.56)rect(j,k,1.65,2.7,gold,.22+rnd()*.7)
   }
 }
 rect(x,y,w,1.45,gold,.76)
}
for(let l=0;l<3;l++)for(let x=0;x<760;){
 let w=10+int(13+9*l),y=225+int(65)-l*13-Math.floor(32*Math.sin(x/155))
 if(rnd()>.48)tower(x+4,y-8,w-8,l)
 tower(x,y,w,l,int(3));x+=w+int(4)
}
function stepped(x,y,w,spire){
 if(spire){
   rect(x-1,y-58,2,63,ink);rect(x-2,y-35,4,36,ink);rect(x-4,y-18,8,19,'#162623')
   path('M'+x+' '+(y-58)+'v-6',gold,1.5)
 }
 for(let [b,a] of [[0,.3],[10,.44],[23,.64],[40,.8],[100,1],[148,1.17]]){
  let width=Math.round(w*a)
  tower(x-width/2,y+b,width,4,1)
  rect(x-width*.22,y+b+3,width*.44,308-y-b,'#132720',.6)
  for(let off=-.36;off<=.361;off+=.18)rect(x+width*off,y+b+4,1.3,308-y-b,gold,.8)
 }
}
stepped(427,75,55,true);stepped(571,146,40,true);stepped(286,143,41,false)
for(let [x,y,w,a] of [[650,102,40,1],[198,181,35,0],[329,168,41,0],[472,165,44,2],[602,183,28,1],[695,147,36,0],[248,205,29,1],[524,215,37,0],[367,204,27,1]]){
 tower(x+4,y-7,w-9,3,1);tower(x,y,w,3,a)
}
for(let x=0;x<760;){let w=18+int(36);tower(x,252+int(49),w,4,int(3));x+=w+2}
rect(0,311,760,55,ink)
for(let i=0;i<620;i++)rect(int(760),312+int(54),2+int(24),.4+rnd(),rnd()>.47?gold:'#75a498',.12+rnd()*.37)
for(let i=0;i<50;i++)rect(361+int(130),315+int(48),2+int(24),.8,gold,.57)
path('M0 312H760',gold,1.3,.96)
return s+'</svg>'
}
