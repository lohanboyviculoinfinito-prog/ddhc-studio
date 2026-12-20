import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const read=f=>readFileSync(new URL('../src/'+f+'.js',import.meta.url),'utf8');
const e=read('editor'),flow=read('ideia');
const slice=(s,start,end)=>s.slice(s.indexOf(start),end?s.indexOf(end):undefined);
const rules=[slice(e,'function safeDate','function dateBR'),slice(e,'const stopper','function placeCreated'),read('narrativa')].join('\n');
const local=new Function(rules+';return planLocal')();
test('Dois personagens, uma estação, três trechos e vínculos',()=>{
 const p=local('Lohan Arantes voltou à cidade depois de três anos. Nero esperava Lohan na estação. Lohan abraçou Nero.',[]);
 assert.equal(p.cards.length,6);assert.equal(p.relations.length,8);
 assert.deepEqual(p.cards.filter(c=>c.type==='character').map(c=>c.title),['Lohan Arantes','Nero']);
 assert(p.cards.some(c=>c.title==='Estação'&&c.type==='place'))
});
test('Uma ficha desmarcada não cria vínculos, a aprovação reutiliza a pessoa e associa o original',async()=>{
 const code=rules+'\n'+slice(flow,'function graphLayout','function updateMap')+'\n'+slice(flow,'const existingCard=')+'\n'+
 'return async function(){const p=planLocal("Nero chegou na escola em 12/03/2030.",[]);'+
 'p.cards.forEach((c,i)=>{c.key=i;c.on=c.type!=="place"});p.relations.forEach(e=>e.on=true);'+
 'draft={plan:p,project:m,assets:[{type:"image/png",name:"referencia.png",w:10,h:10,blob:new Blob(["xyz"])}],assignment:[0]};await acceptIdea();return m}';
 const rows=[];
 const run=new Function('writeBatch',`let m={nodes:[{id:"original",type:"character",title:"Nero",body:"Texto anterior",x:0,y:0}],edges:[]},draft,switching=false,pendingUploads=0,readOnlySave=false,db=true,saveTimer,dirty=false,selected,selectedEdge;
 const dims=()=>({w:300}),uid=()=>crypto.randomUUID(),dialog={close(){}},visualSpec=()=>({roles:['Retrato']}),localSuggestion=()=>({role:'Retrato'}),syncFirst=()=>{},renderNodes=()=>{},fit=()=>{},toast=()=>{};\n`+code)(async(keys,fn)=>fn(()=>({add:r=>rows.push(r),put:()=>{}})));
 const m=await run();assert.equal(m.nodes.length,2);assert.equal(m.edges.length,1);
 assert.equal(m.nodes[0].body,'Texto anterior');assert.equal(m.nodes[1].date,'2030-03-12');
 assert.equal(rows[0].id,m.nodes[0].mediaItems[0].id);assert.equal(await rows[0].blob.text(),'xyz')
})

