import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createRelay} from '../sync-relay.mjs';
import {createStudio} from '../servidor.mjs';
const require=createRequire(import.meta.url);
const Core=require('../sync-core.js');

test('Código de compartilhamento: formato legível e validação',()=>{
 const c=Core.novoCodigo();
 assert.match(c,/^DDHC(-[A-Z2-9]{4}){5}$/);
 assert.equal(Core.codigoValido(c),true);
 assert.equal(Core.codigoValido('DDHC-0000-0000-0000-0000-0000'),false);
 assert.equal(Core.codigoValido('curto'),false);
 assert.equal(Core.codigoValido(Core.novoCodigo().toLowerCase()),true);
});

test('Mesmo código gera a mesma chave e a mesma caixa; outro código não decifra',async()=>{
 const a=await Core.derivar('DDHC-AAAA-BBBB-CCCC-DDDD-EEEE');
 const b=await Core.derivar('DDHC AAAA BBBB CCCC DDDD EEEE');
 assert.equal(a.caixa,b.caixa);assert.match(a.caixa,/^[0-9a-f]{32}$/);
 const pacote=await Core.cifrar(a.chave,'segredo do universo');
 assert.equal(await Core.decifrar(b.chave,pacote),'segredo do universo');
 const outra=await Core.derivar('DDHC-AAAA-BBBB-CCCC-DDDD-EEEF');
 await assert.rejects(()=>Core.decifrar(outra.chave,pacote));
 await assert.rejects(()=>Core.decifrar(a.chave,'lixo.semformato'));
});

test('Estado cifrado não contém o texto do manuscrito nem o código',async()=>{
 const {chave,caixa}=await Core.derivar(Core.novoCodigo());
 const estado={meta:{t:2,v:{projeto:'Meu universo',manuscrito:'Aurora olhou a montanha e partiu.'}},nodes:{n1:{t:2,v:{id:'n1',type:'character',title:'Aurora',body:'segredo'}}},edges:{}};
 const partes=await Core.empacotar(chave,{sala:caixa,origem:'o1',seq:1,estado});
 const bruto=partes.join('');
 assert.equal(bruto.includes('Aurora'),false);assert.equal(bruto.includes('montanha'),false);assert.equal(JSON.stringify(partes).includes(caixa),false);
 const paraCada=partes.map(p=>{const o=JSON.parse(p);return {id:'m'+o.i,time:1,...o}});
 const json=JSON.stringify(paraCada);
 assert.equal(json.includes('Aurora'),false);
 assert.equal(bruto.length>0,true);
});

test('Pacotes fragmentados chegam inteiros; pacote adulterado é ignorado',async()=>{
 const {chave,caixa}=await Core.derivar(Core.novoCodigo());
 // conteúdo pouco compressível (ids aleatórios) para forçar vários fragmentos
 const rnd=[];for(let k=0;k<900;k++)rnd.push(Math.random().toString(36).slice(2,12));
 const grande={meta:{t:2,v:{projeto:'G',manuscrito:rnd.join(' ')}},nodes:{},edges:{}};
 const partes=await Core.empacotar(chave,{sala:caixa,origem:'o1',seq:7,estado:grande},{o:'o1',s:7});
 assert.ok(partes.length>1,'o estado grande deve ser fragmentado');
 // o relay devolve as mensagens como objetos {id,time,i,n,d,o,s}; o cliente as reconstrói
 const mensagens=partes.map((p,i)=>{const o=JSON.parse(p);return {id:'m-'+i,time:10,...o}});
 const saida=await Core.desempacotar(chave,mensagens);
 assert.equal(saida.length,1);assert.equal(saida[0].origem,'o1');assert.equal(saida[0].estado.meta.v.manuscrito.length,grande.meta.v.manuscrito.length);
 // falta um pedaço: não entrega nada (e não lança)
 assert.deepEqual(await Core.desempacotar(chave,mensagens.slice(1)),[]);
 // fragmento de outra mensagem com mesmo tamanho de parte não contamina o pacote (id diferente)
 assert.deepEqual(await Core.desempacotar(chave,mensagens.map((m,i)=>i===1?{...m,id:'m-99',d:'AAAA'+m.d.slice(4)}:m)),[]);
 // pacote de outra chave: ignorado sem lançar
 const outro=await Core.derivar(Core.novoCodigo());
 assert.deepEqual(await Core.desempacotar(outro.chave,mensagens),[]);
});

