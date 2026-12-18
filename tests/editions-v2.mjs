import {matchingEditions} from '../scanner/compare.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import V from '../scanner/vision.js';
const source=readFileSync(new URL('../scanner/worker.js',import.meta.url),'utf8');
const reprint=Function('V','CHECK_REPRINTS','JAPANESE_TEST','lang',source.slice(source.indexOf('function possibleReprint'),source.indexOf('function publicEntry'))+';return possibleReprint');
const first={name:'A',localId:'004',total:102,v:new Int8Array(216)};
const close={...first,localId:'5',v:new Int8Array(216).fill(3)};
const far={...close,v:new Int8Array(216).fill(25)};
assert(reprint(V,true)(first,close));
assert(!reprint(V,false,true,'fr')(first,close));
assert(reprint(V,false,true,'ja')(first,close));
assert(!reprint(V,true)(first,far));
assert(reprint(V,true)(first,{...far,localId:'4'}));
assert(!reprint(V,true)(first,{...close,name:'B'}));
const strong={inliers:60,coverage:.6,ratio:.9,distance:.05,evidence:45};
assert.equal(V.decision([strong],true),'candidates');
const cards=[first,close,{localId:'4',total:120},{printedNumber:'TG03/TG30'},{localId:'4',setId:'cel25cc',total:25}];
for(const [query,hits] of [['004 / 102',[0]],['4',[0,2,4]],['5',[1]],['tg3/tg30',[3]],['4/25',[]],['',[]],['4/',[]],['4/102/3',[]]]){
 assert.deepEqual(matchingEditions(cards,query),hits);
}
