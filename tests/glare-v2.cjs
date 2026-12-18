const assert=require('node:assert/strict');
const {rank}=require('../scanner/glare.js');
const {choose}=require('../scanner/print-detail.js');
let state=139;
function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state>>>24}
const entries=Array.from({length:300},()=>({v:Int8Array.from({length:216},()=>random()%120-60)}));
const target=entries[73].v;
const shifted=target.map((n,i)=>n+Math.round(45*Math.sin(Math.floor(i/3)%6)));
assert.equal(rank([shifted],entries)[0].index,73);
assert.equal(rank([new Int8Array(216),shifted],entries)[0].index,73);
assert.deepEqual(rank([new Int8Array(216)],entries),[]);
assert.deepEqual(rank([target],entries,0),[]);
assert.deepEqual(rank([target],[entries[73],entries[73]]).map(x=>x.index),[0,1]);
const blank=()=>new Uint8Array(252*352*4).fill(128);
function stamp(image,x,y,w,h,src=null,dx=0,dy=0){
 for(let i=y;i<y+h;i++)for(let j=x;j<x+w;j++){
  const value=src?src[(i*252+j)*4]*.6+10:random();
  const k=((i+dy)*252+j+dx)*4;
  image.fill(value,k,k+3);
 }
}
const a=blank(),b=blank(),both=blank(),right=blank();
for(const frame of [a,b]){
 stamp(frame,14,329,62,11);stamp(frame,194,328,44,12);
}
stamp(both,14,329,62,11,a);
stamp(both,194,328,44,12,b);
stamp(right,194,328,44,12,b,2,-2);
assert.equal(choose(a,a,b),0);
assert.equal(choose(right,a,b),1);
assert.equal(choose(both,a,b),-1);
assert.equal(choose(blank(),a,b),-1);
assert.equal(choose(a,a,a),-1);
assert.equal(choose(null,a,b),-1);
console.log('Alternate retrieval and printed corner checks OK');

// Exercise the actual worker policy without network access.
const worker=require('node:fs').readFileSync(require.resolve('../scanner/worker.js'),'utf8');
const V=require('../scanner/vision.js');
const run=Function('V','ScannerPrintDetail','printReference','checkAnalysis','lang',
 worker.slice(worker.indexOf('async function comparePrints('),worker.indexOf('async function analyse('))+';return comparePrints');
const entry={id:'a',image:'https://assets.tcgdex.net/fr/fixture/a',v:new Int8Array(216)};
const other={...entry,id:'b',image:'https://assets.tcgdex.net/fr/fixture/b'};
const frame={data:b};
async function test(){
 let loads=0;
 const read=async r=>{loads++;return r.id==='a'?a:b};
 const compare=run(V,{choose},read,()=>{},'fr');
 const candidates=[{id:'a',inliers:21},{id:'b',inliers:12}];
 assert.equal(await compare(frame,candidates,entry,[other,entry]),false);
 assert.equal(await compare(frame,candidates,entry,[{...other,image:'https://example.org/ref'}]),false);
 assert.equal(await compare(frame,candidates,entry,[{...other,referenceLang:'en'}]),false);
 assert.equal(await compare(frame,[candidates[0],{id:'b',inliers:7}],entry,[other]),false);
 assert.equal(loads,0);
 const offline=run(V,{choose},async()=>{throw Error('offline')},()=>{},'fr');
 assert.equal(await offline(frame,candidates,entry,[other]),false);
 assert.equal(candidates[0].id,'a');
 const stopped=run(V,{choose},read,()=>{throw Error('cancelled')},'fr');
 await assert.rejects(stopped(frame,candidates,entry,[other]),/cancelled/);
 assert.equal(candidates[0].id,'a');
 assert.equal(await compare(frame,candidates,entry,[other]),true);
 assert.equal(candidates[0].id,'b');
}
test().catch(error=>{console.error(error);process.exitCode=1});
