import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStudio} from '../servidor.mjs';
async function studio(t,key,send){
 const server=createStudio({key,send});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 t.after(()=>{server.closeAllConnections();server.close()});
 const base='http://127.0.0.1:'+server.address().port;
 return {base,post:(data,origin=base)=>fetch(base+'/api/assist',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(data)})}
}
test('Sem chave, a API permanece desligada e o editor abre',async t=>{
 const {base,post}=await studio(t,'',()=>assert.fail());
 assert.equal((await fetch(base)).status,200);
 assert.deepEqual(await (await fetch(base+'/api/status')).json(),{ready:false});
 assert.equal((await post({kind:'story',prompt:'A'})).status,503)
});
test('O servidor entrega somente a página e rotas previstas',async t=>{
 const key='chave-ficticia-de-teste', {base,post}=await studio(t,key,()=>assert.fail());
 for(const path of ['/','/api/status'])assert.ok(!(await (await fetch(base+path)).text()).includes(key));
 for(const path of ['/.env','/servidor.mjs','/src/editor.js'])assert.equal((await fetch(base+path)).status,404);
 assert.equal((await post({kind:'story',prompt:'a'},'http://outro.invalid')).status,403);
 assert.equal((await post({kind:'image',prompt:'a',image:'https://outro.invalid'})).status,400)
});
test('O modelo e o teto de preço ficam fixos no servidor',async t=>{
 let request;
 const {post}=await studio(t,'teste-interno',async (url,options)=>{
  request={url,options,body:JSON.parse(options.body)};
  return Response.json({choices:[{message:{content:'OK'}}]})
 });
 const r=await post({kind:'image',prompt:'examinar',image:'data:image/jpeg;base64,/9j/abcd',model:'outra-opcao',provider:{}});
 assert.deepEqual(await r.json(),{text:'OK'});
 assert.equal(request.url,'https://openrouter.ai/api/v1/chat/completions');
 assert.equal(request.body.model,'openrouter/free');
 assert.deepEqual(request.body.provider.max_price,{prompt:0,completion:0,request:0,image:0});
 assert.equal(request.body.messages[1].content[1].type,'image_url');
 assert.equal(request.options.redirect,'error')
});
test('Falha e cota excedida não acionam outro modelo',async t=>{
 let count=0;
 const {post}=await studio(t,'teste-interno',async()=>{if(count++)throw Error('erro do provedor');return new Response('',{status:429})});
 const data={kind:'story',prompt:'texto'};
 assert.equal((await post(data)).status,429);
 assert.equal((await post(data)).status,502);
 assert.equal(count,2)
});