test('LWW: edições em blocos diferentes convergem; última escrita vence no mesmo bloco; exclusão vira lápide',async()=>{
 const A=Core.estadoVazio(),B=Core.estadoVazio();
 // base comum
 const base={project:'U',manuscript:'',nodes:[{id:'a',type:'character',title:'A',x:1,y:1},{id:'b',type:'place',title:'B',x:2,y:2}],edges:[]};
 let sa=Core.doProjeto(base,null,10),sb=Core.doProjeto(base,null,10);
 let s=Core.mesclar(sa,sb);sa=JSON.parse(JSON.stringify(s));sb=JSON.parse(JSON.stringify(s));
 // A move o bloco a e escreve manuscrito; B edita o b
 const m=new Function('return '+JSON.stringify(base))();
 const ma={...base,nodes:[{...base.nodes[0],x:100},{...base.nodes[1]}],manuscript:'capítulo 1'};
 const mb={...base,nodes:[{...base.nodes[0]},{...base.nodes[1],title:'B editado'}],project:'U'};
 sa=Core.doProjeto(ma,sa,2000);sb=Core.doProjeto(mb,sb,1500);
 const fim=Core.mesclar(sa,sb);
 const alvo=new Function('return '+JSON.stringify(base))();
 const r=Core.aplicar(alvo,fim);
 assert.equal(r.mudou,true);
 assert.equal(alvo.nodes.find(n=>n.id==='a').x,100);
 assert.equal(alvo.nodes.find(n=>n.id==='b').title,'B editado');
 assert.equal(alvo.manuscript,'capítulo 1');
 // agora os dois editam o mesmo bloco: maior carimbo vence
 const a2=Core.doProjeto({...alvo,nodes:alvo.nodes.map(n=>n.id==='a'?{...n,title:'A do primeiro'}:n)},fim,3000);
 const b2=Core.doProjeto({...alvo,nodes:alvo.nodes.map(n=>n.id==='a'?{...n,title:'A do segundo'}:n)},fim,4000);
 const fim2=Core.mesclar(a2,b2);
 const alvo2=new Function('return '+JSON.stringify(alvo))();Core.aplicar(alvo2,fim2);
 assert.equal(alvo2.nodes.find(n=>n.id==='a').title,'A do segundo');
 // exclusão em B vence carimbo antigo de A
 const b3=Core.doProjeto({...alvo2,nodes:alvo2.nodes.filter(n=>n.id!=='b')},fim2,5000);
 assert.equal(b3.nodes.b.del,true);
 const fim3=Core.mesclar(a2,b3);const alvo3=new Function('return '+JSON.stringify(alvo2))();Core.aplicar(alvo3,fim3);
 assert.equal(alvo3.nodes.some(n=>n.id==='b'),false);
});

test('Aplicar estado remoto substitui manuscrito e sinaliza o que mudou',()=>{
 const local={project:'X',manuscript:'local',nodes:[{id:'n',type:'note',title:'N',x:0,y:0}],edges:[]};
 const estado={meta:{t:5,v:{projeto:'X',manuscrito:'remoto'}},nodes:{n:{t:1,v:{id:'n',type:'note',title:'N',x:0,y:0}}},edges:{}};
 const r=Core.aplicar(local,estado);
 assert.equal(r.manuscrito,true);assert.equal(r.projeto,false);assert.equal(local.manuscript,'remoto');
 const r2=Core.aplicar(local,estado);assert.equal(r2.mudou,false);
});

test('Relay: só aceita caixa válida, fragmentos bem formados e nunca envia o texto em claro',async()=>{
 const chamadas=[];
 const relay=createRelay({send:async(url,opts={})=>{chamadas.push({url,opts});if(url.includes('/v1/health'))return new Response('{"healthy":true}',{status:200});if(opts.method==='POST')return Response.json({id:'x',time:1700000000});return new Response('{"id":"a","time":1700000000,"event":"message","message":"{\\"i\\":0,\\"n\\":1,\\"d\\":\\"abc\\"}"}\n',{status:200})}});
 assert.deepEqual(await relay.enviar({caixa:'curta',mensagens:['{}']}),{ok:false,erro:'entrada'});
 assert.equal((await relay.enviar({caixa:'0'.repeat(32),mensagens:['{"i":0,"n":1,"d":"abc","texto":"em claro"}']})).ok,true);
 const post=chamadas.find(c=>c.opts.method==='POST');
 const corpo=JSON.parse(post.opts.body);
 assert.equal(corpo.topic,'ddhc-sync-'+'0'.repeat(32));
 assert.equal(corpo.message,'{"i":0,"n":1,"d":"abc","o":"","s":0}');
 assert.equal(corpo.cache,'no');assert.equal(corpo.firebase,'no');
 assert.equal(chamadas.some(c=>c.opts.headers?.Authorization),false);
 const lido=await relay.ler({caixa:'0'.repeat(32)});
 assert.equal(lido.ok,true);assert.equal(lido.mensagens.length,1);assert.equal(lido.mensagens[0].d,'abc');
 assert.equal((await relay.status()).ok,true);
});

