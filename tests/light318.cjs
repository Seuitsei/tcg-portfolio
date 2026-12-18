const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../v3/scanner/v2.js'),'utf8');
const {alignLight,recoverLight,reduceVeil,preferFrame}=Function(src.slice(src.indexOf('function alignLight'),src.indexOf('function frameQuality'))+';return {alignLight,recoverLight,reduceVeil,preferFrame}')();
function frame(dx=0,dy=0,spot=90,seed=13){
 const width=320,height=448,data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=x-dx,v=y-dy;
  const n=Math.hypot(u-spot,v-180)<29?255:24+Math.abs(((u*seed)^(v*23))%168);
  data.set([n,n,n,255],(y*width+x)*4);
 }
 return {data,width,height};
}
for(const [x,y] of [[0,0],[4,-3],[-5,3],[2,5]]){
 const a=frame(),b=frame(x,y,220);
 if(x||y)assert.equal(recoverLight(frame(),b),false);
 assert(recoverLight(a,alignLight(a,b)));
 assert(a.data[4*(180*320+90)]<200);
}
for(const b of [frame(18,16,215),frame(3,2,220,43),frame()]){
 const a=frame();
 assert.equal(recoverLight(a,alignLight(a,b)),false);
}
const original=frame(),veiled=frame();
for(let i=0;i<veiled.data.length;i++)veiled.data[i]=.45*veiled.data[i]+.55*255;
assert.equal(reduceVeil(original),false);
assert(reduceVeil(veiled));
assert(Math.abs(veiled.data[0]-original.data[0])<24);
for(const value of [0,140,255]){
 const flat=frame();flat.data.fill(value);assert.equal(reduceVeil(flat),false);
}
const shot=(fraction,score)=>({score,spot:{fraction},advice:'ok'});
assert(preferFrame(shot(.04,100),shot(.01,95)));
assert(!preferFrame(shot(.01,95),shot(.04,100)));
assert(!preferFrame(shot(.04,100),shot(.01,30)));
console.log('Light recovery and rejection checks OK');
const worker=require('node:fs').readFileSync(require.resolve('../v3/scanner/worker.js'),'utf8');
const reflected=Function(worker.slice(worker.indexOf('function reflectedImport'),worker.indexOf('async function analyse(data)'))+';return reflectedImport')();
const corners=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
const ref={inliers:34,coverage:.27,referenceCoverage:.31,ratio:.8,corners};
const run=(change={},glare=.12,kind='candidates')=>reflected({kind,quality:{glare},candidates:[{...ref,...change}]});
assert(run());assert(run({corners:corners.slice(2).concat(corners.slice(0,2))}));
for(const change of [{unverified:true},{inliers:16},{coverage:.1},{ratio:.5},{referenceCoverage:.14},{corners:corners.map(p=>({...p,x:p.x+.16}))}])assert(!run(change));
assert(!run({},.32));assert(!run({},0));assert(!run({},.1,'reject'));
