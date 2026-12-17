// Run with node tests/auto-v2.cjs. Camera and recognition replies are synthetic.
const vm=require('node:vm'),assert=require('node:assert/strict');
const code=require('node:fs').readFileSync(require.resolve('../scanner/v2.js'),'utf8').replace(/^import .*/,'');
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
 $('#auto').onclick();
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
async function ready(){
 const f=fixture();
 for(let i=0;i<3;i++)await f.frame();
 assert.equal(f.calls.length,1);
 return f;
}
(async()=>{
 for(const id of ['A','B']){
  const f=await ready();
  for(let n=1;n<=3;n++){
   await f.answer('A');assert.equal(f.count(),n);await f.frame();
  }
  assert.deepEqual(f.calls.map(x=>x.manual),[false,false,false,true]);
  assert(f.calls.every(x=>x.independent));
  await f.answer(id);
  assert.equal(f.$('#title').textContent,id==='A'?'Correspondance forte':'À confirmer');
  f.$('#again').onclick();
  for(let i=0;i<5;i++)await f.frame();
  assert.equal(f.calls.length,4);
 }
 for(const changed of [[170],[100,'glare'],[100,'soft'],[100,'dark'],[100,'ok',false]]){
  const f=await ready();await f.frame(...changed);
  assert.equal(f.cancellations.length,1);
  assert.equal(f.$('#auto')['aria-pressed'],'true');
  await f.answer('A');
  assert.equal(f.count(),0);
 }
 for(const [id,extra] of [['B',{}],['A',{kind:'candidates'}],['A',{referenceFailures:['offline']}],['A',{candidates:[{id:'A',unverified:true}]}]]){
  const f=await ready();await f.answer('A');await f.frame();await f.answer(id,extra);
  assert.equal(f.count(),0);
 }
 for(const stop of ['#auto','#stop','#lang']){
  const f=await ready();
  if(stop==='#lang')f.$(stop).onchange();else f.$(stop).onclick();
  await f.answer('A');assert.equal(f.count(),0);assert.equal(f.$('#auto')['aria-pressed'],'false');
 }
 const moving=await ready();
 await moving.frame(170);await moving.frame(170);await moving.frame(170);
 assert.equal(moving.calls.length,2);
 await moving.answer('A');assert.equal(moving.count(),0);
 await moving.answer('B');assert.equal(moving.count(),1);
 assert.equal(moving.workers.length,1);
 const ambiguous=await ready();
 const multiple={kind:'candidates',candidates:[{id:'A'},{id:'B'}]};
 await ambiguous.answer('A',multiple);
 for(let i=0;i<3;i++)await ambiguous.frame();
 await ambiguous.answer('A',multiple);
 assert.equal(ambiguous.$('#auto')['aria-pressed'],'false');
 assert.match(ambiguous.$('#status').textContent,/comparer/);
 assert.equal(ambiguous.calls.length,2);
 const f=await ready();
 f.$('#snap').onclick();await tick();await f.answer('A');await f.answer('B');
 assert.equal(f.calls[1].manual,true);
 assert.equal(f.workers.length,1);
 assert.equal(f.cancellations.length,1);
 assert.equal(f.workers[0].stopped,undefined);
 assert.equal(f.$('#title').textContent,'Correspondance forte');
 console.log('Auto V2 OK');
})().catch(err=>{console.error(err);process.exitCode=1});