test('Servidor local: rotas do relay exigem origem local, limitam corpo e repassam somente fragmentos cifrados',async t=>{
 const enviados=[];
 const relaySend=async(url,opts={})=>{
  if(url.includes('/v1/health'))return new Response('{"healthy":true}',{status:200});
  if(opts.method==='POST'){enviados.push(JSON.parse(opts.body));return Response.json({id:'x',time:1700000000})}
  return new Response(JSON.stringify({id:'a',time:1700000000,event:'message',message:JSON.stringify({i:0,n:1,d:'QUJD',o:'o1',s:1})})+'\n',{status:200});
 };
 const server=createStudio({key:'',send:()=>assert.fail(),relaySend,relayBase:'https://relay.invalid'});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>{server.closeAllConnections();server.close()});
 const base='http://127.0.0.1:'+server.address().port;
 const post=(path,data,origin=base,type='application/json')=>fetch(base+path,{method:'POST',headers:{'Content-Type':type,Origin:origin},body:JSON.stringify(data)});
 assert.equal((await fetch(base+'/api/sync/status')).status,403,'GET sem Origin nem Sec-Fetch-Site é recusado');
 assert.equal((await fetch(base+'/api/sync/status',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 assert.equal((await fetch(base+'/api/sync/status',{headers:{'Sec-Fetch-Site':'same-origin'}})).status,200,'GET da própria página passa');
 assert.equal((await (await fetch(base+'/api/sync/status',{headers:{Origin:base}})).json()).ok,true);
 assert.equal((await fetch(base+'/api/sync/status',{headers:{Origin:'http://outro.invalid'}})).status,403);
 const caixa='a'.repeat(32);
 assert.equal((await post('/api/sync/enviar',{caixa,mensagens:['{"i":0,"n":1,"d":"QUJD"}']},'http://outro.invalid')).status,403);
 assert.equal((await post('/api/sync/enviar',{caixa:'xx',mensagens:['{}']})).status,400);
 assert.equal((await post('/api/sync/enviar',{caixa,mensagens:['x'.repeat(5000)]})).status,400);
 assert.equal((await post('/api/sync/enviar',{caixa,mensagens:['{"i":0,"n":1,"d":"QUJD","texto":"em claro"}']})).status,200);
 assert.equal(enviados.length,1);assert.equal(enviados[0].topic,'ddhc-sync-'+caixa);assert.equal(JSON.parse(enviados[0].message).texto,undefined);
 const lido=await (await post('/api/sync/ler',{caixa})).json();
 assert.equal(lido.ok,true);assert.equal(lido.mensagens[0].d,'QUJD');
 // corpo grande demais é cortado antes de chegar ao relay
 const grande=await fetch(base+'/api/sync/enviar',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({caixa,mensagens:['a'.repeat(200000)]})});
 assert.equal(grande.status,413);
});

// ---------- portaria (aprovação de entrada) e mesclagem de estado ----------
test('portaria: ECDH P-256 sela e abre o convite só para a chave do pedido', async()=>{
 const par=await Core.parEcdh();
 assert.equal(par.publica.kty,'EC');assert.equal(par.publica.crv,'P-256');
 assert.equal(par.publica.d===undefined,true); // a pública exportada não carrega a chave privada
 const sobre=await Core.selarPara(par.publica,{t:'ok',id:'abc12345',codigo:'DDHC-AAAA-BBBB-CCCC-DDDD-EEEE'});
 assert.equal(typeof sobre.ct,'string');assert.ok(sobre.epk&&sobre.epk.kty==='EC');
 const aberto=await Core.abrirDe(par.privada,sobre);
 assert.equal(aberto.t,'ok');assert.equal(aberto.id,'abc12345');assert.equal(Core.normalizarCodigo(aberto.codigo),'AAAABBBBCCCCDDDDEEEE');
 // outra pessoa (outro par) não abre
 const outro=await Core.parEcdh();
 assert.equal(await Core.abrirDe(outro.privada,sobre),null);
 // resposta adulterada não abre nem lança
 assert.equal(await Core.abrirDe(par.privada,{epk:sobre.epk,ct:sobre.ct.slice(0,-2)+'xx'}),null);
});

test('portaria: código público tem formato próprio e deriva caixa diferente do código da história', async()=>{
 const bruto=Core.novoCodigoPublico();
 assert.match(bruto,/^PUB(-[A-Z2-9]{4}){5}$/);
 const pub=Core.normalizarCodigo(bruto);
 assert.match(pub,/^PUB[A-Z2-9]{20}$/);
 const hist=Core.novoCodigo();
 const a=await Core.derivar(pub),b=await Core.derivar(Core.normalizarCodigo(hist));
 assert.notEqual(a.caixa,b.caixa);
 assert.equal(Core.codigoValido(hist),true);
 // o código público tem 23 caracteres e começa com PUB; o canal da história recusa explicitamente qualquer código PUB
 assert.equal(pub.startsWith('PUB')&&pub.length===23,true);
 assert.equal(Core.normalizarCodigo(hist).length,20);
 assert.equal(pub===Core.normalizarCodigo(pub),true);
});

test('portaria: pedido selado com o código público é lido pelo dono e não por outra caixa', async()=>{
 const pub=Core.novoCodigoPublico();
 const d=await Core.derivar(pub);
 const par=await Core.parEcdh();
 const pedido={t:'pedir',id:'k1m2n3p4q5',aba:'oabc12',epk:par.publica,nome:'Pessoa Teste'};
 const c=await Core.selar(d.chave,pedido);
 assert.equal(c.includes('Pessoa Teste'),false);
 const lido=await Core.abrir(d.chave,c);
 assert.equal(lido.t,'pedir');assert.equal(lido.epk.kty,'EC');
 const outra=await Core.derivar(Core.novoCodigoPublico());
 assert.equal(await Core.abrir(outra.chave,c),null);
});

test('mesclar: meta vence pelo carimbo maior (não vira mapa de ids) e sobrevive a ida e volta JSON', async()=>{
 const local={meta:{t:1,v:{projeto:'',manuscrito:''}},nodes:{},edges:{}};
 const remoto=JSON.parse(JSON.stringify({meta:{t:5000,v:{projeto:'História',manuscrito:'Era uma vez.'}},nodes:{a:{t:5000,v:{id:'a',title:'A'}}},edges:{}}));
 const r=Core.mesclar(local,remoto);
 assert.equal(r.meta.t,5000);assert.equal(r.meta.v.manuscrito,'Era uma vez.');
 assert.equal(r.nodes.a.v.title,'A');
 // simétrico: a ordem dos argumentos não muda o resultado
 assert.deepEqual(Core.mesclar(remoto,local),r);
 // aplicar ao projeto local realmente adota o texto remoto
 const m={project:'',manuscript:'',nodes:[],edges:[]};
 const res=Core.aplicar(m,r);
 assert.equal(res.mudou,true);assert.equal(res.manuscrito,true);assert.equal(m.manuscript,'Era uma vez.');assert.equal(m.nodes.length,1);
 // aplicar de novo não muda nada
 assert.equal(Core.aplicar(m,Core.mesclar(r,r)).mudou,false);
});

test('doProjeto após mesclar: só o que mudou recebe carimbo novo e maior que tudo que já existia', async()=>{
 const base=Core.mesclar({meta:{t:1,v:{projeto:'',manuscrito:''}},nodes:{},edges:{}},{meta:{t:9000,v:{projeto:'P',manuscrito:'Um dois'}},nodes:{},edges:{}});
 const m={project:'P',manuscript:'Um dois três',nodes:[],edges:[]};
 const novo=Core.doProjeto(m,base,1000); // relógio local atrasado em relação ao remoto
 assert.ok(novo.meta.t>9000);
 assert.equal(novo.meta.v.manuscrito,'Um dois três');
 const estavel=Core.doProjeto({project:'P',manuscript:'Um dois três',nodes:[],edges:[]},novo,2000);
 assert.equal(estavel.meta.t,novo.meta.t); // nada mudou → carimbo preservado
 assert.equal(Core.hashDe(estavel),Core.hashDe(novo));
});
