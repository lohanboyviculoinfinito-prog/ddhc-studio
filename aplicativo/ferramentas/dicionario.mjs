// Empacota o dicionário VERO/pt-BR (Hunspell) em um bloco gzip base64.
// Uso: node ferramentas/dicionario.mjs [pasta-do-dicionario] [arquivo-de-saida]
// O bloco contém: AFF sem as linhas REP + marcador + DIC.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export function montarBloco(dir){
 const aff=readFileSync(resolve(dir,'pt_BR.aff'),'utf8').replace(/\r\n/g,'\n');
 const dic=readFileSync(resolve(dir,'pt_BR.dic'),'utf8').replace(/\r\n/g,'\n');
 const affSemRep=aff.split('\n').filter(l=>!/^REP\s/.test(l)).join('\n');
 const bloco=affSemRep+'\n###DIC###\n'+dic;
 return gzipSync(Buffer.from(bloco,'utf8'),{level:9}).toString('base64');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dir=process.argv[2]||fileURLToPath(new URL('../dicionario/',import.meta.url));
 const b64=montarBloco(dir);
 if(process.argv[3]){writeFileSync(process.argv[3],b64,'ascii');console.log('bloco gravado:',process.argv[3],b64.length,'caracteres')}
 else console.log(b64.length);
}
