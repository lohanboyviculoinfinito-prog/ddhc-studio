
// Mantém intactos o JSON e o banco de originais das versões anteriores.
let db,legacyDB,hasPrevious=false,dirty=false,switching=false,pendingUploads=0,readOnlySave=false;
const oldKeys=[7,6,5,4,3,2].map(i=>'ddhc-studio-v'+i);
const fallbackKey='ddhc-studio-v8-resgate';
function connectDB(name,stores){
 return new Promise((resolve,reject)=>{
  let done=false;const finish=(fn,v)=>{if(done)return;done=true;clearTimeout(relogio);fn(v)};
  // Nunca deixa a abertura do banco prender a tela inicial: limite de 4 s.
  const relogio=setTimeout(()=>finish(reject,Error('Banco demorou a responder')),4000);
  let request;
  try{request=indexedDB.open(name,1)}catch(e){finish(reject,e);return}
  request.onupgradeneeded=()=>{for(const k of stores)request.result.createObjectStore(k,{keyPath:'id'})};
  request.onsuccess=()=>finish(resolve,request.result);
  request.onerror=()=>finish(reject,request.error);
  request.onblocked=()=>finish(reject,Error('Banco ocupado'));
 })
}
function readRecord(database,store,id){
 if(!database)return Promise.resolve(undefined);
 return new Promise((resolve,reject)=>{
  const req=database.transaction(store,'readonly').objectStore(store).get(id);
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
 })
}
function writeBatch(stores,operation){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(stores,'readwrite');
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error('Operação interrompida'));
  try{operation(key=>tx.objectStore(key))}catch(error){tx.abort();reject(error)}
 })
}
const readFileRecord=async id=>(await readRecord(db,'files',id))||readRecord(legacyDB,'files',id);
const allFiles=project=>Array.from(new Map(project.nodes.flatMap(n=>(n.mediaItems||[]).map(f=>[f.id,f]))).values());
function syncFirst(n){
 const first=n.mediaItems?.[0];
 n.mediaId=first?.id||'';n.mediaName=first?.name||'';n.mediaType=first?.type||'';
 if(!n.mediaItems?.some(f=>f.id===n.featuredId))n.featuredId=first?.id||'';
}
async function restoreState(){
 try{
  db=await connectDB('ddhc-studio-v8',['projects','files','thumbs']);
  legacyDB=await connectDB('ddhc-media-v2',['files']).catch(()=>null);
  let saved=await readRecord(db,'projects','current');
  hasPrevious=!!(await readRecord(db,'projects','previous'));
  if(saved){m=normalize(saved.value);return}
 }catch(error){
  if(db){readOnlySave=true;toast('Não foi possível abrir o projeto. Gravação suspensa.');return}
  toast('IndexedDB indisponível. Somente texto neste navegador.')
 }
 try{
  const key=[fallbackKey,...oldKeys].find(k=>localStorage.getItem(k));
  if(!key)return;
  m=normalize(JSON.parse(localStorage.getItem(key)));
  if(db){await writeBatch(['projects'],s=>s('projects').put({id:'current',value:m}));toast('Projeto recuperado. A versão anterior foi preservada.')}
 }catch{readOnlySave=true;toast('Não foi possível migrar o projeto. Os dados anteriores continuam intactos.')}
}
function saveStatus(s){if($('saveText'))$('saveText').textContent=s}
async function flush(){
 clearTimeout(saveTimer);
 if(!dirty||switching||readOnlySave)return !dirty;
 dirty=false;
 try{
  if(db)await writeBatch(['projects'],s=>s('projects').put({id:'current',value:m}));
  else localStorage.setItem(fallbackKey,JSON.stringify(m));
  if(!dirty)saveStatus('Salvo localmente');return true
 }catch{
  dirty=true;saveStatus('Falha ao salvar');toast('Erro ao salvar. Exporte um backup com mídias.');return false
 }
}
function schedule(){
 dirty=true;clearTimeout(saveTimer);saveStatus('Salvando…');saveTimer=setTimeout(flush,170)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
window.addEventListener('pagehide',flush);
window.addEventListener('beforeunload',e=>{if(pendingUploads||switching||readOnlySave&&dirty){e.preventDefault();e.returnValue=''}else flush()});
async function releaseUnused(removed){
 if(!db||!removed.length||!await flush())return;
 try{
  const previous=(await readRecord(db,'projects','previous'))?.value;
  const used=new Set([...allFiles(m),...(previous?allFiles(previous):[])].map(f=>f.id));
  await writeBatch(['files','thumbs'],s=>{
   for(const f of removed)if(!used.has(f.id)){s('files').delete(f.id);s('thumbs').delete(f.id);forgetThumb(f.id)}
  })
 }catch{/* uma falha de limpeza nunca invalida o projeto */}
}
async function switchProject(next,records=[]){
 if(switching||pendingUploads){toast('Aguarde a conclusão dos anexos.');return}
 if(!db||readOnlySave){toast('Banco local indisponível. A troca foi cancelada.');return}
 clearTimeout(saveTimer);switching=true;
 const old=m;
 const busy=document.createElement('div');busy.className='busy';busy.textContent='Salvando projeto e originais…';document.body.append(busy);
 try{
  const prior=(await readRecord(db,'projects','previous'))?.value;
  const previous=old.nodes.length||old.manuscript||old.project||old.chat.length?old:prior;
  await writeBatch(['projects','files'],s=>{
   for(const file of records)s('files').add(file);
   if(previous)s('projects').put({id:'previous',value:previous});
   s('projects').put({id:'current',value:next})
  });
  hasPrevious=!!previous;dirty=false;m=next;levels=Object.create(null);selected=selectedEdge=linking=null;
  clearTimelineFocus();closeMediaViewer();closeInspector();closeOverlay();closeContext();$('analysisLog').replaceChildren();
  $('modeBanner').classList.remove('show');forgetAllThumbs();renderNodes();fit();toast('Projeto aberto');
  if(prior&&previous!==prior)releaseUnused(allFiles(prior))
 }catch{toast('Não foi possível concluir a troca. Confira o espaço disponível.');if(dirty)schedule()}
 finally{switching=false;busy.remove()}
}
async function restorePrevious(){
 const obj=await readRecord(db,'projects','previous');
 if(obj)modal('Recuperar projeto anterior?',(obj.value.project||'Sem nome')+' · '+obj.value.nodes.length+' blocos. O projeto atual ficará guardado no lugar dele.','',[{text:'Cancelar'},{text:'Recuperar',primary:true,fn:()=>switchProject(normalize(obj.value))}])
}
// Contêiner binário. Cabeçalho UTF-8 e Blobs concatenados, sem Base64 nem recompressão.
const magic='DDHC08\r\n',headerLimit=64*1024*1024;
function downloadBlob(blob,name){
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function exportPack(){
 if(pendingUploads){toast('Aguarde o fim da importação de mídias.');return}
 const project=structuredClone(m),parts=[],assets=[],missing=[];
 try{
  for(const f of allFiles(project)){
   const row=await readFileRecord(f.id);
   if(!row?.blob){missing.push(f.name);continue}
   assets.push({id:f.id,size:row.blob.size,type:row.blob.type||f.type});parts.push(row.blob)
  }
  const header=new TextEncoder().encode(JSON.stringify({project,assets,missing}));
  if(header.length>headerLimit)throw Error('Cabeçalho muito grande. Exporte o JSON.');
  const size=new ArrayBuffer(4);new DataView(size).setUint32(0,header.length,true);
  const save=()=>downloadBlob(new Blob([magic,size,header,...parts],{type:'application/octet-stream'}),'DDHC_'+(project.project||'sem_nome').replace(/[^\p{L}\p{N}-]/gu,'_').slice(0,45)+(missing.length?'_incompleto':'')+'.ddhc');
  if(missing.length)modal('Originais ausentes',missing.length+' arquivos indisponíveis neste navegador. A cópia será parcial.',esc(missing.slice(0,6).join(', ')),[{text:'Cancelar'},{text:'Exportar mesmo assim',fn:save}]);
  else save()
 }catch(err){toast('Falha ao criar backup. '+err.message)}
}
async function parseBackup(file){
 let project,records=[],isPack=await file.slice(0,8).text()===magic;
 if(isPack){
  const len=new DataView(await file.slice(8,12).arrayBuffer()).getUint32(0,true);
  let pos=12+len;
  if(len>headerLimit||pos>file.size)throw Error('Cabeçalho inválido.');
  const data=JSON.parse(await file.slice(12,pos).text());
  project=normalize(data.project);
  const ids=new Map(),files=new Map(allFiles(project).map(f=>[f.id,f]));
  for(const a of data.assets){
   if(!files.has(a.id)||ids.has(a.id)||!Number.isSafeInteger(a.size)||a.size<0||pos+a.size>file.size)throw Error('Anexo inválido.');
   const base=files.get(a.id),id=uid(),type=String(a.type||base.type);
   if(base.size&&base.size!==a.size)throw Error('Tamanho de anexo inconsistente.');
   ids.set(a.id,id);
   records.push({id,blob:file.slice(pos,pos+a.size,type),name:base.name,type});
   pos+=a.size
  }
  if(pos!==file.size)throw Error('Tamanho inválido.');
  for(const n of project.nodes){
   n.featuredId=ids.get(n.featuredId)||n.featuredId;
   for(const f of n.mediaItems)f.id=ids.get(f.id)||f.id;
   syncFirst(n)
  }
 }else{
  if(file.size>headerLimit)throw Error('Selecione um projeto JSON ou .ddhc.');
  project=normalize(JSON.parse(await file.text()))
 }
 // Um projeto importado não pode autorizar envios ou escolher um servidor sozinho.
 project.settings.gemini=false;project.settings.ollama=false;project.settings.remote=false;
 const included=new Set(records.map(f=>f.id));let missing=0;
 for(const f of allFiles(project))if(!included.has(f.id)&&!(await readFileRecord(f.id))?.blob)missing++;
 return {project,records,missing}
}
$('importFile').onchange=async e=>{
 const file=e.target.files?.[0];e.target.value='';if(!file)return;
 try{
  const {project,records,missing}=await parseBackup(file);
  modal('Abrir projeto?',(project.project||'Sem nome')+' · '+project.nodes.length+' blocos · '+records.length+' originais incluídos.',
  (missing?'<p class="alert">'+missing+' originais ausentes. O JSON contém apenas referências. Use o backup com mídias do navegador de origem.</p>':'')+'<p>O projeto atual ficará disponível em “Recuperar projeto anterior” até a próxima troca.</p>',
  [{text:'Cancelar'},{text:'Importar',primary:true,fn:()=>switchProject(project,records)}])
 }catch{toast('Projeto inválido ou incompleto. O atual foi mantido.')}
};


