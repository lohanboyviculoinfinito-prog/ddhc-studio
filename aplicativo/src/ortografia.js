// Motor ortográfico local para pt-BR. Lê o formato Hunspell (AFF + DIC) do
// dicionário VERO/LibreOffice empacotado em aplicativo/dicionario/.
// Roda sem rede. O texto do manuscrito nunca sai deste módulo.
// A constante abaixo é preenchida por gerar.mjs com o gzip em base64.
const ORTO_DIC_B64="@@DICIONARIO_PTBR_B64@@";
const Ortografia=(()=>{
 const normalizar=s=>String(s||'').normalize('NFC').replace(/[’‘]/g,"'").replace(/[‐‑]/g,'-');
 const letras='abcdefghijklmnopqrstuvwxyzáàâãéêíóôõúüç';
 function criarMotor(aff,dic){
  const linhas=String(aff).split(/\r?\n/);
  const regras=new Map(),rep=[],mapa=new Map(),tryAlphabet=[];
  let noSugest='',forbidden='';
  for(let i=0;i<linhas.length;i++){
   const l=linhas[i];if(!l||l[0]==='#')continue;
   const p=l.split(/\s+/);const t=p[0];
   if((t==='PFX'||t==='SFX')&&p.length>=4&&/^\d+$/.test(p[3])){
    const flag=p[1],cross=p[2]==='Y',n=+p[3];const flagKey=t+':'+flag;const entries=[];
    let got=0,j=i+1;
    while(got<n&&j<linhas.length){
     const q=linhas[j];j++;
     if(!q)continue;
     const a=q.split(/\s+/);
     if(a[0]!==t||a[1]!==flag||a.length<5)continue;
     let add=a[3];const slash=add.indexOf('/');if(slash>=0)add=add.slice(0,slash);
     const strip=a[2]==='0'?'':a[2];add=add==='0'?'':add;
     let re=null;
     try{re=t==='SFX'?new RegExp('(?:'+a[4]+')$','u'):new RegExp('^(?:'+a[4]+')','u')}catch(e){re=null}
     if(re)entries.push({flag,strip,add,re});got++;
    }
    regras.set(flagKey,{t,flag,cross,entries});i=j-1;
   }else if(t==='REP'&&p.length>=3){
    const from=p[1]||'',to=p[2]||'';
    if(from&&to&&!/[_^$-]/.test(from)&&!/[_^$-]/.test(to)&&!/^\d+$/.test(from))rep.push([from,to]);
   }else if(t==='MAP'&&p.length===2){
    const grupo=Array.from(p[1].normalize('NFC'));for(const c of grupo){if(!mapa.has(c))mapa.set(c,new Set());for(const d of grupo)if(d!==c)mapa.get(c).add(d)}
   }else if(t==='TRY'&&p.length>=2){
    for(const c of Array.from(p[1]))tryAlphabet.push(c);
   }else if(t==='NOSUGGEST'&&p.length>=2)noSugest=p[1];
   else if(t==='FORBIDDENWORD'&&p.length>=2)forbidden=p[1];
  }
  // Índices por afixo adicionado: verifica a palavra final voltando à raiz.
  const sfxAdd=new Map(),pfxAdd=new Map(),sfxVazio=[],pfxVazio=[];
  for(const g of regras.values())for(const e of g.entries){
   const item={...e,cross:g.cross};
   if(e.add===''){(g.t==='SFX'?sfxVazio:pfxVazio).push(item);continue}
   const map=g.t==='SFX'?sfxAdd:pfxAdd;
   if(!map.has(e.add))map.set(e.add,[]);
   map.get(e.add).push(item);
  }
  const raizes=new Map();
  const dl=String(dic).split(/\r?\n/);
  for(let i=1;i<dl.length;i++){
   const l=dl[i];if(!l||l[0]==='\t')continue;
   if(/\s/.test(l))continue;
   let s=l.indexOf('/');let pal=l,flags='';
   if(s>=0){pal=l.slice(0,s);flags=l.slice(s+1)}
   pal=pal.replace(/\\(.)/g,'$1');
   if(!pal||flags.includes('#'))continue;
   raizes.set(pal,flags);
  }
  const tem=(flags,f)=>!!f&&flags.includes(f);
  const proibida=flags=>tem(flags,forbidden);
  function aceitaRaiz(root,flag){const fl=raizes.get(root);if(fl===undefined||proibida(fl))return false;return !flag||fl.includes(flag)}
  function raizesSfx(base){
   const out=[];
   for(let L=1;L<=base.length&&L<=15;L++){
    const lista=sfxAdd.get(base.slice(base.length-L));if(!lista)continue;
    const prefixo=base.slice(0,base.length-L);
    for(const e of lista){const root=prefixo+e.strip;if(root&&e.re.test(root)&&aceitaRaiz(root,e.flag))out.push({root,flag:e.flag,cross:e.cross})}
   }
   for(const e of sfxVazio){const root=base+e.strip;if(e.re.test(root)&&aceitaRaiz(root,e.flag))out.push({root,flag:e.flag,cross:e.cross})}
   return out;
  }
  function raizesPfx(base){
   const out=[];
   for(let L=1;L<=base.length&&L<=15;L++){
    const lista=pfxAdd.get(base.slice(0,L));if(!lista)continue;
    const resto=base.slice(L);
    for(const e of lista){const root=e.strip+resto;if(root&&e.re.test(root)&&aceitaRaiz(root,e.flag))out.push({root,flag:e.flag,cross:e.cross})}
   }
   for(const e of pfxVazio){const root=e.strip+base;if(e.re.test(root)&&aceitaRaiz(root,e.flag))out.push({root,flag:e.flag,cross:e.cross})}
   return out;
  }
  function exata(w){
   if(raizes.has(w))return !proibida(raizes.get(w));
   if(raizesPfx(w).length)return true;
   if(raizesSfx(w).length)return true;
   // Produto cruzado: prefixo sobre forma já sufixada.
   for(let L=1;L<=w.length&&L<=15;L++){
    const lista=pfxAdd.get(w.slice(0,L));if(!lista)continue;
    const resto=w.slice(L);
    for(const pe of lista){
     if(!pe.cross)continue;
     const base=pe.strip+resto;
     for(const sr of raizesSfx(base)){
      const fl=raizes.get(sr.root);
      if(fl===undefined||proibida(fl))continue;
      if(fl.includes(pe.flag)&&pe.re.test(sr.root))return true;
     }
    }
   }
   return false;
  }
  const cache=new Map();
  function verificar(palavra){
   const w=normalizar(palavra);if(!w)return true;
   if(cache.has(w))return cache.get(w);
   let ok=false;
   const tentativas=[w],lower=w.toLowerCase();
   if(lower!==w)tentativas.push(lower);
   if(w===w.toUpperCase()&&w!==lower){const cap=lower.charAt(0).toUpperCase()+lower.slice(1);if(cap!==w)tentativas.push(cap)}
   for(const t of tentativas){if(exata(t)){ok=true;break}}
   cache.set(w,ok);return ok;
  }
  function candidatosEdicao(w){
   const out=new Set(),arr=Array.from(w),n=arr.length;
   const add=s=>{if(s&&s!==w)out.add(s)};
   for(let i=0;i+1<n;i++)if(arr[i]===arr[i+1])add(w.slice(0,i)+w.slice(i+1));
   for(let i=0;i<n;i++){const alts=mapa.get(arr[i]);if(alts)for(const a of alts)add(w.slice(0,i)+a+w.slice(i+1))}
   for(let i=0;i+1<n;i++)if(arr[i]!==arr[i+1])add(w.slice(0,i)+arr[i+1]+arr[i]+w.slice(i+2));
   for(let i=0;i<n;i++)add(w.slice(0,i)+w.slice(i+1));
   if(n<=20){
    const alfa=[...new Set([...tryAlphabet.map(c=>c.toLowerCase()),...letras])];
    for(let i=0;i<=n;i++)for(const c of alfa){if(i>0&&i<n&&c===arr[i-1])continue;add(w.slice(0,i)+c+w.slice(i))}
   }
   return out;
  }
  function pontuar(c,w){
   let s=0;if(c.charAt(0)===w.charAt(0))s+=4;
   let same=0;const n=Math.min(c.length,w.length);for(let i=0;i<n;i++)if(c.charCodeAt(i)===w.charCodeAt(i))same++;
   s+=n?same/n:0;
   if(c.charAt(0)===c.charAt(0).toLowerCase())s+=1;return s;
  }
  const cacheSug=new Map();
  function sugerir(palavra){
   const w=normalizar(palavra);if(cacheSug.has(w))return cacheSug.get(w);
   if(verificar(w)){cacheSug.set(w,[]);return[]}
   const achados=[],vistos=new Set();
   const testar=c=>{if(!c)return;if(vistos.has(c))return;if(c!==w&&verificar(c)){vistos.add(c);achados.push(c)}};
   const lw=w.toLowerCase();
   // 1º) vogal acentuada ou cedilha: tenta cada acento simples (voce→você, acao→ação).
   // Roda antes das edições cegas para que a correção de acento vença sugestões distantes.
   {
    const acentos={a:'áàâã',e:'éê',i:'í',o:'óôõ',u:'ú',c:'ç'};
    for(let i=0;i<w.length&&achados.length<4;i++){
     const baixo=w[i].toLowerCase();const alts=acentos[baixo];if(!alts)continue;
     for(const a of alts){const cand=w.slice(0,i)+(w[i]===baixo?a:a.toUpperCase())+w.slice(i+1);if(verificar(cand)){testar(cand);if(achados.length>=3)break}}
    }
    // terminações nasais e -ção/-ções: "acao"→"ação", "nao"→"não", "estacoes"→"estações".
    const fixos=[];
    if(/ao$/i.test(w)&&!/ão$/i.test(w))fixos.push(w.slice(0,-2)+'ão');
    fixos.push(w.replace(/cao$/i,m=>m[0]==='c'?'ção':'ção'),w.replace(/coes$/i,'ções'),w.replace(/cao(?=[^a-z]|$)/i,'ção'));
    for(const c of fixos){if(c&&c!==w&&verificar(c))testar(c)}
    // se já há candidato acentuado curto, ainda deixa as edições abaixo completarem até 6
   }
   // Trocas de uma edição: cada caractere ausente pode ser dobrado (ss/cc/rr) ou receber a forma simples.
   // Ex.: "estassão" → "estas"+"são" → "estação". Não depende só de encontrar uma raiz inteira.
   const dobrar=[];for(let i=0;i+1<w.length;i++)if(lw[i]===lw[i+1])dobrar.push(i);
   for(const i of dobrar){
    const semUma=w.slice(0,i)+w.slice(i+1);testar(semUma);
    if(i>0){const troca=w.slice(0,i-1)+w[i+1]+w[i+1]+w.slice(i+2);testar(troca)}
   }
   if(rep.length){
    for(const [from,to] of rep){
     const fl=from.toLowerCase(),tl=to.toLowerCase();
     if(!fl||fl.length>2)continue;
     // só trocas que reduzem a palavra ou eliminam letra dobrada (ex.: "ss"→"s", "-"→"")
     if(!(tl.length<fl.length||/^(ss|rr|cc|nn|mm|ll)$/.test(fl)))continue;
     let idx=lw.indexOf(fl);
     while(idx>=0&&achados.length<6){
      const c=w.slice(0,idx)+tl+w.slice(idx+fl.length);testar(/^\p{Lu}/u.test(w)?c.charAt(0).toUpperCase()+c.slice(1):c);idx=lw.indexOf(fl,idx+1);
      if(fl.length>2)break;
     }
     if(achados.length>=6)break;
    }
   }
   if(achados.length<6){
    const cands=[...candidatosEdicao(w)];
    cands.sort((a,b)=>pontuar(b,w)-pontuar(a,w));
    for(const c of cands){testar(c);if(achados.length>=6)break}
    // segunda passada: se a palavra veio com inicial maiúscula, tenta minúscula e capitaliza
    if(achados.length<6&&/^\p{Lu}/u.test(w)){
     const lower=[...candidatosEdicao(w.charAt(0).toLowerCase()+w.slice(1))];
     lower.sort((a,b)=>pontuar(b,w)-pontuar(a,w));
     for(const c of lower){testar(c);if(achados.length>=6)break}
    }
   }
   const vistosBaixo=new Set(),limpos=[];
   for(const s of achados){const k=s.toLocaleLowerCase('pt-BR');if(vistosBaixo.has(k))continue;vistosBaixo.add(k);limpos.push(s)}
   const sa=limpos.slice(0,6);cacheSug.set(w,sa);return sa;
  }
  return {verificar,sugerir,verificarRaiz:w=>raizes.has(normalizar(w))};
 }
 function decodificarBase64(b64){
  const bin=atob(b64);const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return bytes;
 }
 async function carregarDeGzip(b64){
  const bytes=decodificarBase64(b64);
  if(typeof DecompressionStream!=='function')throw Error('Compactação indisponível neste navegador');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const texto=await new Response(stream).text();
  const marca='\n###DIC###\n',i=texto.indexOf(marca);
  if(i<0)throw Error('Dicionário corrompido');
  return criarMotor(texto.slice(0,i),texto.slice(i+marca.length));
 }
 return {criarMotor,carregarDeGzip,normalizar,base64Embarcado:()=>ORTO_DIC_B64};
})();
