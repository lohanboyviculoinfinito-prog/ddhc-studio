
// Os arquivos de origem nunca são convertidos para armazenamento.
// Só o mosaico reduzido, revisado pelo autor, pode sair do computador.
const timeLabel=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')+'.'+Math.floor(10*(t%1));
function awaitMedia(el,event,action){
 return new Promise((resolve,reject)=>{
  const done=ok=>{clearTimeout(timer);el.removeEventListener(event,good);el.removeEventListener('error',bad);if(ok)resolve();else reject(Error('Não foi possível decodificar a mídia. Tente MP4, WebM, PNG ou JPEG.'))};
  const good=()=>done(true),bad=()=>done(false),timer=setTimeout(bad,11000);
  el.addEventListener(event,good);el.addEventListener('error',bad);action()
 })
}
function createCanvas(w,h){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas
}
function drawInside(ctx,img,x,y,w,h){
 const width=img.videoWidth||img.naturalWidth||img.width,height=img.videoHeight||img.naturalHeight||img.height;
 const factor=Math.min(w/width,h/height);
 ctx.drawImage(img,x+(w-width*factor)/2,y+(h-height*factor)/2,width*factor,height*factor)
}
function rgbInfo(data){
 let light=0;const map=new Map();
 for(let i=0;i<data.length;i+=4){
  const [r,g,b]=[data[i],data[i+1],data[i+2]];light+=.2126*r+.7152*g+.0722*b;
  const key=(r>>5)*64+(g>>5)*8+(b>>5);
  const sum=map.get(key)||[0,0,0,0];sum[0]+=r;sum[1]+=g;sum[2]+=b;sum[3]++;map.set(key,sum)
 }
 const colors=Array.from(map.values()).sort((a,b)=>b[3]-a[3]).slice(0,4).map(row=>'#'+row.slice(0,3).map(v=>Math.round(v/row[3]).toString(16).padStart(2,'0')).join(''));
 return {light:Math.round(light/data.length*400/255),colors}
}
async function inspectVisual(blob,movie){
 const el=document.createElement(movie?'video':'img'),src=URL.createObjectURL(blob);
 try{
  if(movie){el.preload='auto';el.playsInline=true;el.muted=true}
  await awaitMedia(el,movie?'loadeddata':'load',()=>el.src=src);
  const w=el.naturalWidth||el.videoWidth,h=el.naturalHeight||el.videoHeight;
  if(!w||!h)throw Error('Sem imagem disponível.');
  if(movie&&!isFinite(el.duration)){
   try{await awaitMedia(el,'seeked',()=>el.currentTime=1e7)}catch{}
  }
  const seconds=movie&&Number.isFinite(el.duration)?el.duration:0;
  const count=seconds>0?Math.min(6,Math.max(2,Math.ceil(seconds*3))):1;
  const factor=Math.min(1,1024/Math.max(w,h)),out=movie?createCanvas(1056,228*Math.ceil(count/3)):createCanvas(Math.max(1,w*factor),Math.max(1,h*factor));
  const ctx=out.getContext('2d');ctx.fillStyle='#161419';ctx.fillRect(0,0,out.width,out.height);
  const small=createCanvas(48,36),sctx=small.getContext('2d',{willReadFrequently:true});
  let old=null,changes=[],times=[];const combined=new Uint8ClampedArray(48*36*4*count);
  for(let i=0;i<count;i++){
   const t=seconds*(i+.5)/count;
   if(movie&&Math.abs(el.currentTime-t)>.001)await awaitMedia(el,'seeked',()=>el.currentTime=t);
   if(movie){
    const x=i%3*352,y=Math.floor(i/3)*228;times.push(timeLabel(t));
    drawInside(ctx,el,x+2,y+2,348,196);ctx.fillStyle='#f2ca82';ctx.font='600 17px monospace';ctx.fillText((i+1)+'  ·  '+timeLabel(t),x+10,y+219)
   }else drawInside(ctx,el,0,0,out.width,out.height);
   sctx.drawImage(el,0,0,48,36);
   const pixels=sctx.getImageData(0,0,48,36).data;combined.set(pixels,i*pixels.length);
   if(old){
    let diff=0;for(let j=0;j<pixels.length;j++)diff+=Math.abs(old[j]-pixels[j]);
    changes.push({t,prev:seconds*(i-.5)/count,diff:diff/(48*36*3)})
   }
   old=pixels
  }
  const {colors,light}=rgbInfo(combined),peak=changes.sort((a,b)=>b.diff-a.diff)[0];
  const note=peak&&peak.diff>15?' Maior variação visual entre '+timeLabel(peak.prev)+' e '+timeLabel(peak.t)+'.':'';
  const summary=(movie?(seconds?timeLabel(seconds)+' · ':'')+count+' quadro(s) · ':'')+w+' × '+h+' · '+(w>h?'horizontal':h>w?'vertical':'quadrada')+' · brilho médio de '+light+'%.'+note;
  return {movie,w,h,times,colors,summary,preview:out.toDataURL('image/jpeg',.82),canvas:out}
 }finally{el.removeAttribute('src');if(movie)el.load();URL.revokeObjectURL(src)}
}
function swatchesOf(v){return v.colors.map(s=>`<i style="background:${s}" title="${s}"></i>`).join('')}
async function reviewMovie(n,f){
 const b=$('suggest');b.disabled=true;b.textContent='Lendo vídeo…';
 try{
  const record=await readFileRecord(f.id);
  if(!record?.blob)throw Error('Localize o arquivo primeiro.');
  const v=await inspectVisual(record.blob,true);
  if(!b.isConnected||panelNode!==n.id)return;
  const roles=visualSpec(n).roles;
  const review=(role,caption,desc)=>modal('Revisar vídeo',desc,`<img class="filmPreview" src="${v.preview}" alt="Quadros extraídos"><div class="paletteLine">${swatchesOf(v)}</div><p>${esc(v.summary)}</p><label>Categoria<select id="proposalRole" class="f-select">${roles.map(r=>`<option ${role===r?'selected':''}>${esc(r)}</option>`).join('')}</select></label><label>Legenda<textarea class="f-area" id="proposalCaption">${esc(caption)}</textarea></label>`,[{text:'Descartar'},{text:'Aplicar à ficha',primary:true,fn:()=>{
   if(get(n.id)!==n||!n.mediaItems.includes(f))return;
   f.role=$('proposalRole').value;f.caption=$('proposalCaption').value;galleryState(n).filter='';redrawGallery(n);schedule()
  }}]);
  const offline=reason=>review(f.role||roles[0],f.caption||v.summary,reason+' Cores e diferenças medidas entre quadros, sem áudio.');
  if(mode()==='Regras locais')return offline('Análise local.');
  const engine=mode();
  modal('Analisar os quadros?',engine+' receberá apenas o mosaico abaixo e as categorias da ficha. Sem áudio ou arquivo original.',`<img class="filmPreview" src="${v.preview}" alt="Amostras do vídeo">`,[{text:'Cancelar'},{text:'Somente local',fn:()=>offline('Análise local.')},{text:'Enviar quadros',primary:true,fn:async()=>{
   if(mode()!==engine)return;
   b.disabled=true;b.textContent='Analisando…';
   try{
    const result=await modelRequest('Analise a sequência de quadros em ordem de leitura, em português. Cite ações observáveis e as marcas de tempo, sem inventar eventos entre amostras ou falas. Escolha uma categoria de '+JSON.stringify(roles)+'. Responda apenas JSON {"role":"categoria","caption":"resumo da ação","why":"continuidade e enquadramento"}.','image',v.preview);
    if(!roles.includes(result.role)||!result.caption)throw Error();
    if(b.isConnected&&$('modal').classList.contains('hidden'))review(result.role,String(result.caption).slice(0,1200),engine+' · '+String(result.why||'Leitura das amostras').slice(0,600))
   }catch{if(b.isConnected&&$('modal').classList.contains('hidden'))offline('Modelo indisponível.')}
   finally{b.disabled=false;b.textContent='Analisar'}
  }}])
 }catch(e){toast(e.message)}finally{b.disabled=false;b.innerHTML=ico('spark',15)+'Analisar'}
}
async function fromAsset(n,f){
 const row=await readFileRecord(f.id);
 if(!row?.blob)return toast('Localize o original primeiro.');
 if(panelNode!==n.id)return;
 openIdea(f.caption||'',{blob:row.blob,name:f.name,type:f.type,existing:f.id})
}
function authButton(box,visible,after=()=>{}){
 if(!box)return;
 box.hidden=!visible;if(!visible)return;
 if(!localServer){box.innerHTML='<small>Para conectar, abra o DDHC pelo servidor local.</small>';return}
 box.innerHTML=`<button type="button" class="softbtn">${remoteReady?'Desconectar desta sessão':'Conectar OpenRouter'}</button><small aria-live="polite"></small>`;
 const b=q('button',box),state=q('small',box);
 b.onclick=async()=>{
  if(box.dataset.busy)return;
  box.dataset.busy='1';b.disabled=true;const off=remoteReady;
  state.textContent=off?'Desconectando…':'Verificando o acesso do servidor…';
  try{
   const response=await fetch(off?'/api/disconnect':'/api/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8500)});
   if(!response.ok)throw Error();
   const data=await response.json();
   if(data.url){
    const link=document.createElement('a');link.href=data.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Autorizar no OpenRouter ↗';
    state.textContent='A autorização cria uma chave na sua conta. O DDHC usará apenas modelos gratuitos. ';state.append(link);
    for(let i=0;i<150&&b.isConnected;i++){
     await new Promise(res=>setTimeout(res,4000));if(!b.isConnected)return;
     await checkRemote();if(remoteReady)break
    }
   }else remoteReady=!!data.ready;
   if(!b.isConnected)return;
   delete box.dataset.busy;authButton(box,true,after);after();
   if(q('small',box))q('small',box).textContent=remoteReady?'Conectado. A chave fica na memória do servidor.':'Sem conexão ativa. Para revogar a chave, use sua conta do OpenRouter.'
  }catch{state.textContent='Servidor sem acesso ao OpenRouter. Use a análise local ou rode o pacote no seu computador.'}
  finally{delete box.dataset.busy;b.disabled=false}
 }
}

