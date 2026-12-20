
// Galeria: miniaturas em disco, cache limitado e leitura sob demanda.
const stateByNode=new WeakMap(),thumbs=new Map(),inflight=new Map();
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const frame=c=>({manual:!!c?.manual,x:clamp(Number.isFinite(+c?.x)?+c.x:50,0,100),y:clamp(Number.isFinite(+c?.y)?+c.y:36,0,100),z:clamp(+c?.z||1,1,5)});
const isImage=f=>f.type.startsWith('image/'),isVideo=f=>f.type.startsWith('video/'),isAudio=f=>f.type.startsWith('audio/');
const humanSize=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
function galleryState(n){
 if(!stateByNode.has(n))stateByNode.set(n,{filter:'',active:coverAsset(n)?.file.id});
 return stateByNode.get(n)
}
function forgetThumb(id){thumbs.delete(id)}
function forgetAllThumbs(){thumbs.clear()}
function cacheThumb(id,data){
 if(thumbs.size>=72)forgetThumb(thumbs.keys().next().value);
 thumbs.set(id,data);return data
}
function canvasBlob(canvas,type='image/webp',quality=.84){
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Falha ao gerar miniatura')),type,quality))
}
async function makeThumb(blob,isMovie=false,limit=900,type='image/webp'){
 const src=URL.createObjectURL(blob),el=document.createElement(isMovie?'video':'img');
 let clock;
 try{
  await new Promise((resolve,reject)=>{
   clock=setTimeout(()=>reject(Error('Formato não suportado')),isMovie?9500:15000);
   el.onerror=()=>reject(Error('Formato não suportado'));
   if(isMovie){el.muted=true;el.playsInline=true;el.preload='auto';el.onloadeddata=resolve}
   else el.onload=resolve;
   el.src=src
  });
  const w=el.naturalWidth||el.videoWidth,h=el.naturalHeight||el.videoHeight;
  if(!w||!h)throw Error('Arquivo sem dimensões');
  const s=Math.min(1,limit/Math.max(w,h)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*s));canvas.height=Math.max(1,Math.round(h*s));
  const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';
  if(type==='image/jpeg'){ctx.fillStyle='#141112';ctx.fillRect(0,0,canvas.width,canvas.height)}
  ctx.drawImage(el,0,0,canvas.width,canvas.height);
  return {blob:await canvasBlob(canvas,type),w,h}
 }finally{clearTimeout(clock);el.removeAttribute('src');if(isMovie)el.load();URL.revokeObjectURL(src)}
}
let renderQueue=Promise.resolve();
async function thumbnail(id,movie){
 if(thumbs.has(id))return thumbs.get(id);
 if(inflight.has(id))return inflight.get(id);
 const task=(async()=>{
  const data=await readRecord(db,'thumbs',id);
  if(data)return cacheThumb(id,data);
  const source=await readFileRecord(id);if(!source?.blob)return null;
  const work=renderQueue.then(()=>makeThumb(source.blob,movie));renderQueue=work.catch(()=>{});
  const result=await work;
  if(db)await writeBatch(['thumbs'],s=>s('thumbs').put({id,...result})).catch(()=>{});
  return cacheThumb(id,result)
 })();
 inflight.set(id,task);
 try{return await task}finally{inflight.delete(id)}
}
const observer=new IntersectionObserver(entries=>{
 for(const entry of entries){
  const el=entry.target;
  if(!el.isConnected){observer.unobserve(el);continue}
  if(!entry.isIntersecting)continue;
  observer.unobserve(el);paintThumb(el)
 }
},{rootMargin:'180px'});
new MutationObserver(mutations=>{
 for(const change of mutations)for(const gone of change.removedNodes)if(gone.nodeType===1){
  if(gone.matches('[data-thumb]'))observer.unobserve(gone);
  for(const el of gone.querySelectorAll('[data-thumb]'))observer.unobserve(el)
 }
}).observe(document.body,{childList:true,subtree:true});
async function paintThumb(el){
 const value=await thumbnail(el.dataset.thumb,el.dataset.video==='1').catch(()=>null);
 if(!el.isConnected)return;
 if(!value){el.classList.add('unavailable');el.alt=el.dataset.video==='1'?'Vídeo':'Sem prévia';return}
 const src=URL.createObjectURL(value.blob);
 el.onload=el.onerror=()=>{URL.revokeObjectURL(src);el.classList.add('loaded')};
 el.src=src;
 if(el.matches('.focus img')&&$('dimensions'))$('dimensions').textContent=value.w+' × '+value.h
}
function observeMedia(root){for(const el of qa('img[data-thumb]',root))observer.observe(el)}
function formatAssetPreview({file:f},{decorative=false,whole=false}={}){
 const c=frame(f.crop),pos=c.x+'% '+c.y+'%';
 if(!isImage(f)&&!isVideo(f))return `<span class="media-file-mark">${ico(isAudio(f)?'sound':'file',32)}${isAudio(f)?'Áudio':'Documento'}</span>`;
 return `<span class="asset-image pic"><img data-thumb="${esc(f.id)}" data-video="${isVideo(f)?1:0}" alt="${decorative?'':esc(f.caption||f.name)}" decoding="async" draggable="false" style="${whole?'object-fit:contain;':'object-position:'+pos+';transform-origin:'+pos+';transform:scale('+c.z+')'}">${isVideo(f)?'<span class="media-play">'+ico('play',19)+'</span>':''}</span>`
}
function defaultTab(n){return ['character','scene','place','media','sound','object'].includes(n.type)?'gallery':'profile'}
function sheetTabs(n,name,profile,appearance){
 const tabs=[['gallery',n.type==='scene'?'Storyboard':n.type==='place'?'Atlas':'Galeria'],['profile',n.type==='character'?'Perfil':'Ficha']];
 if(appearance)tabs.push(['visual','Aparência']);
 tabs.push(['more','Vínculos']);
 return name+`<nav class="sheetTabs">${tabs.map(([key,title])=>`<button class="sheetTab" data-tab="${key}">${title}</button>`).join('')}</nav>
 <section class="char-panel" data-panel="gallery"><div class="shelfHead"><b>${esc(visualSpec(n).title)}</b><button class="softbtn" id="addMedia">${ico('plus',16)}Adicionar</button></div><div id="mediaPreview"></div></section>
 <section class="char-panel" data-panel="profile">${profile}<button class="softbtn" id="addField">${ico('plus',14)}Campo personalizado</button></section>
 <section class="char-panel" data-panel="visual">${appearance}</section>`
}
function activateTab(key){
 qa('.sheetTab').forEach(b=>{b.classList.toggle('active',b.dataset.tab===key);b.setAttribute('aria-pressed',b.dataset.tab===key)});
 qa('.char-panel').forEach(p=>p.classList.toggle('active',(p.dataset.panel||'more')===key));
 if(key!=='gallery')q('#mediaPreview video,#mediaPreview audio')?.pause();
 $('sideBody').scrollTop=0;if(panelNode)positionInspector(panelNode)
}
let playerUrl='',playerRun=0;
function releasePlayer(){
 playerRun++;const old=q('#mediaPreview video,#mediaPreview audio');
 if(old){old.pause();old.removeAttribute('src');old.load()}
 if(playerUrl)URL.revokeObjectURL(playerUrl);playerUrl=''
}
async function playInline(f,element){
 const run=playerRun;
 const row=await readFileRecord(f.id).catch(()=>null);
 if(!element.isConnected||run!==playerRun)return;
 const warn=()=>{if($('playWarn'))$('playWarn').textContent='Reprodução indisponível. Abra para baixar o original.'};
 if(!row?.blob){warn();return}
 playerUrl=URL.createObjectURL(row.blob);element.onerror=warn;element.src=playerUrl
}
function selectedList(n){
 const g=galleryState(n);
 return (n.mediaItems||[]).filter(f=>!g.filter||f.role===g.filter)
}
function redrawGallery(n,redrawNode=true){
 if(get(n.id)!==n)return;
 if(redrawNode){refreshNode(n.id);drawEdges()}
 if(panelNode===n.id){showMedia(n);positionInspector(n.id);try{document.dispatchEvent(new CustomEvent('ddhc:media',{detail:{id:n.id}}))}catch{}}
}
const roleLabel=r=>({Retrato:'Retratos',Outfit:'Outfits','Expressão':'Expressões','Referência':'Referências',Pose:'Poses',Detalhe:'Detalhes',Interior:'Interiores',Panorama:'Panoramas',Mapa:'Mapas'}[r]||r);
function showMedia(n){
 const area=$('mediaPreview');if(!area||panelNode!==n.id)return;
 releasePlayer();
 const g=galleryState(n),spec=visualSpec(n),all=n.mediaItems||[],list=selectedList(n);
 const current=list.find(f=>f.id===g.active)||list[0];g.active=current?.id;
 const roles=spec.roles,options=(r,selected)=>`<option value="${esc(r)}" ${r===selected?'selected':''}>${esc(r||'Todas')}</option>`;
 const quick=n.type==='character'?roles.slice(0,3):roles.slice(0,2);
 const filters=`<div class="filters">${['',...quick].map(role=>`<button data-filter="${esc(role)}" class="${g.filter===role?'on':''}" aria-pressed="${g.filter===role}">${role?esc(roleLabel(role)):'Todas'} <small>${role?all.filter(f=>f.role===role).length:all.length}</small></button>`).join('')}
 <label class="filterMenu ${g.filter&&!quick.includes(g.filter)?'on':''}" title="Todas as categorias">${ico('filter',17)}<select id="filterAll" aria-label="Filtrar categoria">${['',...roles].map(r=>options(r,g.filter)).join('')}</select></label></div>`;
 const title=g.filter&&!quick.includes(g.filter)?`<div class="filterTitle">${esc(g.filter)} · ${list.length}</div>`:'';
 area.className='shelf '+spec.layout;
 area.innerHTML=filters+title+`<p id="ingest" aria-live="polite" hidden></p>`;
 if(!current){
  area.insertAdjacentHTML('beforeend',`<button class="dropzone" id="dropZone"><span>${ico('upload',26)}</span><b>${g.filter?'Adicionar em '+esc(roleLabel(g.filter)):'Arraste imagens ou vídeos'}</b><small>Escolha arquivos ou cole com Ctrl + V</small></button><p class="storageNote">${ico('lock',14)} Originais preservados neste navegador</p>`);
  $('dropZone').onclick=()=>chooseFiles(n)
 }else{
  const f=current,idx=list.indexOf(f),main=coverAsset(n)?.file.id===f.id;
  const portrait=n.type==='character'&&!isVideo(f)&&isImage(f),whole=f.role==='Outfit'&&!f.crop?.manual&&frame(f.crop).z===1;
  const lead=isAudio(f)||isVideo(f)?`<${isAudio(f)?'audio':'video'} controls playsinline preload="metadata" id="inlinePlayer"></${isAudio(f)?'audio':'video'}><button id="expandAsset" aria-label="Abrir original">${ico('expand',16)}</button>`:
  `<button class="largePic" id="expandAsset" title="Ver original">${formatAssetPreview({file:f},{whole})}<span class="expand">${ico('expand',16)}</span></button>`;
  const strip=list.map((item,i)=>`<button data-pick="${esc(item.id)}" title="${esc(item.caption||item.name)}" aria-label="Selecionar ${esc(item.name)}" aria-pressed="${item===f}">${formatAssetPreview({file:item},{whole:item.role==='Outfit'})}${item.id===n.featuredId?'<i>★</i>':''}${n.type==='scene'?'<small>'+String(i+1).padStart(2,'0')+'</small>':''}</button>`).join('');
  area.insertAdjacentHTML('beforeend',`<div class="picks ${portrait?'upright':''} ${f.role==='Outfit'?'looks':''}">
    <div class="focus">${lead}${main&&isImage(f)?'<span class="coverMark">★ &nbsp;Principal</span>':''}</div>
    <div class="strip">${strip}<button class="addTile" title="Anexar mais arquivos">${ico('plus',20)}</button></div>
   </div><div id="playWarn"></div>
   <div class="filename"><b title="${esc(f.name)}">${esc(f.name)}</b><span id="dimensions">${f.w?f.w+' × '+f.h:''}</span><small>${f.size?humanSize(f.size):''}</small></div>
   <div class="assetActions">
   <button id="star" class="${main?'gold':''}" aria-pressed="${main}">${ico('star',15)}${main?'Principal':'Usar como principal'}</button>
   ${isImage(f)?`<button id="adjust">${ico('crop',15)}Enquadrar</button>`:''}${(isImage(f)||isVideo(f))?`<button id="suggest">${ico('spark',15)}Analisar</button>`:''}
   </div>
   ${isImage(f)||isVideo(f)?'<button id="makeFlow">Criar fichas a partir desta referência →</button>':''}
   <div class="details"><label>Categoria<select class="f-select" id="refRole">${[...new Set([...roles,f.role||''])].map(r=>options(r,f.role||'')).join('').replace('>Todas<','>Sem categoria<')}</select></label>
   <label>Legenda<input id="refCaption" class="f-input" value="${esc(f.caption)}" placeholder="${f.role==='Outfit'?'Ex. Uniforme de treino':'Descreva a referência'}"></label></div>
   <div class="order"><button id="backAsset" title="Mover para antes" ${idx===0?'disabled':''}>←</button>${idx+1} / ${list.length}<button id="nextAsset" title="Mover para depois" ${idx===list.length-1?'disabled':''}>→</button><button id="removeAsset">${ico('trash',14)} Remover</button></div>`);
  if($('inlinePlayer'))playInline(f,$('inlinePlayer'));
  checkOriginal(n,f,$('playWarn'));
  q('.addTile',area).onclick=()=>chooseFiles(n);
  qa('[data-pick]',area).forEach(b=>b.onclick=()=>{if(b.dataset.pick!==g.active){g.active=b.dataset.pick;redrawGallery(n,false)}});
  const active=q('[data-pick][aria-pressed=true]',area),stripNode=q('.strip',area);
  if(active){stripNode.scrollTop=active.offsetTop-stripNode.clientHeight/2+active.offsetHeight/2;stripNode.scrollLeft=active.offsetLeft-stripNode.clientWidth/2+active.offsetWidth/2}
  $('expandAsset').onclick=()=>openMediaViewer(f.id,n);
  $('star').onclick=()=>{n.featuredId=f.id;schedule();redrawGallery(n)};
  if($('adjust'))$('adjust').onclick=()=>openMediaViewer(f.id,n,true);
  if($('makeFlow'))$('makeFlow').onclick=()=>fromAsset(n,f);
  if($('suggest'))$('suggest').onclick=()=>suggestReference(n,f);
  $('refRole').onchange=e=>{f.role=e.target.value;if(g.filter)g.filter=f.role;redrawGallery(n);schedule()};
  $('refCaption').oninput=e=>{f.caption=e.target.value;active.title=f.caption||f.name;schedule()};
  function swap(delta){
   const a=all.indexOf(f),b=all.indexOf(list[idx+delta]);if(b<0)return;
   [all[a],all[b]]=[all[b],all[a]];syncFirst(n);redrawGallery(n);schedule()
  }
  $('backAsset').onclick=()=>swap(-1);$('nextAsset').onclick=()=>swap(1);
  $('removeAsset').onclick=()=>modal('Remover referência?',f.name+' será removido desta ficha.','',[{text:'Cancelar'},{text:'Remover',primary:true,fn:()=>{
   n.mediaItems=all.filter(v=>v!==f);syncFirst(n);g.active=null;schedule();redrawGallery(n);releaseUnused([f])
  }}])
 }
 function filter(value){g.filter=value;g.active=n.featuredId;showMedia(n)}
 qa('[data-filter]',area).forEach(b=>b.onclick=()=>filter(b.dataset.filter));
 $('filterAll').onchange=e=>filter(e.target.value);
 observeMedia(area)
}

