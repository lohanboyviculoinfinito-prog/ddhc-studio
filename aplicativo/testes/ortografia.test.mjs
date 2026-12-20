import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../src/ortografia.js',import.meta.url),'utf8');
// Carrega o módulo sem o bloco embarcado (o teste usa os arquivos originais).
const factory=new Function(src.replace(/const ORTO_DIC_B64="[^"]*";/,'')+'\nreturn Ortografia;')();
const dir=new URL('../dicionario/',import.meta.url);
const aff=readFileSync(new URL('pt_BR.aff',dir),'utf8');
const dic=readFileSync(new URL('pt_BR.dic',dir),'utf8');
const motor=factory.criarMotor(aff,dic);

test('Motor Hunspell pt-BR reconhece formas flexionadas e acentuadas',()=>{
 for(const w of ['casa','casas','casinha','estação','corações','possível','você','medo','saiu','começou','compra','calma','hesitou','abraçou','criou','criança','mapa','dobrado','rua','rádio','ouviu','passos','parou','ligou','português','língua','guarda-chuva','meia-noite','água'])assert.equal(motor.verificar(w),true,w);
 for(const w of ['estassão','agua','acao','voce','possivel','criancas','criánça','lingua','portugues','xyzabc','asdfgh'])assert.equal(motor.verificar(w),false,w);
});
test('Formas ambíguas válidas em português são aceitas pelo dicionário',()=>{
 // "radio" é flexão de radiar; "Lia" (ler) e "Caio" (cair) são conjugações; "Nero" tem raiz própria.
 assert.equal(motor.verificar('radio'),true);
 assert.equal(motor.verificar('Lia'),true);
 assert.equal(motor.verificar('Caio'),true);
 assert.equal(motor.verificar('Nero'),true);
});
test('Nomes inventados sem forma portuguesa são apontados como desconhecidos',()=>{
 for(const w of ['Zorblax','Kael','Nexolândia','Tharion','Estassão'])assert.equal(motor.verificar(w),false,w);
});
test('Sugestões próximas para erros comuns',()=>{
 const s=motor.sugerir('estassão');assert.ok(s.includes('estação'),s.join(','));
 const s2=motor.sugerir('voce');assert.ok(s2.includes('você'),s2.join(','));
 const s3=motor.sugerir('possivel');assert.ok(s3.includes('possível'),s3.join(','));
 const s4=motor.sugerir('acao');assert.ok(s4.includes('ação'),s4.join(','));
});
test('Verificação de muitas palavras é rápida o suficiente',()=>{
 // Palavras distintas (sem cache) e palavras desconhecidas, que percorrem o caminho lento dos afixos.
 const raizes=[...dic.matchAll(/^([^\s/]+)(?:\/[^\n]*)?$/gm)].slice(1,4001).map(m=>m[1]);
 const estranhas=raizes.slice(0,2000).map(w=>w+'zz');
 const t=process.hrtime.bigint();
 for(const w of raizes)motor.verificar(w);
 for(const w of estranhas)motor.verificar(w);
 const ms=Number(process.hrtime.bigint()-t)/1e6;
 console.log('tempo verificação',ms.toFixed(1)+'ms para',raizes.length+estranhas.length,'palavras distintas');
 assert.ok(ms<3000,'verificação lenta: '+ms);
});
test('Sugestões para palavra inventada não lançam e são limitadas',()=>{
 for(const w of ['qwertyuiop','Nexolândia','zzzz','estassão','abobrinhaa','coraçao'])assert.ok(Array.isArray(motor.sugerir(w))&&motor.sugerir(w).length<=6);
});
