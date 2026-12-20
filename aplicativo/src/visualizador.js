
// O enquadramento é um ponto focal e uma escala. O Blob permanece intocado.
let viewerRun=0,fullURL='',viewerKeys=null;
const viewer=$('mediaViewer'),content=$('viewerContent');
function clearViewer(){
 viewerRun++;viewerKeys=null;content.onwheel=null;content.ondblclick=null;
 const movie=q('video,audio',content);if(movie){movie.pause();movie.removeAttribute('src');movie.load()}
 content.replaceChildren();$('viewTools').replaceChildren();$('viewerFooter').replaceChildren();
 if(fullURL)URL.revokeObjectURL(fullURL);fullURL=''
}
function closeMediaViewer(){
 if(document.fullscreenElement===viewer)document.exitFullscreen().catch(()=>{});
 viewerItem=null;clearViewer();viewer.classList.add('hidden')
}
$('viewerClose').onclick=closeMediaViewer;
viewer.addEventListener('click',e=>{if(e.target===viewer)closeMediaViewer()});
async function openMediaViewer(id,n,editing=false){
 const files=n.mediaItems||[],f=files.find(v=>v.id===id);if(!f)return;
 q('#inlinePlayer')?.pause();clearViewer();viewerItem=id;const run=viewerRun;
 $('viewerTitle').textContent=(editing?'Enquadrar · ':'')+f.name;
 viewer.classList.remove('hidden');$('viewerClose').focus();
 content.textContent='Abrindo original…';
 const row=await readFileRecord(id).catch(()=>null);
 if(run!==viewerRun)return;
 if(!row?.blob){content.textContent='Original indisponível. Importe o backup com mídias do navegador de origem.';return}
 fullURL=URL.createObjectURL(row.blob);content.replaceChildren();
 const footer=$('viewerFooter'),tools=$('viewTools'),image=isImage(f);
 const linked=selectedList(n),list=linked.includes(f)?linked:files;
 tools.innerHTML=`<button id="saveOriginal" title="Baixar original">${ico('download',18)}</button><button id="full" title="Tela cheia">${ico('expand',18)}</button>`;
 $('saveOriginal').onclick=()=>downloadBlob(row.blob,f.name);
 $('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await viewer.requestFullscreen()}
  catch{$('viewerTitle').textContent='O navegador permite apenas a visualização em janela.'}
 };
 const see=delta=>{if(list.length>1&&!editing)openMediaViewer(list[(list.indexOf(f)+delta+list.length)%list.length].id,n)};
 footer.innerHTML=`${!editing&&list.length>1?'<button id="prev" aria-label="Anterior">‹</button><span>'+(list.indexOf(f)+1)+' / '+list.length+'</span><button id="next" aria-label="Próxima">›</button>':''}
  ${image?`<button id="zoomLess" aria-label="Diminuir">−</button><input id="scale" type="range" min="1" max="${editing?5:12}" step=".01" value="1" aria-label="Zoom"><button id="zoomMore" aria-label="Ampliar">+</button><button id="resetView" title="Restaurar">100%</button>`:''}
  ${editing?'<button class="softbtn" id="cancelFrame">Cancelar</button><button id="saveFrame" class="primarybtn">Salvar enquadramento</button>':`<span id="actual">Original · ${humanSize(row.blob.size)}</span>`}`;
 if($('prev')){$('prev').onclick=()=>see(-1);$('next').onclick=()=>see(1)}
 viewerKeys=e=>{if(e.target.type!=='range'){if(e.key==='ArrowRight')see(1);if(e.key==='ArrowLeft')see(-1)}};
 if(!image){
  if(isVideo(f)||isAudio(f)){
   const el=document.createElement(isVideo(f)?'video':'audio');el.src=fullURL;el.controls=true;el.playsInline=true;el.className='viewerVideo';
   el.onerror=()=>{$('actual').textContent='Formato incompatível. Use Baixar original.'};content.append(el)
  }else{
   const a=document.createElement('a');a.href=fullURL;a.download=f.name;a.textContent='Baixar '+f.name;content.append(a)
  }
  return
 }
 const ratio=({portrait:4/5,panorama:2.45,cinema:2.1,cover:.72,artifact:1})[visualSpec(n).layout]||1.6;
 const box=document.createElement('div'),el=document.createElement('img');
 box.className=editing?'lightbox framing':'lightbox';box.style.setProperty('--ratio',ratio);
 box.append(el);content.append(box);
 el.alt=f.caption||f.name;el.draggable=false;
 let pos=editing?frame(f.crop):{z:1,x:50,y:50},dragging=null;
 function paint(){
  const anchor=pos.x+'% '+pos.y+'%';el.style.objectPosition=anchor;el.style.transformOrigin=anchor;
  el.style.transform='scale('+pos.z+')';$('scale').value=pos.z;$('resetView').textContent=Math.round(pos.z*100)+'%'
 }
 function scale(z){pos.z=clamp(z,1,editing?5:12);paint()}
 el.onload=()=>{if(run!==viewerRun)return;if($('actual'))$('actual').textContent=el.naturalWidth+' × '+el.naturalHeight+' · '+humanSize(row.blob.size);paint()};
 el.onerror=()=>{if(run===viewerRun){box.textContent='Formato não suportado. Baixe o original pelo botão superior.';if($('saveFrame'))$('saveFrame').disabled=true}};
 el.src=fullURL;paint();
 $('zoomLess').onclick=()=>scale(pos.z/1.25);$('zoomMore').onclick=()=>scale(pos.z*1.25);
 $('scale').oninput=e=>scale(+e.target.value);
 $('resetView').onclick=()=>{pos=editing?frame():{z:1,x:50,y:50};paint()};
 content.ondblclick=()=>scale(pos.z===1?2:1);
 content.onwheel=e=>{e.preventDefault();scale(pos.z*Math.exp(-e.deltaY*.0015))};
 box.onpointerdown=e=>{
  if(!el.naturalWidth)return;
  box.setPointerCapture(e.pointerId);
  const w=box.clientWidth,h=box.clientHeight;
  const s=(editing?Math.max:Math.min)(w/el.naturalWidth,h/el.naturalHeight)*pos.z;
  dragging={px:e.clientX,py:e.clientY,x:pos.x,y:pos.y,dx:el.naturalWidth*s-w,dy:el.naturalHeight*s-h}
 };
 box.onpointermove=e=>{
  if(!dragging)return;const d=dragging;
  if(d.dx>0)pos.x=clamp(d.x-(e.clientX-d.px)*100/d.dx,0,100);
  if(d.dy>0)pos.y=clamp(d.y-(e.clientY-d.py)*100/d.dy,0,100);
  paint()
 };
 box.onpointerup=box.onpointercancel=()=>dragging=null;
 if(editing){
  const tip=document.createElement('small');tip.className='frameTip';tip.textContent='Arraste para reposicionar. Use a roda ou o controle para ampliar.';content.append(tip);
  $('cancelFrame').onclick=closeMediaViewer;
  $('saveFrame').onclick=()=>{if(!el.naturalWidth)return;f.crop={...pos,manual:true};schedule();closeMediaViewer();redrawGallery(n);toast('Enquadramento salvo. Original preservado.')}
 }
}

