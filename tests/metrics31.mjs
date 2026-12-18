import {summarize,compare} from '../v3/scanner/metrics.js';
import assert from 'node:assert/strict';
const r={language:'fr',series:'quick',catalog:99,protocol:'v31-7',planned:3,rows:[
 {view:'Sans carte',expected:null,ids:[],kind:'reject',ms:999},
 {view:'Nette',expected:'A',ids:['A'],kind:'strong',ms:20},
 {view:'Reflet',expected:'A',ids:['B','A'],kind:'candidates',ms:40}
]};
const s=summarize(r);
assert.deepEqual([s.first,s.top3,s.strong,s.falseStrong,s.rejected,s.median,s.p95],[1,2,1,0,1,30,40]);
assert.deepEqual(compare(r,{...r,rows:r.rows.slice().reverse()}).changes,[]);
const b=structuredClone(r);
b.rows[1].ids=['B'];b.rows[2].ids=['A'];
assert.equal(compare(r,b).changes.length,2);
assert.equal(summarize(b).falseStrong,1);
for(const diff of [{language:'en'},{catalog:23},{series:'extended'},{rows:r.rows.slice(1)},{rows:r.rows.map(()=>r.rows[0])}]){
 assert.throws(()=>compare(r,{...r,...diff}));
}
console.log('Comparaisons OK');
