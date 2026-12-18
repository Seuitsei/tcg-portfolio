// Run with node tests/series317.cjs. Camera and recognition replies are synthetic.
const vm=require('node:vm'),assert=require('node:assert/strict');
const code=require('node:fs').readFileSync(require.resolve('../v3/scanner/v2.js'),'utf8').replace(/^import .*/,'');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 const views={},calls=[],replies=[],workers=[],cancellations=[];
 const element=()=>({
  getBoundingClientRect:()=>({left:0,top:0,right:360,bottom:504,width:360,height:504}),
  append(){},replaceChildren(){},setAttribute(k,v){this[k]=v},addEventListener(){},
  showModal(){this.open=true},close(){this.open=false;this.onclose()},
  getContext:()=>({drawImage(){},getImageData(){return {data:new Uint8ClampedArray(128)}}})
 });
 const $=key=>views[key]??=element();
 const video=Object.assign($('video'),{videoWidth:1080,videoHeight:1512,currentTime:0,readyState:4,
  requestVideoFrameCallback(cb){queueMicrotask(cb)}});
 class Worker{
  constructor(){workers.push(this)}
  terminate(){this.stopped=true}
  postMessage(m){
   const send=result=>{if(!this.stopped)this.onmessage?.({data:{id:m.id,type:'result',result}})};
   if(m.type==='init'){queueMicrotask(()=>send({}));return}
   if(m.type==='cancelPreview'){cancellations.push(m.id);return}
   calls.push(m);
   replies.push(send);
  }
 }
 const world={document:{querySelector:$,createElement:element,addEventListener(){}},window:$('window'),
  Worker,HTMLCanvasElement:class{},navigator:{onLine:true},performance,DOMException,setTimeout,clearTimeout,clearInterval};
 vm.runInNewContext(code+'\ntrack={};controls();this.observe=observe;this.count=()=>confirmed;',world);
 $('#series').onclick();
 async function frame(level=100,advice='ok',advance=true){
  if(advance)video.currentTime+=.32;
  world.observe({data:new Uint8Array(128).fill(level)},advice);
  await tick();
 }
 async function answer(id,extra={}){
  assert(replies.length);
  replies.shift()({kind:'strong',candidates:[{id,name:id}],...extra});
  await tick();
 }
 return {$,frame,answer,calls,workers,cancellations,count:world.count};
}
(async()=>{
 const f=fixture();
 const frames=async(level,n)=>{for(let i=0;i<n;i++)await f.frame(level)};
 async function capture(id,level){
  for(let i=0;i<3;i++){await f.answer(id);await f.frame(level)}
  await f.answer(id);
  assert(f.$('#scanResult').open||f.$('dialog').open);
  f.$('#again').onclick();
  assert.equal(f.$('#series')['aria-pressed'],'true');
 }
 await frames(100,3);await capture('A',100);
 await frames(100,8);assert.equal(f.calls.length,4);
 // Moving the same card cannot retrigger capture.
 await frames(170,3);await f.answer('A');
 await frames(170,8);assert.equal(f.calls.length,5);
 await frames(75,3);await capture('B',75);
 assert.equal(f.calls.filter(x=>x.manual).length,2);
 assert.equal(f.workers.length,1);
 f.$('#series').onclick();await frames(120,8);
 assert.equal(f.calls.length,9);
 assert.equal(f.$('#series')['aria-pressed'],'false');
 console.log('Series OK');
})().catch(err=>{console.error(err);process.exitCode=1});
