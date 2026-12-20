// O HTML só conhece o estado do servidor. A chave é lida pelo inicializador.
const studioURL='https://aistudio.google.com/prompts/new_chat?model=gemini-3.1-flash-lite';
async function checkGemini(){
 if(!localServer)return;
 try{
  const response=await fetch('/api/gemini/status',{cache:'no-store',signal:AbortSignal.timeout(2300)});
  geminiReady=!!(response.ok&&(await response.json()).ready)
 }catch{geminiReady=false}
}
function geminiInfo(){
 return `<p><b>Gemini 3.1 Flash-Lite</b> · ${geminiReady?'Chave configurada no servidor.':'Chave ausente. Use Iniciar_Gemini.bat ou escolha Gemini na guia em Interpretar ideia.'}</p>
 <p>Use somente um projeto Free Tier sem faturamento. As consultas enviam material ao Google, que pode usá-lo para melhorar produtos. Evite conteúdo confidencial.</p>`
}
function canUseVideo(media){
 return media.length===1&&media[0].movie&&media[0].blob.size<=12582912&&['video/mp4','video/webm','video/quicktime','video/mpeg'].includes(media[0].type)
}
async function askGemini(prompt,kind,image){
 const fail=msg=>{const err=new Error(msg);err.safeMessage=msg;throw err};
 if(!localServer||!geminiReady)return fail('Abra o DDHC pelo inicializador do Gemini.');
 let r;
 try{
  r=await fetch('/api/gemini',{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(kind==='video'?108000:65000),body:JSON.stringify({kind,prompt,image})})
 }catch{return fail('O servidor local não respondeu.')}
 if(!r.ok)return fail(({403:'O acesso foi recusado. Confira a chave e o projeto.',413:'A mídia excede o limite local.',429:'A cota ou a capacidade está esgotada. Tente mais tarde.',503:'Servidor sem chave habilitada.'})[r.status]||'Sem resposta válida do modelo.');
 const data=await r.json();if(typeof data.text!=='string')return fail('A resposta está vazia.');
 return kind==='story'?data.text:JSON.parse(data.text)
}
function presentIdea(d,result,source){
 d.plan=result;d.source=source;
 result.cards.forEach((c,i)=>{c.key=i;c.on=true;c.attachments=c.media||[]});
 result.relations.forEach(e=>e.on=true);
 d.assignment=d.assets.map((v,i)=>result.cards.findIndex(c=>c.attachments.includes(i)));
 drawReviews()
}
function invalidateTransfer(){
 if($('geminiReply'))$('geminiReply').value='';
 if($('manualPrompt'))$('manualPrompt').value='';
 if($('transferState'))$('transferState').textContent=''
}
function showGoogleMode(engine){
 const panel=$('googlePanel'),d=draft;
 if(engine==='gemini'){
  panel.dataset.engine='gemini';
  const full=canUseVideo(d.assets),was=$('sendFullClip')?.checked&&full;
  panel.innerHTML=`<div class="googleChoice"><b>Gemini 3.1 Flash-Lite</b>
  <small>${geminiReady?'Chave configurada · limite do projeto gratuito':'Sem chave no servidor. Use Iniciar_Gemini.bat ou continue pela guia.'}</small>
  ${geminiReady&&full?'<label><input type="checkbox" id="sendFullClip"> Enviar vídeo original, incluindo áudio, ao Google</label>':''}
  ${geminiReady?'':'<button class="softbtn" id="goStudio">Usar Gemini na guia</button>'}</div>`;
  if($('goStudio'))$('goStudio').onclick=()=>{$('ideaEngine').value='studio';resetProposal();explainIdea()};
  const label=()=>{
   const original=$('sendFullClip')?.checked;
   $('scope').textContent=geminiReady?'Você enviará '+(original?'o texto e o vídeo com som':d.assets.length?'o texto e prévias de imagens ou quadros, sem áudio':'o texto da ideia')+' ao Google. Na cota gratuita, o conteúdo pode ser usado para melhorar produtos.':'Sem conexão, a análise usa apenas o classificador local.';
   $('interpret').innerHTML=ico('spark',16)+(geminiReady?(original?'Enviar vídeo e interpretar':'Enviar ao Gemini'):'Interpretar localmente')
  };
  if($('sendFullClip')){$('sendFullClip').checked=!!was;$('sendFullClip').onchange=()=>{resetProposal();label()}}
  label();return
 }
 $('scope').textContent='A transferência é manual. Não cole chaves. Use um projeto gratuito e evite material confidencial.';
 if(panel.dataset.engine==='studio'&&$('copyIdea'))return;
 panel.dataset.engine='studio';
 panel.innerHTML=`<div class="googleChoice"><b>Gemini na guia</b>
 <small>Copie o pedido, cole no AI Studio e envie. Se houver mídias, anexe-as na mesma ordem. Volte com a resposta em JSON.</small>
 <button id="copyIdea" class="softbtn">${ico('duplicate',14)} Copiar pedido</button>
 <a href="${studioURL}" target="_blank" rel="noreferrer noopener">Abrir Google AI Studio ↗</a>
 <small id="transferState" role="status"></small>
 <textarea id="manualPrompt" class="f-area" readonly hidden aria-label="Pedido para o Gemini"></textarea>
 <label for="geminiReply">Resposta do Gemini</label><textarea id="geminiReply" class="f-area" rows="3" placeholder="Cole aqui o JSON com as fichas e ligações"></textarea>
 <button id="readGemini" class="primarybtn">${ico('spark',16)} Revisar fichas</button></div>`;
 $('copyIdea').onclick=async()=>{
  if(!d.assets.length&&!$('ideaText').value.trim()){$('issue').textContent='Escreva a ideia ou escolha uma referência.';return}
  if(d.pending)return;
  const text=ideaPrompt($('ideaText').value.trim(),d.assets,true);
  const output=$('transferState'),box=$('manualPrompt');
  try{await navigator.clipboard.writeText(text);output.textContent='Pedido copiado. Só o texto foi copiado.';box.hidden=true}
  catch{box.value=text;box.hidden=false;box.select();output.textContent='Pressione Ctrl + C para copiar o pedido selecionado.'}
 };
 $('geminiReply').oninput=resetProposal;
 $('readGemini').onclick=()=>{
  if(d.pending||d.saving)return;
  const result=$('geminiReply').value.trim();
  if(!result||result.length>180000||!result.includes('{')){$('issue').textContent='Cole a resposta completa em JSON.';return}
  try{
   const raw=JSON.parse(result.slice(result.indexOf('{'),result.lastIndexOf('}')+1));
   const plan=sanitizePlan(raw,d.assets);
   $('issue').textContent='';presentIdea(d,plan,'Gemini · resposta importada')
  }catch{$('issue').textContent='Resposta inválida. Peça ao Gemini um único JSON com cards e relations.'}
 }
}

