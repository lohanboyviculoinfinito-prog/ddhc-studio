// OAuth PKCE: o segredo e a chave nunca saem do processo Node.
import {createHash, randomBytes} from 'node:crypto';
const nonce=()=>randomBytes(32).toString('base64url');
export function sessionRouter(send,initialKey){
 let key=initialKey,login=null;
 const route=async(req,res,reply)=>{
  const host='127.0.0.1:'+req.socket.localPort,base='http://'+host,cbHost='localhost:'+req.socket.localPort;
  const cb='http://'+cbHost;
  const url=new URL(req.url,base);
  const redirect=(dest,token='')=>{
   res.writeHead(303,{'Location':dest,'Set-Cookie':'ddhc_login='+token+'; Path=/auth; Max-Age='+(token?600:0)+'; HttpOnly; SameSite=Lax','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
   res.end()
  };
  if(req.headers.host===host&&req.method==='POST'&&['/api/connect','/api/disconnect'].includes(req.url)){
   if(req.headers.origin!==base||req.headers['content-type']!=='application/json')return reply(403,{error:'origem'});
   if(req.url==='/api/disconnect'){login=null;key='';return reply(200,{ready:false})}
   if(key)return reply(200,{ready:true});
   try{
    const probe=await send('https://openrouter.ai/api/v1/models',{method:'GET',redirect:'error',signal:AbortSignal.timeout(5500)});
    await probe.body?.cancel();
    if(!probe.ok)throw Error()
   }catch{return reply(503,{error:'offline'})}
   const ticket=nonce();
   login={ticket,expiry:Date.now()+600000};
   return reply(200,{url:cb+'/auth/start?ticket='+ticket})
  }
  if(req.headers.host!==cbHost||req.method!=='GET'||!login||login.expiry<Date.now())return reply(403,{error:'sessao'});
  if(url.pathname==='/auth/start'&&login.ticket&&login.ticket===url.searchParams.get('ticket')){
   const verifier=nonce(),state=nonce(),cookie=nonce(),callback=cb+'/auth/return?state='+state;
   login={verifier,state,cookie,expiry:Date.now()+600000};
   const up=new URL('https://openrouter.ai/auth');
   up.search=new URLSearchParams({callback_url:callback,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',key_label:'DDHC Studio local'});
   return redirect(up.href,cookie)
  }
  if(url.pathname!=='/auth/return'||!login.cookie||!req.headers.cookie?.split(/;\s*/).includes('ddhc_login='+login.cookie)||login.state!==url.searchParams.get('state'))return reply(403,{error:'sessao'});
  const code=url.searchParams.get('code'),proof=login;login=null;
  if(!code||code.length>2048)return redirect(base+'/auth-cancelled');
  try{
   const r=await send('https://openrouter.ai/api/v1/auth/keys',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,code_verifier:proof.verifier,code_challenge_method:'S256'}),signal:AbortSignal.timeout(12000)});
   if(!r.ok)throw Error();
   const value=(await r.json()).key;
   if(typeof value!=='string'||!value.startsWith('sk-or-'))throw Error();
   key=value;return redirect(base+'/auth-ok')
  }catch{return redirect(base+'/auth-cancelled')}
 };
 return {key:()=>key,route}
}

