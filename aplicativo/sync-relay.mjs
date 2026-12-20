// Relay de sincronização do DDHC (opcional): usa o serviço público ntfy.sh somente como carteiro.
// O conteúdo trafegado é sempre cifrado no navegador (AES-256-GCM); aqui não há chave nem texto claro.
// Os tópicos são derivados de uma "caixa" aleatória (32 hex) que não permite voltar ao código de compartilhamento.
const TTL_STATUS=30000;
export function createRelay({send=globalThis.fetch,base='https://ntfy.sh'}={}){
 let ultimoStatus={ok:false,em:0};
 const topico=caixa=>'ddhc-sync-'+caixa;
 const validaCaixa=c=>typeof c==='string'&&/^[0-9a-f]{32}$/.test(c);
 async function status(){
  const agora=Date.now();
  if(agora-ultimoStatus.em<TTL_STATUS)return {ok:ultimoStatus.ok,servico:'ntfy.sh'};
  try{
   const r=await send(base+'/v1/health',{method:'GET',redirect:'error',signal:AbortSignal.timeout(6000)});
   await r.body?.cancel?.();
   ultimoStatus={ok:r.ok,em:agora};
  }catch{ultimoStatus={ok:false,em:agora}}
  return {ok:ultimoStatus.ok,servico:'ntfy.sh'};
 }
 async function enviar({caixa,mensagens}={}){
  if(!validaCaixa(caixa)||!Array.isArray(mensagens)||!mensagens.length||mensagens.length>32)return {ok:false,erro:'entrada'};
  const lista=mensagens.map(m=>{if(typeof m!=='string'||m.length>3000)return null;try{const o=JSON.parse(m);if(!o||typeof o.i!=='number'||typeof o.n!=='number'||typeof o.d!=='string'||!(o.n>=1&&o.n<=512)||!(o.i>=0&&o.i<o.n))return null;const o2=String(o.o||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,40),s2=Math.max(0,Math.floor(Number(o.s)||0));return JSON.stringify({i:o.i,n:o.n,d:o.d,o:o2,s:s2})}catch{return null}});
  if(lista.some(m=>m===null))return {ok:false,erro:'entrada'};
  const lote=await Promise.all(lista.map(msg=>send(base,{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:topico(caixa),message:msg,cache:'no',firebase:'no'})}).then(async r=>{await r.body?.cancel?.();return r.status}).catch(()=>0)));
  return {ok:lote.every(s=>s===200),enviadas:lote.filter(s=>s===200).length};
 }
 async function ler({caixa,since='all'}={}){
  if(!validaCaixa(caixa))return {ok:false,erro:'entrada'};
  const s=(typeof since==='number'||typeof since==='string')&&String(since)!=='all'?String(Math.max(0,Math.floor(Number(since)||0))):'all';
  try{
   const r=await send(base+'/'+topico(caixa)+'/json?poll=1&since='+s,{method:'GET',redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!r.ok){await r.body?.cancel?.();return {ok:false,erro:'servico'}}
   const texto=await r.text();
   const mensagens=[];let maior=0;
   for(const linha of texto.split('\n')){
    if(!linha.trim())continue;let o;try{o=JSON.parse(linha)}catch{continue}
    if(o.event!=='message'||typeof o.message!=='string'||o.message.length>4096)continue;
    try{const f=JSON.parse(o.message);if(f&&typeof f.i==='number'&&typeof f.n==='number'&&typeof f.d==='string'&&f.n>=1&&f.n<=512&&f.i>=0&&f.i<f.n)mensagens.push({id:String(o.id||''),time:Number(o.time)||0,i:f.i,n:f.n,d:f.d,o:String(f.o||''),s:Number(f.s)||0})}catch{}
    maior=Math.max(maior,Number(o.time)||0);
   }
   return {ok:true,mensagens:mensagens.slice(-400),since:maior||Number(s)||0};
  }catch{return {ok:false,erro:'rede'}}
 }
 return {status,enviar,ler};
}
