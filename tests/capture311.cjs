const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.argv[2]||require.resolve('../v3/scanner/v2.js'),'utf8').replace(/^import .*/,'');
let current,input,drawn,now=10000,preview;
const elt=()=>({getBoundingClientRect:()=>({top:0,left:0,width:360,height:504,right:360,bottom:504}),
 getContext:()=>({drawImage(...args){if(args[7]===360)drawn=current},getImageData(){return current=input.shift()}}),
 setAttribute(){},addEventListener(){},replaceChildren(){}});
const elements={},$=id=>elements[id]??=elt();
Object.assign($('video'),{videoWidth:360,videoHeight:504,readyState:4,requestVideoFrameCallback(cb){queueMicrotask(cb)}});
const world={window:elt(),document:{querySelector:$,createElement:elt,addEventListener(){}},performance:{now:()=>now},setTimeout,clearTimeout,clearInterval,setInterval(cb){preview=cb}};
vm.runInNewContext(source+'\nObject.assign(this,{captureCard,changed,frameQuality,startPreview,setup(t,id){track=t;checkId=id;},closeCamera});',world);
function scene(mode){
 const width=120,height=168,data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let v=(Math.floor(x/10)+Math.floor(y/10))%2?170:85;
  if(mode==='dark')v=(x+y)%2?65:5;
  if(mode==='glare')v=x<28?255:(x+y)%2?210:80;
  if(mode==='soft')v=115;
  data.set([v,v,v,255],(y*width+x)*4);
 }
 return {data,width,height,mode};
}
(async()=>{
 const ok=scene('ok'),dark=scene('dark'),glare=scene('glare'),soft=scene('soft');
 for(const a of [ok,dark,glare,soft])assert.equal(world.frameQuality(a).advice,a.mode);
 const results=[];
 for(const a of [[dark,glare,ok],[ok,dark,glare],[glare,ok,dark],[soft,ok,glare]]){
  input=a.slice();await world.captureCard();results.push(drawn.mode);
 }
 const covered=scene('ok');
 for(let y=0;y<42;y++)covered.data.fill(255,y*480,y*480+160);
 console.log('Selected',results,'Corner change',world.changed(ok.data,covered.data));
 if(process.argv[2])return;
 assert.deepEqual(results,Array(4).fill('ok'));
 assert(world.changed(ok.data,covered.data));assert(!world.changed(ok.data,ok.data));
 world.setup({},'A');input=[dark,soft,glare];await assert.rejects(world.captureCard(),/relance Auto/);
 world.setup({},'');input=[dark,soft,glare];await world.captureCard();
 for(const [key,frame] of [['focusMode',soft],['exposureMode',dark]]){
  const calls=[];
  const track={getCapabilities:()=>({[key]:['single-shot'],zoom:{},torch:true}),getSettings:()=>({zoom:2,torch:true}),applyConstraints:async c=>calls.push(c)};
  world.setup(track,'');world.startPreview();input=Array(20).fill(frame);
  for(let i=0;i<10;i++){now+=320;preview();await new Promise(resolve=>setImmediate(resolve))}
  assert.equal(calls.length,1);const applied=Object.assign({},...calls[0].advanced);
  assert.equal(applied[key],'single-shot');assert.equal(applied.zoom,2);assert.equal(applied.torch,true);
  world.closeCamera();
 }
 console.log('Capture 3.1.1 OK')
})().catch(err=>{console.error(err);process.exitCode=1});
