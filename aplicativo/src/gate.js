// Abertura cinematográfica do DDHC (canvas 2D + movimento por quadros com easing próprio; sem dependências).
// O canvas desenha objetos que remetem à criação de histórias: folhas de papel, livro, lápis, engrenagem,
// montanha e elo de ligação. O conteúdo textual fica em elementos reais (acessíveis) e é animado com Web Animations.
const Gate=(()=>{
 const canvas=document.getElementById('gateCanvas');
 let raf=0,t0=0,itens=[],W=0,H=0,dpr=1,vivo=false,pointer={x:.5,y:.5},seed=7,ultimoToque=0;
 const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 const TAU=Math.PI*2;
 function iniciar(){
  if(!canvas||!canvas.getContext)return null;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  function medir(){dpr=Math.min(2,window.devicePixelRatio||1);W=innerWidth;H=innerHeight;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
  medir();
  const reduz=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // distribuição dos objetos em camadas: [tipo, x(0..1), y(0..1), escala, profundidade(0.5..1.4), fase, deriva]
  const defs=[['book',.5,.5,1,1.25,0,.2],['gear',.14,.24,.72,1.05,1.1,.35],['pencil',.12,.7,.7,.95,2.3,.5],['mountain',.84,.76,.92,1,.6,.28],['link',.86,.3,.7,1.1,1.7,.4],['malha',.3,.18,.5,.75,3.1,.55],['malha',.72,.12,.52,.7,4.2,.5],['malha',.2,.84,.56,.8,5.3,.45],['malha',.62,.88,.5,.72,1.9,.6],['malha',.94,.56,.46,.68,2.7,.5],['malha',.05,.44,.44,.62,4.9,.48],['book',.25,.42,.42,.55,3.8,.32],['book',.74,.58,.4,.52,5.9,.3],['book',.4,.78,.36,.5,2.9,.36],['book',.56,.16,.4,.48,4.4,.3],['paper',.16,.58,.4,.62,1.2,.5],['paper',.3,.7,.36,.5,3.4,.46]];
  itens=defs.map((d,i)=>({tipo:d[0],bx:d[1],by:d[2],s:d[3],p:d[4],fase:d[5]+rnd()*.6,vel:d[6]*(.7+rnd()*.6),rot:(rnd()-.5)*.8,vr:(rnd()-.5)*.5,g:rnd(),i}));
  function fundo(ctx){
   const g=ctx.createRadialGradient(W*.5,H*.46,0,W*.5,H*.46,Math.max(W,H)*.75);
   g.addColorStop(0,'#191419');g.addColorStop(.42,'#0d0b0e');g.addColorStop(.8,'#060607');g.addColorStop(1,'#030304');
   ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
   const g2=ctx.createRadialGradient(W*.5,H*.5,0,W*.5,H*.5,Math.max(W,H)*.5);
   g2.addColorStop(0,'rgba(234,194,122,.075)');g2.addColorStop(.45,'rgba(200,52,69,.032)');g2.addColorStop(1,'rgba(0,0,0,0)');
   ctx.fillStyle=g2;ctx.fillRect(0,0,W,H);
  }
  function desenharLivro(ctx,it,t,alvo){
   const esc=it.s*alvo*(Math.min(W,H)/820);
   ctx.save();ctx.translate(it.bx*W+(pointer.x-.5)*it.p*18,it.by*H+(pointer.y-.5)*it.p*14);
   ctx.rotate(it.rot+Math.sin(t*.00021+it.fase)*.06+(it.tipo==='book'&&it.p>1.1?0:-.12));ctx.scale(esc,esc);
   const abre=it.p>1.1?1+Math.sin(t*.0009)*.045:1;
   ctx.lineWidth=2.2;ctx.lineCap='round';ctx.lineJoin='round';
   // capa e páginas com brilho suave
   ctx.save();ctx.scale(abre,1);
   const gr=ctx.createLinearGradient(-130,-70,130,80);gr.addColorStop(0,'rgba(234,194,122,.95)');gr.addColorStop(.5,'rgba(190,150,86,.6)');gr.addColorStop(1,'rgba(200,52,69,.55)');
   ctx.strokeStyle=gr;ctx.shadowColor='rgba(234,194,122,.35)';ctx.shadowBlur=22;
   ctx.beginPath();
   ctx.moveTo(-128,52);ctx.bezierCurveTo(-86,34,-40,34,0,58);ctx.bezierCurveTo(40,34,86,34,128,52);
   ctx.lineTo(128,-46);ctx.bezierCurveTo(86,-64,40,-64,0,-40);ctx.bezierCurveTo(-40,-64,-86,-64,-128,-46);ctx.closePath();ctx.stroke();
   ctx.shadowBlur=0;ctx.strokeStyle='rgba(244,214,166,.5)';ctx.lineWidth=2;
   ctx.beginPath();ctx.moveTo(0,58);ctx.lineTo(0,-40);ctx.stroke();
   ctx.strokeStyle='rgba(234,194,122,.34)';ctx.lineWidth=1.8;
   for(let k=0;k<4;k++){const y=-18+k*16;ctx.beginPath();ctx.moveTo(-104,y);ctx.bezierCurveTo(-80,y-6,-52,y-6,-18,y+2);ctx.stroke();ctx.beginPath();ctx.moveTo(18,y+2);ctx.bezierCurveTo(52,y-6,80,y-6,104,y);ctx.stroke()}
   // brilho da página virando
   ctx.strokeStyle='rgba(200,52,69,.75)';ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(48,-44);ctx.bezierCurveTo(84,-22,84,24,48,50);ctx.stroke();
   ctx.restore();ctx.restore();
  }
  function desenharEngrenagem(ctx,it,t,alvo){
   const esc=it.s*alvo*(Math.min(W,H)/820);
   ctx.save();ctx.translate(it.bx*W+(pointer.x-.5)*it.p*12,it.by*H+(pointer.y-.5)*it.p*10);ctx.rotate(t*.00022*(it.i%2?1:-1)+it.fase);ctx.scale(esc,esc);
   ctx.strokeStyle='rgba(234,194,122,.78)';ctx.shadowColor='rgba(234,194,122,.3)';ctx.shadowBlur=16;ctx.lineWidth=2.4;ctx.lineJoin='round';
   ctx.beginPath();
   const dentes=12,r1=56,r2=70;
   for(let i=0;i<dentes;i++){const a=i/dentes*TAU;const a2=a+TAU/dentes*.28,a3=a+TAU/dentes*.5,a4=a+TAU/dentes*.78;
    ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1);ctx.lineTo(Math.cos(a2)*r2,Math.sin(a2)*r2);ctx.lineTo(Math.cos(a3)*r2,Math.sin(a3)*r2);ctx.lineTo(Math.cos(a4)*r1,Math.sin(a4)*r1)}
   ctx.closePath();ctx.stroke();
   ctx.beginPath();ctx.arc(0,0,34,0,TAU);ctx.stroke();ctx.beginPath();ctx.arc(0,0,14,0,TAU);ctx.stroke();
   ctx.shadowBlur=0;ctx.strokeStyle='rgba(200,52,69,.6)';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(0,0,25,0,TAU);ctx.stroke();
   ctx.restore();
  }
  function desenharLapis(ctx,it,t,alvo){
   const esc=it.s*alvo*(Math.min(W,H)/820);
   ctx.save();ctx.translate(it.bx*W+(pointer.x-.5)*it.p*20+Math.sin(t*.0003+it.fase)*10,it.by*H+(pointer.y-.5)*it.p*16+Math.cos(t*.00026+it.fase)*8);ctx.rotate(.62+Math.sin(t*.00024+it.fase)*.12);ctx.scale(esc,esc);
   ctx.strokeStyle='rgba(234,194,122,.82)';ctx.lineWidth=2.4;ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor='rgba(234,194,122,.3)';ctx.shadowBlur=16;
   ctx.beginPath();ctx.moveTo(-72,0);ctx.lineTo(46,0);ctx.lineTo(46,-14);ctx.lineTo(-72,-14);ctx.closePath();ctx.stroke();
   ctx.beginPath();ctx.moveTo(46,-14);ctx.lineTo(84,0);ctx.lineTo(46,0);ctx.stroke();
   ctx.beginPath();ctx.moveTo(84,0);ctx.lineTo(76,-3.5);ctx.lineTo(76,3.5);ctx.closePath();ctx.moveTo(-56,-14);ctx.lineTo(-56,0);ctx.stroke();
   ctx.strokeStyle='rgba(200,52,69,.7)';ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(-32,-14);ctx.lineTo(-24,0);ctx.stroke();
   // rastro do traço
   ctx.shadowBlur=0;ctx.strokeStyle='rgba(234,194,122,.22)';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-84,16);ctx.bezierCurveTo(-30,30,20,6,74,18);ctx.stroke();
   ctx.restore();
  }
  function desenharMontanha(ctx,it,t,alvo){
   const esc=it.s*alvo*(Math.min(W,H)/820);
   ctx.save();ctx.translate(it.bx*W+(pointer.x-.5)*it.p*10,it.by*H+(pointer.y-.5)*it.p*8);ctx.scale(esc,esc);
   ctx.strokeStyle='rgba(234,194,122,.7)';ctx.lineWidth=2.4;ctx.lineJoin='round';ctx.lineCap='round';ctx.shadowColor='rgba(234,194,122,.25)';ctx.shadowBlur=14;
   ctx.beginPath();ctx.moveTo(-124,52);ctx.lineTo(-28,-56);ctx.lineTo(24,10);ctx.lineTo(52,-24);ctx.lineTo(126,52);ctx.closePath();ctx.stroke();
   ctx.beginPath();ctx.moveTo(-28,-56);ctx.lineTo(-44,-36);ctx.lineTo(-26,-30);ctx.lineTo(-10,-42);ctx.lineTo(2,-28);ctx.stroke();
   ctx.beginPath();ctx.moveTo(52,-24);ctx.lineTo(36,0);ctx.lineTo(52,-6);ctx.lineTo(62,8);ctx.stroke();
   ctx.beginPath();ctx.moveTo(-84,52);ctx.bezierCurveTo(-36,44,28,44,88,52);ctx.stroke();
   ctx.shadowBlur=0;ctx.strokeStyle='rgba(234,194,122,.5)';ctx.beginPath();ctx.arc(-74,-30,15,0,TAU);ctx.stroke();
   ctx.restore();
  }
  function desenharElo(ctx,it,t,alvo){
   const esc=it.s*alvo*(Math.min(W,H)/820);
   ctx.save();ctx.translate(it.bx*W+(pointer.x-.5)*it.p*16,it.by*H+(pointer.y-.5)*it.p*12);ctx.rotate(it.rot*.4+Math.sin(t*.0003+it.fase)*.08);ctx.scale(esc,esc);
   ctx.strokeStyle='rgba(234,194,122,.8)';ctx.lineWidth=2.6;ctx.lineCap='round';ctx.shadowColor='rgba(234,194,122,.3)';ctx.shadowBlur=14;
   ctx.beginPath();ctx.ellipse(-24,0,30,17,0,0,TAU);ctx.stroke();
   ctx.beginPath();ctx.ellipse(24,0,30,17,0,0,TAU);ctx.stroke();
   ctx.strokeStyle='rgba(200,52,69,.75)';ctx.lineWidth=1.8;
   ctx.beginPath();ctx.moveTo(-26,0);ctx.lineTo(26,0);ctx.stroke();
   ctx.restore();
  }
  const formas={book:desenharLivro,gear:desenharEngrenagem,pencil:desenharLapis,mountain:desenharMontanha,link:desenharElo};
  // Malhas: cada uma guarda pontos (nós) que derivam e se conectam por cabos curvos (referência ao fluxo de nós)
  const malhas=[];
  itens.forEach(it=>{if(it.tipo!=='malha')return;const n=3+Math.floor(rnd()*2);const pts=[];for(let k=0;k<n;k++)pts.push({x:(rnd()-.5)*190,y:(rnd()-.5)*120,fx:rnd()*TAU,vx:(rnd()-.5)*.012,vy:(rnd()-.5)*.01,r:2.6+rnd()*2.2,cor:rnd()<.3});malhas.push({pts,it})});
  function desenharMalha(ctx,it,t,alvo){
   // posição local de cada malha (deriva lenta)
   const esc=it.s*alvo*(Math.min(W,H)/820);
   const ox=it.bx*W+Math.sin(t*.00007+it.fase)*90+(pointer.x-.5)*it.p*22,oy=it.by*H+Math.cos(t*.00006+it.fase)*60+(pointer.y-.5)*it.p*16;
   // cabos
   const pts=malhas[malhas.indexOf(malhas.find(m=>m.it===it))]?.pts;if(!pts)return;
   for(let k=0;k<pts.length-1;k++){
    const a=pts[k],b=pts[k+1];
    const ax=ox+Math.cos(t*.00013+a.fx)*22+a.x*esc*1.0,ay=oy+Math.sin(t*.00011+a.fx)*18+a.y*esc;
    const bx=ox+Math.cos(t*.00013+b.fx)*22+b.x*esc*1.0,by=oy+Math.sin(t*.00011+b.fx)*18+b.y*esc;
    const curva=Math.max(30,Math.abs(bx-ax)*.5);
    ctx.strokeStyle='rgba(234,194,122,.26)';ctx.lineWidth=1.6;ctx.shadowColor='rgba(234,194,122,.25)';ctx.shadowBlur=8;
    ctx.beginPath();ctx.moveTo(ax,ay);ctx.bezierCurveTo(ax+curva,ay,bx-curva,by,bx,by);ctx.stroke();
   }
   // nós
   for(const p of pts){
    const x=ox+Math.cos(t*.00013+p.fx)*22+p.x*esc*1.0,y=oy+Math.sin(t*.00011+p.fx)*18+p.y*esc;
    const pulso=.75+.25*Math.sin(t*.0016+p.fx);
    ctx.shadowColor=p.cor?'rgba(200,52,69,.5)':'rgba(234,194,122,.45)';ctx.shadowBlur=12;
    ctx.fillStyle=p.cor?'rgba(200,52,69,.62)':'rgba(234,194,122,.5)';
    ctx.beginPath();ctx.arc(x,y,p.r*pulso,0,TAU);ctx.fill();
    ctx.strokeStyle='rgba(255,236,200,.35)';ctx.lineWidth=1;ctx.shadowBlur=0;ctx.beginPath();ctx.arc(x,y,p.r*pulso+3,0,TAU);ctx.stroke();
   }
  }
  function particulas(ctx,t){
   for(let k=0;k<46;k++){
    const x=((rnd()*1.3+ .01)*W+t*.000007*k)%W,y=(rnd()*H*1.2-t*.000004*(2+k%4)+H*3)%H, r=.6+rnd()*1.7;
    const br=.18+.5*Math.abs(Math.sin(t*.0004+k));
    ctx.fillStyle='rgba(244,220,176,'+br.toFixed(3)+')';ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
   }
  }
  function quadro(ts){
   if(!vivo)return;if(!t0)t0=ts;const t=ts-t0;
   ctx.clearRect(0,0,W,H);fundo(ctx);
   if(!reduz){
    // aurora quente que respira ao fundo
    const ax=W*.5+Math.sin(t*.00018)*W*.12,ay=H*.42+Math.cos(t*.00015)*H*.1;
    const aur=ctx.createRadialGradient(ax,ay,0,ax,ay,Math.min(W,H)*.34);aur.addColorStop(0,'rgba(234,194,122,.085)');aur.addColorStop(.55,'rgba(200,52,69,.03)');aur.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=aur;ctx.fillRect(0,0,W,H);
    particulas(ctx,t);
    for(const it of itens){
     if(it.tipo==='malha'){desenharMalha(ctx,it,t,1);continue}
     const fn=formas[it.tipo];if(fn)fn(ctx,it,t,1);
    }
    // vinheta
    const vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.32,W/2,H/2,Math.max(W,H)*.72);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.6)');ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
   }
   raf=requestAnimationFrame(quadro);
  }
  window.addEventListener('resize',()=>{if(vivo)medir()});
  window.addEventListener('pointermove',e=>{pointer.x=e.clientX/W;pointer.y=e.clientY/H},{passive:true});
  return {
   iniciar(){if(vivo)return;vivo=true;t0=0;seed=7;raf=requestAnimationFrame(quadro)},
   parar(){vivo=false;if(raf)cancelAnimationFrame(raf);raf=0}
  };
 }
 return iniciar();
})();

