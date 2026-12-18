const assert=require('node:assert/strict');
const {vectorDistance,rankVectors}=require('../v3/scanner/vision.js');
let state=316;
const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)>>>24)%63-31;
const vector=()=>Int8Array.from({length:216},random);
for(let round=0;round<12;round++){
 const entries=Array.from({length:500},()=>({v:vector()}));
 const queries=Array.from({length:1+round%5},vector);
 entries[103].v=entries[3].v=queries[0];
 entries[26].v=entries[42].v;
 const ordered=entries.map(({v},index)=>({index,distance:Math.min(...queries.map(q=>vectorDistance(q,v)))})).sort((a,b)=>a.distance-b.distance);
 for(const limit of [0,1,4,16,40,501])
  assert.deepEqual(rankVectors(queries,entries,limit),ordered.slice(0,limit));
}
console.log('Exact distances and stable ties OK');
