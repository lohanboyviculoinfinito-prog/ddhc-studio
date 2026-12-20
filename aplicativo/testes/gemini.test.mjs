import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStudio} from '../servidor.mjs';
const sample='ficticia-usada-somente-em-teste';
async function start(t,send,freeProject=true,geminiKey=sample){
 const server=createStudio({send,freeProject,geminiKey,key:''});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 t.after(()=>{server.closeAllConnections();server.close()});
 const url='http://127.0.0.1:'+server.address().port;
 return {url,ask:(body,origin=url)=>fetch(url+'/api/gemini',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)})}
}
test('Só usa a chave Gemini com confirmação de projeto gratuito',async t=>{
 for(const [flag,key] of [[true,''],[false,sample]]){
  const {url,ask}=await start(t,()=>assert.fail(),flag,key);
  assert.equal((await(await fetch(url+'/api/gemini/status')).json()).ready,false);
  assert.equal((await ask({kind:'story',prompt:'Um texto'})).status,503)
 }
});
test('Rota fixa, sem credencial no HTML ou no status, e resposta JSON',async t=>{
 let request;
 const {url,ask}=await start(t,async (url,o)=>{
  request={url,body:JSON.parse(o.body),headers:o.headers};
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"cards":[],"relations":[]}'}]}}]})
 });
 for(const path of ['/','/api/gemini/status'])assert(!(await(await fetch(url+path)).text()).includes(sample));
 assert.equal((await ask({kind:'organize',prompt:'Uma ideia',model:'outro'})).status,200);
 assert.equal(request.headers['x-goog-api-key'],sample);
 assert.equal(request.url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent');
 assert.equal(request.body.generationConfig.responseMimeType,'application/json');
 assert.equal(request.body.contents[0].parts[0].text,'Uma ideia')
});
test('Imagem e vídeo nativo usam inlineData e não aceitam URL ou outra origem',async t=>{
 const bodies=[];
 const {ask}=await start(t,async (url,o)=>{
  bodies.push(JSON.parse(o.body));return Response.json({candidates:[{content:{parts:[{text:'{}'}]}}]})
 });
 for(const [kind,image] of [['video','data:video/webm;base64,GkXfow=='],['image','data:image/jpeg;base64,/9j/AA==']]){
  assert.equal((await ask({kind,image,prompt:'Resuma'})).status,200);
  assert.equal(bodies.at(-1).contents[0].parts[0].inlineData.data,image.split(',')[1])
 }
 assert.equal((await ask({kind:'video',image:'https://example.org',prompt:'p'})).status,400);
 assert.equal((await ask({kind:'story',prompt:'p'},'https://example.org')).status,403);
 assert.equal(bodies.length,2)
});
test('Cota encerrada, erro e eco de segredo não provocam nova tentativa ou exposição',async t=>{
 let calls=0;
 const {ask}=await start(t,async()=>{
  if(++calls===1)return new Response('',{status:429});
  if(calls===2)throw Error(sample);
  return Response.json({candidates:[{content:{parts:[{text:sample}]}}]})
 });
 for(const code of [429,502,502]){
  const r=await ask({kind:'story',prompt:'resumo'});assert.equal(r.status,code);assert(!(await r.text()).includes(sample))
 }
 assert.equal(calls,3)
})