let pickerTarget,uploadLine=Promise.resolve();
function chooseFiles(n){pickerTarget=n;$('mediaFile').click()}
$('mediaFile').onchange=e=>{queueFiles(pickerTarget,Array.from(e.target.files||[]));e.target.value=''};
function queueFiles(n,files){
 if(!n||!files.length||switching)return;
 if(!db||readOnlySave){toast('Anexos exigem IndexedDB disponível.');return}
 const filter=galleryState(n).filter;pendingUploads++;
 uploadLine=uploadLine.then(async()=>{
  let count=0,failed=0;const roles=visualSpec(n).roles;
  n.mediaItems||=[];
  for(const file of files){
   if(get(n.id)!==n)break;
   if(!/^(image|video|audio)\//.test(file.type)&&file.type!=='application/pdf'){failed++;continue}
   if(panelNode===n.id&&$('ingest')){$('ingest').hidden=false;$('ingest').textContent='Adicionando '+(count+failed+1)+' de '+files.length+'…'}
   try{
    const id=uid(),f={id,name:file.name,type:file.type,size:file.size,role:filter||n._skinRole||(!n.mediaItems.length?roles[0]:roles.at(-1)),caption:''};
    await writeBatch(['files'],s=>s('files').add({id,blob:file,name:file.name,type:file.type}));
    if(get(n.id)!==n){releaseUnused([f]);break}
    n.mediaItems.push(f);syncFirst(n);count++;schedule();
    if(count===1){galleryState(n).active=id;if(files.length===1)redrawGallery(n)}
    if(isImage(f)||isVideo(f)){
     const t=await thumbnail(id,isVideo(f)).catch(()=>null);
     if(t){f.w=t.w;f.h=t.h;if(panelNode===n.id&&galleryState(n).active===id&&$('dimensions'))$('dimensions').textContent=f.w+' × '+f.h;schedule()}
    }
   }catch{failed++}
  }
  if(count){if(files.length>1)redrawGallery(n);await flush()}
  if(panelNode===n.id&&$('ingest'))$('ingest').hidden=true;
  toast(count+' de '+files.length+' arquivos adicionados.'+(failed?' Confira o formato e o espaço disponível.':''))
 }).catch(()=>toast('Falha ao guardar a mídia.')).finally(()=>pendingUploads--)
}
function dropTarget(e){
 if(viewerItem||!$('modal').classList.contains('hidden'))return null;
 return get(e.target.closest('.node')?.dataset.id||panelNode)
}
document.addEventListener('dragover',e=>{
 if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();
 const n=dropTarget(e);e.dataTransfer.dropEffect=n?'copy':'none';
 $('inspector').classList.toggle('receiving',!!n&&panelNode===n.id)
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget||!$('inspector').contains(e.relatedTarget))$('inspector').classList.remove('receiving')});
document.addEventListener('drop',e=>{
 const files=Array.from(e.dataTransfer.files);if(!files.length)return;e.preventDefault();$('inspector').classList.remove('receiving');
 const n=dropTarget(e);if(!n){toast('Solte os arquivos em um bloco ou em uma ficha.');return}
 if(panelNode!==n.id)openNode(n.id);activateTab('gallery');queueFiles(n,files)
});
document.addEventListener('paste',e=>{
 const n=get(panelNode),files=Array.from(e.clipboardData?.files||[]);
 if(n&&files.length&&!viewerItem&&$('modal').classList.contains('hidden')){e.preventDefault();activateTab('gallery');queueFiles(n,files)}
});

