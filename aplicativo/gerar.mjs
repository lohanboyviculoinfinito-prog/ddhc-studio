// Reúne os fontes locais em um HTML portátil, sem dependências.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const read=name=>readFileSync(new URL('src/'+name,import.meta.url),'utf8');
const existe=name=>{try{readFileSync(new URL(name,import.meta.url));return true}catch{return false}};
let css=['base','studio','ideia','inicio','escrita','temas','gate','protagonista'].map(f=>read(f+'.css')).join('\n');
if(existe('src/antitrope.css'))css+='\n'+read('antitrope.css');
// Bloco do dicionário pt-BR (AFF sem REP + DIC), compactado em gzip/base64.
function blocoDicionario(){
 try{
  const aff=readFileSync(new URL('dicionario/pt_BR.aff',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const dic=readFileSync(new URL('dicionario/pt_BR.dic',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const affSemRep=aff.split('\n').filter(l=>!/^REP\s/.test(l)).join('\n');
  return gzipSync(Buffer.from(affSemRep+'\n###DIC###\n'+dic,'utf8'),{level:9}).toString('base64');
 }catch(e){console.warn('Dicionário ausente: revisão ortográfica ficará indisponível.',e.message);return ''}
}
const dicB64=blocoDicionario();
let js=['antitrope','editor','dados','ortografia','analise','galeria','visualizador','coautor','visao','narrativa','ideia','gemini','escrita','config','sync','extras','gate','inicio']
 .filter(f=>f!=='sync'||existe('src/sync.js'))
 .map(f=>read(f+'.js')).join('\n')
 .replace('"@@DICIONARIO_PTBR_B64@@"',()=>JSON.stringify(dicB64));
// Pacote de compartilhamento/sincronização (sync-core.js + sync.css): vai embutido no HTML quando presente.
for(const nm of ['sync-core.js','src/sync-mqtt.js']){if(existe(nm)){const extra=readFileSync(new URL(nm,import.meta.url),'utf8');new Function(extra);js+='\n'+extra}}
if(existe('src/sync.css'))css+='\n'+readFileSync(new URL('src/sync.css',import.meta.url),'utf8');
new Function(js);
const page=read('estrutura.html').replace('/* ESTILOS */',()=>css).replace('/* CODIGO */',()=>js);
writeFileSync(new URL('DDHC_Studio_0.10.html',import.meta.url),page);
console.log('HTML gerado:',(page.length/1024).toFixed(0)+' KB · dicionário embarcado:',dicB64?Math.round(dicB64.length/1024)+' KB (base64)':'ausente');
