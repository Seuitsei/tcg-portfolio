const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../v3/scanner/worker.js'),'utf8');
const run=Function('V','ScannerPrintDetail','printReference','checkAnalysis','lang',src.slice(src.indexOf('async function comparePrints('),src.indexOf('function editionPreview('))+';return {comparePrints,upsideDown}');
const V=require('../v3/scanner/vision.js');
const refs=['A','B','C','D'].map(id=>({id,v:new Int8Array(216),image:'https://assets.tcgdex.net/fr/test/'+id}));
const pick=()=>refs.map(({id})=>({id,inliers:25}));
async function test(){
 const {comparePrints,upsideDown}=run(V,{choose:(q,a,b)=>a===q?0:b===q?1:-1},async c=>c.id,()=>{},'fr');
 for(const n of [2,3,4]){
  const list=pick().slice(0,n);
  assert(await comparePrints({data:list[n-1].id},list,refs[0],refs.slice(1,n)));
  assert.equal(list[0].id,refs[n-1].id);
 }
 const uncertain=pick();
 assert.equal(await comparePrints({data:'?'},uncertain,refs[0],refs.slice(1)),false);
 uncertain[2].unverified=true;
 assert.equal(await comparePrints({data:'B'},uncertain,refs[0],refs.slice(1)),false);
 assert.equal(uncertain[0].id,'A');
 const cycle=run(V,{choose:(_,a,b)=>a==='A'&&b==='C'?1:0},async c=>c.id,()=>{},'fr');
 assert.equal(await cycle.comparePrints({},pick(),refs[0],refs.slice(1,3)),false);
 const corners=[{x:1,y:1},{x:0,y:1},{x:0,y:0},{x:1,y:0}];
 assert(upsideDown({corners,inliers:16}));
 assert(!upsideDown({corners,inliers:4}));
 assert(!upsideDown({corners:corners.slice(2).concat(corners.slice(0,2)),inliers:16}));
}
test().then(()=>console.log('Edition ranking OK')).catch(e=>{console.error(e);process.exitCode=1});
