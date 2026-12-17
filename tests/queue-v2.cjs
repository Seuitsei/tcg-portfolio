// Verify serial worker cleanup when a manual request interrupts a preview.
const assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../scanner/worker.js'),'utf8');
const steps=[],sent=[];
let proceed;
const blocked=new Promise(resolve=>proceed=resolve);
const ctx={AbortController,performance,self:{},postMessage:m=>sent.push(m)};
ctx.handleMessage=async event=>{
 const {id}=event.data;
 steps.push('start '+id);
 if(id===1){
  const signal=vm.runInContext('activeAnalysis.controller.signal',ctx);
  await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
  steps.push('aborted');
  await blocked;
 }
 steps.push('released '+id);
};
vm.createContext(ctx);
vm.runInContext('let activeAnalysis=null;'+source.slice(source.indexOf('const workQueue=[]')),ctx);
const request=(id,type,manual=false)=>ctx.self.onmessage({data:{id,type,manual}});
(async()=>{
 const first=request(1,'analyse');
 const queued=request(2,'analyse');
 request(3,'cancelPreview');
 const manual=request(4,'analyse',true);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(steps,['start 1','aborted']);
 assert(sent.some(m=>m.id===2&&m.type==='error'));
 assert(sent.some(m=>m.id===3&&m.type==='result'));
 proceed();
 await Promise.all([first,queued,manual]);
 assert.deepEqual(steps,['start 1','aborted','released 1','start 4','released 4']);
 console.log('Interruption, queued cancellation and manual priority OK');
})().catch(error=>{console.error(error);process.exitCode=1});
