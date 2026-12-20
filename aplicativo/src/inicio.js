
Object.assign(shapes,{
 play:'<path d="M6 4l13 8-13 8z" fill="currentColor"/>',
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>',
 expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
 crop:'<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>',
 filter:'<path d="M3 5h18M6 12h12m-9 7h6"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-2-4-6-4-6-1s4 1 6 1c2 0 6 2 6-1s-4-3-6 1Z"/>'
});
let spaceHeld=false;
function creationPoint(x,y){
 if(!m.nodes.length||x===innerWidth/2&&y===innerHeight/2){
  const middle=innerWidth>930?(innerWidth-400)/2:innerWidth/2;
  const pt=screenWorld(middle-175*view.s,Math.max(84,innerHeight/2-185*view.s));
  if(!m.nodes.length)return pt;
  const occupied=m.nodes.map(n=>({x:n.x,y:n.y,...dims(n.id)}));
  const overlaps=c=>occupied.some(r=>c.x<r.x+r.w+28&&c.x+392>r.x&&c.y<r.y+r.h+28&&c.y+345>r.y);
  let candidate=pt;
  for(let step=1;overlaps(candidate);step++){
   candidate={x:pt.x+Math.ceil(step/2)*420*(step%2?1:-1),y:pt.y}
  }
  if((candidate.x+370)*view.s+view.x>innerWidth-15||candidate.x*view.s+view.x<15){
   view.x=middle-(candidate.x+180)*view.s;applyView()
  }
  return candidate
 }
 return screenWorld(Math.min(x,innerWidth-275*view.s),Math.min(y,innerHeight-135*view.s))
}
function start(){
 const pos=creationPoint(innerWidth/2,innerHeight/2);makeNode('character',pos.x,pos.y);q('[data-edit=title]').focus()
}
$('startPerson').onclick=start;$('startOther').onclick=()=>palette(innerWidth/2,innerHeight/2);
$('startImport').onclick=()=>$('importFile').click();
for(const [id,icon] of [['startPerson','person'],['startOther','plus'],['startImport','upload'],['startWrite','pen']])$(id).insertAdjacentHTML('afterbegin',ico(icon,17));
$('timelineHead').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('timelineHead').click()}};