// Permite recuperar uma referência de um JSON sem o anexo correspondente.
function hasFile(database,id){
 if(!database)return Promise.resolve(false);
 return new Promise((resolve,reject)=>{
  const req=database.transaction('files').objectStore('files').getKey(id);
  req.onsuccess=()=>resolve(req.result!==undefined);req.onerror=()=>reject(req.error)
 })
}
async function checkOriginal(n,f,warn){
 try{
  if(!db||await hasFile(db,f.id)||await hasFile(legacyDB,f.id)||!warn.isConnected)return;
  const line=document.createElement('div');line.className='lost';
  line.innerHTML='Original ausente neste navegador. <button class="softbtn">Localizar arquivo</button>';
  warn.after(line);
  q('button',line).onclick=()=>{
   const input=document.createElement('input');input.type='file';input.accept=f.type||'image/*,video/*,audio/*,.pdf';
   input.onchange=()=>{
    const file=input.files[0];if(!file)return;
    if(f.type&&file.type!==f.type){toast('Escolha um arquivo do tipo '+f.type);return}
    const same=file.name===f.name&&(!f.size||f.size===file.size);
    modal('Restaurar este anexo?',file.name+' · '+humanSize(file.size),'<p>'+(same?'O nome e o tamanho são compatíveis.':'O nome ou o tamanho difere da referência. Confira o arquivo escolhido.')+' A categoria, a legenda e o enquadramento serão mantidos.</p>',[{text:'Cancelar'},{text:'Restaurar',primary:true,fn:async()=>{
     if(get(n.id)!==n||!n.mediaItems.includes(f)||switching)return;
     pendingUploads++;
     try{
      const id=uid();
      await writeBatch(['files'],s=>s('files').add({id,blob:file,name:file.name,type:file.type}));
      if(n.featuredId===f.id)n.featuredId=id;
      Object.assign(f,{id,name:file.name,type:file.type,size:file.size,w:0,h:0});
      galleryState(n).active=id;syncFirst(n);schedule();redrawGallery(n);await flush()
     }catch{toast('Não foi possível guardar o arquivo.')}finally{pendingUploads--}
    }}])
   };
   input.click()
  }
 }catch{if(warn.isConnected)warn.textContent='Não foi possível verificar o original.'}
}

