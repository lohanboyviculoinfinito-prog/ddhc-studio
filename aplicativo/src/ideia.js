
// A sessão de revisão fica isolada. Só a aprovação grava o plano e os arquivos.
const dialog=$('idea');
const exampleText='Lohan Arantes voltou à cidade depois de três anos. Nero esperava Lohan na estação. Lohan abraçou Nero.';
let draft=null;
function openIdea(text='',asset=null){
 closeContext();closeOverlay();closeInspector();
 const d=draft={assets:[],project:m,pending:0,revision:0,plan:null};
 dialog.innerHTML=`<header><div><span class="kicker">DDHC &nbsp; / &nbsp; COAUTOR</span><h2>Da ideia ao fluxo</h2></div><button class="close" aria-label="Fechar prévia">${ico('close',18)}</button></header>
 <div class="ideaBody"><section class="ideaInput">
 <div class="lineIdea"><label for="ideaText">Sua ideia</label><button id="example">Usar exemplo</button></div>
 <textarea id="ideaText" maxlength="18000" placeholder="Quem está na cena? Onde acontece? O que muda depois?">${esc(text.slice(0,18000))}</textarea>
 <div id="attached"></div><button id="addIdeaMedia">${ico('upload',16)} Imagens e vídeos <small>até 4</small></button><input type="file" id="ideaFiles" accept="image/*,video/*" multiple hidden>
 <div class="lineIdea engineLine"><label for="ideaEngine">Análise</label><select id="ideaEngine" class="f-select"><option value="local">Local · sem envio</option><option value="gemini">Gemini · API</option><option value="studio">Gemini na guia</option><option value="router">OpenRouter · grátis</option><option value="ollama">Ollama</option></select></div>
 <div id="ideaAuth"></div><div id="googlePanel" hidden></div><p id="scope"></p><button class="primarybtn" id="interpret">${ico('spark',17)} Interpretar ideia</button><p id="issue" role="status"></p>
 </section><section class="ideaResults">
 <div id="resultHeader"></div><div id="mapPreview"></div><div id="reviews"></div></section></div>
 <footer><small id="selection"></small><button class="primarybtn" id="applyIdea" disabled>Adicionar ao fluxo</button></footer>`;
 dialog.showModal();q('.close',dialog).onclick=()=>dialog.close();
 $('ideaText').oninput=()=>{resetProposal();invalidateTransfer()};
 $('ideaEngine').value=m.settings.gemini?'gemini':m.settings.remote?'router':m.settings.ollama?'ollama':'local';
 $('ideaEngine').onchange=()=>{resetProposal();explainIdea()};
 $('example').onclick=()=>{
  if($('ideaText').value.trim()&&$('ideaText').value!==exampleText&&!confirm('Substituir o rascunho pelo exemplo? O manuscrito será mantido.'))return;
  $('ideaText').value=exampleText;invalidateTransfer();$('ideaEngine').value='local';explainIdea();interpretIdea()
 };
 $('interpret').onclick=interpretIdea;
 $('addIdeaMedia').onclick=()=>$('ideaFiles').click();
 $('ideaFiles').onchange=e=>{addSources([...e.target.files]);e.target.value=''};
 dialog.ondragover=e=>e.preventDefault();dialog.ondrop=e=>{e.preventDefault();addSources([...e.dataTransfer.files])};
 dialog.onpaste=e=>{if(e.clipboardData?.files.length){e.preventDefault();addSources([...e.clipboardData.files])}};
 $('applyIdea').onclick=acceptIdea;
 resetProposal();explainIdea();
 if(asset)addSources([asset]);
 checkRemote().then(()=>{if(d===draft&&dialog.open&&!$('ideaAuth').dataset.busy)explainIdea()})
}
dialog.onclose=()=>{draft=null;dialog.replaceChildren();$('welcome').classList.remove('inicio-saiu')};
dialog.oncancel=e=>{if(draft?.saving)e.preventDefault()};
$('startIdea').onclick=()=>openIdea();
$('ideaFromText').onclick=()=>openIdea(m.manuscript);
function explainIdea(){
 const engine=$('ideaEngine').value,remote=engine==='router';
 authButton($('ideaAuth'),remote,()=>explainIdea());
 const google=engine==='gemini'||engine==='studio';$('googlePanel').hidden=!google;$('interpret').hidden=engine==='studio';
 if(google){showGoogleMode(engine);return}
 $('scope').textContent=engine==='local'?'Classificação de texto, cores e variações entre quadros. Sem reconhecimento de objetos ou falas.':remote&&!remoteReady?'Sem chave ativa. A prévia usará a análise local.':'Ao interpretar, você envia o texto e as prévias visíveis a '+(remote?'OpenRouter e ao modelo gratuito selecionado':'Ollama no endereço configurado')+'. Vídeos usam até seis quadros, sem áudio.';
 $('interpret').innerHTML=ico('spark',16)+(engine==='local'||remote&&!remoteReady?'Interpretar ideia':'Enviar e interpretar')
}
function resetProposal(){
 draft.plan=null;draft.revision++;
 $('resultHeader').textContent='';$('reviews').replaceChildren();
 $('mapPreview').innerHTML=`<div class="placeholderIdea">${ico('link',38)}<b>Prévia do fluxo</b><p>Veja como os personagens, os lugares e os acontecimentos se conectam. Escolha o que deseja manter.</p></div>`;
 $('applyIdea').disabled=true;$('selection').textContent='Nada foi adicionado ao projeto.';$('issue').textContent=''
}
async function addSources(files){
 const d=draft;if(!d||d.pending||d.saving)return;
 resetProposal();d.pending++;$('interpret').disabled=true;$('addIdeaMedia').disabled=true;$('example').disabled=true;
 try{
  for(const f of files){
   if(d!==draft)return;
   if(d.assets.length>=4){$('issue').textContent='Use até quatro referências por análise.';break}
   if(!isImage(f)&&!isVideo(f)){$('issue').textContent='Selecione imagens ou vídeos.';continue}
   $('issue').textContent='Lendo '+f.name+'…';
   const vis=await inspectVisual(f.blob||f,isVideo(f));if(d!==draft)return;
   d.assets.push({...vis,blob:f.blob||f,name:f.name,type:f.type,existing:f.existing});
   renderSources();$('issue').textContent=''
  }
 }catch(e){if(d===draft)$('issue').textContent=e.message}
 finally{d.pending--;if(d===draft){invalidateTransfer();explainIdea();$('interpret').disabled=false;$('addIdeaMedia').disabled=false;$('example').disabled=false}}
}
function renderSources(){
 $('attached').innerHTML=draft.assets.map((v,i)=>`<div class="sourceCard"><div class="lineIdea"><b>${esc(v.name)}</b><button aria-label="Remover referência ${i+1}" data-cut="${i}">×</button></div><img src="${v.preview}" alt="Prévia ${i+1}"><div class="paletteLine">${swatchesOf(v)}</div><small>${esc(v.summary)}</small></div>`).join('');
 qa('[data-cut]',dialog).forEach(b=>b.onclick=()=>{draft.assets.splice(+b.dataset.cut,1);resetProposal();renderSources();invalidateTransfer();explainIdea()})
}
async function interpretIdea(){
 const d=draft,raw=$('ideaText').value.trim();if(d.pending||d.saving)return;
 resetProposal();
 if(!raw&&!d.assets.length){$('issue').textContent='Escreva uma ideia ou adicione uma referência.';return}
 const engine=$('ideaEngine').value,rev=d.revision;
 const external=engine==='gemini'?geminiReady:engine==='router'?remoteReady:engine==='ollama';
 const original=!!$('sendFullClip')?.checked&&engine==='gemini'&&canUseVideo(d.assets);
 const use=external?(engine==='gemini'?'Gemini 3.1 Flash-Lite':engine==='router'?'OpenRouter':'Ollama'):'Análise local';
 let result,source=use;
 $('interpret').disabled=true;$('interpret').textContent='Interpretando…';$('example').disabled=true;
 try{
  if(external){
   try{result=await planWithVision(raw,d.assets,engine,original)}
   catch(err){source='Análise local · modelo indisponível';if(d===draft&&d.revision===rev)$('issue').textContent=engine==='gemini'?'Gemini não concluiu a análise. '+(err.safeMessage||'Revise a conexão e a resposta.'):'Modelo indisponível. Usando classificação local.'}
  }
  if(d!==draft||d.revision!==rev)return;
  if(!result)result=planLocal(raw,d.assets);
  presentIdea(d,result,source)
 }catch(e){if(d===draft)$('issue').textContent='Não consegui montar a prévia. Tente um trecho menor.'}
 finally{if(d===draft){$('interpret').disabled=false;$('example').disabled=false;explainIdea()}}
}
function drawReviews(){
 const d=draft,{cards,relations}=d.plan;
 $('resultHeader').innerHTML=`<b>Prévia do fluxo</b><span>${esc(d.source)}</span>`;
 $('reviews').innerHTML=`<h3>Revisar fichas</h3>${cards.map((c,i)=>`<div class="proposal" style="--accent:${kinds[c.type][1]}">
 <div><input type="checkbox" checked aria-label="Incluir ficha ${i+1}" data-on="${i}"><span>${ico(kinds[c.type][2],16)}</span><input class="cTitle" aria-label="Título da ficha ${i+1}" data-title="${i}" maxlength="160" value="${esc(c.title)}"><button data-expand="${i}" aria-expanded="false">Editar</button></div>
 <section id="prop${i}" hidden><label>Tipo<select class="f-select" data-kind="${i}">${Object.entries(kinds).map(([t,k])=>`<option value="${t}" ${c.type===t?'selected':''}>${esc(k[0])}</option>`).join('')}</select></label>
 <label>Descrição<textarea class="f-area" data-body="${i}">${esc(c.body)}</textarea></label>
 <label>Data<input class="f-input" type="date" data-when="${i}" value="${esc(c.date)}"></label>
 ${Object.entries(c.fields).map(([k,v])=>`<label>${esc(k)}<input class="f-input" data-p="${i}" data-key="${esc(k)}" value="${esc(v)}"></label>`).join('')}</section></div>`).join('')}
 <div id="planLinks"></div><div id="planMedia"></div>`;
 qa('[data-expand]',dialog).forEach(b=>b.onclick=()=>{const section=$('prop'+b.dataset.expand);section.hidden=!section.hidden;b.setAttribute('aria-expanded',String(!section.hidden));b.textContent=section.hidden?'Editar':'Fechar'});
 const bind=(attr,key,get)=>qa('[data-'+attr+']',dialog).forEach(el=>el.oninput=()=>{const c=cards[+el.dataset[attr]];c[key]=get(el);if(attr==='kind'){el.closest('.proposal').style.setProperty('--accent',kinds[c.type][1]);q('span',el.closest('.proposal')).innerHTML=ico(kinds[c.type][2],16)}updateMap()});
 bind('on','on',el=>el.checked);bind('title','title',el=>el.value);bind('kind','type',el=>el.value);bind('body','body',el=>el.value);bind('when','date',el=>el.value);
 qa('[data-p]',dialog).forEach(el=>el.oninput=()=>cards[el.dataset.p].fields[el.dataset.key]=el.value);
 updateMap()
}
function graphLayout(cards){
 const lanes=[[],[],[]];
 for(const c of cards)lanes[c.type==='character'||c.type==='group'?0:c.type==='place'||c.type==='object'||c.type==='media'?2:1].push(c);
 const columns=lanes.filter(v=>v.length),rows=Math.max(1,...columns.map(l=>l.length)),spots=new Map();
 columns.forEach((items,j)=>items.forEach((c,i)=>spots.set(c.id,{x:j,y:i+(rows-items.length)/2})));
 return {columns,rows,spots}
}
const included=c=>c.on&&c.title.trim();
function updateMap(){
 const d=draft,all=d.plan.cards,cs=all.filter(included),{columns,rows,spots}=graphLayout(cs);
 const links=d.plan.relations.filter(e=>spots.has(e.from)&&spots.has(e.to));
 const width=Math.max(380,columns.length*194),height=rows*79+18;
 const point=id=>{const p=spots.get(id);return [p.x*194+(width-columns.length*194)/2+97,p.y*79+46]};
 const tiny=(s,len)=>esc(s.length>len?s.slice(0,len-1)+'…':s);
 let paths=links.filter(e=>e.on).map(e=>{
  let [a,b]=point(e.from),[x,y]=point(e.to),dir=Math.sign(x-a);
  if(!dir)return `<path d="M${a} ${b} L${x} ${y}"/>`;
  const mid=(a+x)/2;
  return `<path d="M${a+dir*72} ${b} C${mid} ${b} ${mid} ${y} ${x-dir*72} ${y}"/>`
 }).join('');
 const linkTotal=links.filter(e=>e.on).length,cardCount=cs.length===1?'1 ficha':cs.length+' fichas',linkCount=linkTotal===1?'1 ligação':linkTotal+' ligações';
 $('mapPreview').innerHTML=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Mapa com ${cardCount} e ${linkCount}"><g fill="none" stroke="#cca866" stroke-width="1.5">${paths}</g>${cs.map(c=>{
  const [x,y]=point(c.id),[type,color]=kinds[c.type];
  return `<g transform="translate(${x-78} ${y-26})"><rect width="156" height="52" rx="10" fill="#241b1e" stroke="${color}" stroke-opacity=".65"/><circle cx="13" cy="16" r="3" fill="${color}"/><text x="22" y="19" font-weight="600" font-size="10" fill="#eaca92">${esc(type.toUpperCase())}</text><text x="11" y="38" fill="#fff1d9" font-size="12" font-weight="600">${tiny(c.title,20)}</text></g>`
 }).join('')}</svg>`;
 const byId=id=>all.find(c=>c.id===id);
 $('planLinks').innerHTML=links.length?'<h3>Ligações propostas</h3>'+links.map(e=>`<label><input type="checkbox" data-rel="${d.plan.relations.indexOf(e)}" ${e.on?'checked':''}><span>${tiny(byId(e.from).title,35)} <em>${esc(e.relation)}</em> ${tiny(byId(e.to).title,35)}</span></label>`).join(''):'';
 qa('[data-rel]',dialog).forEach(el=>el.onchange=()=>{d.plan.relations[el.dataset.rel].on=el.checked;updateMap()});
 $('planMedia').innerHTML=d.assets.length?'<h3>Vincular originais</h3>'+d.assets.map((v,i)=>`<label>${esc(v.name)}<select class="f-select" data-assign="${i}"><option value="-1">Não anexar</option>${cs.map(c=>`<option value="${c.key}" ${d.assignment[i]===c.key?'selected':''}>${esc(c.title)}</option>`).join('')}</select></label>`).join(''):'';
 qa('[data-assign]',dialog).forEach(el=>el.onchange=()=>d.assignment[el.dataset.assign]=+el.value);
 $('selection').textContent=cardCount+' · '+linkCount+' · '+(cs.some(c=>existingCard(c))?'Fichas de mesmo nome e tipo serão reutilizadas.':'Aguardando sua aprovação.');
 $('applyIdea').disabled=!cs.length
}
const existingCard=c=>m.nodes.find(n=>n.type===c.type&&normalizeWords(n.title.trim())===normalizeWords(c.title.trim()));
async function acceptIdea(){
 const d=draft;if(!d?.plan||d.saving||switching||m!==d.project)return;
 if(pendingUploads||readOnlySave||!db){$('issue').textContent='Aguarde os anexos e verifique o armazenamento local.';return}
 const cards=d.plan.cards.filter(included),{spots}=graphLayout(cards);
 if(!cards.length)return;
 const next=structuredClone(m),map=new Map(),records=[];
 const startX=m.nodes.length?Math.max(...m.nodes.map(n=>n.x+dims(n.id).w))+170:60;
 const distance=d.assets.length?440:230;
 for(const c of cards){
  const pt=spots.get(c.id);
  let target=next.nodes.find(n=>n.type===c.type&&normalizeWords(n.title.trim())===normalizeWords(c.title.trim()));
  if(!target){
   target={id:uid(),title:c.title.trim(),body:c.body,type:c.type,fields:{...c.fields},date:c.date||'',x:startX+pt.x*474,y:70+pt.y*distance,mediaItems:[]};
   next.nodes.push(target)
  }
  target.mediaItems??=[];map.set(c.id,target);
  d.assets.forEach((v,i)=>{
   if(d.assignment[i]!==c.key||target.mediaItems.some(f=>f.id===v.existing))return;
   const id=v.existing||uid(),roles=visualSpec(target).roles;
   if(!v.existing)records.push({id,name:v.name,type:v.type,blob:v.blob});
   const f={id,name:v.name,type:v.type,size:v.blob.size,caption:'',w:v.w,h:v.h,role:roles[0]};
   f.role=localSuggestion(target,f,v).role;target.mediaItems.push(f);syncFirst(target)
  })
 }
 for(const e of d.plan.relations){
  const from=map.get(e.from)?.id,to=map.get(e.to)?.id;
  if(e.on&&from&&to&&from!==to&&!next.edges.some(v=>v.from===from&&v.to===to))next.edges.push({id:uid(),from,to,relation:e.relation})
 }
 const created=next.nodes.length-m.nodes.length,linked=next.edges.length-m.edges.length;
 d.saving=true;switching=true;clearTimeout(saveTimer);dialog.inert=true;
 try{
  await writeBatch(['projects','files'],s=>{for(const r of records)s('files').add(r);s('projects').put({id:'current',value:next})});
  m=next;dirty=false;selected=null;selectedEdge=null;dialog.close();renderNodes();fit();toast((created===1?'1 nova ficha':created+' novas fichas')+' · '+(linked===1?'1 ligação adicionada':linked+' ligações adicionadas'))
 }catch{$('issue').textContent='Não foi possível salvar. Confira o espaço disponível. Nenhuma ficha foi alterada.'}
 finally{switching=false;d.saving=false;dialog.inert=false;if(dirty)schedule()}
}