// ---------- idioma, tema e tela inicial ----------
const IDIOMAS={
 pt:{tag:'Estúdio de criação de histórias',sub:'Um lugar para transformar ideias em universos.',start:'Iniciar',continuar:'Continuar',foot:'Seus dados ficam neste navegador.',
  kicker:'DDHC · Como funciona',titulo:'Da ideia à história, em quatro passos',ok:'Entendi',okFoot:'Você pode rever estes passos em Configurações.',
  s:[['Cole a ideia','Escreva em frases soltas o que você já imaginou. O DDHC lê o texto e propõe fichas — nada entra no fluxo sem você confirmar.'],['Dê corpo ao universo','Personagens, cenários, objetos e conflitos viram blocos. Arraste para mover, use a roda para aproximar e puxe a bolinha lateral para conectar um ao outro.'],['Escreva o manuscrito','A tecla E abre a escrita em primeiro plano. As fichas encontram as peças da história enquanto você escreve.'],['Tudo fica neste navegador','Salvamento automático, mídias e backups. Nada sai do dispositivo sem você pedir.']],
  welcome:'Quero escrever agora',idea:'Interpretar uma ideia',person:'Criar personagem',other:'Outros blocos',importar:'Importar um projeto existente',rotulo:'Projeto'},
 es:{tag:'Estudio de creación de historias',sub:'Un lugar para transformar ideas en universos.',start:'Iniciar',continuar:'Continuar',foot:'Tus datos quedan en este navegador.',
  kicker:'DDHC · Cómo funciona',titulo:'De la idea a la historia, en cuatro pasos',ok:'Entendido',okFoot:'Puedes volver a ver estos pasos en Configuración.',
  s:[['Vuelca la idea','Escribe en frases sueltas lo que ya imaginaste. El DDHC lee el texto y propone fichas: nada entra en el flujo sin tu confirmación.'],['Da cuerpo al universo','Personajes, escenarios, objetos y conflictos se vuelven bloques. Arrastra para mover, usa la rueda para acercar y tira de la bolita lateral para conectar uno con otro.'],['Escribe el manuscrito','La tecla E abre la escritura en primer plano. Las fichas encuentran las piezas de la historia mientras escribes.'],['Todo queda en este navegador','Guardado automático, medios y copias de seguridad. Nada sale del dispositivo sin que lo pidas.']],
  welcome:'Quiero escribir ahora',idea:'Interpretar una idea',person:'Crear personaje',other:'Otros bloques',importar:'Importar un proyecto existente',rotulo:'Proyecto'}
};
let idiomaAplicado='pt';
function idiomaActual(){
 try{const v=localStorage.getItem('ddhc-idioma');return v==='es'?'es':'pt'}catch{return 'pt'}
}
function aplicarIdioma(lang){
 const L=IDIOMAS[lang]||IDIOMAS.pt;idiomaAplicado=lang==='es'?'es':'pt';
 document.documentElement.lang=idiomaAplicado==='es'?'es':'pt-BR';
 const set=(id,txt)=>{const el=$(id);if(el)el.textContent=txt};
 set('gateTag',L.tag);set('gateSub',L.sub);set('gateStartText',temProjeto()?L.continuar:L.start);set('gateFoot',L.foot);
 set('introKicker',L.kicker);set('introTitle',L.titulo);set('introOkText',L.ok);set('introFoot',L.okFoot);
 for(let i=0;i<4;i++){set('introS'+(i+1)+'t',L.s[i][0]);set('introS'+(i+1)+'p',L.s[i][1])}
 set('startWrite',L.welcome);set('startIdea',L.idea);set('startPerson',L.person);set('startOther',L.other);set('startImport',L.importar);set('welcomeRotulo',L.rotulo);
 // re-insere ícones dos botões reescritos
 const ic={startWrite:'pen',startIdea:'spark',startPerson:'person',startOther:'plus',startImport:'upload'};
 for(const id in ic){const b=$(id);if(b&&!b.querySelector('svg'))b.insertAdjacentHTML('afterbegin',ico(ic[id],17))}
 qa('.lang-switch button').forEach(b=>{const on=b.dataset.lang===idiomaAplicado;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
 try{localStorage.setItem('ddhc-idioma',idiomaAplicado)}catch{}
}
qa('.lang-switch button').forEach(b=>b.onclick=()=>aplicarIdioma(b.dataset.lang));

// Temas: clássico (preto, vinho, dourado, verde) e premium (azul-escuro, vermelho brilhante) — premium só para administrador.
function temaAtual(){try{return localStorage.getItem('ddhc-tema')==='premium'?'premium':'classico'}catch{return 'classico'}}
function adminAtivo(){
 const adm=m&&m.admin&&m.admin.liberado===true;
 if(!adm)return false;
 const ate=Number(m.admin.ate||0);return !ate||Date.now()<ate
}
function aplicarTema(nome){
 const t=nome==='premium'&&adminAtivo()?'premium':'classico';
 document.documentElement.dataset.tema=t;
 try{localStorage.setItem('ddhc-tema',t)}catch{}
 return t;
}

// ---------- tela inicial, idiomas, tema e abertura ----------
const $id=id=>document.getElementById(id);
const welcome=$id('welcome'),gate=$id('gate'),intro=$id('intro'),introCard=intro.querySelector('.intro-card'),introOk=$id('introOk'),gateStartBtn=$id('gateStart');
let gateFase='gate',gatePronto=false;
const motionReduzido=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch{return false}};
// "Iniciar" leva direto à criação: a explicação longa só aparece se o autor pedir em Configurações (ou tocar duas vezes em DDHC).
const temProjeto=()=>!!m&&(m.nodes.length>0||!!String(m.manuscript||'').trim()||!!String(m.project||'').trim());
// A tela de projeto só ocupa a tela enquanto o universo está vazio. Havendo bloco ou manuscrito, o estúdio aparece; se tudo for apagado, ela volta.
function syncWelcome(){
 const vazio=!(m.nodes.length>0||String(m.manuscript||'').trim());
 const ativo=vazio&&!welcome.hidden&&gate.hidden;
 document.body.classList.toggle('inicio-ativo',ativo);
 if(!vazio){welcome.hidden=true;welcome.classList.remove('inicio-saiu');if(gateFase!=='oculto')gateFase='oculto';gate.hidden=true;intro.hidden=true}
 else if(welcome.hidden&&gate.hidden){welcome.hidden=false;welcome.classList.remove('inicio-saiu');welcome.scrollTop=0;document.body.classList.add('inicio-ativo')}
}
window.__ddhcSyncInicio=syncWelcome;
const esperar=ms=>new Promise(ok=>setTimeout(ok,ms));
function animar(secuencia){
 try{if(motionReduzido()||typeof secuencia?.finished?.then!=='function')return Promise.resolve();return secuencia.finished.catch(()=>{})}catch{return Promise.resolve()}
}
function mostrarGate(){
 clearTimeout(liberarTimer);
 gate.hidden=false;gateFase='gate';gatePronto=true;intro.hidden=true;welcome.classList.remove('inicio-saiu');
 document.body.classList.add('inicio-ativo');
 aplicarIdioma(idiomaActual());aplicarTema(temaAtual());
 if(typeof window.__gateRevelar==='function')window.__gateRevelar();
}
let liberarTimer=0;
function abrirIntro(){
 if(gateFase!=='gate')return;gateFase='intro';
 const reduz=motionReduzido();
 intro.hidden=false;
 introCard.getAnimations?.().forEach(a=>a.cancel());
 const aparecer=(el,quadros,opcoes)=>{if(!el||reduz)return null;try{return el.animate(quadros,{...opcoes,fill:'both'})}catch{return null}};
 aparecer(introCard,[{opacity:0,transform:'translateY(26px) scale(.94)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:560,easing:'cubic-bezier(.16,1,.3,1)'});
 const passos=[...intro.querySelectorAll('.intro-steps li')];
 passos.forEach((li,i)=>{li.getAnimations?.().forEach(a=>a.cancel());aparecer(li,[{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'translateY(0)'}],{duration:520,delay:160+i*95,easing:'cubic-bezier(.16,1,.3,1)'})});
 if(!reduz){introOk.getAnimations?.().forEach(a=>a.cancel());try{introOk.animate([{transform:'scale(1)'},{transform:'scale(1.12,.88)'},{transform:'scale(.94,1.08)'},{transform:'scale(1.02,.98)'},{transform:'scale(1)'}],{duration:520,delay:160+passos.length*95+120,easing:'ease-out'})}catch{}}
 setTimeout(()=>{const ativo=document.activeElement;if(!intro.contains(ativo)||document.activeElement===document.body){try{gateStartBtn.blur()}catch{};introOk.focus({preventScroll:true})}},40);
}
function fecharIntro(){
 if(gateFase!=='intro')return Promise.resolve();
 const reduz=motionReduzido();
 introCard.getAnimations?.().forEach(a=>a.cancel());
 if(reduz){intro.hidden=true;return Promise.resolve()}
 let anim=null;try{anim=introCard.animate([{opacity:1,transform:'translateY(0) scale(1)'},{opacity:0,transform:'translateY(-18px) scale(.96)'}],{duration:360,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'})}catch{}
 return Promise.race([animar(anim),esperar(400)]).then(()=>{intro.hidden=true});
}
function entrarNoEstudio(){
 // chegada ao projeto: elementos entram em cascata, sem cartão nem texto longo
 gate.hidden=true;intro.hidden=true;welcome.classList.remove('inicio-saiu');
 syncWelcome();
 if(motionReduzido()||welcome.hidden)return;
 const alvo=[q('#welcomeRotulo'),$id('welcomeProject'),q('#welcome .startActions'),$id('startImport')];
 alvo.forEach((el,i)=>{if(!el)return;el.getAnimations?.().forEach(a=>a.cancel());animar(el.animate([{opacity:0,transform:'translateY(22px)'},{opacity:1,transform:'translateY(0)'}],{duration:700,delay:i*90,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'}))});
}
async function fecharGate(){
 if(gateFase==='oculto'&&gate.hidden)return;
 gateFase='oculto';intro.hidden=true;clearTimeout(liberarTimer);
 if(motionReduzido()){gate.hidden=true;entrarNoEstudio();return}
 // despedida curta da abertura; se algo atrasar, o estúdio entra mesmo assim
 let saida=null;
 try{saida=typeof window.__gateDespedida==='function'?window.__gateDespedida():window.__gateEsconder?.()}catch{}
 await Promise.race([animar(saida),esperar(520)]);
 entrarNoEstudio();
}
async function continuar(){
 if(gateFase!=='gate'||!gatePronto)return;
 gateFase='abrindo';
 // Quem já tem história volta direto para o lugar em que parou (com manuscrito, abre a escrita).
 const saida=temProjeto()&&typeof window.__gateDespedida==='function'?window.__gateDespedida():null;
 if(saida){await Promise.race([animar(saida),esperar(420)]);gate.hidden=true;intro.hidden=true;welcome.classList.remove('inicio-saiu');syncWelcome();if(typeof Escrita!=='undefined'&&String(m.manuscript||'').trim())openWriter();return}
 await fecharGate();
}
gateStartBtn.onclick=()=>{continuar()};
introOk.onclick=async()=>{
 if(!motionReduzido()){introOk.getAnimations?.().forEach(a=>a.cancel());try{introOk.animate([{transform:'scale(1)'},{transform:'scale(1.16,.84)'},{transform:'scale(.9,1.12)'},{transform:'scale(1.05,.97)'},{transform:'scale(1)'}],{duration:460,easing:'ease-out'})}catch{}}
 await fecharIntro();
 if(gateFase==='intro')gateFase='gate';
 await fecharGate();
};
window.addEventListener('keydown',e=>{
 if(gateFase==='gate'&&gatePronto&&(e.key==='Enter'||e.key===' ')){
  const a=document.activeElement;
  if(a&&a.matches&&a.matches('#gateStart'))return;
  const modalAberto=$id('modal')&&!$id('modal').classList.contains('hidden');
  if(!modalAberto&&!['INPUT','TEXTAREA','SELECT'].includes(a&&a.tagName)){e.preventDefault();continuar()}
 }
 if(gateFase==='intro'&&e.key==='Escape'){fecharIntro().then(()=>{if(gateFase==='intro')gateFase='gate';return fecharGate()})}
});
// "Como funciona" pela abertura: duplo toque na palavra DDHC (sem ocupar a tela com texto)
const marca=$id('gate')?$id('gate').querySelector('.gate-brand'):null;
if(marca)marca.addEventListener('dblclick',()=>{if(gateFase==='gate')abrirIntro()});
// "Rever como usar" em Configurações: mostra a explicação curta por cima de qualquer tela, sem prender o autor.
function abrirComoUsar(){
 gate.hidden=false;gateFase='gate';intro.hidden=true;document.body.classList.add('inicio-ativo');
 if(intro.parentNode!==document.body)document.body.append(intro);
 abrirIntro();
}
window.__ddhcComoUsar=abrirComoUsar;

$id('startWrite').onclick=()=>{
 if(document.body.classList.contains('inicio-saindo'))return;
 document.body.classList.add('inicio-saindo');
 setTimeout(()=>{document.body.classList.remove('inicio-saindo');openWriter()},motionReduzido()?0:360)
};
// Os botões de criação abrem o estúdio na hora; a tela de projeto sai suavemente e volta sozinha quando o estúdio esvazia.
[$id('startIdea'),$id('startPerson'),$id('startOther'),$id('startImport')].forEach(b=>b.addEventListener('click',()=>welcome.classList.add('inicio-saiu')));
window.addEventListener('keydown',e=>{
 if($id('idea').open)return;const writing=['TEXTAREA','INPUT','SELECT'].includes(document.activeElement?.tagName);
 if(viewerItem){if(e.key==='Escape')closeMediaViewer();else viewerKeys?.(e);return}
 if(!$id('modal').classList.contains('hidden')){if(e.key==='Escape')closeModal();return}
 if(e.key==='Escape'){
  if(contextMode){closeContext();return}
  clearTimelineFocus();closeInspector();closeOverlay();linking=null;$id('modeBanner').classList.remove('show');qa('.linking').forEach(el=>el.classList.remove('linking'));return
 }
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();flush().then(ok=>toast(ok?'Projeto salvo neste navegador':'Verifique o armazenamento local.'));return}
 if(writing||e.ctrlKey||e.metaKey||e.altKey||switching)return;
 if(gateFase==='gate')return;
 if(e.code==='Space'){spaceHeld=true;return}
 if(e.key.toLowerCase()==='n'){e.preventDefault();palette(mouse.x,mouse.y)}
 else if(e.key.toLowerCase()==='e'){e.preventDefault();openWriter()}
 else if(e.key.toLowerCase()==='a'){e.preventDefault();openCoauthor()}
 else if(e.key.toLowerCase()==='f'){e.preventDefault();fit()}
 else if(e.key==='Delete'&&selected)confirmDelete(selected)
});
const mcntAberta=()=>$id('writer').classList.contains('mcnt-open');
window.addEventListener('keyup',e=>{if(e.code==='Space')spaceHeld=false});
window.addEventListener('blur',()=>{spaceHeld=false;pan=null});
window.addEventListener('resize',()=>{applyView();if(panelNode)positionInspector(panelNode);else if($id('inspector').dataset.role==='edge')$id('inspector').style.left=Math.max(12,innerWidth-486)+'px'});
$id('board').addEventListener('pointercancel',()=>{pan=null});
const touches=new Map();let spread=0;
$id('board').addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'&&!e.target.closest('.node')){touches.set(e.pointerId,[e.clientX,e.clientY]);spread=0}
});
$id('board').addEventListener('pointermove',e=>{
 if(!touches.has(e.pointerId))return;
 touches.set(e.pointerId,[e.clientX,e.clientY]);
 if(touches.size===2){pan=null;const [[a,b],[c,d]]=touches.values(),dist=Math.hypot(a-c,b-d);if(spread>3)zoom(dist/spread,(a+c)/2,(b+d)/2);spread=dist}
},true);
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{touches.delete(e.pointerId);spread=0});
async function boot(){
 document.body.inert=true;bootIcons();
 // Configurações acessíveis pela tela inicial e pelo estúdio (não interagem com o quadro)
 $id('gateConfig').onclick=()=>Config.abrir();
 $id('configButton').onclick=()=>Config.abrir();
 $id('configButton').innerHTML=ico('settings',17);
 try{await restoreState();renderNodes();fit();aplicarIdioma(idiomaActual());aplicarTema(temaAtual());mostrarGate();
  if(typeof Escrita!=='undefined'){Escrita.iniciarEventos();Escrita.carregarMotor()}}
 catch(e){console.error('Falha ao iniciar:',e);mostrarGate()}
 finally{document.body.inert=false}
 // Compartilhamento e sincronização entre duas pessoas: só age quando o autor ativar em Configurações.
 setTimeout(()=>{try{if(typeof Sync!=='undefined'&&typeof Sync.boot==='function')Sync.boot()}catch(e){}},60);
 // A verificação de rede é opcional e não pode travar a tela inicial: corre em segundo plano com limite de tempo.
 Promise.race([checkRemote(),new Promise(ok=>setTimeout(ok,2600))]).catch(()=>{}).finally(()=>{
  try{if(geminiReady&&location.hash==='#gemini'){m.settings.remote=false;m.settings.ollama=false;m.settings.gemini=true;schedule();toast('Gemini selecionado. O envio só ocorre quando você solicita uma análise.');history.replaceState(null,'',location.pathname);updateProvider()}}catch(e){}
 });
}
boot();
})();