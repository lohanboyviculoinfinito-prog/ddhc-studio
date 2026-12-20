// Análise textual local (contagem, repetições, ortografia) usada pelo modo de escrita.
// Mesmas regras de tokenização de apoio/analise-ptbr.mjs, ampliadas com:
// - pares e grupos imediatos, expressões recorrentes e inícios de frase repetidos;
// - comparação da densidade local com o restante do texto quando há amostra;
// - ortografia via Ortografia (Hunspell pt-BR) com dicionário do projeto.
const Analise=(()=>{
 const palavra=/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[-‐‑'’][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu;
 const separar=/[.!?…\r\n]/u;
 const chave=s=>String(s||'').normalize('NFC').toLocaleLowerCase('pt-BR').replaceAll('’',"'").replace(/[‐‑]/gu,'-');
 const ligacoes=new Set('com de para em sem por mas porém então e ou pois porque quando enquanto que como assim logo contudo entretanto ao até entre sobre depois antes ainda já só também muito mais menos nem se não'.split(' '));
 const expressoes=['de repente','foi quando','só que','ao mesmo tempo','de novo','na verdade','por isso','mesmo assim','com certeza','de alguma forma','em seguida','por causa de','a fim de','era uma vez','de qualquer maneira','por enquanto','de vez em quando','apesar de'].map(e=>e.split(' '));
 function tokenizar(texto){
  const out=[];
  for(const m of texto.matchAll(palavra)){
   const literal=m[0];out.push({literal,normal:literal.normalize('NFC'),chave:chave(literal),inicio:m.index,fim:m.index+literal.length});
  }
  return out;
 }
 const palavras=texto=>tokenizar(texto).length;
 function analisarRepeticoes(texto,{janela=80,minimo=3,ignorar=[],silenciarExpressoes=[]}={}){
  if(!Number.isInteger(janela)||janela<2||!Number.isInteger(minimo)||minimo<2)throw RangeError('Janela e mínimo precisam ser inteiros maiores que um.');
  const ignorados=new Set(ignorar.map(chave));
  const tokens=tokenizar(texto),n=tokens.length;
  const silenciadas=new Set(silenciarExpressoes.map(e=>chave(e).replace(/\s+/g,' ')));
  // Termos silenciados com mais de uma palavra também viram sequência ignorada.
  for(const fraseSilenciada of silenciadas){if(fraseSilenciada.includes(' ')){const seq=fraseSilenciada.split(' ');for(let i=0;i+seq.length<=n;i++){let ok=true;for(let k=0;k<seq.length;k++)if(tokens[i+k].chave!==seq[k]){ok=false;break}if(ok)for(let k=0;k<seq.length;k++)ignorados.add(tokens[i+k].chave)}}}
  // Frases: cada separador encerra uma frase (o separador fica fora dos tokens).
  const frases=[];let ini=0;
  for(let i=0;i<n;i++){
   if(i===n-1){frases.push([ini,i]);break}
   if(separar.test(texto.slice(tokens[i].fim,tokens[i+1].inicio))){frases.push([ini,i]);ini=i+1}
  }
  // 1. Pares e grupos imediatos (mesma chave, sem separador de frase entre eles).
  const repeticoes=[];
  for(let i=0;i<n-1;i++){
   const a=tokens[i],b=tokens[i+1];
   if(a.chave!==b.chave||ignorados.has(a.chave))continue;
   if(separar.test(texto.slice(a.fim,b.inicio)))continue;
   const last=repeticoes.at(-1);
   if(last&&last.chave===a.chave&&last.tokenIdx===i){last.fim=b.fim;last.quantidade++;last.fins.push(b.fim);last.posicoes.push({inicio:b.inicio,fim:b.fim});last.tokenIdx=i+1}
   else repeticoes.push({chave:a.chave,literal:a.literal,inicio:a.inicio,fim:b.fim,quantidade:2,fins:[a.fim,b.fim],posicoes:[{inicio:a.inicio,fim:a.fim},{inicio:b.inicio,fim:b.fim}],tokenIdx:i+1});
  }
  // 2. Ocorrências por chave.
  const indice=new Map();
  for(let i=0;i<n;i++){const t=tokens[i];if(!indice.has(t.chave))indice.set(t.chave,[]);indice.get(t.chave).push({inicio:t.inicio,fim:t.fim,ordem:i,literal:t.literal})}
  // 3. Concentração local: mínimo de usos dentro de uma janela de `janela` palavras.
  const concentracoes=[];
  for(const [termo,pos] of indice){
   if(ignorados.has(termo))continue;
   const total=pos.length;if(total<minimo)continue;
   let esquerda=0,maximo=0,primeiro=0,ultimo=0;
   for(let direita=0;direita<total;direita++){
    while(pos[direita].ordem-pos[esquerda].ordem>=janela)esquerda++;
    const qtd=direita-esquerda+1;
    if(qtd>maximo){maximo=qtd;primeiro=esquerda;ultimo=direita}
   }
   if(maximo<minimo)continue;
   const posicoes=pos.slice(primeiro,ultimo+1);
   const spanIni=posicoes[0].ordem,spanFim=posicoes.at(-1).ordem,span=spanFim-spanIni+1;
   const maiusculas=pos.filter(p=>/^\p{Lu}/u.test(p.literal)).length;
   const tipo=ligacoes.has(termo)?'ligação':maiusculas===total&&!/^\p{Ll}/u.test(pos[0].literal)?'nome':'vocabulário';
   const c={chave:termo,termo,literais:[...new Set(pos.map(p=>p.literal))],tipo,total,quantidade:maximo,janela:Math.min(janela,n),inicio:posicoes[0].inicio,fim:posicoes.at(-1).fim,posicoes,span,spanIni,spanFim};
   if(n>=300&&total>=5){
    const local=+(maximo/span*1000).toFixed(2);
    const rest=total-maximo,restN=n-span;
    const restante=restN>0?+(rest/restN*1000).toFixed(2):0;
    c.densidade={local,restante,razao:restante>0?+(local/restante).toFixed(2):null};
   }
   concentracoes.push(c);
  }
  // 4. Expressões recorrentes (sequências de 2+ palavras).
  const expressoesAchadas=[];
  for(const seq of expressoes){
   const alvo=seq.length,keySeq=seq.join(' ');
   if(silenciadas.has(keySeq))continue;
   const achados=[];
   for(let i=0;i+alvo<=n;i++){
    let ok=true;for(let k=0;k<alvo;k++)if(tokens[i+k].chave!==seq[k]){ok=false;break}
    if(ok){achados.push(i);i+=alvo-1}
   }
   if(achados.length>=2){
    const pos=achados.map(i=>({inicio:tokens[i].inicio,fim:tokens[i+alvo-1].fim,ordem:i}));
    expressoesAchadas.push({tipo:'expressão',chave:keySeq,termo:keySeq,literais:[keySeq],total:achados.length,quantidade:achados.length,ocorrencias:pos,posicoes:pos,inicio:pos[0].inicio,fim:pos.at(-1).fim});
   }
  }
  // 5. Inícios de frase repetidos: primeira palavra lexical de cada frase.
  const aberturas=new Map();
  for(const [a] of frases){
   if(a>=n)continue;const t=tokens[a];if(t.chave.length<2)continue;
   if(!aberturas.has(t.chave))aberturas.set(t.chave,[]);
   aberturas.get(t.chave).push({inicio:t.inicio,fim:t.fim,ordem:a,literal:t.literal});
  }
  const inicios=[];
  for(const [k,pos] of aberturas){
   if(ignorados.has(k)||pos.length<2)continue;
   inicios.push({tipo:'início',chave:k,termo:pos[0].literal,literais:[...new Set(pos.map(p=>p.literal))],total:pos.length,quantidade:pos.length,posicoes:pos,inicio:pos[0].inicio,fim:pos.at(-1).fim});
  }
  // 6. Frequências gerais.
  const frequencias=[];
  for(const [termo,pos] of indice){
   if(ignorados.has(termo)||pos.length<2)continue;
   const tipo=ligacoes.has(termo)?'ligação':pos.every(p=>/^\p{Lu}/u.test(p.literal))?'nome':'vocabulário';
   frequencias.push({chave:termo,termo,literais:[...new Set(pos.map(p=>p.literal))],tipo,total:pos.length,posicoes:pos});
  }
  frequencias.sort((a,b)=>b.total-a.total||a.termo.localeCompare(b.termo,'pt-BR'));
  concentracoes.sort((a,b)=>b.quantidade-a.quantidade||a.span-b.span||b.total-a.total);
  expressoesAchadas.sort((a,b)=>b.total-a.total);
  inicios.sort((a,b)=>b.total-a.total);
  return {palavras:n,tokens,frases,repeticoes,frequencias,concentracoes,expressoes:expressoesAchadas,inicios,janela,minimo,textoCurto:n<80};
 }
 // Ortografia. Aceitações por projeto: projeto.aceitos (minúsculas), projeto.ignorados,
 // ignorarUmaVez = ['inicio:fim'].
 function revisar(texto,{motor,projeto={},ignorarUmaVez=[]}={}){
  if(!motor||typeof motor.verificar!=='function')return {estado:'indisponível',itens:[]};
  const tokens=tokenizar(texto);
  const once=new Set(ignorarUmaVez),aceitosSet=new Set((projeto.aceitos||[]).map(chave)),ignoradosSet=new Set((projeto.ignorados||[]).map(chave));
  const itens=[];let n=0;
  for(const t of tokens){
   if(/\p{N}/u.test(t.literal))continue;
   if(/^\p{Lu}{2,5}$/u.test(t.normal))continue;
   if(aceitosSet.has(t.chave)||ignoradosSet.has(t.chave))continue;
   if(once.has(t.inicio+':'+t.fim))continue;
   if(motor.verificar(t.normal))continue;
   n++;
   itens.push({literal:t.literal,normal:t.normal,inicio:t.inicio,fim:t.fim,chave:t.chave});
   if(n>=500)break;
  }
  return {estado:'verificado',itens};
 }
 // Contexto curto (até ~24 palavras ao redor), com a posição exata da ocorrência.
 function contexto(texto,inicio,fim){
  const antes=texto.slice(0,inicio),depois=texto.slice(fim);
  const pegarA=(texto,pos)=>{const re=/[^\s]+/g;const arr=[...texto.matchAll(re)];const out=[];for(let i=Math.max(0,arr.length-(pos==='fim'?7:7));i<arr.length;i++)out.push(arr[i][0]);return out.join(' ')};
  const pegarD=(texto)=>{const arr=texto.trim().split(/\s+/).filter(Boolean).slice(0,7).join(' ');return arr};
  return {antes:pegarA(antes,'fim'),trecho:texto.slice(inicio,fim),depois:pegarD(depois)};
 }
 return {analisarRepeticoes,revisar,tokenizar,palavras,chave,ligacoes,contexto};
})();
