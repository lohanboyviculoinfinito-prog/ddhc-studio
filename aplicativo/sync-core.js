/* DDHC Studio · compartilhamento e sincronização entre duas pessoas (núcleo sem interface e sem rede).
 * Modelo: CRDT de última escrita vence (LWW) por bloco/ligação, com lápides para exclusões.
 * Segurança: o universo nunca sai daqui em claro.
 *   • código da história (DDHC-XXXX...): deriva a chave AES-256 e a caixa da história; quem tem o código abre a história;
 *   • código público (PUB-XXXX...): só abre a "portaria" — pedir entrada e receber a resposta selada para a chave efêmera
 *     do próprio pedido (ECDH P-256). Não abre a história;
 *   • aprovação do dono: o dono sela o código da história com a chave pública do pedido; só quem pediu consegue abrir.
 * O transporte (broker MQTT público, em sync-mqtt.js) só vê bytes cifrados e identificadores de caixa aleatórios.
 */
(function(root){
 'use strict';
 const ALF='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I para o código ser fácil de ditar
 const SAL='ddhc-sync-v1';
 const cripto=()=>root.crypto||globalThis.crypto;
 const b64=(buf)=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)};
 const unb64=(s)=>{const bin=atob(s);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u};
 function aleatorio(n){const u=new Uint8Array(n);cripto().getRandomValues(u);return u}
 function novoCodigo(){
  const u=aleatorio(20);let s='';for(let i=0;i<u.length;i++)s+=ALF[u[i]%32];
  return 'DDHC-'+s.slice(0,4)+'-'+s.slice(4,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20);
 }
 // código público da portaria: não abre a história, só permite pedir entrada (o dono aprova ou recusa)
 function novoCodigoPublico(){
  const u=aleatorio(20);let s='';for(let i=0;i<u.length;i++)s+=ALF[u[i]%32];
  return 'PUB-'+s.slice(0,4)+'-'+s.slice(4,8)+'-'+s.slice(8,12)+'-'+s.slice(12,16)+'-'+s.slice(16,20);
 }
 function normalizarCodigo(c){
  let n=String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(n.length===24&&n.startsWith('DDHC'))n=n.slice(4); // "DDHC-XXXX-..." sem hífens = DDHC + 20 letras
  return n;
 }
 function ehCodigo(n){return n.length===20&&[...n].every(ch=>ALF.includes(ch))}
 function ehPublico(n){return n.length===23&&n.startsWith('PUB')&&[...n.slice(3)].every(ch=>ALF.includes(ch))}
 // aceita o código da história (DDHC-…) e o código público (PUB-…)
 function codigoValido(c){const n=normalizarCodigo(c);return ehCodigo(n)||ehPublico(n)}
 // deriva chave (AES-256-GCM) e o identificador de caixa aleatório (32 hex) do código
 async function derivar(codigo){
  const n=normalizarCodigo(codigo);
  if(!(ehCodigo(n)||ehPublico(n)))throw Error('Código de compartilhamento inválido.');
  const sub=cripto().subtle;
  const base=await sub.importKey('raw',new TextEncoder().encode(n),'PBKDF2',false,['deriveBits','deriveKey']);
  const bits=new Uint8Array(await sub.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(SAL),iterations:120000,hash:'SHA-256'},base,384));
  const chave=await sub.importKey('raw',bits.slice(0,32),{name:'AES-GCM'},false,['encrypt','decrypt']);
  const caixa=[...bits.slice(32,48)].map(b=>b.toString(16).padStart(2,'0')).join('');
  return {chave,caixa,portaria:ehPublico(n)};
 }
 async function cifrar(chave,texto){
  const sub=cripto().subtle;
  const iv=aleatorio(12),ct=await sub.encrypt({name:'AES-GCM',iv,tagLength:128},chave,new TextEncoder().encode(texto));
  return b64(iv)+'.'+b64(ct);
 }
 async function decifrar(chave,pacote){
  const [a,b]=String(pacote||'').split('.');if(!a||!b)throw Error('Pacote inválido.');
  const claro=await cripto().subtle.decrypt({name:'AES-GCM',iv:unb64(a),tagLength:128},chave,unb64(b));
  return new TextDecoder().decode(claro);
 }
 // objeto → texto cifrado com a chave simétrica do código (pedidos de entrada e avisos da portaria)
 async function selar(chave,obj){return cifrar(chave,JSON.stringify(obj||{}))}
 async function abrir(chave,txt){try{return JSON.parse(await decifrar(chave,txt))}catch{return null}}
 // ---------- aprovação de entrada (ECDH P-256 + AES-256-GCM) ----------
 // Quem pede para entrar gera um par de chaves EFÊMERO e manda a pública no pedido. O dono, ao aprovar, sela o código da
 // história (e a identidade do pedido) para a chave pública do pedido, usando um par efêmero novo. Só quem tem a chave
 // privada do pedido abre a resposta; o broker — ou alguém que só conheça o código público — só vê bytes embaralhados.
 const ECDH={name:'ECDH',namedCurve:'P-256'};
 async function parEcdh(){
  const sub=cripto().subtle;
  const par=await sub.generateKey(ECDH,true,['deriveKey']);
  return {privada:par.privateKey,publica:await sub.exportKey('jwk',par.publicKey)};
 }
 // sela `obj` para a chave pública `jwkPublicaDestino`; devolve {epk, ct}. Só o dono da privada correspondente abre.
 async function selarPara(jwkPublicaDestino,obj){
  const sub=cripto().subtle;
  for(const tentativa of [0,1]){ // 0: par só com uso de derivação; 1 (navegador antigo): par completo
   try{
    const efemero=tentativa===0?await sub.generateKey({...ECDH},true,['deriveKey']):await sub.generateKey(ECDH,true,['deriveKey','deriveBits']);
    const pub=await sub.importKey('jwk',jwkPublicaDestino,ECDH,false,[]);
    const chave=await sub.deriveKey({name:'ECDH',public:pub},efemero.privateKey,{name:'AES-GCM',length:256},false,['encrypt']);
    return {epk:await sub.exportKey('jwk',efemero.publicKey),ct:await cifrar(chave,JSON.stringify(obj||{}))};
   }catch(e){if(tentativa)throw e}
  }
 }
 // abre o que foi selado para a nossa chave pública (parPrivado = CryptoKey privada do nosso par)
 async function abrirDe(parPrivado,sobre){
  try{
   const sub=cripto().subtle;
   const epk=await sub.importKey('jwk',sobre.epk,ECDH,false,[]);
   const chave=await sub.deriveKey({name:'ECDH',public:epk},parPrivado,{name:'AES-GCM',length:256},false,['decrypt']);
   return JSON.parse(await decifrar(chave,sobre.ct));
  }catch{return null}
 }
 // ---------- compactação (gzip quando o navegador oferece; senão texto puro) ----------
 async function comprimir(texto){
  if(typeof CompressionStream!=='function')return 'r:'+texto;
  const cs=new CompressionStream('gzip');const w=cs.writable.getWriter();w.write(new TextEncoder().encode(texto));w.close();
  return 'z:'+b64(await new Response(cs.readable).arrayBuffer());
 }
 async function descomprimir(pacote){
  if(pacote.startsWith('r:'))return pacote.slice(2);
  if(!pacote.startsWith('z:'))throw Error('Formato desconhecido.');
  const ds=new DecompressionStream('gzip');const w=ds.writable.getWriter();w.write(unb64(pacote.slice(2)));w.close();
  return new TextDecoder().decode(await new Response(ds.readable).arrayBuffer());
 }
 // ---------- estado sincronizável (CRDT LWW) ----------
 const estadoVazio=()=>({meta:{},nodes:{},edges:{}});
 const copia=v=>JSON.parse(JSON.stringify(v));
 const igual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 // JSON com chaves ordenadas: o mesmo estado gera sempre o mesmo texto (comparação e hash estáveis)
 const chave=v=>JSON.stringify(v,(k,val)=>val&&typeof val==='object'&&!Array.isArray(val)?Object.keys(val).sort().reduce((o,kk)=>{o[kk]=val[kk];return o},{}):val);
 // impressão digital (FNV-1a 32 bits, hexadecimal) de um estado, usada no "oi" do canal para saber se mudou
 function hashDe(st){const txt=chave(st);let h=0x811c9dc5;for(let i=0;i<txt.length;i++){h^=txt.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return ('00000000'+h.toString(16)).slice(-8)}
 function maiorT(st){let m=0;if(st&&st.meta)m=Math.max(m,Number(st.meta.t)||0);for(const k of ['nodes','edges'])for(const id in (st&&st[k]||{}))m=Math.max(m,Number(st[k][id].t)||0);return m}
 // extrai o estado local a partir do projeto `m` e do snapshot anterior (o último estado sincronizado deste aparelho).
 // `anterior` nulo → base neutra (tudo com carimbo 1); `anterior` = estadoVazio() → primeira publicação real (tudo com carimbo de agora).
 function doProjeto(m,anterior,agora){
  const estavaLa=!!anterior,base=anterior||estadoVazio(),st=copia(base);
  // Só o que mudou de fato em relação ao snapshot anterior recebe carimbo novo; o resto mantém o carimbo que já tinha.
  // O carimbo é sempre maior que o maior já visto no estado (maiorT+1), então uma edição feita depois de receber o que veio do
  // outro lado vence, mesmo com relógios de aparelhos diferentes.
  const t=Math.max(Number(agora)||Date.now(),maiorT(st)+1);
  const meta={projeto:String(m.project??''),manuscrito:String(m.manuscript??'')};
  if(!estavaLa||!base.meta||!base.meta.del&&!igual(base.meta.v,meta))st.meta={t:estavaLa?t:1,v:meta};
  const vistosN=new Set();
  for(const n of (m.nodes||[])){
   vistosN.add(n.id);const v=copia(n);
   if(!estavaLa)st.nodes[n.id]={t:1,v};
   else if(!base.nodes[n.id]||!igual(base.nodes[n.id].v,v)||base.nodes[n.id].del)st.nodes[n.id]={t,v};
  }
  for(const id in base.nodes)if(!base.nodes[id].del&&!vistosN.has(id))st.nodes[id]={t,del:true};
  const vistosE=new Set();
  for(const e of (m.edges||[])){
   vistosE.add(e.id);const v=copia(e);
   if(!estavaLa){st.edges[e.id]={t:1,v};continue}
   if(!base.edges[e.id]||!igual(base.edges[e.id].v,v)||base.edges[e.id].del)st.edges[e.id]={t,v};
  }
  for(const id in base.edges)if(!base.edges[id].del&&!vistosE.has(id))st.edges[id]={t,del:true};
  return st;
 }
 // desempate de duas entradas com o mesmo carimbo: determinístico pelo conteúdo (os dois lados convergem no mesmo valor)
 const vence=(x,y)=>{const tx=Number(x.t)||0,ty=Number(y.t)||0;if(ty>tx)return copia(y);if(tx>ty)return copia(x);return copia(JSON.stringify(y.v??null)>JSON.stringify(x.v??null)||!!y.del&&!x.del?y:x)};
 function mesclar(a,b){
  const r=estadoVazio();
  // meta (projeto + manuscrito) é UMA entrada {t,v}, não um mapa de ids: vence o carimbo maior
  const ma=a&&a.meta,mb=b&&b.meta;
  if(ma&&mb)r.meta=vence(ma,mb);else if(ma)r.meta=copia(ma);else if(mb)r.meta=copia(mb);
  for(const k of ['nodes','edges']){
   const A=(a&&a[k])||{},B=(b&&b[k])||{};
   for(const id of new Set([...Object.keys(A),...Object.keys(B)])){
    const x=A[id],y=B[id];
    if(!x){r[k][id]=copia(y);continue}
    if(!y){r[k][id]=copia(x);continue}
    r[k][id]=vence(x,y);
   }
  }
  return r;
 }
 // aplica o estado mesclado ao projeto `m`; devolve o que mudou (para redesenhar só o necessário)
 function aplicar(m,st){
  const antes={projeto:m.project,manuscrito:m.manuscript};
  let mudou=false;
  if(st.meta&&st.meta.v){
   if(st.meta.v.projeto!==m.project){m.project=st.meta.v.projeto;mudou=true}
   if(st.meta.v.manuscrito!==m.manuscript){m.manuscript=st.meta.v.manuscrito;mudou=true}
  }
  const nodes=[];
  for(const n of m.nodes){const e=st.nodes[n.id];if(e&&e.del)continue;nodes.push(e&&e.v?copia(e.v):n)}
  for(const id in st.nodes){const e=st.nodes[id];if(e&&!e.del&&e.v&&!nodes.some(n=>n.id===id)){nodes.push(copia(e.v));mudou=true}}
  if(!igual(nodes,m.nodes)){m.nodes=nodes;mudou=true}
  const edges=[];
  for(const e0 of m.edges){const e=st.edges[e0.id];if(e&&e.del)continue;edges.push(e&&e.v?copia(e.v):e0)}
  for(const id in st.edges){const e=st.edges[id];if(e&&!e.del&&e.v&&!edges.some(x=>x.id===id)&&nodes.some(n=>n.id===e.v.from)&&nodes.some(n=>n.id===e.v.to)){edges.push(copia(e.v));mudou=true}}
  m.edges=edges;
  return {mudou,projeto:antes.projeto!==m.project,manuscrito:antes.manuscrito!==m.manuscript};
 }
 // ---------- pacotes de transporte (fragmentação em mensagens pequenas) ----------
 const PEDACO=2600;
 // Cada fragmento leva o remetente (o), o número de sequência (s) e a contagem (n) para o receptor agrupar sem ambiguidade.
 async function empacotar(chave,payload,meta={}){
  const claro=JSON.stringify(payload);
  const comp=await comprimir(claro);
  const cif=await cifrar(chave,comp);
  const partes=[];for(let i=0;i<cif.length;i+=PEDACO)partes.push(cif.slice(i,i+PEDACO));
  const o=String(meta.o||'').slice(0,40),s=Math.max(0,Math.floor(Number(meta.s)||0));
  return partes.map((d,i)=>JSON.stringify({i,n:partes.length,d,o,s}));
 }
 // Recebe as mensagens já montadas ({i,n,d,o,s}) e devolve os conteúdos decifrados e válidos.
 async function desempacotar(chave,mensagens){
  const porOrigem=new Map();
  for(const m of mensagens||[]){
   if(!m||typeof m.i!=='number'||typeof m.n!=='number'||typeof m.d!=='string'||m.n<1||m.n>512||m.i<0||m.i>=m.n)continue;
   const ch=String(m.o||'')+'|'+String(m.s||0)+'|'+m.n+'|'+(m.id||'').replace(/-\d+$/,'');
   // sem identificador (mensagem única) não há como distinguir remetentes: agrupa pelo tamanho e descarta na dúvida
   if(!m.id&&m.n>1)continue;
   let g=porOrigem.get(ch);if(!g){g={n:m.n,partes:new Array(m.n).fill(null)};porOrigem.set(ch,g)}
   g.partes[m.i]=m.d;
  }
  const saida=[];
  for(const g of porOrigem.values()){
   if(g.partes.some(p=>p===null))continue;
   try{const claro=await decifrar(chave,g.partes.join(''));const obj=JSON.parse(await descomprimir(claro));if(obj&&obj.estado&&obj.estado.nodes)saida.push(obj)}catch{/* pacote de outra sala ou adulterado: ignorado */}
  }
  return saida;
 }
 const SyncCore={novoCodigo,novoCodigoPublico,codigoValido,normalizarCodigo,derivar,cifrar,decifrar,selar,abrir,parEcdh,selarPara,abrirDe,comprimir,descomprimir,estadoVazio,doProjeto,mesclar,aplicar,empacotar,desempacotar,copia,chave,hashDe};
 // No navegador o código consolidado já roda dentro da função comum do editor: `window` é o window real.
 if(typeof window!=='undefined')window.SyncCore=SyncCore;
 if(typeof module!=='undefined'&&module.exports)module.exports=SyncCore;
})(typeof window!=='undefined'?window:globalThis);
