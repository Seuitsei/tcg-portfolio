const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../scanner/v2.js'),'utf8');
const quality=Function(source.slice(source.indexOf('function frameQuality'),source.indexOf('const guidance'))+';return frameQuality')();
function scene(mode,width,height){
 const data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let level=(Math.floor(x/9)+Math.floor(y/7))%2?175:69;
  if(mode==='soft')level=100+Math.round(30*Math.sin(x/12));
  if(mode==='dark')level*=.19;
  if(mode==='glare'&&Math.hypot(x-width/2,y-height/2)<width*.2)level=255;
  if(mode==='blank')level=255;
  data.set([level,level,level,255],(y*width+x)*4);
 }
 return quality({data,width,height});
}
for(const [w,h] of [[120,168],[180,252]]){
 const check=m=>scene(m,w,h);
 for(const m of ['ok','soft','dark','glare'])assert.equal(check(m).advice,m);
 assert.equal(check('blank').score,0);
 for(const m of ['soft','dark','glare'])assert(check('ok').score>check(m).score*1.05);
}
