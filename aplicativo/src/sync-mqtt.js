/* DDHC Studio · transporte MQTT sobre WebSocket (sem dependências) para a sincronização entre pessoas.
 * Brokers públicos gratuitos (EMQX, HiveMQ) só entregam mensagens por tópico; o conteúdo é sempre cifrado no aparelho.
 * O cliente assina um filtro curinga (ex.: dhc/2/<caixa>/#) e recebe tudo o que cada aba publicar nos subtópicos.
 * Sem dependência de retenção: quem entra avisa e os outros reenviam o estado às cegas (cifrado).
 */
(function(root){
 'use strict';
 const BROKERS=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://broker.emqx.io:8084/mqtt'];
 const MAX_PACOTE=900000;
 const enc=new TextEncoder(),dec=new TextDecoder();
 function tam(n){const o=[];do{let b=n%128;n=Math.floor(n/128);if(n>0)b|=128;o.push(b)}while(n>0);return o}
 function str(s){const b=[...enc.encode(s)];return [(b.length>>8)&255,b.length&255,...b]}
 function pacote(tipo,flags,corpo){const rem=tam(corpo.length);return new Uint8Array([(tipo<<4)|flags,...rem,...corpo])}
 function conecta(url,{clienteId,topico,aoConectar,aoMensagem,aoErro,timeout=6500}){
  let ws,parado=false,pronto=false,buf=new Uint8Array(0),ka=0,ping=0;
  const relogio=setTimeout(()=>{if(!pronto){falha('tempo esgotado')}},timeout);
  function falha(m){if(parado)return;parado=true;clearTimeout(relogio);clearInterval(ka);try{ws&&ws.close()}catch{};aoErro&&aoErro(m)}
  try{ws=new WebSocket(url,'mqtt')}catch(e){falha('não foi possível abrir');return null}
  ws.binaryType='arraybuffer';
  ws.onopen=()=>{const corpo=[0,4,77,81,84,84,4,2,0,60,...str(clienteId)];ws.send(pacote(1,0,corpo))};
  ws.onerror=()=>falha('erro de rede');
  ws.onclose=e=>{if(!pronto)falha('conexão fechada');else if(!parado){parado=true;clearInterval(ka);aoErro&&aoErro('conexão perdida')}};
  ws.onmessage=e=>{
   const novo=new Uint8Array(e.data);const j=new Uint8Array(buf.length+novo.length);j.set(buf);j.set(novo,buf.length);buf=j;
   while(buf.length>1){
    let mul=1,rem=0,i=1,b;do{b=buf[i++];rem+=(b&127)*mul;mul*=128}while((b&128)&&i<buf.length&&i<5);
    if((b&128)||buf.length<i+rem)break;
    const tipo=buf[0]>>4,flags=buf[0]&15,corpo=buf.subarray(i,i+rem);buf=buf.subarray(i+rem);
    if(tipo===2){ // CONNACK: assina o filtro
     if(corpo[1]!==0){falha('conexão recusada');return}
     const sub=[0,1,...str(topico),0];ws.send(pacote(8,2,sub));
    }else if(tipo===9){ // SUBACK: pronto
     if(!pronto){pronto=true;clearTimeout(relogio);ka=setInterval(()=>{if(!parado){try{ws.send(new Uint8Array([0xC0,0]))}catch{}}},30000);aoConectar&&aoConectar()}
    }else if(tipo===3){ // PUBLISH
     const qos=(flags>>1)&3;if(corpo.length<2)continue;
     const tl=(corpo[0]<<8)|corpo[1];const tp=dec.decode(corpo.subarray(2,2+tl));const ini=2+tl+(qos?2:0);const dados=dec.decode(corpo.subarray(ini));
     aoMensagem&&aoMensagem(tp,dados);
    }
   }
  };
  return {
   publicar(topicoMsg,texto,reter){
    if(parado||!ws||ws.readyState!==1)return false;
    const t=[...enc.encode(topicoMsg)],d=[...enc.encode(texto)];
    const corpo=[(t.length>>8)&255,t.length&255,...t,...d];
    if(corpo.length>MAX_PACOTE)return false;
    try{ws.send(pacote(3,reter?1:0,corpo));return true}catch{return false}
   },
   assinar(filtro){if(parado||!ws||ws.readyState!==1)return false;const sub=[0,2,...str(filtro),0];try{ws.send(pacote(8,2,sub));return true}catch{return false}},
   fechar(){if(parado)return;parado=true;clearTimeout(relogio);clearInterval(ka);try{ws&&ws.close()}catch{}},
   get pronto(){return pronto},get ativo(){return !parado&&pronto}
  };
 }
 // tenta os brokers em sequência até um responder; devolve o cliente conectado ou null
 function abrir(opcoes){
  let indice=0;const total=BROKERS.length;
  return new Promise(resolve=>{
   function tentar(){
    if(indice>=total){resolve(null);return}
    const url=BROKERS[indice++];let respondeu=false;
    const c=conecta(url,{...opcoes,timeout:5000,
     aoConectar(){respondeu=true;resolve({cliente:c,url})},
     aoErro(m){if(!respondeu){c.fechar();tentar()}else opcoes.aoErro&&opcoes.aoErro(m)}
    });
    if(!c)tentar();
   }
   tentar();
  });
 }
 // No navegador o código consolidado roda dentro da função comum do editor: `window` é o window real.
 (typeof window!=='undefined'?window:root).SyncMqtt={abrir,BROKERS,MAX_PACOTE};
})(typeof window!=='undefined'?window:globalThis);
