// Exercise the catalog modal, warm-up lifecycle and index updates without a camera.
const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=file=>fs.readFileSync(require.resolve('../scanner/'+file),'utf8');
const data=JSON.parse(source('coverage.json'));
const views={},instances=[];
const element=()=>({
 style:{},children:[],append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},
 setAttribute(k,v){this[k]=v},addEventListener(){},showModal(){this.open=true},close(){this.open=false;this.onclose()}
});
const $=key=>views[key]??=element();
class Worker{
 constructor(){instances.push(this)}
 terminate(){this.stopped=true}
 postMessage(m){this.sent=m}
 send(m){this.onmessage({data:{id:this.sent.id,...m}})}
}
const world={document:{querySelector:$,createElement:element,addEventListener(){}},window:$('window'),
 Worker,navigator:{onLine:true},performance,DOMException,setTimeout,clearTimeout,clearInterval,
 fetch:async()=>({ok:true,json:async()=>data})};
vm.runInNewContext(source('v2.js').replace(/^import .*/, '')+'\nthis.prepareEngine=prepareEngine;',world);
async function test(){
 for(const key of ['fr','ja','en']){
  $('#lang').value=key;
  await $('#catalog').onclick();
  assert.equal($('#extensions').children.length,data[key].sets.length);
  for(const [mode,count] of [['complete',data[key].full],['partial',data[key].partial],['missing',data[key].empty+data[key].noCards]]){
   $('#availability').value=mode;
   $('#availability').onchange();
   assert.equal($('#extensions').children.length,count);
  }
  $('#filter').value='missing code 123456';
  $('#filter').oninput();assert.equal($('#extensions').children.length,0);
  $('#done').onclick();
 }
 assert.equal(instances.length,0);
 $('#lang').value='fr';await $('#catalog').onclick();
 $('#filter').value='mega-ascension';$('#filter').oninput();
 assert($('#extensions').children.length>0);
 let start=$('#prepare').onclick();
 instances[0].send({type:'progress',text:'loading'});assert.equal($('#preparation').textContent,'loading');
 $('#prepare').onclick();await start;assert(instances[0].stopped);
 start=$('#prepare').onclick();$('#done').onclick();await start;assert(instances[1].stopped);
 await $('#catalog').onclick();
 start=$('#prepare').onclick();instances[2].send({type:'error',error:'offline'});await start;
 assert.equal($('#prepare').disabled,false);
 start=$('#prepare').onclick();instances[3].send({type:'result',result:{}});await start;
 assert.equal($('#prepare').disabled,true);
 $('#done').onclick();await world.prepareEngine();assert.equal(instances.length,4);
 $('#lang').value='ja';await $('#catalog').onclick();assert.equal($('#prepare').disabled,false);
 start=$('#prepare').onclick();assert(instances[3].stopped);assert.equal(instances[4].sent.lang,'ja');
 instances[4].send({type:'result',result:{}});await start;
}
function indexTest(){
 const env={importScripts(){},ScannerVision:require('../scanner/vision.js'),self:{cv:{Mat:true}}};
 vm.runInNewContext(source('worker.js')+`
 sets=[{id:'one'},{id:'two'}];
 allCards=[{id:'a',name:'A'},{id:'b',name:'A'},{id:'c',name:'B'}];
 addEntries([{id:'a',name:'A',setId:'one',v:[1]}]);
 const first=catalogLookups();
 addEntries([{id:'b',name:'A',setId:'two',v:[2],referencePack:'test'}]);
 preparedRecovered.add('test');
 const next=catalogLookups();
 this.stats=[first.unindexed.get('A').length,next.unindexed.has('A'),next.byName.get('A').length,
  next.positions.get('b'),next.legacy.length,summary().sets[1].prepared,summary().sets[0].indexed];
 `,env);
 assert.deepEqual([...env.stats],[1,false,2,1,1,1,1]);
}
test().then(()=>{indexTest();console.log('Catalog, warm-up, cache invalidation OK')}).catch(e=>{console.error(e);process.exitCode=1});
