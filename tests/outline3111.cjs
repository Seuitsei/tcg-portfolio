const assert=require('node:assert/strict');
const fs=require('node:fs');
const {StabilityGate}=require('../v3/scanner/vision.js');
const src=fs.readFileSync(require.resolve('../v3/scanner/worker.js'),'utf8');
let offset=0,visible=true,sharpness=200,glare=0,brightness=100;
const V={
 StabilityGate,dispose(){},warp(){return {}},
 detect(){
  return visible?{fraction:.35,points:[[20,10],[80,10],[80,90],[20,90]].map(([x,y])=>({x:x+offset,y}))}:null;
 },
 quality(){return {sharpness,glare,brightness,sample:[82,151,35]}}
};
const track=Function('V','engine',src.slice(src.indexOf('const outlineGate='),src.indexOf('self.onmessage=event=>'))+';return trackOutline')(V,{matFromImageData:()=>({cols:100,rows:100})});
let now=100,epoch=1;
function sample(bounds=[0,0,1,1]){return track({now:now+=130,epoch,bounds})}
function settle(){
 assert(!sample().ready);
 for(let i=0;i<7;i++)sample();
 assert(sample().ready);
}
settle();
offset=9;settle();
assert(!sample([.1,0,.8,1]).ready);
offset=0;settle();
visible=false;assert(!sample().points);visible=true;settle();
glare=.18;assert(!sample().ready);glare=0;settle();
sharpness=30;assert(!sample().ready);sharpness=200;settle();
brightness=25;assert(!sample().ready);brightness=110;settle();
epoch++;settle();now+=500;settle();
console.log('Outline stability, motion, crop, absence, exposure, focus and session resets OK');
