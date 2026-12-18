const assert=require('node:assert/strict');
const s=require('node:fs').readFileSync(require.resolve('../v3/scanner/worker.js'),'utf8');
const calls=[];
let proposal;
const analyse=Function('analyseView','checkAnalysis',s.slice(s.indexOf('async function analyse(data)'),s.indexOf('async function analyseView(data)'))+';return analyse')(async d=>{
 calls.push(d.alreadyCropped);
 return d.alreadyCropped?proposal:{kind:'reject'};
},()=>{});
(async()=>{
 const data={image:{width:252,height:352},imported:true,manual:true,alreadyCropped:false};
 const valid={inliers:43,ratio:.76,coverage:.4,distance:.12};
 proposal={kind:'candidates',reason:'Doute',candidates:[valid]};
 assert.equal((await analyse(data)).kind,'candidates');
 assert.deepEqual(calls.splice(0),[true]);
 for(const alt of [{manual:false},{camera:true},{imported:false},{image:{width:500,height:500}}]){
  await analyse({...data,...alt});assert.deepEqual(calls.splice(0),[false]);
 }
 for(const change of [{ratio:.4},{coverage:.03},{distance:.55},{inliers:5}]){
  proposal={kind:'strong',candidates:[{...valid,...change}]};
  assert.equal((await analyse(data)).kind,'reject');
  assert.deepEqual(calls.splice(0),[true,false]);
 }
 console.log('Import and fallback checks OK');
})().catch(err=>{console.error(err);process.exitCode=1});
