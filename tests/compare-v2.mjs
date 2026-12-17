import {compareCards} from '../scanner/compare.js';
import assert from 'node:assert/strict';
const ids={},buttons={};
function el(){
 return {setAttribute(){},style:{setProperty(k,v){this[k]=v}},getContext:()=>({putImageData(){}}),querySelector:k=>ids[k]??=el(),querySelectorAll:k=>buttons[k]??=[el(),el()],append(){},showModal(){this.open=true},close(){this.open=false;this.onclose()},remove(){this.removed=true},replaceChildren(c){this.firstChild=c}};
}
let dialog;
globalThis.document={body:el(),createElement:()=>dialog=el()};
globalThis.ImageData=class{};
globalThis.Image=class{};
compareCards({data:[0,0,0,255],width:1,height:1},[{name:'A',id:'1',image:'demo'},{name:'B',id:'2',unverified:true}]);
const [prev,next]=buttons['.compare-nav button'],[minus,plus]=buttons['.compare-zoom button'];
assert(dialog.open&&prev.disabled&&!next.disabled);
assert.equal(ids.output.textContent,'1×');
for(let i=0;i<5;i++)plus.onclick();
assert(plus.disabled);assert.equal(ids.output.textContent,'4×');
next.onclick();assert(next.disabled);assert.match(ids['.edition'].textContent,/Non vérifiée/);
prev.onclick();assert.equal(ids['.compare-nav span'].textContent,'1 / 2');
assert.equal(buttons['.viewport'][1].firstChild.src,'demo/low.webp');
ids['.exit'].onclick();assert(dialog.removed&&ids.canvas.width===0);
console.log('Comparison, navigation, zoom limits and release OK');
