import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../src/analise.js',import.meta.url),'utf8');
const Analise=new Function(src+'\nreturn Analise;')();

test('Oito palavras e três usos de com com índices UTF-16 exatos',()=>{
 const t='Lia saiu com Caio, com pressa, com medo.';
 const r=Analise.analisarRepeticoes(t);
 assert.equal(r.palavras,8);
 const c=r.concentracoes.find(x=>x.chave==='com');
 assert.equal(c.quantidade,3);
 assert.equal(c.total,3);
 assert.equal(c.tipo,'ligação');
 assert.deepEqual(c.posicoes.map(p=>[p.inicio,p.fim]),[[9,12],[19,22],[31,34]]);
 assert.equal(t.slice(9,12),'com');assert.equal(t.slice(31,34),'com');
});
test('"Com" dentro de "começou" não conta',()=>{
 const r=Analise.analisarRepeticoes('Como começou a compra? Com calma.');
 assert.equal(r.palavras,6);
 const c=r.concentracoes.find(x=>x.chave==='com');
 assert.equal(c,undefined);
 assert.equal(r.frequencias.some(f=>f.chave==='com'&&f.total>1),false);
});
test('Par imediato e grupo de três',()=>{
 const par=Analise.analisarRepeticoes('Ele foi foi embora.');
 assert.equal(par.repeticoes.length,1);assert.equal(par.repeticoes[0].quantidade,2);assert.equal(par.repeticoes[0].literal,'foi');
 const g=Analise.analisarRepeticoes('Com, com, com…');
 assert.equal(g.repeticoes.length,1);assert.equal(g.repeticoes[0].quantidade,3);
 const n=Analise.analisarRepeticoes('Não, não, não!');
 assert.equal(n.repeticoes.length,1);assert.equal(n.repeticoes[0].quantidade,3);
});
test('De repente: três ocorrências da expressão e três aberturas',()=>{
 const t='De repente, a rua parou. De repente, o rádio ligou. De repente, ouvi passos.';
 const r=Analise.analisarRepeticoes(t);
 assert.equal(r.expressoes.length,1);assert.equal(r.expressoes[0].termo,'de repente');assert.equal(r.expressoes[0].total,3);
 const ini=r.inicios.find(x=>x.chave==='de');
 assert.equal(ini.total,3);
});
test('Janela de oitenta palavras: três "com" distantes não formam concentração',()=>{
 const bloco=Array.from({length:41},(_,i)=>'palavra'+(i%9)).join(' ');
 const t='com '+bloco+' com '+bloco+' com fim.';
 const r=Analise.analisarRepeticoes(t,{janela:80,minimo:3});
 assert.equal(r.concentracoes.some(x=>x.chave==='com'),false);
 assert.equal(r.frequencias.find(f=>f.chave==='com').total,3);
 // limite exato: 5 palavras entre as ocorrências → dentro da janela de 80
 const dentro=Array.from({length:5},(_,i)=>'x'+i).join(' ');
 const r2=Analise.analisarRepeticoes('com '+dentro+' com '+dentro+' com.',{janela:80,minimo:3});
 assert.equal(r2.concentracoes.find(x=>x.chave==='com').quantidade,3);
});
test('Unicode: emoji antes, acentos combinantes, d’água; água e agua distintas',()=>{
 const t='🚉 Ação ação guarda-chuva d’água água agua.';
 const r=Analise.analisarRepeticoes(t);
 assert.equal(r.palavras,6);
 const acao=r.frequencias.find(f=>f.chave==='ação');
 assert.equal(acao.total,2);
 assert.equal(t.slice(acao.posicoes[0].inicio,acao.posicoes[0].fim).normalize('NFC'),'Ação');
 // água e agua aparecem uma vez cada: não entram em frequências (mínimo 2) e têm chaves distintas
 assert.equal(r.frequencias.some(f=>f.chave==='água'),false);
 assert.equal(r.frequencias.some(f=>f.chave==='agua'),false);
 assert.notEqual(r.tokens[4].chave,r.tokens[5].chave);
});
test('Ignorar termo silencia alertas sem alterar a contagem',()=>{
 const t='Com, com, com.';
 const r=Analise.analisarRepeticoes(t,{ignorar:['com']});
 assert.equal(r.palavras,3);
 assert.equal(r.repeticoes.length,0);
 assert.equal(r.concentracoes.length,0);
});
test('Revisão ortográfica usa motor e respeita dicionário do projeto',()=>{
 const chamadas=[];
 const motor={verificar:w=>{chamadas.push(w);return !['estassão','zorblax'].includes(w)}};
 const t='Nero chegou à estassão. Zorblax riu.';
 const r=Analise.revisar(t,{motor,projeto:{aceitos:['Zorblax']}});
 assert.equal(r.estado,'verificado');
 assert.deepEqual(r.itens.map(i=>i.literal),['estassão']);
 assert.equal(t.slice(r.itens[0].inicio,r.itens[0].fim),'estassão');
 // motor indisponível nunca vira "zero erros"
 const off=Analise.revisar(t,{});
 assert.equal(off.estado,'indisponível');
});
test('Ignorar uma vez e ignorar no projeto',()=>{
 const motor={verificar:w=>w!=='erro'};
 const t='erro e erro.';
 const base=Analise.revisar(t,{motor});
 assert.equal(base.itens.length,2);
 const once=Analise.revisar(t,{motor,ignorarUmaVez:[base.itens[0].inicio+':'+base.itens[0].fim]});
 assert.equal(once.itens.length,1);
 const proj=Analise.revisar(t,{motor,projeto:{aceitos:['erro']}});
 assert.equal(proj.itens.length,0);
});
test('Contexto curto mostra o trecho exato',()=>{
 const t='Lia saiu com Caio, com pressa, com medo.';
 const c=Analise.contexto(t,31,34);
 assert.equal(c.trecho,'com');assert.ok(c.antes.endsWith('pressa,'));assert.equal(c.depois,'medo.');
});
