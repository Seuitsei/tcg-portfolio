import assert from 'node:assert/strict';
import {makeDemo} from '../scanner/demo.js';
let now=0,paint,cleared=false,closed=false,stopped=false,offset;
globalThis.setInterval=fn=>(paint=fn,1);
globalThis.clearInterval=()=>cleared=true;
globalThis.performance={now:()=>now};
globalThis.fetch=async()=>({ok:true,blob:async()=>({})});
globalThis.createImageBitmap=async()=>({close(){closed=true}});
globalThis.document={createElement:()=>({
 getContext:()=>({fillRect(){},drawImage(img,x){offset=x}}),
 captureStream:()=>({getTracks:()=>[{stop(){stopped=true}}]})
})};
const ctl=new AbortController();
const box=(width,height)=>({getBoundingClientRect:()=>({width,height})});
const demo=await makeDemo('ja',box(360,640),box(252,352),ctl.signal);
demo.begin();
const initial=offset;
demo.read(1);assert(offset>initial);
now=900;paint();assert.equal(offset,initial);
demo.read(1);demo.read(2);demo.read(3);
assert.match(demo.report(demo.id),/non validé/);
demo.onMotion();assert.match(demo.report(demo.id),/réussi/);
assert.match(demo.report('wrong'),/non validé/);
demo.begin();assert.match(demo.report(demo.id),/non validé/);
ctl.abort();assert(cleared&&closed&&stopped);
console.log('Synthetic stream timing, validation and release OK');
