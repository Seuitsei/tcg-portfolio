'use strict';
importScripts('vision.js?v=3110','reference-packs.js?v=20261217-27','detail-index.js?v=20261009-11');
const JAPANESE_TEST=typeof location!=='undefined'&&new URLSearchParams(location.search).get('jp')==='20261010',JP_ROOT=JAPANESE_TEST?'data/japanese-test/':'data/';
const CHECK_REPRINTS=typeof location!=='undefined'&&new URLSearchParams(location.search).get('editions')==='1';
const CHECK_GLARE=typeof location!=='undefined'&&new URLSearchParams(location.search).get('glare')==='1';
if(CHECK_GLARE)importScripts('glare.js?v=1','print-detail.js?v=319');
const DATA_VERSION=JAPANESE_TEST?'20261010-jp3':'20261009-11',packedReferences=new Map(),packedLoads=new Map(),packedSizes=new Map();let referencePacks=new Map(),packedBytes=0;
let preparedRecovered=new Set();
let detailSpec=null,detailIndex=null,detailLoad=null;
const V=ScannerVision;let engine=null,entries=[],allCards=[],sets=[],lang='fr',gate=new V.StabilityGate(),featuresCache=new Map(),prebuiltPacks=[],located=null,lastLocate=-Infinity;
let engineReady=new Promise((resolve,reject)=>{
 self.Module={onRuntimeInitialized:()=>resolve(),onAbort:()=>reject(Error('Le moteur visuel ne peut pas démarrer.'))};
 try{importScripts('../../scanner/vendor/opencv.js');engine=self.cv;if(engine.Mat)resolve();else engine.onRuntimeInitialized=()=>resolve();}catch(e){reject(e);}
});
const dbPromise=new Promise(resolve=>{
 try{const req=indexedDB.open('tcg-visual-cache-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('packs');req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);req.onblocked=()=>resolve(null);}catch{resolve(null);}
});
async function cacheGet(key){if(JAPANESE_TEST&&lang==='ja')key='japanese-test:'+key;const db=await dbPromise;if(!db)return null;return new Promise(resolve=>{try{const r=db.transaction('packs').objectStore('packs').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null);}catch{resolve(null);}});}
async function cachePut(key,value){if(JAPANESE_TEST&&lang==='ja')key='japanese-test:'+key;const db=await dbPromise;if(!db)return;return new Promise(resolve=>{try{const tx=db.transaction('packs','readwrite');tx.objectStore('packs').put(value,key);tx.oncomplete=tx.onerror=tx.onabort=()=>resolve();}catch{resolve();}});}
async function getJSON(url){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);try{const r=await fetch(catalogURL(url),{signal:controller.signal});if(!r.ok)throw Error('Chargement impossible ('+r.status+').');return await r.json();}finally{clearTimeout(timer);}}
// Keep lookups in the same order as entries so ties and variant checks are unchanged.
let lookups=null;
function catalogLookups(){
 if(lookups)return lookups;
 const positions=new Map(),byName=new Map(),unindexed=new Map(),legacy=[];
 for(let i=0;i<entries.length;i++){
  const e=entries[i];
  positions.set(e.id,i);
  if(!byName.has(e.name))byName.set(e.name,[]);
  byName.get(e.name).push({e,i});
  if(!e.referencePack)legacy.push({index:i,v:e.v});
 }
 for(const c of allCards){
  if(positions.has(c.id))continue;
  if(!unindexed.has(c.name))unindexed.set(c.name,[]);
  unindexed.get(c.name).push(c);
 }
 return lookups={positions,byName,unindexed,legacy};
}
function summary(){
 const counts=new Map(sets.map(s=>[s.id,{indexed:0,prepared:0}]));
 for(const c of entries){
  const n=counts.get(c.setId);
  if(!n)continue;
  n.indexed++;
  if(c.orb||c.referencePack&&preparedRecovered.has(c.referencePack))n.prepared++;
 }
 return {count:entries.length,sets:sets.map(s=>({...s,...counts.get(s.id)})),lang};
}
// Apply pack overrides only to the active entries. Keep the compact
// multilingual source free of ORB data when the language changes.
function addEntries(items,positions=new Map(entries.map((c,i)=>[c.id,i]))){
 lookups=null;
 for(const e of items){
  const pos=positions.get(e.id);
  if(pos!==undefined){
   if(e.orb)entries[pos]={...entries[pos],...e,v:Int8Array.from(e.v)};
  }else{
   positions.set(e.id,entries.length);
   entries.push({...e,v:Int8Array.from(e.v)});
  }
 }
}
function fromBase64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
function toBase64(bytes){let s='';for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return btoa(s);}
async function referenceFeatures(entry,enhance=false){
 if(entry.referencePack){
  const pack=referencePacks.get(entry.referencePack),asset=pack?.[enhance?'foil':'normal'];
  if(!asset)throw Error('Référence préparée indisponible.');
  const key='recovered:'+asset.sha256;
  let rows=packedReferences.get(key);
  if(!rows){
   if(!packedLoads.has(key))packedLoads.set(key,(async()=>{
    let bytes=await cacheGet(key);
    if(!bytes){bytes=await fetchBytes('data/'+asset.file+'?v='+asset.sha256);if(bytes.byteLength!==asset.bytes)throw Error('Pack de références incomplet.');if(asset.file.endsWith('.gz')||asset.file.endsWith('.gz.asset'))bytes=await unpackGzip(bytes);if(bytes.byteLength!==(asset.rawBytes||asset.bytes))throw Error('Pack de références incomplet.');ScannerReferencePacks.decodeReferencePack(bytes);await cachePut(key,bytes);}
    const rows=ScannerReferencePacks.decodeReferencePack(bytes);if(Object.keys(rows).length!==pack.count)throw Error('Pack de références incohérent.');
    // Keep a bounded number of decoded packs; the on-device cache retains downloaded bytes.
    while(packedReferences.size&&(packedReferences.size>=8||packedBytes+bytes.byteLength>16*1024*1024)){const old=packedReferences.keys().next().value;packedBytes-=packedSizes.get(old);packedSizes.delete(old);packedReferences.delete(old);}
    packedReferences.set(key,rows);packedSizes.set(key,bytes.byteLength);packedBytes+=bytes.byteLength;return rows;
   })().finally(()=>packedLoads.delete(key)));
   rows=await packedLoads.get(key);
  }
  const f=rows?.[entry.id];if(!f)throw Error('Référence absente du pack.');return f;
 }
 if(enhance&&entry.foil)return {...entry.foil,bytes:Uint8Array.from(entry.foil.bytes)};
 if(enhance){const key="orb-foil-v1:"+lang+":"+entry.id;if(featuresCache.has(key))return featuresCache.get(key);let f=await cacheGet(key);if(!f){const bytes=await fetchBytes(imageURL(entry)),bitmap=await createImageBitmap(new Blob([bytes]));let mat;try{const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),ctx=canvas.getContext("2d");ctx.drawImage(bitmap,0,0);mat=engine.matFromImageData(ctx.getImageData(0,0,canvas.width,canvas.height));f=V.features(engine,mat,false,true);await cachePut(key,f);}finally{bitmap.close();V.dispose(mat);}}if(featuresCache.size>100)featuresCache.delete(featuresCache.keys().next().value);featuresCache.set(key,f);return f;}
 const normalKey='normal:'+lang+':'+entry.id;
 if(featuresCache.has(normalKey))return featuresCache.get(normalKey);
 if(!entry.orb){
  const key='orb-v1:'+lang+':'+entry.id;let f=await cacheGet(key);
  if(!f){const bytes=await fetchBytes(imageURL(entry));const bitmap=await createImageBitmap(new Blob([bytes]));let mat;try{const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);mat=engine.matFromImageData(ctx.getImageData(0,0,canvas.width,canvas.height));f=V.features(engine,mat);await cachePut(key,f);}finally{bitmap.close();V.dispose(mat);}}
  if(featuresCache.size>100)featuresCache.delete(featuresCache.keys().next().value);featuresCache.set(normalKey,f);return f;
 }
 const raw=fromBase64(entry.points),view=new DataView(raw.buffer),points=[];
 for(let i=0;i<raw.length;i+=4)points.push({x:view.getUint16(i,true)/16,y:view.getUint16(i+2,true)/16});
 const f={bytes:fromBase64(entry.orb),points};if(featuresCache.size>100)featuresCache.delete(featuresCache.keys().next().value);featuresCache.set(normalKey,f);return f;
}
// A close visual descriptor is a reason to compare, never proof of an edition.
function possibleReprint(a,b){
 if(a.name!==b.name)return false;
 if(V.normaliseNumber(a.localId)===V.normaliseNumber(b.localId))return true;
 return (CHECK_REPRINTS||(JAPANESE_TEST&&lang==='ja'))&&V.vectorDistance(a.v,b.v)<.12;
}
function publicEntry(c){return {id:c.id,name:c.name,localId:c.localId,printedNumber:c.printedNumber,referenceLang:c.referenceLang,image:c.image,lang:c.lang||lang,setId:c.setId||c.id.slice(0,c.id.lastIndexOf('-')),setName:c.setName,total:c.total};}
function imageURL(c){return c.image+(/\.(png|jpg|webp)$/.test(c.image)?'':'/low.webp');}
function referenceFailure(entry,enhance,error,phase,blocksStrong){
 if(!activeAnalysis||activeAnalysis.cancelled)return;
 const asset=referencePacks.get(entry.referencePack)?.[enhance?'foil':'normal'];
 const row={id:entry.id,name:entry.name,variant:enhance?'foil':'normal',phase,blocksStrong,
  source:asset?'data/'+asset.file:entry.referencePack?'pack:'+entry.referencePack:imageURL(entry),
  code:error.code||'REFERENCE_ERROR',status:error.status??null,reason:error.message||String(error)};
 const failures=activeAnalysis.referenceFailures||(activeAnalysis.referenceFailures=[]);
 const old=failures.find(f=>f.id===row.id&&f.variant===row.variant&&f.phase===phase&&f.code===row.code);
 if(old)old.attempts++;else failures.push({...row,attempts:1});
}
async function fetchBytes(url,timeout=15000){const ctrl=new AbortController(),parent=activeAnalysis?.controller.signal,abort=()=>ctrl.abort();let expired=false;if(parent?.aborted)abort();else parent?.addEventListener('abort',abort,{once:true});const t=setTimeout(()=>{expired=true;ctrl.abort();},timeout);try{const r=await fetch(catalogURL(url),{signal:ctrl.signal});if(!r.ok)throw Object.assign(Error('Référence indisponible ('+r.status+').'),{code:'HTTP',status:r.status});return await r.arrayBuffer();}catch(error){if(!error.code)error.code=expired?'TIMEOUT':parent?.aborted?'CANCELLED':'FETCH_ERROR';throw error;}finally{clearTimeout(t);parent?.removeEventListener('abort',abort);}}
async function unpackGzip(bytes){if(typeof DecompressionStream==='undefined')throw Error('La décompression des références nécessite un navigateur à jour.');return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();}
async function loadDetailIndex(){
 if(detailIndex)return detailIndex;if(!detailSpec||typeof DecompressionStream==='undefined')return null;
 if(!detailLoad){const spec=detailSpec;detailLoad=(async()=>{const key='detail:'+spec.sha256;let bytes=await cacheGet(key);if(!bytes){const parts=await Promise.all(spec.files.map(async part=>{const bytes=await fetchBytes('data/'+part.file+'?v='+spec.sha256,45000);if(bytes.byteLength!==part.bytes)throw Error('Index de détails incomplet.');return bytes;}));const joined=new Uint8Array(spec.bytes);let offset=0;for(const part of parts){joined.set(new Uint8Array(part),offset);offset+=part.byteLength;}const packed=joined.buffer;if(packed.byteLength!==spec.bytes)throw Error('Index de détails incomplet.');bytes=await unpackGzip(packed);if(bytes.byteLength!==spec.rawBytes)throw Error('Index de détails incomplet.');await cachePut(key,bytes);}const parsed=ScannerDetailIndex.decode(bytes,spec.ids);if(detailSpec===spec)detailIndex=parsed;return parsed;})().finally(()=>detailLoad=null);}
 try{return await detailLoad;}catch{return null;}
}
// The worker owns these fixed manifests for this session only. A failed
// request must remain retryable. Never cache a frame or recognition result.
const manifests=new Map();
async function manifestJSON(url){
 if(!routing)return getJSON(url);
 if(!manifests.has(url))manifests.set(url,getJSON(url).catch(error=>{manifests.delete(url);throw error}));
 return manifests.get(url);
}
let routing=null,loadedCode=null;
const probeCache=new Map();
async function prepareLanguages(){
 importScripts('languages.js?v=315');
 postMessage({type:'progress',text:'Préparation FR, JP et EN…'});
 await engineReady;
 const indexes=await Promise.all(TCGLanguages.codes.map(async code=>{
  const prefix=(code==='ja'?JP_ROOT:'data/')+'vectors-'+code;
  const [meta,blob]=await Promise.all([getJSON(prefix+'.json?v='+DATA_VERSION),fetchBytes(prefix+'.bin?v='+DATA_VERSION,45000)]);
  if(!meta.cards.length||blob.byteLength!==meta.cards.length*216)throw Error('Index de langue incomplet');
  return [code,{meta,blob,bytes:new Int8Array(blob)}];
 }));
 routing=Object.fromEntries(indexes);
 return {count:indexes.reduce((n,[,r])=>n+r.meta.cards.length,0)};
}
async function probeReference(row){
 const e=routing[row.code].meta.cards[row.index];
 if(!e?.image?.startsWith('https://assets.tcgdex.net/'+row.code+'/'))return null;
 const url=imageURL(e);
 if(probeCache.has(url))return probeCache.get(url);
 const bytes=await fetchBytes(url,8500),image=await createImageBitmap(new Blob([bytes]));
 let mat;
 try{
  const c=new OffscreenCanvas(image.width,image.height),ctx=c.getContext('2d');
  ctx.drawImage(image,0,0);
  mat=engine.matFromImageData(ctx.getImageData(0,0,image.width,image.height));
  const result=V.features(engine,mat,false,true);
  if(probeCache.size>=12)probeCache.delete(probeCache.keys().next().value);
  probeCache.set(url,result);return result;
 }finally{image.close();V.dispose(mat)}
}
async function classify(data){
 const scene=engine.matFromImageData(data.image);
 let card,reverse;
 try{
  const full=data.imported&&Math.abs(scene.cols/scene.rows-63/88)<.035;
  const box=V.detect(engine,scene,true);
  data.frameBox=box;
  card=box?V.warp(engine,scene,box.points):scene;
  reverse=new engine.Mat();engine.rotate(card,reverse,engine.ROTATE_180);
  const queries=[V.descriptor(engine,card),V.descriptor(engine,reverse)];
  if(box&&full){
   queries.push(V.descriptor(engine,scene));
   engine.rotate(scene,reverse,engine.ROTATE_180);
   queries.push(V.descriptor(engine,reverse));
  }
  if(!box&&!full)for(const sample of V.sceneSamples(engine,scene).filter((_,i)=>i===4||i===6))queries.push(sample.v);
  const ranked=TCGLanguages.codes.map(code=>({code,...TCGLanguages.rank(routing[code].bytes,queries)})).sort((a,b)=>a.distance-b.distance);
  const quick=TCGLanguages.decide(ranked);
  if(quick.sure)return quick;
  const query=V.features(engine,full?scene:card,false,true);
  await Promise.allSettled(ranked.filter(r=>r.distance<=ranked[0].distance+.17).map(async r=>{
   const ref=await probeReference(r);
   if(!ref)return;
   const check=V.verify(engine,query,ref);
   Object.assign(r,{checked:true,matches:check.inliers,coverage:check.coverage,ratio:check.ratio});
  }));
  checkAnalysis();
  return TCGLanguages.decide(ranked);
 }finally{if(card!==scene)V.dispose(card);V.dispose(reverse,scene)}
}
async function multilingual(data){
 const guess=TCGLanguages.codes.includes(data.forceLanguage)?{code:data.forceLanguage,sure:true}:await classify(data);
 checkAnalysis();
 if(loadedCode!==guess.code){
  loadedCode=null;
  await init({lang:guess.code});
  loadedCode=guess.code;
 }
 checkAnalysis();
 const result=await analyse(data);
 if(!guess.sure&&result.kind==='strong')result.kind='candidates';
 if(!guess.sure&&result.kind!=='reject')result.reason='Langue incertaine. Vérifie la langue et le numéro.';
 return {...result,detected:guess.code,uncertain:!guess.sure};
}
async function init(data){
 if(data.lang==='auto')return prepareLanguages();
 lookups=null;lang=data.lang||'fr';entries=[];if(!routing){featuresCache.clear();packedReferences.clear();packedLoads.clear();packedSizes.clear();packedBytes=0;}gate.reset();located=null;lastLocate=-Infinity;
 detailSpec=null;detailIndex=null;detailLoad=null;
 postMessage({type:'progress',text:'Chargement du catalogue et de l’index '+lang.toUpperCase()+'…'});
 const [[catalog,allSets,manifest],[global,blob,recovered,details]]=await Promise.all([
  Promise.all([manifestJSON((lang==='ja'?JP_ROOT+'catalog-ja.json':'data/catalog.json')+'?v='+DATA_VERSION),manifestJSON(lang==='ja'?JP_ROOT+'sets-ja.json':'data/sets.json'),manifestJSON('data/manifest.json')]),
  Promise.all([routing?.[lang]?.meta??manifestJSON((lang==='ja'?JP_ROOT:'data/')+'vectors-'+lang+'.json?v='+DATA_VERSION),routing?.[lang]?.blob??fetchBytes((lang==='ja'?JP_ROOT:'data/')+'vectors-'+lang+'.bin?v='+DATA_VERSION),manifestJSON((lang==='ja'?JP_ROOT:'data/')+'recovered-references.json?v='+DATA_VERSION),manifestJSON((lang==='ja'?JP_ROOT:'data/')+'detail-index.json?v='+DATA_VERSION)])
 ]);
 allCards=lang==='ja'?catalog:catalog[lang];sets=lang==='ja'?allSets:allSets[lang];
 referencePacks=new Map(recovered.packs.filter(p=>p.lang===lang).map(p=>[p.key,p]));
 preparedRecovered=new Set((await cacheGet('prepared-recovered:'+lang+':'+DATA_VERSION)||[]).filter(key=>referencePacks.has(key)));
 detailSpec=details.packs.find(p=>p.lang===lang)||null;
 if(blob.byteLength!==global.cards.length*216)throw Error('Index visuel incomplet. Actualise la page.');
 // Start decoding the single active index while building the catalogue.
 const ready=loadDetailIndex();
 const vectors=new Int8Array(blob),setMap=new Map(sets.map(s=>[s.id,s]));
 entries=global.cards.map((c,i)=>{const sid=c.id.slice(0,c.id.lastIndexOf('-')),set=setMap.get(sid);if(c.v instanceof Int8Array)return c;
   return Object.assign(c,{lang,setId:sid,setName:set?.name,total:set?.cardCount.official,v:vectors.subarray(i*216,(i+1)*216)});});
 prebuiltPacks=manifest.packs.filter(p=>p.lang===lang);
 const packs=manifest.packs.filter(p=>p.lang===lang&&['base1','swsh4','swsh4.5','cel25cc'].includes(p.setId));let done=0;
 const positions=new Map(entries.map((e,i)=>[e.id,i]));
 for(const pack of packs){
  const key=pack.file+':'+pack.sha256;let rows=await cacheGet(key);
  if(!rows){rows=await getJSON('data/'+pack.file);await cachePut(key,rows);}
  addEntries(rows,positions);postMessage({type:'progress',text:'Préparation du catalogue '+lang.toUpperCase()+' · '+(++done)+'/'+packs.length,count:entries.length});
 }
 const custom=await cacheGet('custom:'+lang)||[];for(const sid of custom){const rows=await cacheGet('set:'+lang+':'+sid);if(rows)addEntries(rows,positions);}
 if(lang==='fr'){const extra=await manifestJSON('data/fr-cel25-extra.json');addEntries(extra,positions);for(const e of extra){const card=allCards.find(c=>c.id===e.id);if(card)Object.assign(card,publicEntry(e));}}
 await engineReady;if(detailSpec){postMessage({type:'progress',text:'Préparation du scanner '+lang.toUpperCase()+'…'});await ready;}return routing?{count:entries.length}:summary();
}
function localisationFeatures(f){
 const limit=700;if(f.points.length<=limit)return f;
 const points=[],bytes=new Uint8Array(limit*32);
 for(let i=0;i<limit;i++){const j=Math.floor(i*f.points.length/limit);points.push(f.points[j]);bytes.set(f.bytes.subarray(j*32,j*32+32),i*32);}
 return {...f,points,bytes};
}
async function locateCard(src,enhance=false,normalScene=null){
 const compact=f=>Math.max(src.cols,src.rows)>900?localisationFeatures(f):f;
 const scene=compact(V.features(engine,src,true,enhance));if(scene.points.length<40)return null;
 const samples=V.sceneSamples(engine,src,enhance);let shortlist=enhance?[]:V.rankVectors(samples.filter(s=>!s.additional).map(s=>s.v),entries,16),best=null;
 if(enhance){
  const extra=[],regional=[],index=await loadDetailIndex();
  if(index){const queries=normalScene?[normalScene,scene]:[scene];for(const s of samples){const roi=src.roi(new engine.Rect(s.rect.x,s.rect.y,s.rect.width,s.rect.height));try{queries.push(V.features(engine,roi));if(JAPANESE_TEST&&lang==='ja'){const detailed=V.features(engine,roi,false,true);queries.push(detailed);s.features=compact(detailed);}}finally{roi.delete();}}
   const nominated=ScannerDetailIndex.rank(index,queries,JAPANESE_TEST&&lang==='ja'?32:3),positions=catalogLookups().positions;for(const item of nominated){const i=positions.get(item.id);if(i!==undefined)extra.push({index:i,distance:Math.min(...samples.map(s=>V.vectorDistance(s.v,entries[i].v)))});}
  }
  // Separate regional retrieval avoids eliminating a good card because another
  // window contains a neighbouring card or the black binder fabric.
  for(const s of samples.filter(s=>s.additional))for(const candidate of V.rankVectors([s.v],entries,4))if(!regional.some(e=>e.index===candidate.index))regional.push(candidate);
  const mixed=[];for(let i=0;i<Math.max(extra.length,Math.min(4,regional.length));i++)for(const candidate of [extra[i],regional[i<4?i:-1]])if(candidate&&!mixed.some(e=>e.index===candidate.index))mixed.push(candidate);
  const legacy=catalogLookups().legacy;
  const baseline=V.rankVectors(samples.filter(s=>!s.additional).map(s=>s.v),legacy,40).map(s=>({...s,index:legacy[s.index].index}));
  shortlist=[...mixed.map(s=>({...s,detail:true})),...baseline.filter(s=>!mixed.some(e=>e.index===s.index))];
 }
 const pending=new Map();let referenceWait=0;
 const prefetch=i=>{if(i<shortlist.length&&!pending.has(i)&&referenceWait<8000){const entry=entries[shortlist[i].index];pending.set(i,referenceFeatures(entry,enhance).catch(error=>{referenceFailure(entry,enhance,error,'localization',false);return null;}));}};
 prefetch(0);prefetch(1);prefetch(2);
 try{for(let i=0;i<shortlist.length;i++){
  await analysisCheckpoint();
  const rank=shortlist[i],waiting=performance.now(),loaded=await pending.get(i),ref=loaded&&compact(loaded);referenceWait+=performance.now()-waiting;pending.delete(i);prefetch(i+3);if(!ref)continue;
  const nearest=samples.filter(s=>rank.detail||!s.additional).map(s=>({s,d:V.vectorDistance(s.v,entries[rank.index].v)})).sort((a,b)=>a.d-b.d).slice(0,enhance?2:3);
  const attempts=[{f:scene,rect:{x:0,y:0,width:src.cols,height:src.rows}}];
  for(const {s} of nearest){if(!s.features){const roi=src.roi(new engine.Rect(s.rect.x,s.rect.y,s.rect.width,s.rect.height));try{s.features=compact(V.features(engine,roi,false,enhance));}finally{roi.delete();}}attempts.push({f:s.features,rect:s.rect});}
  for(const {f,rect} of attempts){
   const match=V.verify(engine,f,ref);
   if(match.inliers<8||match.ratio<.5||match.referenceCoverage<.10||!match.corners)continue;
   const points=match.corners.map(p=>({x:(rect.x+p.x*rect.width)/src.cols,y:(rect.y+p.y*rect.height)/src.rows}));
   const full=V.capturePoints(points,src.cols,src.rows);if(!full)continue;
   const edges=full.map((p,i)=>Math.hypot(p.x-full[(i+1)%4].x,p.y-full[(i+1)%4].y));const ratio=(edges[0]+edges[2])/(edges[1]+edges[3]);
   if(ratio<.45||ratio>1.05||Math.max(edges[0]/edges[2],edges[2]/edges[0],edges[1]/edges[3],edges[3]/edges[1])>1.8)continue;
   const cx=points.reduce((n,p)=>n+p.x,0)/4,cy=points.reduce((n,p)=>n+p.y,0)/4;
   if(Math.abs(cx-.5)>.25||Math.abs(cy-.5)>.3)continue;
   const score=match.inliers*match.ratio*Math.min(1,match.referenceCoverage/.25);
   if(!best||score>best.score)best={points,score,id:entries[rank.index].id};
  }
  if(best?.score>=24)break;
 }
 }finally{await Promise.allSettled([...pending.values()]);}
 checkAnalysis();
 return best||(!enhance?await locateCard(src,true,scene):null);
}
async function frame(data){
 const src=engine.matFromImageData(data.image);let crop;
 try{
  let detection=V.detect(engine,src);let q=null,method='contours';
  if(!detection){
   if(!located&&data.now-lastLocate>1300){postMessage({type:'locating'});const start=performance.now();located=await locateCard(src);lastLocate=data.now+performance.now()-start;}
   if(located){const points=V.capturePoints(located.points,src.cols,src.rows);if(points){let area=0;points.forEach((p,i)=>{const b=points[(i+1)%4];area+=p.x*b.y-b.x*p.y;});detection={points,fraction:Math.abs(area)/2/src.cols/src.rows};method='details';}}
  }else located=null;
  if(detection){crop=V.warp(engine,src,detection.points);q=V.quality(engine,crop);}
  // Keep a verified rectangle while its image stays still; discard it as soon
  // as the same pixel-motion threshold used by the stability gate is exceeded.
  const changed=method==='details'&&q&&gate.previous&&q.sample.reduce((sum,value,i)=>sum+Math.abs(value-gate.previous.sample[i]),0)/q.sample.length>12;
  const state=gate.update(detection,q,src.cols,src.rows,data.now);
  if(changed)located=null;
  if(method==='details'&&q&&(q.sharpness<55||q.brightness<45||q.brightness>225||q.glare>.2))located=null;
  return {...state,stableFrames:gate.frames,points:detection?.points.map(p=>({x:p.x/src.cols,y:p.y/src.rows}))||null,quality:q?{sharpness:q.sharpness,glare:q.glare,brightness:q.brightness}:null,method};
 }finally{V.dispose(src,crop);}
}
let activeAnalysis=null;
function checkAnalysis(){if(activeAnalysis?.cancelled)throw Error('CANCELLED: preview interrupted for manual capture');}
// Yield to queued cancellation messages without accumulating nested timer delays.
let channel;
async function analysisCheckpoint(){
 if(!activeAnalysis)return;
 checkAnalysis();
 if(typeof MessageChannel==='function'){
  channel??=new MessageChannel();
  await new Promise(resolve=>{
   channel.port1.onmessage=()=>{channel.port1.onmessage=null;resolve()};
   channel.port2.postMessage(null);
  });
 }else await new Promise(resolve=>setTimeout(resolve,0));
 checkAnalysis();
}
// Keep only a handful of reference pixels. Never store camera frames.
const printPixels=new Map();
async function printReference(entry){
 const url=imageURL(entry);
 if(printPixels.has(url))return printPixels.get(url);
 const bytes=await fetchBytes(url,2000);
 const bitmap=await createImageBitmap(new Blob([bytes]));
 try{
  // Use the same linear interpolation as the perspective correction.
  // Browser canvas smoothing otherwise varies on very small printed numbers.
  const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),ctx=canvas.getContext('2d');
  ctx.drawImage(bitmap,0,0);
  let src,resized,pixels;
  try{
   src=engine.matFromImageData(ctx.getImageData(0,0,bitmap.width,bitmap.height));
   resized=new engine.Mat();
   engine.resize(src,resized,new engine.Size(V.WIDTH,V.HEIGHT),0,0,engine.INTER_LINEAR);
   pixels=resized.data.slice();
  }finally{V.dispose(src,resized)}
  if(printPixels.size>=8)printPixels.delete(printPixels.keys().next().value);
  printPixels.set(url,pixels);
  return pixels;
 }finally{bitmap.close()}
}
async function comparePrints(card,candidates,entry,rivals){
 const close=rivals.filter(e=>V.vectorDistance(e.v,entry.v)<.12);
 if(!close.length||close.length>3)return false;
 const group=[entry,...close];
 if(new Set(group.map(c=>c.id)).size!==group.length)return false;
 const indices=group.map(e=>candidates.findIndex(c=>c.id===e.id));
 if(indices[0]!==0||indices.some(i=>i<0||candidates[i].unverified||!(candidates[i].inliers>=8)))return false;
 const pair=group.map(c=>{
  if(c.referenceLang&&c.referenceLang!==lang)return null;
  if(c.image?.startsWith('https://assets.tcgdex.net/'))return c;
  if(lang!=='ja'||!c.image?.startsWith('https://www.pokemon-card.com/')||
    !/^(?:SV|S)\d+[a-zA-Z]*$/.test(c.setId)||!/^\d+$/.test(c.localId))return null;
  const era=c.setId.startsWith('SV')?'SV':'S';
  return {...c,image:'https://assets.tcgdex.net/ja/'+era+'/'+c.setId+'/'+c.localId,alternate:true};
 });
 if(pair.some(c=>!c))return false;
 const refs=await Promise.allSettled(pair.map(printReference));
 checkAnalysis();
 if(refs.some(r=>r.status!=='fulfilled'))return false;
 // Verify alternative source against the local catalogue descriptor before using it.
 for(let i=0;i<pair.length;i++)if(pair[i].alternate){
  const mat=engine.matFromArray(V.HEIGHT,V.WIDTH,engine.CV_8UC4,refs[i].value);
  try{if(V.vectorDistance(V.descriptor(engine,mat),pair[i].v)>.16)return false}
  finally{mat.delete()}
 }
 // A print can lead only if it beats every alternative directly.
 // Ties, obscured details and cyclic preferences leave the visual order alone.
 const wins=group.map(()=>0);
 for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
  const classic=[group[i],group[j]].every(c=>/^base[1-6]$/.test(c.setId));
  const choice=ScannerPrintDetail.choose(card.data,refs[i].value,refs[j].value,classic);
  if(choice===0)wins[i]++;
  if(choice===1)wins[j]++;
 }
 const best=wins.indexOf(group.length-1);
 if(best<0)return false;
 if(best)candidates.unshift(...candidates.splice(indices[best],1));
 return true;
}
function upsideDown(hit){
 const p=hit.corners;
 return p?.length===4&&hit.inliers>=8&&p[0].x-p[1].x>.45&&p[3].x-p[2].x>.45&&
        p[0].y-p[3].y>.45&&p[1].y-p[2].y>.45;
}
// Preserve extra pixels from the source for manual inspection only.
function editionPreview(view,src,detection,flip,large){
 let hd;
 try{
  if(large&&src.cols>=V.WIDTH*2&&src.rows>=V.HEIGHT*2){
   if(detection)hd=V.warp(engine,src,detection.points,2);
   else{
    hd=new engine.Mat();
    engine.resize(src,hd,new engine.Size(V.WIDTH*2,V.HEIGHT*2),0,0,engine.INTER_AREA);
   }
   if(flip)engine.rotate(hd,hd,engine.ROTATE_180);
   view=hd;
  }
  return {data:view.data.slice(),width:view.cols,height:view.rows};
 }finally{if(hd)hd.delete()}
}
function reflectedImport(result){
 const a=result.candidates?.[0],glare=result.quality?.glare;
 if(result.kind==='reject'||!a||a.unverified||!(glare>=.025&&glare<=.24))return false;
 if(!(a.inliers>=24&&a.ratio>=.65&&a.coverage>=.22&&a.referenceCoverage>=.22))return false;
 const corners=a.corners;
 return corners?.length===4&&[0,2].some(turn=>corners.every(({x,y},i)=>{
  const k=(i+turn)%4;
  return Math.hypot(x-Number(k===1||k===2),y-Number(k>1))<.09;
 }));
}
async function analyse(data){
 // Only try the whole image for manual imports near the physical card ratio.
 if(data.imported&&data.manual&&!data.camera&&!data.alreadyCropped&&
    Math.abs(data.image.width/data.image.height-63/88)<.035){
  const full=await analyseView({...data,alreadyCropped:true});
  const first=full.candidates?.[0];
  if(full.kind!=='reject'&&first?.inliers>=20&&first.coverage>=.18&&first.ratio>=.53&&first.distance<=.36){
   return {...full,reason:'Image sans marge. '+full.reason};
  }
  // Clipped bands can dominate the colour descriptor even when the
  // printed details map back to all four image corners. Manual review only.
  if(reflectedImport(full)){
   return {...full,kind:'candidates',reason:'Reflet marqué. Compare le numéro et le logo de la série.'};
  }
  checkAnalysis();
 }
 // Try a consistent outline first. If the printed features do not support
 // that crop, let the original scene search locate the card independently.
 if(data.manual&&!data.alreadyCropped&&data.frameBox){
  const first=await analyseView({...data,outlineOnly:true});
  const hit=first.candidates?.[0];
  if(first.kind!=='reject'&&hit?.inliers>=20&&hit.coverage>=.18&&hit.ratio>=.53&&hit.distance<=.36)return first;
  checkAnalysis();
 }
 return analyseView(data);
}
async function analyseView(data){
 await analysisCheckpoint();
 // Fresh evidence for previews and still verification; never reuse a located identity.
 if(data.independent){located=null;lastLocate=-Infinity;}
 const t=performance.now(),src=engine.matFromImageData(data.image);let card,rotated;
 try{
  const captured=data.alreadyCropped?null:V.capturePoints(data.points,src.cols,src.rows);
  let detailed=null;
  let detection=data.alreadyCropped?null:captured?{points:captured}:data.frameBox!==undefined?data.frameBox:V.detect(engine,src,true);
  if(!data.outlineOnly&&!data.alreadyCropped&&(data.manual||!detection)){const details=await locateCard(src,JAPANESE_TEST&&lang==='ja');if(details){detailed=details;detection={points:V.capturePoints(details.points,src.cols,src.rows)};}}
  if(data.alreadyCropped){card=new engine.Mat();engine.resize(src,card,new engine.Size(V.WIDTH,V.HEIGHT),0,0,engine.INTER_AREA);}
  else if(detection)card=V.warp(engine,src,detection.points);
  else return {kind:'reject',reason:'Carte non localisée. Centre une seule carte entière, puis reprends une photo.',candidates:[],ms:performance.now()-t};
  const q=V.quality(engine,card);
  if(q.sharpness<40||q.brightness<35||q.glare>.28)return {kind:'reject',reason:'Photo trop floue, sombre ou réfléchissante. Réessaie sous une lumière diffuse.',candidates:[],ms:performance.now()-t};
  const upright=V.descriptor(engine,card);rotated=new engine.Mat();engine.rotate(card,rotated,engine.ROTATE_180);const inverted=V.descriptor(engine,rotated);
  let shortlist=V.rankVectors([upright,inverted],entries,16);
  const query=V.features(engine,card);
  if(!detailed&&!located){const index=await loadDetailIndex();if(index){const positions=catalogLookups().positions;for(const candidate of ScannerDetailIndex.rank(index,[query],8)){const i=positions.get(candidate.id);if(i!==undefined&&!shortlist.some(s=>s.index===i))shortlist.push({index:i,distance:Math.min(V.vectorDistance(upright,entries[i].v),V.vectorDistance(inverted,entries[i].v))});}}}
  const locatedIndex=catalogLookups().positions.get(detailed?.id||located?.id)??-1;
  if(locatedIndex>=0&&!shortlist.some(s=>s.index===locatedIndex))shortlist.push({index:locatedIndex,distance:Math.min(V.vectorDistance(upright,entries[locatedIndex].v),V.vectorDistance(inverted,entries[locatedIndex].v))});
  // The alternate score is used only for nomination. Preserve the original
  // distances, reject thresholds and the final geometric evidence.
  const rescued=new Set();
  if(CHECK_GLARE&&shortlist[0]?.distance>.38&&q.glare>.005){
   await analysisCheckpoint();
   for(const {index} of ScannerGlare.rank([upright,inverted],entries)){
    if(shortlist.some(s=>s.index===index))continue;
    const entry=entries[index];
    rescued.add(entry.id);
    shortlist.push({index,distance:Math.min(V.vectorDistance(upright,entry.v),V.vectorDistance(inverted,entry.v))});
   }
  }
  const top=entries[shortlist[0]?.index];if(!top)return {kind:'reject',reason:'Prépare au moins une extension dans le catalogue visuel.',candidates:[]};
  // Check both the initial shortlist leader and the final geometric winner.
  const siblings=catalogLookups().byName.get(top.name).filter(({e})=>possibleReprint(top,e));
  for(const {e,i} of siblings)if(!shortlist.some(s=>s.index===i))shortlist.push({index:i,distance:Math.min(V.vectorDistance(upright,e.v),V.vectorDistance(inverted,e.v))});
  const ranks=[];let unavailable=0;
  // Three concurrent downloads across baseline, detail and reprint candidates.
  const references=new Map(),queue=shortlist.slice();
  async function load(){while(queue.length){checkAnalysis();const s=queue.shift();try{references.set(s.index,await referenceFeatures(entries[s.index]));}catch(error){unavailable++;referenceFailure(entries[s.index],false,error,'verification',true);}}}
  await Promise.allSettled([load(),load(),load()]);checkAnalysis();
  for(const s of shortlist){
   await analysisCheckpoint();
   const e=entries[s.index],ref=references.get(s.index);if(!ref)continue;const verified=V.verify(engine,query,ref);
   // Geometric evidence carries more weight than coarse visual resemblance.
   const evidence=verified.inliers*Math.min(1,verified.coverage/.2)*verified.ratio/(1+s.distance);
   ranks.push({...publicEntry(e),...verified,distance:s.distance,evidence});
  }
  // Recheck weak geometry at higher detail; retain the existing confidence rules.
  if(!ranks.some(r=>r.inliers>=24&&r.coverage>=.22&&r.ratio>=.65)){
   const detailCard=data.alreadyCropped?src:V.warp(engine,src,detection.points,2);
   try{const detailQuery=V.features(engine,detailCard,false,true);
    const extra=V.rankVectors([upright,inverted],entries,detailed||located?16:40);for(const s of shortlist)if(!extra.some(x=>x.index===s.index))extra.push(s);
    const detailRefs=new Map(),jobs=extra.slice(),deadline=performance.now()+8000;async function detailLoad(){while(jobs.length&&performance.now()<deadline){checkAnalysis();const s=jobs.shift();try{detailRefs.set(s.index,await referenceFeatures(entries[s.index],true));}catch(error){unavailable++;referenceFailure(entries[s.index],true,error,'verification',true);}}}await Promise.allSettled([detailLoad(),detailLoad(),detailLoad()]);checkAnalysis();unavailable+=jobs.length;
    for(const s of jobs)referenceFailure(entries[s.index],true,{code:'BUDGET',message:'Référence non vérifiée avant la fin du budget de détails.'},'verification',true);
    for(const s of extra){await analysisCheckpoint();const ref=detailRefs.get(s.index);if(!ref)continue;const verified=V.verify(engine,detailQuery,ref);if(verified.inliers<12||verified.ratio<.55||verified.referenceCoverage<.15)continue;const e=entries[s.index],evidence=verified.inliers*Math.min(1,verified.coverage/.2)*verified.ratio/(1+s.distance),old=ranks.find(r=>r.id===e.id);if(!old||evidence>old.evidence){if(old)ranks.splice(ranks.indexOf(old),1);ranks.push({...publicEntry(e),...verified,distance:s.distance,evidence});}}
   }finally{if(detailCard!==src)detailCard.delete();}
  }
  ranks.sort((a,b)=>b.evidence-a.evidence||a.distance-b.distance);
  if(!ranks.length)return {kind:'reject',reason:'Les références ne sont pas accessibles. Vérifie ta connexion pour ce premier scan ; les références déjà préparées restent locales.',candidates:[],unavailable,ms:Math.round(performance.now()-t)};
  const winner=ranks[0];const missing=(catalogLookups().unindexed.get(winner?.name)||[]).filter(c=>V.normaliseNumber(c.localId)===V.normaliseNumber(winner.localId));
  const winnerEntry=entries[catalogLookups().positions.get(winner.id)];
  const variantRivals=catalogLookups().byName.get(winner.name).map(({e})=>e)
    .filter(e=>e.id!==winner.id&&possibleReprint(winnerEntry,e));
  // Reserve the limited comparison slots for the closest reprints first.
  if(CHECK_REPRINTS)variantRivals.sort((a,b)=>V.vectorDistance(a.v,winnerEntry.v)-V.vectorDistance(b.v,winnerEntry.v));
  const kind=V.decision(ranks,rescued.has(winner.id)||missing.length>0||unavailable>0||variantRivals.length>0||winner.referenceLang&&winner.referenceLang!==lang);
  const candidates=ranks.filter((r,i)=>i===0||r.inliers>=8&&r.coverage>=.06).slice(0,3);
  for(const rival of variantRivals){if(!candidates.some(c=>c.id===rival.id)&&candidates.length<5)candidates.push(ranks.find(r=>r.id===rival.id)||{...publicEntry(rival),unverified:true});}
  // An unindexed reprint is never silently treated as excluded.
  for(const c of missing.slice(0,2)){const sid=c.id.slice(0,c.id.lastIndexOf('-')),s=sets.find(s=>s.id===sid);candidates.push({...publicEntry(c),setName:s?.name,unverified:true});}
  const flip=upsideDown(winner),view=flip?rotated:card;
  const printMatch=CHECK_GLARE&&data.manual&&kind==='candidates'&&
    await comparePrints(view,candidates,winnerEntry,variantRivals);
  return {kind,candidates,reason:printMatch?'Les détails imprimés favorisent la première édition proposée. Vérifie le numéro et le logo.':kind==='strong'?'Correspondance visuelle forte. Vérifie la finition avant ajout.':kind==='candidates'?(unavailable?'Correspondance à confirmer : certaines références n’ont pas pu être vérifiées.':variantRivals.length?'Plusieurs éditions restent possibles : compare la carte et son logo.':'Correspondance visuelle à confirmer.'):'Aucune correspondance suffisamment solide. Repositionne la carte ou prépare son extension.',ms:Math.round(performance.now()-t),quality:{sharpness:q.sharpness,glare:q.glare},preview:editionPreview(view,src,detection,flip,data.manual&&kind==='candidates'&&candidates.length>1),coverage:entries.length,unavailable};
 }finally{V.dispose(src,card,rotated);}
}
async function prepareSet(data){
 const info=sets.find(s=>s.id===data.setId);if(!info)throw Error('Extension inconnue.');
 const builtPack=prebuiltPacks.find(p=>p.setId===info.id&&p.count>0);
 if(builtPack){const key=builtPack.file+':'+builtPack.sha256;const rows=await cacheGet(key)||await getJSON('data/'+builtPack.file);await cachePut(key,rows);addEntries(rows);await cachePut('set:'+lang+':'+info.id,rows);const custom=await cacheGet('custom:'+lang)||[];await cachePut('custom:'+lang,Array.from(new Set([...custom,info.id])));if(!JAPANESE_TEST||!Array.from(referencePacks.values()).some(p=>p.setId===info.id))return {...summary(),failures:Math.max(0,info.cardCount.total-rows.length)};}
 let recoveredFailures=0;
 for(const pack of referencePacks.values())if(pack.setId===info.id){
  const entry=entries.find(e=>e.referencePack===pack.key);
  try{postMessage({type:'progress',text:'Préparation des références de '+info.name+'…'});await referenceFeatures(entry);await referenceFeatures(entry,true);preparedRecovered.add(pack.key);await cachePut('prepared-recovered:'+lang+':'+DATA_VERSION,Array.from(preparedRecovered));}catch{recoveredFailures+=pack.count;}
 }
 const candidates=allCards.filter(c=>c.id.slice(0,c.id.lastIndexOf('-'))===info.id&&c.image&&!entries.some(e=>e.id===c.id&&(e.orb||e.referencePack)));
 let done=0,failures=0;const built=[];
 async function run(){while(candidates.length){const c=candidates.shift();let bitmap,mat,canvas;
  try{
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);let r;
   try{r=await fetch(imageURL(c),{signal:ctrl.signal});if(!r.ok)throw Error('Image indisponible');bitmap=await createImageBitmap(await r.blob());}finally{clearTimeout(timer);}
   canvas=new OffscreenCanvas(bitmap.width,bitmap.height);const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);mat=engine.matFromImageData(ctx.getImageData(0,0,canvas.width,canvas.height));
   const v=Array.from(V.descriptor(engine,mat)),f=V.features(engine,mat),pts=new Uint8Array(f.points.length*4),view=new DataView(pts.buffer);f.points.forEach((p,i)=>{view.setUint16(i*4,Math.round(p.x*16),true);view.setUint16(i*4+2,Math.round(p.y*16),true);});
   built.push({...c,lang,setId:info.id,setName:info.name,total:info.cardCount.official,v,orb:toBase64(f.bytes),points:toBase64(pts)});
  }catch{failures++;}finally{bitmap?.close();V.dispose(mat);done++;postMessage({type:'progress',text:'Préparation de '+info.name+' · '+done+' images traitées'+(failures?' · '+failures+' indisponible(s)':''),count:entries.length+built.length});}
 }}
 await Promise.all([run(),run(),run()]);addEntries(built);
 const saved=entries.filter(e=>e.setId===info.id).map(e=>({...e,v:Array.from(e.v)}));await cachePut('set:'+lang+':'+info.id,saved);
 const custom=await cacheGet('custom:'+lang)||[];await cachePut('custom:'+lang,Array.from(new Set([...custom,info.id])));
 return {...summary(),failures:failures+recoveredFailures};
}
function search(data){
 const term=String(data.query||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const number=V.normaliseNumber(data.number||''),[numerator,denominator]=number.split('/');
 return allCards.filter(c=>{
  if(term&&!c.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(term))return false;
  if(numerator&&V.normaliseNumber(c.localId)!==numerator)return false;
  if(denominator){const sid=c.id.slice(0,c.id.lastIndexOf('-')),s=sets.find(s=>s.id===sid);if(String(s?.cardCount.official)!==denominator&&sid!=='cel25cc')return false;}
  return !!(term||number);
 }).slice(0,40).map(c=>{const sid=c.id.slice(0,c.id.lastIndexOf('-')),s=sets.find(s=>s.id===sid);return {...publicEntry(c),setName:s?.name};});
}
async function handleMessage(event){
 const {id,type,...data}=event.data;const started=performance.now();
 try{
  let result;if(type==='init')result=await init(data);else{await engineReady;
   if(type==='frame')result=await frame(data);else if(type==='analyse')result=routing?await multilingual(data):await analyse(data);else if(type==='prepare')result=await prepareSet(data);else if(type==='search')result=search(data);else if(type==='setCards'){const set=sets.find(s=>s.id===data.setId);if(!set)throw Error('Extension inconnue.');result=allCards.filter(c=>(c.setId||c.id.slice(0,c.id.lastIndexOf('-')))===set.id).map(c=>({...publicEntry(c),setName:set.name})).sort((a,b)=>a.localId.localeCompare(b.localId,undefined,{numeric:true}));}else if(type==='reset'){gate.reset();located=null;lastLocate=-Infinity;result=true;}else throw Error('Commande inconnue.');
  }
  if(type==='analyse')result.referenceFailures=activeAnalysis?.referenceFailures||[];
  checkAnalysis();postMessage({id,type:'result',result,timing:{queueMs:started-event.queuedAt,workerMs:performance.now()-started}});
 }catch(error){postMessage({id,type:'error',error:error.message||String(error),referenceFailures:activeAnalysis?.referenceFailures||[],timing:{queueMs:started-event.queuedAt,workerMs:performance.now()-started}});}
}
// One engine owner; aborted I/O settles and Mats are disposed before manual work.
const workQueue=[];let draining=false;
function cancelPreviews(){
 if(activeAnalysis?.preview){activeAnalysis.cancelled=true;activeAnalysis.controller.abort();}
 for(let i=workQueue.length-1;i>=0;i--)if(workQueue[i].event.data.type==='analyse'&&!workQueue[i].event.data.manual){const job=workQueue.splice(i,1)[0];postMessage({id:job.event.data.id,type:'error',error:'CANCELLED: queued preview'});job.resolve();}
}
async function drain(){
 if(draining)return;draining=true;
 try{while(workQueue.length){const job=workQueue.shift(),data=job.event.data;
  activeAnalysis=data.type==='analyse'?{preview:!data.manual,cancelled:false,controller:new AbortController()}:null;
  try{await handleMessage(job.event);}finally{activeAnalysis=null;job.resolve();}
 }}finally{draining=false;}
}
// Independent from recognition. No catalogue is required to guide framing.
const outlineGate=new V.StabilityGate();
let outlineEpoch=-1,outlineTime=-Infinity;
function trackOutline({pixels,epoch,now,bounds}){
 let src,card;
 try{
  if(epoch!==outlineEpoch||now-outlineTime>400)outlineGate.reset();
  outlineEpoch=epoch;outlineTime=now;
  src=engine.matFromImageData(pixels);
  const box=V.detect(engine,src,true);
  if(!box){outlineGate.reset();return {}}
  const points=box.points.map(p=>({x:p.x/src.cols,y:p.y/src.rows}));
  const [l,t,r,b]=bounds;
  if(points.some(p=>p.x<l||p.x>r||p.y<t||p.y>b)){
   outlineGate.reset();return {points,ready:false,hint:'Recentre la carte'};
  }
  card=V.warp(engine,src,box.points);
  const q=V.quality(engine,card);
  if(q.glare>.06||q.sharpness<80||q.brightness<52||q.brightness>220){
   outlineGate.reset();
   return {points,ready:false,hint:q.glare>.06?'Incline la carte pour éviter les reflets':q.brightness<52?'Ajoute de la lumière':q.brightness>220?'Réduis la lumière':'Attends la mise au point'};
  }
  const state=outlineGate.update(box,q,src.cols,src.rows,now);
  return {points,ready:state.ready,hint:box.fraction<.16?'Rapproche la carte':'Stabilise la carte…'};
 }finally{V.dispose(card,src)}
}
self.onmessage=event=>{
 if(event.data.type==='outline'){
  const token=event.data.token;
  return engineReady.then(()=>trackOutline(event.data)).catch(()=>{outlineGate.reset();return {}})
   .then(result=>postMessage({type:'outline',token,...result}));
 }
 if(event.data.type==='cancelPreview'){cancelPreviews();postMessage({id:event.data.id,type:'result',result:true});return Promise.resolve();}
 const priority=event.data.type==='analyse'&&event.data.manual;if(priority)cancelPreviews();
 return new Promise(resolve=>{const job={event:{data:event.data,queuedAt:performance.now()},resolve};if(priority)workQueue.unshift(job);else workQueue.push(job);void drain();});
};

function catalogURL(url){
 return url.startsWith('data/')?'../../scanner/'+url:url;
}
