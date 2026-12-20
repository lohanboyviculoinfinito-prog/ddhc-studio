// Compartilhamento e sincronização automática entre duas pessoas (interface + transporte MQTT).
// O conteúdo nunca sai em claro: SyncCore cifra tudo no aparelho (AES-256-GCM, chave derivada do código da história)
// antes de publicar no tópico da caixa em um broker público gratuito (EMQX/HiveMQ). O broker só vê bytes embaralhados.
//
// CANAL DE ESTADO (dhc/2/<caixa>/#; caixa = 32 hex derivados do código da história):
//   s/<prof>/<aba>  estado (CRDT) cifrado, em fragmentos {i,n,d,o,s}. Cada ABA (identidade da sessão, no sessionStorage)
//                   publica numa "professora" (prof) e numa revisão (rev = s) que só sobe quando o conteúdo muda.
//   o/<aba>         "oi" pequeno {q:1,o,p,r,h,novo?} a cada INTERVALO: quem manda, professora, revisão e hash do estado atual.
//   Regras:
//   R1  da mesma aba só vale o (prof, rev) mais alto que já vimos; pacote antigo é ignorado.
//   R2  "oi" de aba desconhecida, de (prof, rev) maior que o nosso registro dela, ou com hash diferente do que temos dela ⇒
//       reenvia o nosso estado (mesma revisão se nada mudou) e pergunta de volta com "novo". Uma resposta a cada 3 s por aba.
//   R3  estado recebido de outra aba é mesclado (CRDT) ao nosso; se mudou algo, a revisão sobe e o estado mesclado é publicado.
//   Só conversa o que arranha: réplicas com o mesmo hash ficam quietas ("oi" não recebe resposta).
// O estado CRDT fica guardado no sessionStorage por caixa, para que recarregar a página não faça a aba "esquecer" o que já
// sabia. Ao recarregar, o estado guardado é aplicado ao projeto local antes de qualquer comparação.
//
// PORTARIA — pedir para entrar e o dono aprovar (dhc/p/<portaria>/#; portaria = 32 hex derivados do código público PUB-…):
//   q/<aba>  pedido: selado com a chave do código público {t:'pedir', id, aba, epk, nome} (epk = chave pública ECDH efêmera).
//            O dono, que tem a história aberta e o código público (guardado no projeto), lê, guarda e mostra na lista.
//   r/<aba>  resposta do dono: {para:id, epk, ct}. ct é selado com ECDH entre um par efêmero do dono e epk do pedido:
//            só quem tem a chave privada do pedido abre. Dentro vai {t:'ok', id, codigo} (o código da história) ou {t:'nao', ...}.
//   Quem só tem o código público não abre a história; quem pede só entra se o dono aprovar. Se o dono recusar, nada é enviado.
// Só age quando o autor cria um código, entra com um código/pedido ou usa a portaria em Configurações → Compartilhar história.
const Sync=(()=>{
 const KEY='ddhc-sync-',PORKEY='ddhc-portaria-',INTERVALO=2500,RAIZ='dhc/2/',PRAIZ='dhc/p/';
 const $s=id=>document.getElementById(id);
 const chave=v=>SyncCore.chave(v),hashDe=st=>SyncCore.hashDe(st);
 // normaliza nodes/edges para objeto indexado por id (aceita lista [..] também)
 const fixar=v=>{const o=JSON.parse(JSON.stringify(v));for(const k of ['nodes','edges'])if(o&&o[k]&&Array.isArray(o[k])){const m={};for(const it of o[k])if(it&&it.id)m[it.id]=it;o[k]=m}return o};
 const sobe=(a,b)=>(Number(a)||0)-(Number(b)||0);
 const novoAba=()=>'o'+Math.random().toString(36).slice(2,7);
 const novoId=()=>[...crypto.getRandomValues(new Uint8Array(10))].map(n=>'0123456789abcdefghijklmnopqrstuvwxyz'[n%36]).join('');
 const memo=()=>{try{return (window.__ddhcSyncLog=window.__ddhcSyncLog||[])}catch{return[]}};
 const log=(ev)=>{try{const a=memo();a.push(ev);if(a.length>60)a.shift()}catch{}};

 // ======================= canal de estado =======================
 let sessao=null,cliente=null,broker='',status='off',erro='',timer=null,tentando=false,tentativa=0;
 const remotos=new Map();         // "prof|aba|rev" -> {n,partes:[]}
 const vistos=new Map();          // aba -> {p,r} (R1)
 const vistoHash=new Map();       // aba -> hash do último estado recebido dela
 const respondidoEm=new Map();    // aba -> quando mandamos estado a pedido dela (R2)
 let pendente=[];                 // {topico,texto,reter} aguardando conexão
 let publicando=null;
 const estado=()=>{if(!m.sync||typeof m.sync!=='object')m.sync={ativo:false,codigo:'',aba:'',prof:0};return m.sync};
 const baseTopic=()=>sessao?RAIZ+sessao.caixa+'/':'';
 const erroVisivel=()=>erro||por.erro||'';

 function salvarLocal(){
  if(!sessao)return;
  try{sessionStorage.setItem(KEY+sessao.caixa,JSON.stringify({aba:sessao.aba,prof:sessao.prof,rev:sessao.rev,estado:sessao.estado,enviadoH:sessao.enviadoH,vistos:[...vistos].map(([k,v])=>[k,v.p,v.r]),hashes:[...vistoHash]}))}catch{}
 }
 function carregarLocal(caixa){
  try{const o=JSON.parse(sessionStorage.getItem(KEY+caixa)||'null');return o&&typeof o==='object'?o:null}catch{return null}
 }
 function redesenhar(){
  try{
   const rotulo=$s('projectLabel');if(rotulo)rotulo.textContent=m.project||'Diagram Definite History Creation';
   const wp=$s('welcomeProject');if(wp)wp.textContent=m.project||'Novo universo';
   renderNodes();drawEdges();renderTimeline();
   const digitando=$s('sideBody')&&$s('sideBody').contains(document.activeElement);
   if(typeof panelNode!=='undefined'&&panelNode&&get(panelNode)&&!digitando)openNode(panelNode);
   const ta=$s('manuscript');
   if(ta&&ta.value!==m.manuscript){
    const ini=ta.selectionStart,fim=ta.selectionEnd,foco=document.activeElement===ta;ta.value=m.manuscript;
    if(foco){try{ta.setSelectionRange(Math.min(ini,ta.value.length),Math.min(fim,ta.value.length))}catch{}}
    const w=$s('writer');
    if(typeof Escrita!=='undefined'&&w&&w.classList.contains('mcnt-open')){try{Escrita.sincronizarAltura&&Escrita.sincronizarAltura();Escrita.atualizarContagem&&Escrita.atualizarContagem();Escrita._forcarAnalise&&Escrita._forcarAnalise()}catch{}}
   }
   try{window.__ddhcSyncInicio&&window.__ddhcSyncInicio()}catch{}
  }catch(e){console.warn('sync: falha ao redesenhar',e)}
 }
 // publica o estado atual: sobe a revisão só se o conteúdo mudou desde o último envio
 async function publicarLocal(forcar){
  if(!sessao||!cliente||!cliente.ativo)return false;
  if(publicando)await publicando.catch(()=>{});
  let solta;publicando=new Promise(r=>solta=r);
  try{
   const agora=Date.now();
   // sessao.estado: null → base neutra (carimbo 1); estadoVazio() (quem criou o código) → projeto atual com carimbo real;
   // estado salvo → só o que mudou em relação a ele recebe carimbo novo.
   const novo=fixar(sessao.estado?SyncCore.doProjeto(m,sessao.estado,agora):SyncCore.doProjeto(m,SyncCore.estadoVazio(),sessao.criador?agora:1));
   const h=hashDe(novo),mudou=h!==sessao.enviadoH;
   if(!mudou&&!forcar&&sessao.rev>0)return true;
   if(mudou&&sessao.estado){const d=[];for(const k of ['meta','nodes','edges']){for(const id in novo[k]){if(JSON.stringify(novo[k][id])!==JSON.stringify((sessao.estado[k]||{})[id]))d.push(k[0]+':'+String(id).slice(0,4))}}sessao.dif=d.slice(0,6)}
   sessao.estado=novo;
   if(mudou||sessao.rev===0)sessao.rev++;
   return await enviarEstado(h);
  }finally{solta()}
 }
 async function enviarEstado(h){
  if(!sessao||!cliente||!cliente.ativo)return false;
  const rev=String(sessao.rev);
  // O transport é JSON puro: o estado precisa viajar já como objeto com nodes/edges indexados por id (não Map)
  const estadoJson=JSON.parse(JSON.stringify(sessao.estado));
  const partes=await SyncCore.empacotar(sessao.chave,{sala:sessao.caixa,prof:sessao.prof,aba:sessao.aba,rev,estado:estadoJson},{o:sessao.prof+'/'+sessao.aba,s:Number(rev)||0});
  const topico=baseTopic()+'s/'+sessao.prof+'/'+sessao.aba;
  let tudo=true;
  for(let i=0;i<partes.length;i++){const texto=partes[i];if(!cliente.publicar(topico,texto,false)){pendente.push({topico,texto,reter:false});tudo=false}}
  if(tudo&&pendente.length)pendente=pendente.filter(p=>p.topico!==topico);
  sessao.enviadoH=h;salvarLocal();log({ev:'enviar',aba:sessao.aba,prof:sessao.prof,rev:sessao.rev,h});
  return tudo;
 }
 function pedirEstado(novo){
  if(!cliente||!cliente.ativo||!sessao)return;
  const corpo={q:1,o:sessao.aba,p:sessao.prof,r:sessao.rev,h:sessao.enviadoH||''};if(novo)corpo.novo=1;
  const topico=baseTopic()+'o/'+sessao.aba,texto=JSON.stringify(corpo);
  if(!cliente.publicar(topico,texto,false))pendente.push({topico,texto,reter:false});
 }
 function esvaziarFila(){
  if(!cliente||!cliente.ativo)return;
  const fila=pendente;pendente=[];
  for(const p of fila)if(!cliente.publicar(p.topico,p.texto,p.reter))pendente.push(p);
 }
 function heartbeat(){
  if(!sessao||!cliente||!cliente.ativo)return;
  publicarLocal(false).catch(()=>{});
  esvaziarFila();pedirEstado(false);
 }
 // R2: responde a um pedido: manda o nosso estado (mesma revisão se nada mudou) e pergunta de volta com "novo". Máx. 1x a cada 3 s por aba.
 function responder(aba){
  if(!sessao)return;
  const agora=Date.now();if(agora-(respondidoEm.get(aba)||0)<3000)return;
  respondidoEm.set(aba,agora);
  publicarLocal(true).then(r=>log({ev:'respondeu',para:aba,ok:r})).catch(e=>log({ev:'erro-responder',msg:String(e&&e.message||e)}));
 }
 function pegarPacote(prof,aba,rev,n,o){
  const v=vistos.get(aba),pn=Number(String(prof).replace(/\D/g,''))||1,rn=Number(rev)||0;
  if(v&&(pn<v.p||(pn===v.p&&rn<=v.r)))return null; // R1: antigo/repetido
  const cg=prof+'|'+aba+'|'+rev;
  let g=remotos.get(cg);
  if(!g){g={n,partes:new Array(n).fill(null)};if(remotos.size>80)remotos.delete(remotos.keys().next().value);remotos.set(cg,g)}
  if(g.n!==n){g={n,partes:new Array(n).fill(null)};remotos.set(cg,g)}
  g.partes[o.i]=o.d;
  if(g.partes.some(p=>p===null))return null;
  remotos.delete(cg);
  return g.partes.slice();
 }
 async function entregar(prof,aba,rev,partes){
  if(!sessao)return;
  const n=Number(rev)||0,atual=vistos.get(aba);
  if(atual&&(sobe(prof,atual.p)<0||(prof===atual.p&&n<=atual.r)))return;
  const fragmentos=partes.map((d,i)=>({id:aba+'-'+i,time:1,i,n:partes.length,d,o:prof+'/'+aba,s:n}));
  let pacotes=[];try{pacotes=(await SyncCore.desempacotar(sessao.chave,fragmentos)).map(fixar)}catch(e){pacotes=[]}
  if(!pacotes.length)return;
  const antes=chave(sessao.estado||null);
  let remotoMudou=false,remotoHash='',saltou='';
  for(const p of pacotes){
   if(!p){saltou='nulo';continue}
   if(p.aba===sessao.aba){saltou='minha';continue}
   if(String(p.sala||'')!==sessao.caixa){saltou='sala:'+String(p.sala).slice(0,8);continue}
   remotoHash=hashDe(p.estado);
   const mes=fixar(SyncCore.mesclar(sessao.estado,p.estado));
   if(chave(mes)!==antes){sessao.estado=mes;remotoMudou=true}
  }
  vistos.set(aba,{p:Number(prof)||1,r:n});if(remotoHash)vistoHash.set(aba,remotoHash);
  log({ev:'receber',aba,prof,rev:n,mudou:remotoMudou,rh:remotoHash,sh:saltou,antes:antes.length,depois:chave(sessao.estado).length,rmt:(pacotes[0]&&pacotes[0].estado&&pacotes[0].estado.meta||{}).t,rmv:pacotes[0]&&pacotes[0].estado&&pacotes[0].estado.meta&&String(pacotes[0].estado.meta.v&&pacotes[0].estado.meta.v.manuscrito||'').slice(0,10),nP:pacotes.length,sme:(sessao.estado&&sessao.estado.meta||{}).t,smv:String(sessao.estado&&sessao.estado.meta&&sessao.estado.meta.v&&sessao.estado.meta.v.manuscrito||'').slice(0,10),salaP:JSON.stringify((pacotes[0]||{}).sala||null).slice(0,20),abaP:JSON.stringify((pacotes[0]||{}).aba||null)});
  if(remotoMudou){
   const res=SyncCore.aplicar(m,sessao.estado);
   if(res.mudou){redesenhar();if(typeof toast==='function')toast('História atualizada por outra pessoa.');schedule()}
   salvarLocal();
   await publicarLocal(true); // R3: sobe a revisão e devolve o estado mesclado
   render();
  }else{salvarLocal();render()}
 }
 function aoMensagem(topico,texto){
  if(!sessao)return;
  const pref=baseTopic();if(!topico.startsWith(pref))return;
  const partes=topico.slice(pref.length).split('/');
  log({ev:'msg',t:topico.slice(pref.length),len:String(texto).length});
  if(partes[0]==='o'&&partes.length===2){
   const aba=partes[1];if(!/^o[a-z0-9]{4,8}$/.test(aba)||aba===sessao.aba)return;
   let q=null;try{q=JSON.parse(texto)}catch{return}
   if(!q||q.q!==1)return;
   // "o" é "quem está mandando": só consideramos quem já assumiu uma professora (p>=1), tem aba própria e está no mesmo canal
   if(q.o!==aba||!(Number(q.p)>=1))return;
   const r=Number(q.r)||0,h=String(q.h||''),v=vistos.get(aba);
   const outroMaisNovo=!v||r>v.r;
   const hashDiferente=!!h&&h!==(vistoHash.get(aba)||'');
   const meuHashAtual=sessao.enviadoH||'';
   // só responde quando o outro está diferente de nós (hashes diferentes), é novo ou tem revisão maior; se o hash dele é o nosso, silêncio
   if(q.novo||outroMaisNovo||(hashDiferente&&h!==meuHashAtual)){log({ev:'responder',para:aba,novo:!!q.novo,maisNovo:outroMaisNovo,hashDif:hashDiferente});responder(aba)}
   return;
  }
  if(partes[0]==='s'&&partes.length===3){
   const prof=partes[1],aba=partes[2];
   if(!/^\d{1,3}$/.test(prof)||!/^o[a-z0-9]{4,8}$/.test(aba)||aba===sessao.aba){log({ev:'s-ignore',prof,aba,me:sessao.aba});return}
   let o;try{o=JSON.parse(texto)}catch{return}
   if(!o||typeof o.i!=='number'||typeof o.n!=='number'||typeof o.d!=='string'||!(o.n>=1&&o.n<=512)||!(o.i>=0&&o.i<o.n))return;
   const rev=String(o.s||'0');
   const pac=pegarPacote(prof,aba,rev,o.n,o);if(!pac){log({ev:'pacote-espera',prof,aba,rev,n:o.n,i:o.i,me:sessao.aba,v:vistos.get(aba)||null});return}
   entregar(prof,aba,rev,pac).catch(()=>{});
  }
 }
 async function conectar(){
  if(!sessao||tentando)return false;tentando=true;
  status=tentativa?'reconectando':'conectando';render();
  try{
   const r=await SyncMqtt.abrir({clienteId:'ddhc'+Math.random().toString(36).slice(2,12),topico:baseTopic()+'#',
    aoMensagem,
    aoErro(){ if(!sessao)return; if(cliente)cliente.fechar(); cliente=null; status='erro'; erro='A conexão caiu. Tentando de novo sozinho — nada foi perdido.'; render(); agendarReconexao(); }
   });
   if(!sessao){if(r)r.cliente.fechar();return false}
   if(!r){cliente=null;status='erro';erro='Não foi possível alcançar os brokers públicos agora (sem internet ou bloqueados nesta rede). Suas alterações continuam salvas aqui e serão enviadas quando a conexão voltar.';tentativa++;render();agendarReconexao();return false}
   cliente=r.cliente;broker=r.url.replace(/^wss:\/\//,'').replace(/\/mqtt$/,'');tentativa=0;status='ativa';erro='';
   cliente.assinar(baseTopic()+'#');
   esvaziarFila();
   await publicarLocal(true);
   pedirEstado(true);
   clearInterval(timer);timer=setInterval(heartbeat,INTERVALO);
   render();
   return true;
  }catch(e){cliente=null;status='erro';erro='Falha temporária na sincronização.';render();return false}
  finally{tentando=false}
 }
 function agendarReconexao(){
  clearInterval(timer);timer=null;
  const espera=Math.min(20000,2500*(1+tentativa));
  setTimeout(()=>{if(sessao&&!cliente&&status!=='off')conectar()},espera);
 }
 // ativa o canal de estado para o código da história. `criador=true` quando este aparelho acabou de criar o código.
 async function ativar(codigo,criador){
  const cod=SyncCore.normalizarCodigo(codigo);
  if(!SyncCore.codigoValido(cod)||cod.startsWith('PUB')){erro='Código inválido. Ele tem o formato DDHC-XXXX-XXXX-XXXX-XXXX-XXXX.';render();return false}
  try{
   status='conectando';erro='';render();
   const {chave,caixa}=await SyncCore.derivar(cod);
   if(cliente){cliente.fechar();cliente=null}
   const st=estado(),salvo=carregarLocal(caixa);
   let aba,prof=1,rev=0,estadoSalvo=null,enviadoH='';
   vistos.clear();vistoHash.clear();
   if(salvo&&typeof salvo.aba==='string'&&/^o[a-z0-9]{4,8}$/.test(salvo.aba)){
    aba=salvo.aba;prof=Math.max(1,Number(salvo.prof)||1);rev=Math.max(0,Number(salvo.rev)||0);enviadoH=String(salvo.enviadoH||'');
    if(salvo.estado&&typeof salvo.estado==='object'&&salvo.estado.nodes&&salvo.estado.meta)estadoSalvo=fixar(salvo.estado);
    for(const v of Array.isArray(salvo.vistos)?salvo.vistos:[])if(Array.isArray(v)&&v.length===3)vistos.set(String(v[0]),{p:Number(v[1])||1,r:Number(v[2])||0});
    for(const v of Array.isArray(salvo.hashes)?salvo.hashes:[])if(Array.isArray(v)&&v.length===2)vistoHash.set(String(v[0]),String(v[1]));
   }else{aba=novoAba();prof=1;rev=0}
   st.ativo=true;st.codigo=cod;st.aba=aba;st.prof=prof;st.rev=rev;
   // Ao recarregar a aba com um canal já ativo: o estado sincronizado guardado é a verdade conhecida; aplica-se ao projeto
   // local ANTES de comparar, para que algo que só estava nele não seja tratado como exclusão local e publicado por cima do outro.
   if(estadoSalvo&&!criador){try{const antes=chave({p:m.project,s:m.manuscript,n:m.nodes,e:m.edges});SyncCore.aplicar(m,estadoSalvo);if(chave({p:m.project,s:m.manuscript,n:m.nodes,e:m.edges})!==antes){schedule();setTimeout(redesenhar,80)}}catch{}}
   sessao={codigo:cod,caixa,chave,aba,prof,rev,estado:estadoSalvo,enviadoH,dif:null,criador:!!criador};
   remotos.clear();pendente=[];tentativa=0;respondidoEm.clear();
   salvarLocal();schedule();
   return await conectar();
  }catch(e){status='erro';erro='Não foi possível ativar a sincronização.';render();return false}
 }
 function pararCanal(){clearInterval(timer);timer=null;if(cliente){try{cliente.fechar()}catch{}cliente=null}sessao=null;pendente=[];remotos.clear()}
 async function desativar(){pararCanal();pararPortaria();const st=estado();st.ativo=false;delete st.dono;delete st.pub;status='off';erro='';por.erro='';schedule();render()}
 async function criar(){
  const cod=SyncCore.novoCodigo();
  const st=estado();st.dono=true;
  const ok=await ativar(cod,true);
  if(ok){try{await iniciarDono(cod,SyncCore.novoCodigoPublico())}catch{}}
  render();
 }
 async function copiar(txt,okMsg){
  try{await navigator.clipboard.writeText(txt);toast(okMsg)}catch{
   const t=document.createElement('textarea');t.value=txt;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();try{document.execCommand('copy');toast(okMsg)}catch{toast('Selecione e copie o código manualmente.')}t.remove();
  }
 }
 function fmtCodigo(c,prefixo){
  const raw=String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const pre=prefixo||(raw.startsWith('PUB')?'PUB':raw.startsWith('DDHC')?'DDHC':'');
  let n=raw;
  if(pre==='PUB')n=raw.startsWith('PUB')?raw.slice(3):raw;
  else if(pre==='DDHC')n=raw.startsWith('DDHC')?raw.slice(4):raw;
  return pre+'-'+n.replace(/(.{4})/g,'$1-').replace(/-$/,'');
 }
 function convite(){
  const s=estado(),st=s.ativo?'Código da história: '+fmtCodigo(s.codigo)+'\n\nComo entrar:\nAbra o DDHC Studio, vá em Configurações → Compartilhar história e cole o código no campo "Já tem um código?".':
   'Código público (portaria): '+fmtCodigo(s.pub)+'\n\nComo pedir para entrar:\nAbra o DDHC Studio, vá em Configurações → Compartilhar história, cole o código no campo "Já tem um código?" e clique em Entrar. O dono recebe o pedido e aprova.';
  return 'DDHC Studio · convite para escrever junto\n\n'+st+'\n\nTudo é criptografado antes de sair do aparelho.';
 }

 // ======================= portaria: pedir entrada + aprovação do dono =======================
 let porTimer=null;
 const por={papel:'',pub:'',caixa:'',chave:null,cliente:null,status:'off',erro:'',tentando:false,tentativa:0,story:'',
  pedidos:new Map(),respons:new Map(),aba:'',id:'',par:null,nome:'',fase:'',pedindo:false,ultimoEnvio:0};
 function pararPortaria(){
  por.pedindo=false;clearTimeout(porTimer);clearInterval(porTimer);porTimer=null;
  if(por.cliente){try{por.cliente.fechar()}catch{}}
  por.cliente=null;por.status='off';por.papel='';por.fase='';
 }
 function salvarPor(){
  try{if(por.caixa)sessionStorage.setItem(PORKEY+'d-'+por.caixa,JSON.stringify({pedidos:[...por.pedidos.values()],respons:[...por.respons.entries()]}))}catch{}
 }
 function carregarPor(caixa){
  try{const o=JSON.parse(sessionStorage.getItem(PORKEY+'d-'+caixa)||'null');if(!o)return null;return {pedidos:new Map((o.pedidos||[]).filter(p=>p&&p.id&&p.aba&&p.epk).map(p=>[p.id,p])),respons:new Map((o.respons||[]).filter(r=>Array.isArray(r)&&r.length===2))}}catch{return null}
 }
 function agendarPor(){
  clearTimeout(porTimer);
  const espera=Math.min(20000,3000*(1+por.tentativa));
  porTimer=setTimeout(()=>{if(por.papel&&por.status==='erro'&&!por.cliente)abrirPortaria()},espera);
 }
 // dono: abre a portaria do código público e passa a ouvir pedidos
 function iniciarDono(storyCode,pubCode){
  const nPub=SyncCore.normalizarCodigo(pubCode);
  if(!nPub.startsWith('PUB')||nPub.length!==23){por.erro='Código público inválido.';return Promise.resolve(false)}
  try{pararPortaria()}catch{}
  return SyncCore.derivar(nPub).then(({chave,caixa})=>{
   por.papel='dono';por.pub=nPub;por.story=storyCode||estado().codigo||'';por.chave=chave;por.caixa=caixa;por.erro='';por.tentando=false;por.tentativa=0;
   const salvo=carregarPor(caixa);por.pedidos=salvo?salvo.pedidos:new Map();por.respons=salvo?salvo.respons:new Map();
   const st=estado();st.dono=true;st.pub=nPub;schedule();
   salvarPor();
   return abrirPortaria();
  }).catch(()=>{por.erro='Não foi possível abrir o código público.';render();return false});
 }
 function abrirPortaria(){
  if(!por.papel)return Promise.resolve(false);
  if(por.tentando)return Promise.resolve(false);por.tentando=true;
  if(por.cliente){try{por.cliente.fechar()}catch{}por.cliente=null}
  const papel=por.papel,caixa=por.caixa,filtro=PRAIZ+caixa+'/#';
  por.status='conectando';render();
  return SyncMqtt.abrir({clienteId:'ddhcp'+Math.random().toString(36).slice(2,10),topico:filtro,aoMensagem:porReceber,
   aoErro(){if(por.papel!==papel||por.caixa!==caixa)return;if(por.cliente){try{por.cliente.fechar()}catch{}por.cliente=null}por.status='erro';por.erro='A portaria perdeu a conexão. Tentando de novo sozinha…';render();agendarPor()}
  }).then(r=>{
   por.tentando=false;
   if(!por.papel||por.papel!==papel||por.caixa!==caixa){if(r){try{r.cliente.fechar()}catch{}}return false}
   if(!r){por.cliente=null;por.status='erro';por.erro='Sem conexão para a portaria agora; o DDHC tenta de novo em instantes.';por.tentativa++;render();agendarPor();return false}
   por.cliente=r.cliente;por.status='ativa';por.erro='';por.tentativa=0;
   if(por.papel==='pedir'){por.pedindo=true;clearInterval(porTimer);porTimer=setInterval(()=>{if(por.pedindo&&por.cliente&&por.cliente.ativo&&Date.now()-por.ultimoEnvio>3800)enviarPedido()},800);enviarPedido()}
   if(por.papel==='dono'){/* dono: nada a enviar */void 0}
   render();return true;
  }).catch(()=>{por.tentando=false;por.status='erro';render();return false});
 }
 function porReceber(topico,texto){try{return por.papel==='dono'?receberNoDono(topico,texto):por.papel==='pedir'?receberNoPedido(topico,texto):null}catch{return null}}
 async function receberNoDono(topico,texto){
  const caixa=por.caixa;if(!caixa||!por.chave||por.papel!=='dono')return;
  const pref=PRAIZ+caixa+'/';if(!topico.startsWith(pref))return;
  const partes=topico.slice(pref.length).split('/');if(partes.length!==2||partes[0]!=='q')return;
  const aba=partes[1];if(!/^o[a-z0-9]{4,8}$/.test(aba))return;
  let sobre=null;try{sobre=JSON.parse(texto)}catch{return}
  if(!sobre||typeof sobre.c!=='string'||sobre.c.length>4000)return;
  const obj=await SyncCore.abrir(por.chave,sobre.c);
  if(!obj||obj.t!=='pedir'||typeof obj.id!=='string'||!/^[a-z0-9]{8,16}$/.test(obj.id)||obj.aba!==aba||!obj.epk||typeof obj.epk!=='object'||obj.epk.kty!=='EC'||obj.epk.crv!=='P-256')return;
  if(por.respons.has(obj.id)){publicarResposta(aba,por.respons.get(obj.id));return} // já respondido: reenvia a mesma resposta (perda de mensagem)
  const nome=String(obj.nome||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,40);
  const ja=por.pedidos.get(obj.id);
  if(ja){if(ja.estado==='pendente'&&ja.aba!==aba){ja.aba=aba;salvarPor()}}
  else{por.pedidos.set(obj.id,{id:obj.id,aba,epk:obj.epk,nome,quando:Date.now(),estado:'pendente'});salvarPor();log({ev:'pedido',id:obj.id,nome});if(typeof toast==='function')toast('Pedido de entrada: '+(nome||'alguém')+'.');badge()}
  render();
 }
 async function receberNoPedido(topico,texto){
  const caixa=por.caixa;if(!caixa||por.papel!=='pedir'||por.fase!=='pedindo')return;
  if(topico!==PRAIZ+caixa+'/r/'+por.aba)return;
  let sobre=null;try{sobre=JSON.parse(texto)}catch{return}
  if(!sobre||sobre.para!==por.id||typeof sobre.ct!=='string'||!sobre.epk||typeof sobre.epk!=='object')return;
  const obj=await SyncCore.abrirDe(por.par.privada,{epk:sobre.epk,ct:sobre.ct});
  if(!obj||obj.id!==por.id)return;
  if(obj.t==='ok'){
   const cod=String(obj.codigo||'');if(!SyncCore.codigoValido(cod)||SyncCore.normalizarCodigo(cod).startsWith('PUB'))return;
   por.fase='aprovado';por.pedindo=false;clearInterval(porTimer);clearTimeout(porTimer);pararPortaria();
   const st=estado();st.dono=false;st.ativo=true;delete st.pub;schedule();
   if(typeof toast==='function')toast('Entrada aprovada pelo dono. Entrando na história…');
   await ativar(cod,false);
   render();badge();
  }else if(obj.t==='nao'){
   por.fase='recusado';por.pedindo=false;clearInterval(porTimer);clearTimeout(porTimer);pararPortaria();por.papel='pedir';por.fase='recusado';render();badge();log({ev:'recusado'});
  }
 }
 function publicarResposta(aba,texto){return !!(por.cliente&&por.cliente.ativo&&por.cliente.publicar(PRAIZ+por.caixa+'/r/'+aba,texto,false))}
 async function responderPedido(id,aprovar){
  const ped=por.pedidos.get(id);if(!ped||por.papel!=='dono'||!por.story)return;
  try{
   const sobre=await SyncCore.selarPara(ped.epk,aprovar?{t:'ok',id:ped.id,codigo:SyncCore.normalizarCodigo(por.story)}:{t:'nao',id:ped.id,motivo:'recusado'});
   const texto=JSON.stringify({para:ped.id,epk:sobre.epk,ct:sobre.ct});
   por.respons.set(ped.id,texto);ped.estado=aprovar?'aprovado':'recusado';ped.ultimo=Date.now();
   salvarPor();const enviado=publicarResposta(ped.aba,texto);log({ev:'responderPedido',id:ped.id,ok:aprovar,enviado});
   if(typeof toast==='function')toast(!enviado?'Resposta pronta, mas sem conexão agora: a pessoa vai receber assim que a portaria voltar.':aprovar?'Entrada aprovada. '+(ped.nome||'A pessoa')+' já pode entrar na história.':'Pedido recusado.');
  }catch{toast('Não foi possível responder agora. Tente de novo.')}
  render();badge();
 }
 // quem pede: gera o pedido (chave efêmera), espera a resposta e entra quando aprovado
 async function pedirEntrada(pubCode,nome){
  const nPub=SyncCore.normalizarCodigo(pubCode);
  if(!nPub.startsWith('PUB')||nPub.length!==23){erro='Código público inválido. Ele tem o formato PUB-XXXX-XXXX-XXXX-XXXX-XXXX.';render();return false}
  try{
   erro='';por.erro='';
   const d=await SyncCore.derivar(nPub);
   pararCanal();
   pararPortaria();
   const par=await SyncCore.parEcdh();
   por.papel='pedir';por.pub=nPub;por.caixa=d.caixa;por.chave=d.chave;por.aba=novoAba();por.id=novoId();por.par=par;por.nome=String(nome||'').slice(0,40);por.fase='pedindo';por.pedindo=false;por.ultimoEnvio=0;por.tentativa=0;
   const st=estado();st.ativo=false;st.codigo='';st.dono=false;delete st.pub;schedule();
   render();
   return await abrirPortaria();
  }catch(e){erro='Não foi possível enviar o pedido.';render();return false}
 }
 async function enviarPedido(){
  if(por.papel!=='pedir'||por.fase!=='pedindo'||!por.cliente||!por.cliente.ativo||!por.par)return;
  por.ultimoEnvio=Date.now();
  try{const c=await SyncCore.selar(por.chave,{t:'pedir',id:por.id,aba:por.aba,epk:por.par.publica,nome:por.nome||''});por.cliente.publicar(PRAIZ+por.caixa+'/q/'+por.aba,JSON.stringify({c}),false)}catch{}
 }
 function cancelarPedido(){pararPortaria();por.erro='';render();badge()}

 // ======================= interface =======================
 function garantirUI(){
  if($s('syncDlg'))return;
  const d=document.createElement('div');d.id='syncDlg';d.className='sync-dlg hidden';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','syncTitle');
  d.innerHTML='<div class="sync-card"><header class="sync-head"><div><span class="sync-kicker">DDHC · duas pessoas, uma história</span><h3 id="syncTitle">Compartilhar história</h3></div><button class="sync-x" id="syncClose" aria-label="Fechar">×</button></header><div id="syncBody" class="sync-body"></div></div>';
  document.body.append(d);
  d.addEventListener('click',e=>{if(e.target===d)fechar()});
  $s('syncClose').onclick=()=>fechar();
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!d.classList.contains('hidden')){e.stopPropagation();e.preventDefault();fechar()}},true);
 }
 function fechar(){const d=$s('syncDlg');if(d)d.classList.add('hidden')}
 function abrir(){garantirUI();$s('syncDlg').classList.remove('hidden');render();badge()}
 function pendentes(){return por.papel==='dono'?[...por.pedidos.values()].filter(p=>p.estado==='pendente'):[]}
 function hora(ts){try{return new Date(ts).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}catch{return''}}
 function render(){
  const body=$s('syncBody');if(!body){badge();return}
  const st=estado(),ativo=!!(sessao&&st.ativo&&st.codigo),code=st.codigo||'';
  const pill=status==='ativa'?'sync-pill ok':status==='conectando'||status==='reconectando'?'sync-pill warn':status==='erro'?'sync-pill err':'sync-pill';
  const statusTxt=status==='ativa'?'Sincronizando · '+(broker||'broker público'):status==='conectando'?'Conectando ao canal…':status==='reconectando'?'Reconectando…':status==='erro'?'Sem conexão agora':'Pronto para compartilhar';
  const srvTxt=status==='ativa'?'Canal cifrado ativo.':status==='erro'?'O DDHC tenta de novo sozinho em instantes; o que você escrever fica salvo aqui.':status==='conectando'?'Preparando a chave e abrindo o canal cifrado…':'Sem cadastro, sem custo: usa um broker público gratuito só como carteiro.';
  let html='';
  if(ativo){
   html+='<div class="sync-statusrow"><span class="'+pill+'">'+esc(statusTxt)+'</span><span class="sync-srv">'+esc(srvTxt)+'</span></div>'
    +'<div class="sync-codebox"><span class="sync-codelabel">Código da história</span><code id="syncCode">'+esc(fmtCodigo(code))+'</code></div>'
    +'<div class="sync-actions"><button class="primarybtn" id="syncCopy">Copiar código</button><button class="softbtn" id="syncInvite">Copiar convite completo</button><button class="softbtn" id="syncOff">Parar de sincronizar</button></div>';
   if(st.dono===true){
    const pubRaw=SyncCore.normalizarCodigo(st.pub||'');
    const pub=pubRaw.startsWith('PUB')&&pubRaw.length===23?pubRaw:'';
    const ps=pendentes();
    const pst=por.papel==='dono'?(por.status==='ativa'?'ok':por.status==='erro'?'err':'warn'):'warn';
    const ptx=por.papel==='dono'?(por.status==='ativa'?'Portaria aberta':por.status==='erro'?'Portaria sem conexão':'Abrindo portaria…'):'Portaria fechada';
    html+='<div class="sync-aprov"><div class="sync-aprov-head"><b>Quem pode entrar</b><span class="sync-pill '+pst+'">'+esc(ptx)+'</span></div>'
     +'<p class="sync-note">Compartilhe o código público abaixo. Quem receber manda um pedido de entrada e só entra depois que você aprovar aqui.</p>'
     +(pub?'<div class="sync-pubbox"><span class="sync-codelabel">Código público · só pede entrada</span><code id="syncPubCode">'+esc(fmtCodigo(pub))+'</code></div><div class="sync-actions"><button class="softbtn" id="syncPubCopy">Copiar código público</button></div>':'')
     +'<div class="sync-reqs" id="syncReqs">'+(ps.length?ps.map(p=>'<div class="sync-req"><div class="sync-req-info"><b>'+esc(p.nome||'Pessoa sem nome')+'</b><small>pedido às '+esc(hora(p.quando||Date.now()))+' · '+esc(String(p.id).slice(0,6))+'</small></div><div class="sync-req-btns"><button class="primarybtn" data-aprovar="'+esc(p.id)+'">Aprovar</button><button class="softbtn" data-recusar="'+esc(p.id)+'">Recusar</button></div></div>').join(''):'<p class="sync-vazio">Nenhum pedido de entrada no momento.</p>')+'</div>'
     +'</div>';
   }else{
    html+='<p class="sync-note">Você está escrevendo nesta história com o dono. Quem aprova novas entradas é ele, em Configurações → Compartilhar história.</p>';
   }
   if(erro)html+='<p class="sync-err" role="status">'+esc(erro)+'</p>';
  }else if(por.papel==='pedir'&&por.fase==='pedindo'){
   html+='<div class="sync-wait"><div class="sync-wait-dot"></div><b>Pedido enviado</b><p>Aguardando o dono da história aprovar. Você pode deixar esta janela aberta — quando ele aprovar, a história entra sozinha aqui.</p><small>Código público '+esc(fmtCodigo(por.pub))+' · '+esc(por.status==='ativa'?'conectado à portaria':por.status==='erro'?'sem conexão, tentando de novo…':'conectando…')+'</small></div>'
    +'<div class="sync-actions" style="margin-top:12px"><button class="softbtn" id="syncCancelar">Cancelar pedido</button></div>'
    +(por.erro?'<p class="sync-err" role="status">'+esc(por.erro)+'</p>':'');
  }else if(por.papel==='pedir'&&por.fase==='recusado'){
   html+='<div class="sync-statusrow"><span class="sync-pill err">Pedido não aprovado</span></div><p class="sync-lead">O dono da história não liberou sua entrada. Você pode tentar de novo mais tarde — a aprovação é dele.</p>'
    +'<div class="sync-actions"><button class="softbtn" id="syncTentar">Pedir de novo</button></div>';
  }else{
   html+='<div class="sync-statusrow"><span class="sync-pill">Pronto para compartilhar</span><span class="sync-srv">Sem cadastro, sem custo: usa um broker público gratuito só como carteiro.</span></div>'
    +'<div class="sync-new"><button class="primarybtn" id="syncCreate">Criar código e compartilhar esta história</button></div>'
    +'<div class="sync-sep"><span>ou já tem um código?</span></div>'
    +'<form class="sync-join" id="syncJoin"><input class="f-input" id="syncInput" placeholder="DDHC-… (história) ou PUB-… (pedir entrada)" autocomplete="off" spellcheck="false" maxlength="44" aria-label="Código de compartilhamento"><button class="softbtn" type="submit">Entrar</button></form>'
    +'<p class="sync-note">O código <b>DDHC-…</b> abre a história direto. O código <b>PUB-…</b> é o da portaria: você pede para entrar e só entra quando o dono aprovar.</p>'
    +(erro?'<p class="sync-err" role="status">'+esc(erro)+'</p>':'');
  }
  body.innerHTML=html+'<div class="sync-foot"><button class="softbtn" id="syncGesto">Fechar</button></div>';
  if($s('syncCopy'))$s('syncCopy').onclick=()=>copiar(fmtCodigo(code),'Código copiado.');
  if($s('syncInvite'))$s('syncInvite').onclick=()=>copiar(convite(),'Convite copiado. Envie para a outra pessoa.');
  if($s('syncOff'))$s('syncOff').onclick=()=>{modal('Parar de sincronizar?','A história continua salva neste computador. Você pode voltar a sincronizar depois com o mesmo código.','',[{text:'Cancelar'},{text:'Parar',primary:true,fn:()=>{desativar();fechar()}}])};
  if($s('syncCreate'))$s('syncCreate').onclick=()=>{erro='';criar()};
  if($s('syncPubCopy'))$s('syncPubCopy').onclick=()=>copiar(fmtCodigo(estado().pub||''),'Código público copiado. Quem receber só poderá pedir entrada.');
  qa('[data-aprovar]').forEach(b=>b.onclick=()=>responderPedido(b.dataset.aprovar,true));
  qa('[data-recusar]').forEach(b=>b.onclick=()=>responderPedido(b.dataset.recusar,false));
  if($s('syncCancelar'))$s('syncCancelar').onclick=()=>cancelarPedido();
  if($s('syncTentar'))$s('syncTentar').onclick=()=>{erro='';por.erro='';render()};
  if($s('syncJoin'))$s('syncJoin').onsubmit=e=>{
   e.preventDefault();const raw=$s('syncInput').value||'',n=SyncCore.normalizarCodigo(raw);erro='';
   if(n.startsWith('PUB')){
    if(n.length!==23){erro='Código público inválido. Ele tem o formato PUB-XXXX-XXXX-XXXX-XXXX-XXXX.';render();return}
    pedirEntrada(n,'');return;
   }
   const cod=fmtCodigo(raw,'DDHC');
   if(!SyncCore.codigoValido(cod)){erro='Código inválido. Confira as letras e números (sem 0, O, 1 ou I).';render();return}
   const st=estado();st.dono=false;delete st.pub;ativar(cod);
  };
  if($s('syncGesto'))$s('syncGesto').onclick=()=>fechar();
  badge();
 }
 // botão discreto no canto com o estado do canal e pedidos pendentes
 function badge(){
  let b=$s('syncBadge');
  const st=estado(),ativo=!!(sessao&&st.ativo&&st.codigo),ps=pendentes().length,pedindo=por.papel==='pedir'&&por.fase==='pedindo';
  if(!ativo&&!pedindo&&!ps){if(b)b.remove();return}
  if(!b){b=document.createElement('button');b.id='syncBadge';b.type='button';b.addEventListener('click',()=>abrir());document.body.append(b)}
  const cls=ps||pedindo?'warn':(status==='ativa'?'ok':'err');
  const txt=ps?(ps+' pedido'+(ps>1?'s':'')+' de entrada'):pedindo?'Aguardando aprovação…':(status==='ativa'?'Sincronizando':'Reconectando…');
  b.className='sync-badge '+cls;b.setAttribute('aria-label','Compartilhamento: '+txt+'. Abrir.');
  b.innerHTML='<i></i><span>'+esc(txt)+'</span>';
 }
 async function boot(){
  try{
   const st=estado();
   if(st.codigo&&SyncCore.codigoValido(st.codigo)&&!SyncCore.normalizarCodigo(st.codigo).startsWith('PUB')){
    const tinha=carregarLocal(SyncCore.normalizarCodigo(st.codigo)===SyncCore.normalizarCodigo(st.codigo)?(await SyncCore.derivar(st.codigo)).caixa:'');
    // retoma o canal se esta aba já o tinha ativo; e reabre a portaria se é dono com código público salvo
    if(tinha&&tinha.aba){await ativar(st.codigo,false)}
    else{const s=estado();s.ativo=false;s.aba='';s.prof=0;s.rev=0}
    if(st.dono===true&&typeof st.pub==='string'&&st.pub){const pub=SyncCore.normalizarCodigo(st.pub);if(pub.startsWith('PUB')&&pub.length===23)await iniciarDono(st.codigo,st.pub)}
   }
  }catch(e){console.warn('sync: boot',e)}
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)return;
  if(sessao&&!cliente&&status!=='off')conectar();
  if(por.papel&&por.status==='erro'&&!por.cliente)abrirPortaria();
 });
 window.addEventListener('online',()=>{
  if(sessao&&!cliente&&estado().ativo)conectar();
  if(por.papel&&por.status==='erro')abrirPortaria();
  if(sessao&&cliente&&cliente.ativo)pedirEstado(true);
 });
 window.addEventListener('offline',()=>{
  if(sessao&&cliente){cliente.fechar();cliente=null;status='erro';erro='Sem internet no momento. O que você escrever fica salvo aqui e segue quando a conexão voltar.';render();agendarReconexao()}
  if(por.papel){por.status='erro';por.erro='Sem internet no momento. A portaria volta quando a conexão voltar.';render()}
 });
 return {boot,abrir,fechar,criar,ativar,desativar,render,pedirEstado,pedirEntrada,responderPedido,cancelarPedido,iniciarDono,_diag:()=>memo().slice(),
  _dbg:()=>({code:sessao?sessao.codigo:'',mlen:(m.manuscript||'').length,ms:(m.manuscript||'').slice(0,30),mproj:m.project||'',meta:sessao&&sessao.estado&&sessao.estado.meta?sessao.estado.meta:null,hl:sessao&&sessao.estado?hashDe(sessao.estado):'',enviadoH:sessao?sessao.enviadoH:'',rev:sessao?sessao.rev:0,prof:sessao?sessao.prof:0,aba:sessao?sessao.aba:'',vistos:[...vistos].map(([k,v])=>k+'='+v.p+'/'+v.r),vh:[...vistoHash].map(([k,v])=>k+'='+v)}),
  _estado:()=>({status,broker,erro,ativo:!!sessao,codigo:sessao?sessao.codigo:'',caixa:sessao?sessao.caixa:'',aba:sessao?sessao.aba:'',prof:sessao?sessao.prof:0,rev:sessao?sessao.rev:0,pares:vistos.size,fila:pendente.length,h:sessao?sessao.enviadoH:'',visto:sessao?[...vistos].reduce((o,[k,v])=>{o[k]=v.p+'/'+v.r;return o},{}):null,
   portaria:{papel:por.papel,status:por.status,fase:por.fase,pedidos:pendentes().map(p=>p.id),erro:por.erro,pub:por.pub}})};
})();
Object.defineProperty(window,'DDHC_Sync_',{value:Sync,configurable:true});