// ---------- texto e interface da abertura (Web Animations; sem biblioteca) ----------
(()=>{
 const $g=document.getElementById('gate');if(!$g)return;
 const motores=window.__gateAPI=Gate||null;
 const alvos={emblem:$g.querySelector('.gate-emblem'),letras:[...$g.querySelectorAll('.gate-brand span')],tag:$g.querySelector('#gateTag'),sub:$g.querySelector('#gateSub'),btn:$g.querySelector('#gateStart'),top:$g.querySelector('.gate-top'),foot:$g.querySelector('.gate-foot'),veil:$g.querySelector('.gate-veil')};
 function anim(el,quadros,opcoes,modo='both'){
  if(!el||typeof el.animate!=='function')return null;
  try{return el.animate(quadros,{fill:modo,...opcoes})}catch(e){return null}
 }
 const EASE='cubic-bezier(.16,1,.3,1)',SPRING='cubic-bezier(.34,1.56,.64,1)';
 function limpar(){for(const k in alvos){const v=alvos[k];if(Array.isArray(v))v.forEach(el=>el.getAnimations?.().forEach(a=>a.cancel()));else v?.getAnimations?.().forEach(a=>a.cancel())}}
 const reduzMotion=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch{return false}};
 const temProjeto=()=>{try{return !!(typeof m!=='undefined'&&m&&(m.nodes?.length||String(m.manuscript||'').trim()||String(m.project||'').trim()))}catch{return false}};
 // estado em repouso: tudo visível; as animações de entrada usam fill 'none' e terminam exatamente neste estado
 function estado(){
  const set=(el,o)=>{if(!el)return;for(const k in o)el.style[k]=o[k]};
  set($g,{opacity:'1',transform:'none',filter:'none'});
  set(alvos.top,{opacity:'1',transform:'none'});set(alvos.emblem,{opacity:'1',transform:'none',filter:''});
  alvos.letras.forEach(s=>set(s,{opacity:'1',transform:'none',filter:'none'}));
  set(alvos.tag,{opacity:'1',transform:'none',letterSpacing:''});set(alvos.sub,{opacity:'1',transform:'none'});
  set(alvos.btn,{opacity:'1',transform:'none'});set(alvos.foot,{opacity:'1'});
 }
 function revelar(){
  limpar();estado();
  if(reduzMotion()){if(motores)motores.parar();return}
  if(motores)motores.iniciar();
  // breve repouso escuro, depois a luz sobe
  anim($g,[{opacity:0},{opacity:1}],{duration:560,delay:60,easing:'ease-out',fill:'none'});
  anim(alvos.top,[{opacity:0,transform:'translateY(-14px)'},{opacity:1,transform:'translateY(0)'}],{duration:620,delay:210,easing:EASE,fill:'none'});
  anim(alvos.emblem,[{opacity:0,transform:'scale(.72) rotate(-14deg)',filter:'blur(6px)'},{opacity:1,transform:'scale(1) rotate(0deg)',filter:'blur(0px)'}],{duration:1100,delay:150,easing:EASE,fill:'none'});
  alvos.letras.forEach((s,i)=>{
   anim(s,[{opacity:0,transform:'translateY(54px) scale(.86)',filter:'blur(10px)'},{opacity:1,transform:'translateY(-4px) scale(1.025)',filter:'blur(0px)',offset:.7},{opacity:1,transform:'translateY(0) scale(1)',filter:'blur(0px)'}],{duration:980,delay:300+i*85,easing:EASE,fill:'none'});
  });
  anim(alvos.tag,[{opacity:0,transform:'translateY(16px)',letterSpacing:'0.7em'},{opacity:1,transform:'translateY(0)',letterSpacing:'0.4em'}],{duration:940,delay:720,easing:EASE,fill:'none'});
  anim(alvos.sub,[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:860,delay:850,easing:EASE,fill:'none'});
  // o botão entra saltando e é o único foco de atenção; depois recebe um pulso lento
  anim(alvos.btn,[{opacity:0,transform:'translateY(26px) scale(.82)'},{opacity:1,transform:'scale(1.07)',offset:.62},{opacity:1,transform:'scale(.985)',offset:.82},{opacity:1,transform:'scale(1)'}],{duration:920,delay:1000,easing:SPRING,fill:'none'});
  anim(alvos.foot,[{opacity:0},{opacity:1}],{duration:800,delay:1340,easing:'ease-out',fill:'none'});
  const pulso=anim(alvos.btn,[{boxShadow:'0 0 0 0 rgba(234,194,122,.42),0 16px 44px #c98a2a3d'},{boxShadow:'0 0 0 18px rgba(234,194,122,0),0 16px 44px #c98a2a3d'}],{duration:2600,delay:2000,iterations:Infinity,easing:'ease-out',fill:'none'});
  if(pulso)pulso.id='gatePulso';
  const em=alvos.emblem;if(em){const g=anim(em,[{filter:'drop-shadow(0 0 10px #eac27a22) brightness(1)'},{filter:'drop-shadow(0 0 34px #eac27a55) brightness(1.18)'},{filter:'drop-shadow(0 0 10px #eac27a22) brightness(1)'}],{duration:5200,delay:1500,iterations:Infinity,easing:'ease-in-out',fill:'none'});if(g)g.id='gateBrilho'}
 }
 // "Continuar": despedida curta, uma respiração antes de abrir o estúdio
 function despedida(){
  limpar();estado();
  if(reduzMotion())return null;
  if(motores)motores.parar();
  const dur=440;
  const seq=[
   anim(alvos.btn,[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.82)'}],{duration:dur,easing:'cubic-bezier(.4,0,1,1)',fill:'both'}),
   anim(alvos.tag,[{opacity:1},{opacity:0}],{duration:dur*.7,easing:'ease-in',fill:'both'}),
   anim(alvos.sub,[{opacity:1},{opacity:0}],{duration:dur*.7,easing:'ease-in',fill:'both'}),
   anim(alvos.foot,[{opacity:1},{opacity:0}],{duration:dur*.6,easing:'ease-in',fill:'both'}),
   anim(alvos.top,[{opacity:1},{opacity:0}],{duration:dur,delay:60,easing:'ease-in',fill:'both'}),
   anim($g,[{opacity:1,filter:'blur(0px)'},{opacity:.28,filter:'blur(8px)'},{opacity:1,filter:'blur(0px)'}],{duration:700,delay:40,easing:'ease-in-out',fill:'none'})
  ];
  for(const a of seq)if(a)a.onfinish=()=>{limpar();estado()};
  setTimeout(()=>{limpar();estado()},950);
  return seq[0];
 }
 window.__gateRevelar=revelar;window.__gateDespedida=despedida;window.__gateAlvos=alvos;
})();