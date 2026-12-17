const V=require('../scanner/vision.js'),assert=require('node:assert/strict');
let seed=119;
function vector(){
 return Int8Array.from({length:216},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>26)-32});
}
function baseline(queries,entries,limit){
 return entries.map((entry,index)=>({index,distance:Math.min(...queries.map(q=>V.vectorDistance(q,entry.v)))})).sort((a,b)=>a.distance-b.distance).slice(0,limit);
}
const entries=Array.from({length:20100},()=>({v:vector()}));
for(let i=4;i<90;i++)entries[i].v=entries[1].v;
const queries=[entries[1].v,vector()];
for(const size of [0,1,80,500,20100]){
 const sample=entries.slice(0,size);
 for(const q of [[],[queries[0]],queries])for(const limit of [0,1,4,16,40])
  assert.deepEqual(V.rankVectors(q,sample,limit),baseline(q,sample,limit));
}
function median(fn){
 const samples=[];
 for(let i=0;i<11;i++){
  const t=performance.now();fn(queries,entries,16);samples.push(performance.now()-t);
 }
 return samples.sort((a,b)=>a-b)[5].toFixed(2);
}
console.log('75 comparisons OK. Median ms for 20100 synthetic vectors:',{baseline:median(baseline),current:median(V.rankVectors)});
