import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sessionRouter} from '../conexao.mjs';
test('Conexão PKCE de uso único, sem chave nas respostas ao navegador',async()=>{
 let material,output,redirect,cookie;
 const simulated='sk-or-somente-teste';
 const s=sessionRouter(async (url,opts)=>{
  if(url.endsWith('/models'))return Response.json({});
  assert.equal(url,'https://openrouter.ai/api/v1/auth/keys');
  material=JSON.parse(opts.body);return Response.json({key:simulated})
 },'');
 function call(path,post=false){
  const req={url:path,method:post?'POST':'GET',headers:{'content-type':'application/json',origin:'http://127.0.0.1:4178',host:(post?'127.0.0.1':'localhost')+':4178',cookie},socket:{localPort:4178}};
  return s.route(req,{writeHead:(c,headers)=>{redirect=new URL(headers.Location);cookie=headers['Set-Cookie'].split(';')[0];assert.ok(!JSON.stringify(headers).includes(simulated))},end(){}},(code,data)=>{output={code,...data};assert.ok(!JSON.stringify(output).includes(simulated))})
 }
 await call('/api/connect',true);
 const start=new URL(output.url);await call(start.pathname+start.search);
 const challenge=redirect.searchParams.get('code_challenge'),cb=new URL(redirect.searchParams.get('callback_url'));
 const callback=cb.pathname+cb.search+'&code=test-only';
 await call(callback);
 assert.equal(createHash('sha256').update(material.code_verifier).digest('base64url'),challenge);
 assert.equal(s.key(),simulated);assert.equal(redirect.pathname,'/auth-ok');
 await call(callback);assert.equal(output.code,403);
 await call('/api/disconnect',true);assert.equal(s.key(),'')
});
test('Sem rede externa, recusa a conexão sem abrir a tela de autorização',async()=>{
 const s=sessionRouter(async()=>{throw Error('offline')},'');
 let status;
 await s.route({url:'/api/connect',method:'POST',headers:{origin:'http://127.0.0.1:4178',host:'127.0.0.1:4178','content-type':'application/json'},socket:{localPort:4178}},null,code=>status=code);
 assert.equal(status,503);assert.equal(s.key(),'')
})

