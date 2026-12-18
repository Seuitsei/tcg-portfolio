import {configureCamera,cameraConstraints} from './camera.js';

let folio;
const $=s=>document.querySelector(s);
const video=$('video'), still=$('#still'), guide=$('#guide'), tools=$('.tools');
const start=$('#start'), snap=$('#snap'), stop=$('#stop'), torch=$('#torch');
const lang=$('#lang'), hint=$('#hint'), status=$('#status'), dialog=$('dialog');
let forced='',lastDetected='fr';
const languageBar=$('#languageBar');
const labels={fr:'Français',ja:'Japonais',en:'Anglais'};
function showLanguages(result){
 if(!languageBar)return;
 languageBar.hidden=language!=='auto';
 if(languageBar.hidden)return;
 const code=result.detected;
 if(code&&result.kind!=='reject')lastDetected=code;
 $('#languageNote').textContent=!code||result.kind==='reject'?'Réessayer cette image dans une langue précise':(forced?'Langue choisie':result.uncertain?'Langue à vérifier':'Langue détectée')+' · '+labels[code];
 for(const button of languageBar.querySelectorAll('button')){
  const current=button.dataset.code===code&&result.kind!=='reject';
  button.disabled=current&&!result.uncertain;
  button.setAttribute('aria-pressed',String(current));
  button.onclick=()=>{
   forced=button.dataset.code;checkId='';retrying=true;dialog.close();
  };
 }
}
const simulation=globalThis.location?.search?.split(/[?&]/).includes('demo=auto');
let demo,simulationController;
if(simulation){
  start.textContent='Tester Auto sans caméra';
  hint.textContent='Simulation · sélectionne une langue';
  $('#exit-demo').hidden=false;
  $('#album').hidden=true;
  torch.hidden=true;
}
let stream, track, session=0, busy=false, opening=false, focusTimer;
const cancel=$('#cancel'),retry=$('#retry'),idleStatus=status.textContent;
let engine, language, seq=0, abortRequest, retrying=false;
function pending(active){
  cancel.hidden=!active;
  snap.hidden=active;
  $('#view').setAttribute('aria-busy',String(active));
}
cancel.onclick=()=>abortRequest?.();


// The coverage file is a lightweight snapshot. No camera or index download is needed to browse it.
const library=$('#library'),prepare=$('#prepare'),info=$('#preparation'),filter=$('#filter');
let coverage,preloading=false;
const countLabel=n=>n.toLocaleString('fr-FR');
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function showSets(){
  const data=lang.value==='auto'&&coverage?{sets:Object.entries(coverage).filter(([k])=>labels[k]).flatMap(([k,v])=>v.sets.map(row=>({...row,name:(k==='ja'?'JP':k.toUpperCase())+' · '+(row.name||row.id)})))}:coverage?.[lang.value];
  if(!data)return;
  const list=$('#extensions'),term=fold(filter.value);
  const rows=data.sets.filter(s=>fold(s.id+' '+(s.name||'')).includes(term)).filter(s=>{
    const mode=$('#availability')?.value;
    return mode==='complete'?s.total&&s.indexed===s.total:mode==='partial'?s.indexed&&s.indexed<s.total:mode==='missing'?!s.indexed:true;
  });
  list.replaceChildren();
  $('#matches').textContent=rows.length?rows.length+' extension'+(rows.length===1?'':'s')+' · indexées / fiches':'Aucune extension trouvée';
  for(const s of rows){
    const row=document.createElement('article'),label=document.createElement('div');
    const code=document.createElement('small'),ratio=document.createElement('strong');
    label.textContent=s.name||s.id;
    code.textContent=s.id+(!s.total?' · aucune fiche':s.indexed===0?' · indisponible':s.indexed<s.total?' · partielle':'');
    label.append(code);
    ratio.textContent=s.total?s.indexed+' / '+s.total:'—';
    if(s.total&&s.indexed===s.total)ratio.style.color='var(--accent)';
    row.append(label,ratio);
    list.append(row);
  }
  list.scrollTop=0;
}
function prepareLabel(){
  const ready=!preloading&&!!engine&&language===lang.value;
  prepare.disabled=ready;
  prepare.textContent=preloading?'Annuler la préparation':ready?'Scanner prêt':'Préparer le scanner';
  prepare.setAttribute('aria-pressed',String(preloading));
  if(ready)info.textContent=language==='auto'?'Index des langues prêts. Les références détaillées sont chargées selon la carte.':'Scanner prêt pour cette langue. Certaines images peuvent encore nécessiter une connexion.';
}
async function openLibrary(){
  if(busy||opening)return;
  endSeries();
  disarm();
  const key=lang.value;
  $('#library-title').textContent='Catalogue · '+({auto:'FR / JP / EN',fr:'FR',ja:'JP',en:'EN'})[key];
  filter.value='';
  if($('#availability'))$('#availability').value='all';
  $('#extensions').replaceChildren();
  $('#matches').textContent='';
  $('#stats').textContent='Chargement des extensions…';
  info.textContent='Prépare le premier scan maintenant. Téléchargement potentiellement volumineux, Wi-Fi conseillé.';
  prepareLabel();
  library.showModal();
  try{
    if(!coverage){
      const response=await fetch('scanner/coverage.json?v=2.5.1');
      if(!response.ok)throw Error();
      coverage=await response.json();
    }
    if(!library.open||key!==lang.value)return;
    if(key==='auto'){
      $('#stats').textContent='FR, JP et EN · Catalogue japonais partiel. Le premier scan charge les index des trois langues. Wi-Fi conseillé.';
      showSets();return;
    }
    const data=coverage[key];
    $('#stats').textContent=countLabel(data.indexed)+' cartes indexées sur '+countLabel(data.total)+' fiches dans la base fournie. '+(data.noCards?data.noCards+' extensions sans fiche.':'');
    showSets();
  }catch{
    if(library.open&&key===lang.value)$('#stats').textContent='Liste indisponible. Tu peux toujours préparer le scanner.';
  }
}
async function warmUp(){
  if(preloading){abortRequest?.();return}
  preloading=true;
  prepareLabel();
  info.textContent='Préparation du scanner…';
  try{
    await prepareEngine();
  }catch(error){
    info.textContent=error.name==='AbortError'?'Préparation annulée.':'Préparation interrompue. Vérifie ta connexion et réessaie.';
  }finally{
    preloading=false;
    prepareLabel();
    status.textContent=idleStatus;
  }
}
if(library){
  $('#catalog').onclick=openLibrary;
  filter.oninput=showSets;
  if($('#availability'))$('#availability').onchange=showSets;
  prepare.onclick=warmUp;
  $('#done').onclick=()=>library.close();
  library.onclose=()=>{if(preloading)abortRequest?.()};
}

// Auto is armed for one card. Manual scans always take priority.
const auto=$('#auto')||document.createElement('button');
let lastObserved=0,abortPreview=null;
let armed=false,epoch=0,motion=0,anchor,steady=0,lastTime=-1;
let cameraStill=false,companion=null;
let expected='',confirmed=0,misses=0,ambiguous=0,checking=false,checkId='';
function clearSequence(){
  motion++;
  abortPreview?.();
  anchor=null;
  steady=confirmed=0;
  expected='';
}
function disarm(message=idleStatus){
  if(!armed)return;
  armed=false;
  epoch++;
  clearSequence();
  abortRequest?.();
  auto.setAttribute('aria-pressed','false');
  status.textContent=message;
  if(batching)seriesLabel();
}
const series=$('#series'),seriesInfo=$('#seriesInfo');
let batching=false,added=0,previousKey='',blockedFrame=null,lastSample=null;
function seriesLabel(){
  series.setAttribute('aria-pressed',String(batching));
  seriesInfo.hidden=!batching;
  seriesInfo.textContent=added+' ajout'+(added===1?'':'s')+' · '+(blockedFrame?'Change de carte ou déclenche à la main':armed?'Présente une carte':'En pause · utilise le déclencheur');
}
function endSeries(){
  batching=false;added=0;previousKey='';blockedFrame=lastSample=null;
  seriesLabel();
}
series.onclick=()=>{
  if(!track||busy||simulation)return;
  disarm();
  if(batching){endSeries();status.textContent=idleStatus;return}
  batching=true;arm();
};
auto.onclick=()=>{
  if(batching){disarm();endSeries()}
  else if(armed){disarm();return}
  arm();
};
function arm(){
  if(!track||busy)return;
  demo?.begin();
  armed=true;
  epoch++;
  misses=ambiguous=0;
  lastTime=-1;
  clearSequence();
  auto.setAttribute('aria-pressed',String(!batching));
  if(batching)seriesLabel();
  status.textContent=blockedFrame?'En attente de la prochaine carte':'Auto · stabilise la carte';
};
lang.onchange=()=>{disarm();endSeries();try{localStorage.setItem('tcg:scan-language',lang.value)}catch{}};
try{const saved=localStorage.getItem('tcg:scan-language');if(!simulation&&['auto','fr','ja','en'].includes(saved))lang.value=saved}catch{}
// Also watch local changes such as a hand covering a corner.
function changed(a,b){
  const width=120;
  if(a.length!==b.length)return true;
  if(a.length===width*168*4){
    const tiles=new Float64Array(12);
    for(let y=0;y<168;y+=2)for(let x=0;x<width;x+=2){
      const i=(y*width+x)*4;
      const diff=(Math.abs(a[i]-b[i])+2*Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]))/4;
      tiles[Math.floor(y/42)*3+Math.floor(x/40)]+=diff;
    }
    if(tiles.some(v=>v>420*32))return true;
  }
  let delta=0;
  for(let i=1;i<a.length;i+=16)delta+=Math.abs(a[i]-b[i]);
  return delta>12*Math.ceil(a.length/16);
}
function readingKey(result){
 const id=strongId(result);
 return id&&result.detected?result.detected+'|'+id:id;
}
function strongId(result){
  const first=result.candidates?.[0];
  return result.kind==='strong'&&!first?.unverified&&!(result.referenceFailures?.length)?first?.id||'':'';
}
function observe(sample,advice){
  if(batching){
    lastSample=sample.data;
    if(blockedFrame){
      if(!changed(blockedFrame,lastSample))return;
      blockedFrame=null;seriesLabel();clearSequence();
    }
  }
  if(!armed)return;
  const now=performance.now();
  if(focusing||now<settleUntil){clearSequence();return}
  if(now-lastObserved>950)clearSequence();
  lastObserved=now;
  if(advice!=='ok'||video.currentTime<=lastTime||!Number.isFinite(video.currentTime)){
    clearSequence();
    if(!checking)status.textContent='Auto · en attente';
    return;
  }
  lastTime=video.currentTime;
  if(!anchor||changed(anchor,sample.data)){
    if(anchor&&confirmed)demo?.onMotion();
    clearSequence();
    anchor=sample.data;
    if(!checking)status.textContent=blockedFrame?'En attente de la prochaine carte':'Auto · stabilise la carte';
    return;
  }
  if(confirmed===3){
    const id=expected;
    disarm();
    void run(captureCard,id);
    return;
  }
  if(++steady>=2&&!checking)void checkPreview(epoch,motion);
}
async function checkPreview(token,sequence){
  checking=true;
  try{
    await prepareEngine();
    if(epoch!==token||sequence!==motion)return;
    const area=crop(video.videoWidth,video.videoHeight,video.getBoundingClientRect(),guide.getBoundingClientRect());
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,720/Math.max(area[2],area[3]));
    canvas.width=Math.round(area[2]*scale);
    canvas.height=Math.round(area[3]*scale);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(video,...area,0,0,canvas.width,canvas.height);
    const image=ctx.getImageData(0,0,canvas.width,canvas.height);
    status.textContent='Auto · vérification '+(confirmed+1)+'/3';
    const result=await request('analyse',{image,manual:false,camera:true,independent:true},[image.data.buffer]);
    if(epoch!==token||sequence!==motion)return;
    const id=readingKey(result);
    if(batching&&id&&id===previousKey){
      blockedFrame=anchor;clearSequence();seriesLabel();
      status.textContent='Même carte détectée';
      return;
    }
    if(!id||(expected&&expected!==id)){
      clearSequence();
      const variants=result.kind==='candidates'&&result.candidates?.length>1;
      ambiguous=variants?ambiguous+1:0;
      if(ambiguous>=2)disarm('Plusieurs résultats · appuie sur le déclencheur pour comparer');
      else if(++misses>=5)disarm('Auto en pause · essaie le bouton manuel');
      else status.textContent=variants?'Auto · plusieurs résultats possibles':'Auto · carte incertaine, ajuste le cadrage';
      return;
    }
    ambiguous=0;
    expected=id;
    confirmed++;
    demo?.read(confirmed);
    if(confirmed<3)return;
    // Wait for a new frame and check motion once more before the burst.
    status.textContent='Auto · capture imminente';
  }catch(error){
    if(epoch===token&&error.name!=='AbortError')disarm('Auto indisponible · essaie le bouton manuel');
  }finally{checking=false}
}

function cameraCaps(active){try{return active?.getCapabilities?.()||{}}catch{return {}}}
function controls(){
  if(folio)folio.camera(!!stream,busy,opening);
  if(library)$('#catalog').disabled=busy||opening;
  auto.disabled=busy||!track;
  series.hidden=simulation||!track;
  series.disabled=busy||!track;
  start.hidden=!!stream||busy;
  start.disabled=opening;
  stop.disabled=!stream;
  snap.disabled=busy||!track||video.readyState<2;
  $('#album').disabled=busy||opening;
  lang.disabled=busy||opening||!!demo;
  $('#grid').disabled=busy;
  torch.disabled=busy||!cameraCaps(track).torch;
  tools.hidden=busy||!track||!tools.childElementCount;
}
let settleUntil=0, retryAt=0, focusing=false;
function settleCamera(){
  resetOutline();
  if(armed)clearSequence();
  adviceCount=0;
  settleUntil=performance.now()+450;
}
async function requestFocus(active,point){
  if(!active||active!==track||focusing||busy)return;
  focusing=true;
  const token=session;
  settleCamera();
  retryAt=performance.now()+4500;
  try{
    const caps=cameraCaps(active);
    const settings=active.getSettings?.()||{};
    const controls=[];
    if(point)controls.push({pointsOfInterest:[point]});
    for(const key of ['focusMode','exposureMode','whiteBalanceMode']){
      const modes=caps[key]||[];
      if(modes.includes('continuous'))controls.push({[key]:'continuous'});
      else if(key!=='whiteBalanceMode'&&modes.includes('single-shot'))controls.push({[key]:'single-shot'});
    }
    if(!controls.length)return false;
    for(const key of ['zoom','torch'])if(settings[key]!=null&&caps[key])controls.push({[key]:settings[key]});
    let timeout;
    try{
      await Promise.race([active.applyConstraints({advanced:controls}),new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(Error('Réglage trop long')),1800);
      })]);
    }finally{clearTimeout(timeout)}
    return active===track&&token===session;
  }catch{return false}
  finally{
    if(token===session){focusing=false;settleCamera()}
  }
}
function closeCamera(){
  clearInterval(outlineTimer);resetOutline();
  if(engine&&!language){engine.terminate();engine=null}
  endSeries();
  markGlare(null);
  settleUntil=retryAt=0;focusing=false;
  clearTimeout(focusTimer);
  disarm();
  clearInterval(previewTimer);
  session++;
  simulationController?.abort();
  simulationController=demo=null;
  stream?.getTracks().forEach(t=>t.stop());
  stream=track=null;
  opening=false;
  video.srcObject=null;
  torch.setAttribute('aria-pressed','false');
  tools.replaceChildren();
  $('#reticle').hidden=true;
  if(!busy)hint.textContent=simulation?'Simulation · sélectionne une langue':'Une seule carte, bien éclairée';
  controls();
}
window.addEventListener('pagehide',closeCamera);
document.addEventListener('visibilitychange',()=>{if(document.hidden)closeCamera()});
video.oncanplay=controls;

start.onclick=async()=>{
  const token=++session;
  opening=true;
  controls();
  try{
    let source;
    if(simulation){
      const controller=simulationController=new AbortController();
      const {makeDemo}=await import('./demo.js?v=1');
      if(token!==session)return;
      const timer=setTimeout(()=>controller.abort(),20000);
      try{
        const fixture=await makeDemo(lang.value==='auto'?'fr':lang.value,video,guide,controller.signal);
        if(token!==session){controller.abort();return}
        demo=fixture;
        source=demo.stream;
      }finally{clearTimeout(timer)}
    }else{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('HTTPS requis');
      source=await navigator.mediaDevices.getUserMedia(cameraConstraints());
    }
    if(token!==session){source.getTracks().forEach(t=>t.stop());return}
    stream=source;
    video.srcObject=source;
    const [active]=source.getVideoTracks();
    active.onended=()=>{if(token===session)closeCamera()};
    await video.play();
    if(token!==session)return;
    if(!simulation)await configureCamera(active,()=>session===token);
    if(token!==session)return;
    track=active;
    const range=cameraCaps(active).zoom;
    if(range){
      const values=[1,1.5,2,3].filter(x=>x>=range.min&&x<=range.max);
      if(values.length>1)for(const zoom of values){
        const button=document.createElement('button');
        button.textContent=String(zoom).replace('.',',')+'×';
        button.dataset.zoom=zoom;
        button.onclick=()=>adjust(active,{zoom});
        tools.append(button);
      }
    }
    syncSettings(active);
    startPreview();
    if(demo)auto.onclick();
    hint.textContent='Aligne la carte avec les quatre coins';
  }catch(e){
    if(token!==session)return;
    closeCamera();
    if(simulation){hint.textContent='Simulation indisponible · vérifie la connexion et le navigateur';return}
    hint.textContent=e.name==='NotAllowedError'?'Autorise la caméra ou importe une photo.':'Caméra indisponible. Essaie en HTTPS ou importe une photo.';
  }finally{if(token===session){opening=false;controls()}}
};
stop.onclick=closeCamera;
function syncSettings(active){
  const settings=active.getSettings();
  torch.setAttribute('aria-pressed',String(!!settings.torch));
  for(const button of tools.children)button.setAttribute('aria-pressed',String(Math.abs(settings.zoom-Number(button.dataset.zoom))<0.05));
}
async function adjust(active,change){
  settleCamera();
  try{
    await active.applyConstraints({advanced:[change]});
    if(active!==track)return;
    settleCamera();
    syncSettings(active);
    const key=Object.keys(change)[0];
    if(active.getSettings()[key]!==change[key])throw Error();
    hint.textContent='Aligne la carte avec les quatre coins';
  }catch{if(active===track)hint.textContent='Réglage indisponible sur cet appareil'}
}
torch.onclick=()=>adjust(track,{torch:!track.getSettings().torch});
$('#grid').onclick=e=>e.currentTarget.setAttribute('aria-pressed',String(guide.classList.toggle('grid')));

// Convert viewport coordinates back to the centered object-fit: cover video.
function mapping(width,height,rect){
  const scale=Math.max(rect.width/width,rect.height/height);
  const x=left=>(left-rect.left-rect.width/2)/scale+width/2;
  const y=top=>(top-rect.top-rect.height/2)/scale+height/2;
  return {x,y};
}
function crop(width,height,rect,box){
  const {x,y}=mapping(width,height,rect);
  const dx=box.width*.20,dy=box.height*.20;
  const left=x(Math.max(rect.left,box.left-dx)),top=y(Math.max(rect.top,box.top-dy));
  return [left,top,x(Math.min(rect.right,box.right+dx))-left,y(Math.min(rect.bottom,box.bottom+dy))-top];
}
$('#view').onclick=async e=>{
  if(!track||busy||e.target.closest('button,.tools'))return;
  adviceCount=0;
  if(armed)clearSequence();
  const active=track,rect=video.getBoundingClientRect();
  if(!navigator.mediaDevices.getSupportedConstraints?.().pointsOfInterest){
    const ok=await requestFocus(active);
    if(active===track&&!busy)hint.textContent=ok?'Réglages automatiques redemandés':'Mise au point tactile indisponible dans ce navigateur';
    return;
  }
  const {x,y}=mapping(video.videoWidth,video.videoHeight,rect);
  const point={x:x(e.clientX)/video.videoWidth,y:y(e.clientY)/video.videoHeight};
  try{
    if(!await requestFocus(active,point))throw Error();
    if(active!==track||busy)return;
    const mark=$('#reticle');
    mark.style.left=e.clientX-rect.left+'px';
    mark.style.top=e.clientY-rect.top+'px';
    mark.hidden=false;
    clearTimeout(focusTimer);
    focusTimer=setTimeout(()=>mark.hidden=true,900);
    hint.textContent='Zone de mise au point demandée';
  }catch{if(track===active&&!busy)hint.textContent='Mise au point tactile indisponible'}
};

function request(type,data,transfer=[]){
  const id=++seq,worker=engine;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>fail('Délai dépassé. Vérifie ta connexion.'),type==='init'?180000:language==='auto'?120000:60000);
    abortRequest=()=>{
      // A manual shutter can reuse the loaded catalog. The worker drains cancelled
      // previews before processing new requests and replies carry unique IDs.
      if(type==='analyse'&&data.manual===false){
        try{
          worker.postMessage({id:++seq,type:'cancelPreview'});
          done();
          reject(new DOMException('Aperçu annulé.','AbortError'));
          return;
        }catch{/* Fall back to stopping a broken worker. */}
      }
      fail('Analyse annulée.',true);
    };
    if(type==='analyse'&&data.manual===false)abortPreview=abortRequest;
    function done(){
      abortPreview=null;
      clearTimeout(timer);
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      abortRequest=null;
    }
    function fail(message,cancelled=false){
      done();
      worker.terminate();
      engine=null;
      reject(cancelled?new DOMException(message,'AbortError'):Error(message));
    }
    worker.onmessageerror=()=>fail("Réponse du moteur illisible.");
    worker.onerror=()=>fail('Moteur indisponible. Réessaie en ligne.');
    worker.onmessage=({data:m})=>{
      if(m.type==='progress'){(preloading?info:status).textContent=m.text;return}
      if(m.id!==id||m.type==='locating')return;
      if(m.type==='error'){fail(m.error);return}
      done();
      resolve(m.result);
    };
    try{worker.postMessage({id,type,...data},transfer)}
    catch{fail('Impossible de transmettre la photo au moteur.')}
  });
}
function freeze(source,area){
  const [,,width,height]=area;
  const ratio=Math.min(1,1800/Math.max(width,height));
  still.width=Math.round(width*ratio);
  still.height=Math.round(height*ratio);
  const context=still.getContext('2d',{willReadFrequently:true});
  context.drawImage(source,...area,0,0,still.width,still.height);
  still.hidden=false;
  guide.hidden=true;
  $('#reticle').hidden=true;
  hint.textContent='Analyse de la carte…';
  if(source instanceof HTMLCanvasElement)source.width=source.height=0;
}
async function prepareEngine(){
  if(!engine||language!==lang.value){
    if(engine&&language){engine.terminate();engine=null;resetOutline()}
    getEngine();
    language=lang.value;
    if(!armed&&!preloading)hint.textContent='Préparation du catalogue…';
    status.textContent='Chargement des références…';
    await request('init',{lang:language});
  }
}
async function scan(){
  pending(true);
  if(languageBar)languageBar.hidden=true;
  retry.hidden=true;
  hint.textContent='Analyse de la carte…';
  // Read a fresh buffer for every attempt. The worker takes ownership of it.
  const image=still.getContext('2d').getImageData(0,0,still.width,still.height);
  await prepareEngine();
  hint.textContent='Analyse de la carte…';
  status.textContent='Recherche des correspondances…';
  const before=performance.now();
  const analyse=image=>request('analyse',{image,manual:true,forceLanguage:forced,camera:cameraStill,imported:!cameraStill,alreadyCropped:false,independent:true},[image.data.buffer]);
  let result=await analyse(image);
  if(result.kind==='reject'&&cameraStill&&!checkId&&companion){
    const second=companion;companion=null;
    try{
      const primary=still.getContext('2d').getImageData(0,0,still.width,still.height);
      const alternate=second.getContext('2d').getImageData(0,0,second.width,second.height);
      if(recoverLight(primary,alignLight(primary,alternate))){
        status.textContent='Vérification des zones réfléchissantes…';
        const recovered=await analyse(primary);
        if(recovered.kind!=='reject'&&recovered.candidates?.length){
          result={...recovered,kind:'candidates',reason:'Deux vues combinées pour réduire les reflets. Vérifie le numéro et la finition.',combined:true};
        }
      }
    }catch(error){if(error.name==='AbortError')throw error}
    finally{second.width=second.height=0}
  }
  if(companion){companion.width=companion.height=0;companion=null}
  if(!checkId&&result.kind==='reject'&&!result.unavailable&&!result.referenceFailures?.length){
    const corrected=still.getContext('2d').getImageData(0,0,still.width,still.height);
    if(reduceVeil(corrected)){
      status.textContent='Vérification sous le voile lumineux…';
      const retryResult=await analyse(corrected);
      const top=retryResult.candidates?.[0];
      if(retryResult.kind!=='reject'&&top&&!top.unverified&&top.inliers>=20&&top.coverage>=.18&&top.ratio>=.53){
        result={...retryResult,kind:'candidates',corrected:true,
          reason:'Contraste corrigé. Vérifie la langue, le numéro et la finition avant ajout.'};
      }
    }
  }
  if(checkId&&readingKey(result)!==checkId){
    result.kind=result.candidates?.length?'candidates':'reject';
    result.reason='La capture finale ne confirme pas les trois lectures. Vérifie la carte.';
  }
  const detected=result.detected||language;
  showLanguages(result);
  const elapsed=Math.round(performance.now()-before);
  $('#title').textContent=({strong:'Correspondance forte',candidates:'À confirmer',reject:'Carte non reconnue'})[result.kind]||'Résultat';
  $('#detail').textContent=[demo&&checkId?demo.report(strongId(result)):'',result.reason,elapsed+' ms hors initialisation',detected==='ja'?'Catalogue japonais partiel':''].filter(Boolean).join(' · ');
  const list=$('#list');
  list.replaceChildren();
  if(result.kind!=='reject'&&result.preview?.data&&result.candidates?.length){
    const compare=document.createElement('button');
    compare.className='compare-action';
    compare.textContent=result.corrected?'Comparer la vue corrigée':result.combined?'Comparer la vue combinée':result.candidates.length>1?'Comparer les cartes ('+result.candidates.length+')':'Comparer avec ma photo';
    compare.onclick=async()=>{
      try{
        const {compareCards}=await import('./compare.js?v=319');
        if(dialog.open&&compare.isConnected){
          const pick=list.querySelector('select.pick');
          compareCards(result.preview,result.candidates,pick?.selectedIndex??0,pick?index=>{
            if(!pick.isConnected||index===pick.selectedIndex)return;
            pick.selectedIndex=index;
            pick.dispatchEvent(new Event('change'));
          }:null);
        }
      }catch{compare.textContent='Comparaison indisponible · réessayer'}
    };
    list.append(compare);
  }
  if(folio&&result.kind!=='reject'&&result.candidates?.length){
    if(batching&&!previousKey)previousKey=readingKey(result);
    folio.result(list,result.candidates,detected,saved=>{
      const stay=batching&&!!track;
      if(stay)added+=saved.qty;
      dialog.close();
      return stay;
    },batching);
    return;
  }
  if(result.kind!=='reject')for(const c of (result.candidates||[])){
    const row=document.createElement('article');
    if(c.image){
      const img=new Image();
      img.alt='';
      img.onerror=()=>img.remove();
      img.src=c.image+(/\.(png|jpg|webp)$/i.test(c.image)?'':'/low.webp');
      row.append(img);
    }
    const label=document.createElement('div'),meta=document.createElement('small');
    label.textContent=c.name;
    meta.textContent=[c.setName||c.setId,c.printedNumber||c.localId,c.unverified?'Référence non vérifiée':'',c.referenceLang&&c.referenceLang!==detected?'Image de référence en '+c.referenceLang.toUpperCase():''].filter(Boolean).join(' · ');
    label.append(meta);
    row.append(label);
    list.append(row);
  }
}
async function analyseStill(){
  try{
    await scan();
    status.textContent='Analyse terminée';
  }catch(error){
    if(error.name==='AbortError'){
      reset();
      status.textContent='Analyse annulée';
      return;
    }
    $('#title').textContent='Analyse interrompue';
    $('#detail').textContent=navigator.onLine===false
      ? 'Tu es hors ligne. Reconnecte-toi pour réessayer avec cette photo.'
      : 'Vérifie ta connexion et réessaie. La photo reste disponible dans cet écran.';
    $('#list').replaceChildren();
    retry.hidden=false;
    status.textContent='Analyse interrompue';
  }finally{pending(false)}
  $('#again').textContent=batching?'Passer cette carte':'Reprendre le scan';
  dialog.showModal();
}
function reset(){
  $('#list').replaceChildren();
  if(demo)closeCamera();
  companion=null;
  checkId='';
  busy=false;
  still.hidden=true;
  still.width=still.height=0;
  guide.hidden=false;
  hint.textContent=track?'Aligne la carte avec les quatre coins':simulation?'Simulation · sélectionne une langue':'Une seule carte, bien éclairée';
  status.textContent=idleStatus;
  controls();
  if(batching&&track)arm();
}
async function run(getSource,id=''){
  if(busy)return;
  if(batching){
    previousKey=id;
    blockedFrame=lastSample;
  }
  disarm();
  markGlare(null);companion=null;
  forced='';checkId=id;
  resetOutline();
  busy=true;
  controls();
  try{
    const [source,area]=await getSource();
    cameraStill=getSource===captureCard;
    freeze(source,area);
    await analyseStill();
  }catch(error){
    reset();
    hint.textContent=error.message||'Photo illisible. Réessaie.';
  }
}
// An exposed, detailed frame outranks a darker or clipped one even with fewer edges.
// Look for clusters of clipped pixels in the guide, not isolated white lettering.
function highlight({data,width,height}){
  const cols=6,rows=8,counts=new Uint16Array(cols*rows);
  let peak=0,at=0,total=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=4*(y*width+x);
    if(data[i]<249||data[i+1]<249||data[i+2]<249)continue;
    const k=Math.floor(y*rows/height)*cols+Math.floor(x*cols/width);
    total++;
    if(++counts[k]>peak){peak=counts[k];at=k}
  }
  const fraction=total/(width*height);
  if(fraction<.007||fraction>.35||peak<width*height*.42/(cols*rows))return null;
  const x=(at%cols+.5)/cols,y=(Math.floor(at/cols)+.5)/rows;
  return {x,y,fraction,zone:y<.33?'en haut':y>.67?'en bas':x<.34?'à gauche':x>.66?'à droite':'au centre'};
}
function markGlare(spot){
  const el=document.getElementById?.('shine');
  if(!el)return;
  el.hidden=!spot;
  if(spot){
    el.style.left=(8+84*spot.x)+'%';
    el.style.top=(8+84*spot.y)+'%';
  }
}
// Only replace clipped highlights that moved between two nearly identical
// frames. Both frames must show matching texture outside the highlights.
// Estimate how far the second exposure moved using sparse texture samples.
// Translation only. The dense edge agreement test below still has the last word.
function alignLight(base,other){
 const {width:w,height:h,data:a}=base,b=other.data;
 if(w!==other.width||h!==other.height||w<100||h<100)return other;
 const radius=Math.min(18,Math.round(Math.min(w,h)*.022));
 const points=[];
 for(let y=Math.floor(h*.2);y<h*.8;y+=Math.ceil(h/50))
  for(let x=Math.floor(w*.2);x<w*.8;x+=Math.ceil(w/50)){
   const i=(y*w+x)*4+1;
   if(a[i]<242&&(Math.abs(a[i]-a[i+8])+Math.abs(a[i]-a[i+8*w])>14))points.push(i);
  }
 if(points.length<40)return other;
 function score(dx,dy){
  let cost=0,n=0;
  const offset=4*(dy*w+dx);
  for(const i of points){
   if(b[i+offset]>=245)continue;
   cost+=Math.min(32,Math.abs(a[i]-b[i+offset]));n++;
  }
  return n>=points.length*.65?cost/n:Infinity;
 }
 const origin=score(0,0);
 if(origin<2)return other;
 let best=origin,dx=0,dy=0;
 for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
  const d=score(x,y);
  if(d<best){best=d;dx=x;dy=y}
 }
 if(best>8||best>=origin*.72)return other;
 const out=new Uint8ClampedArray(b.length);
 const start=Math.max(0,-dx),end=Math.min(w,w-dx);
 for(let y=Math.max(0,-dy);y<Math.min(h,h-dy);y++){
  const row=4*((y+dy)*w+dx);
  out.set(b.subarray(row+4*start,row+4*end),4*(y*w+start));
 }
 return {width:w,height:h,data:out};
}

// On a rejected frame only, estimate a neutral veil from the low tail of
// the channel minima. Apply one bounded curve to all three channels.
function reduceVeil({data,width:w,height:h}){
 if(w<100||h<100)return false;
 const hist=new Uint32Array(256);
 let total=0,light=0,clipped=0;
 const step=Math.max(1,Math.floor(Math.min(w,h)/160));
 for(let y=Math.floor(h*.16);y<h*.84;y+=step)for(let x=Math.floor(w*.16);x<w*.84;x+=step){
  const i=4*(y*w+x),v=Math.min(data[i],data[i+1],data[i+2]);
  hist[v]++;total++;light+=v;if(v>=249)clipped++;
 }
 function percentile(f){
  let n=0;
  for(let i=0;i<256;i++)if((n+=hist[i])>=f*total)return i;
 }
 const floor=percentile(.012),range=percentile(.96)-floor;
 if(floor<54||range<36||light<total*122||clipped>total*.24)return false;
 const black=Math.min(162,floor-6),lut=new Uint8ClampedArray(256);
 for(let i=0;i<256;i++)lut[i]=(i-black)*255/(255-black);
 for(let i=0;i<data.length;i+=4){
  data[i]=lut[data[i]];data[i+1]=lut[data[i+1]];data[i+2]=lut[data[i+2]];
 }
 return true;
}
function recoverLight(base,other){
  const {width:w,height:h,data:a}=base,b=other.data;
  if(w!==other.width||h!==other.height||w<100||h<100)return false;
  const white=(d,i)=>d[i]>=245&&d[i+1]>=245&&d[i+2]>=245;
  const left=Math.round(w*.16),top=Math.round(h*.16);
  // Exclude the soft halo around each saturated core from alignment scoring.
  // Never synthesize colours; only sample the corresponding pixel of the other frame.
  const cell=Math.max(4,Math.round(w/20)),cols=Math.ceil(w/cell),rows=Math.ceil(h/cell);
  const mask=new Uint8Array(cols*rows);
  for(let y=top;y<h-top;y+=cell)for(let x=left;x<w-left;x+=cell){
    let count=0;
    for(let v=y;v<Math.min(y+cell,h-top);v+=2)for(let u=x;u<Math.min(x+cell,w-left);u+=2){
      const i=4*(v*w+u);
      if(white(a,i)!==white(b,i))count++;
    }
    if(count<cell*cell*.06)continue;
    const cx=Math.floor((x-left)/cell),cy=Math.floor((y-top)/cell);
    for(let v=Math.max(0,cy-1);v<=cy+1&&v<rows;v++)
      for(let u=Math.max(0,cx-1);u<=cx+1&&u<cols;u++)mask[v*cols+u]=1;
  }
  const inHalo=(x,y)=>mask[Math.floor((y-top)/cell)*cols+Math.floor((x-left)/cell)];
  let used=0,diff=0,edges=0,bad=0,changed=0;
  for(let y=top;y<h-top;y+=2)for(let x=left;x<w-left;x+=2){
    const i=4*(y*w+x);
    if(white(a,i)||white(b,i)){
      if(white(a,i)&&Math.max(b[i],b[i+1],b[i+2])<228)changed++;
      continue;
    }
    if(inHalo(x,y))continue;
    const delta=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
    diff+=delta;used++;
    if(Math.abs(a[i+1]-a[i+5])>18||Math.abs(a[i+1]-a[i+4*w+1])>18){
      edges++;if(delta>26)bad++;
    }
  }
  if(used<w*h*.06||changed<used*.004||changed>w*h*.10||diff>used*9||edges<used*.006||bad>edges*.1)return false;
  let replaced=0;
  for(let y=top;y<h-top;y++)for(let x=left;x<w-left;x++){
    const i=4*(y*w+x);
    if(!inHalo(x,y)||white(b,i)||Math.min(b[i],b[i+1],b[i+2])>228)continue;
    if(!white(a,i)){
      if(Math.min(a[i],a[i+1],a[i+2])<145||
         Math.min(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2])<18)continue;
    }else{
      // Probe only unmodified rows ahead, to exclude thin text and white specks.
      if(!white(a,i+4*w)||!white(a,i+4)||!white(a,i+4*w+4))continue;
    }
    a[i]=b[i];a[i+1]=b[i+1];a[i+2]=b[i+2];replaced++;
  }
  return replaced>w*h*.002;
}
function preferFrame(old,next){
  if(!old)return true;
  if((old.advice==='ok')!==(next.advice==='ok'))return next.advice==='ok';
  if(old.spot&&!next.spot&&next.score>=old.score*.8)return true;
  if(!old.spot&&next.spot&&next.score<=old.score*1.25)return false;
  if(old.spot&&next.spot){
    if(next.spot.fraction<old.spot.fraction*.68&&next.score>=old.score*.85)return true;
    if(old.spot.fraction<next.spot.fraction*.68&&old.score>=next.score*.85)return false;
  }
  return next.score>old.score*1.05;
}
function frameQuality({data,width,height}){
  let light=0,white=0,detail=0;
  const stride=width*4;
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=y*stride+x*4;
    light+=(data[i]+2*data[i+1]+data[i+2])/4;
    if(Math.min(data[i],data[i+1],data[i+2])>=249)white++;
    const edge=Math.abs(4*data[i+1]-data[i-3]-data[i+5]-data[i-stride+1]-data[i+stride+1]);
    detail+=Math.min(80,Math.max(0,edge-12))**2;
  }
  const pixels=(width-2)*(height-2);
  const clipped=white/pixels;
  const advice=light/pixels<47?'dark':clipped>.055?'glare':detail/pixels<18?'soft':'ok';
  return {advice,score:detail*(1-clipped)**3};
}

const guidance={
  dark:'Trop sombre · ajoute de la lumière diffuse',
  glare:'Reflet possible · incline légèrement la carte',
  soft:'Peu de détails · stabilise le téléphone ou recule un peu',
  ok:'Aligne la carte avec les quatre coins'
};
let previewTimer,previousAdvice,adviceCount=0;
// The outline uses a small copy of the visible video. Only one sample may
// be in flight, and its reply cannot complete an identification request.
const outline=document.getElementById?.('outline');
let outlineTimer,outlineRequest=null,outlineSeq=0,outlineEpoch=0,lastVideoTime=-1;
function hideOutline(){
  if(!outline)return;
  if(!outline.hidden&&!busy&&track)hint.textContent=guidance[previousAdvice]||guidance.ok;
  outline.hidden=true;
  outline.removeAttribute('data-ready');
  guide.classList.remove('tracking');
}
function resetOutline(){
  outlineEpoch++;
  outlineRequest=null;
  hideOutline();
}
function getEngine(){
  if(!engine){
    language=undefined;
    const worker=new Worker('scanner/worker.js?jp=20261010&editions=1&glare=1&v=3111');
    engine=worker;
    worker.addEventListener?.('message',event=>{
      const m=event.data;
      if(m.type!=='outline'||engine!==worker||outlineRequest?.id!==m.token)return;
      const shot=outlineRequest;
      outlineRequest=null;
      if(!track||busy||library?.open||document.hidden||focusing||performance.now()<settleUntil||
         performance.now()-shot.time>400||shot.width!==video.clientWidth||shot.height!==video.clientHeight||
         !m.points){hideOutline();return}
      const ready=m.ready&&!blockedFrame;
      outline.querySelector('polygon').setAttribute('points',m.points.map(p=>[p.x*1000,p.y*1000].join(',')).join(' '));
      outline.dataset.ready=String(ready);
      outline.hidden=false;
      guide.classList.add('tracking');
      const message=blockedFrame?'Change de carte':ready?'✓ Prête à scanner':m.hint;
      if(hint.textContent!==message)hint.textContent=message;
    });
    worker.addEventListener?.('error',()=>{
      if(worker===engine&&!language){worker.terminate();engine=null;resetOutline();clearInterval(outlineTimer)}
    });
  }
  return engine;
}
function startOutline(){
  if(!outline)return;
  clearInterval(outlineTimer);resetOutline();lastVideoTime=-1;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  outlineTimer=setInterval(()=>{
    const now=performance.now();
    if(!track||busy||document.hidden||library?.open||focusing||now<settleUntil||video.readyState<2){
      if(!outline.hidden||outlineRequest)resetOutline();
      return;
    }
    if(outlineRequest&&outlineRequest.owner===engine){
      if(now-outlineRequest.time>400)hideOutline();
      return;
    }
    if(lastVideoTime===video.currentTime){
      if(now-lastFrameAt>400)hideOutline();
      return;
    }
    lastVideoTime=video.currentTime;lastFrameAt=now;
    try{
      const rect=video.getBoundingClientRect(),box=guide.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      const {x,y}=mapping(video.videoWidth,video.videoHeight,rect);
      const scale=Math.min(360/rect.width,480/rect.height);
      const w=Math.round(rect.width*scale),h=Math.round(rect.height*scale);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;resetOutline()}
      ctx.drawImage(video,x(rect.left),y(rect.top),x(rect.right)-x(rect.left),y(rect.bottom)-y(rect.top),0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h);
      const owner=getEngine(),id=++outlineSeq;
      outlineRequest={id,time:now,width:video.clientWidth,height:video.clientHeight,owner};
      const [left,top,cw,ch]=crop(video.videoWidth,video.videoHeight,rect,box);
      const sw=x(rect.right)-x(rect.left),sh=y(rect.bottom)-y(rect.top);
      const bounds=[(left-x(rect.left))/sw,(top-y(rect.top))/sh,(left+cw-x(rect.left))/sw,(top+ch-y(rect.top))/sh];
      owner.postMessage({type:'outline',token:id,epoch:outlineEpoch,now,pixels,bounds},[pixels.data.buffer]);
    }catch{clearInterval(outlineTimer);resetOutline()}
  },130);
  let lastFrameAt=0;
}
function startPreview(){
  startOutline();
  clearInterval(previewTimer);
  const sample=document.createElement('canvas');
  sample.width=120;sample.height=168;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  previousAdvice=null;
  let previousSpot=null;
  previewTimer=setInterval(()=>{
    if(library?.open||busy||!track||document.hidden||video.readyState<2){adviceCount=0;if(armed)clearSequence();return}
    try{
      const box=guide.getBoundingClientRect();
      const {x,y}=mapping(video.videoWidth,video.videoHeight,video.getBoundingClientRect());
      const dx=box.width*.08,dy=box.height*.08;
      const left=x(box.left+dx),top=y(box.top+dy);
      ctx.drawImage(video,left,top,x(box.right-dx)-left,y(box.bottom-dy)-top,0,0,120,168);
      const pixels=ctx.getImageData(0,0,120,168);
      const {advice}=frameQuality(pixels);
      const spot=highlight(pixels);
      const stable=spot&&previousSpot&&Math.hypot(spot.x-previousSpot.x,spot.y-previousSpot.y)<.28;
      previousSpot=spot;
      markGlare(stable?spot:null);
      observe(pixels,advice);
      adviceCount=advice===previousAdvice?adviceCount+1:1;
      previousAdvice=advice;
      if(!simulation&&!busy&&!focusing&&adviceCount>=5&&performance.now()>=retryAt&&
          (advice==='soft'||advice==='dark')){
        const modes=cameraCaps(track)[advice==='soft'?'focusMode':'exposureMode'];
        if(modes?.includes('single-shot')&&!modes.includes('continuous')){
          hint.textContent=advice==='soft'?'Mise au point en cours…':'Réglage de la lumière…';
          void requestFocus(track);
        }
      }
      if(outline&&!outline.hidden)return;
      if(!busy&&stable&&advice!=='dark'){
        hint.textContent='Reflet possible '+spot.zone+' · incline légèrement la carte';
      }else if(!busy&&adviceCount>=3&&hint.textContent!==guidance[advice])hint.textContent=guidance[advice];
    }catch{disarm('Aperçu indisponible · utilise le bouton manuel');clearInterval(previewTimer)}
  },320);
}
function waitFrame(ms){
  return new Promise(resolve=>{
    let id;
    const timer=setTimeout(()=>{
      if(id!=null)video.cancelVideoFrameCallback?.(id);
      resolve();
    },Math.min(ms,65));
    if(video.requestVideoFrameCallback){
      id=video.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve()});
    }
  });
}

async function captureCard(){
  const token=session,w=video.videoWidth,h=video.videoHeight;
  const area=crop(w,h,video.getBoundingClientRect(),guide.getBoundingClientRect());
  const [x,y,width,height]=area;
  const scale=Math.min(1,1800/Math.max(width,height));
  const best=document.createElement('canvas');
  best.width=Math.round(width*scale);
  best.height=Math.round(height*scale);
  const output=best.getContext('2d');
  const sample=document.createElement('canvas');
  sample.width=180;
  sample.height=252;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  let deadline=performance.now()+150;
  hint.textContent='Garde la carte immobile…';
  let winner=null,extra=null;
  for(let n=0;n<3||(!checkId&&winner?.spot&&n<6);n++){
    if(n){
      if(performance.now()>=deadline)break;
      await waitFrame(deadline-performance.now());
      if(token!==session)throw Error('Capture interrompue.');
      if(video.readyState<2||video.videoWidth!==w||video.videoHeight!==h||performance.now()>deadline)break;
    }
    let quality;
    try{
      ctx.drawImage(video,x+width*.2,y+height*.2,width*.6,height*.6,0,0,sample.width,sample.height);
      const patch=ctx.getImageData(0,0,sample.width,sample.height);
      quality=frameQuality(patch);
      quality.spot=highlight(patch);
      if(!n&&quality.spot&&!checkId)deadline+=130;
    }catch{
      if(!n)return [video,area];
      break;
    }
    // Keep the frame at shutter time when the difference is negligible.
    const better=preferFrame(winner,quality);
    if(!checkId&&winner?.spot&&quality.spot&&quality.advice!=='dark'&&quality.advice!=='soft'&&
       Math.hypot(winner.spot.x-quality.spot.x,winner.spot.y-quality.spot.y)>.12){
      if(!extra){
        extra=document.createElement('canvas');
        extra.width=best.width;extra.height=best.height;
      }
      const spare=extra.getContext('2d');
      if(better)spare.drawImage(best,0,0);
      else spare.drawImage(video,...area,0,0,best.width,best.height);
    }
    if(better){
      output.drawImage(video,...area,0,0,best.width,best.height);
      winner=quality;
    }
  }
  if(checkId&&winner&&winner.advice!=='ok')throw Error(guidance[winner.advice]+' · relance Auto');
  if(extra&&winner?.spot)companion=extra;
  return [best,[0,0,best.width,best.height]];
}
snap.onclick=()=>run(captureCard);
$('#album').onclick=()=>{if(batching){disarm();endSeries()}$('#file').click()};
$('#file').onchange=e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file)return;
  run(async()=>{
    const photo=new Image(),url=URL.createObjectURL(file);
    try{
      photo.src=url;
      await photo.decode();
      return [photo,[0,0,photo.naturalWidth,photo.naturalHeight]];
    }finally{URL.revokeObjectURL(url)}
  });
};
$('#again').onclick=()=>dialog.close();
retry.onclick=()=>{retrying=true;dialog.close()};
dialog.onclose=()=>{
  folio?.clear();
  if(!retrying){reset();return}
  retrying=false;
  void analyseStill();
};
controls();

if(document.getElementById?.('binder')){
 import('./folio.js?v=319').then(module=>{
  folio=module;
  folio.init(closeCamera,()=>lang.value==='auto'?lastDetected:lang.value);
  controls();
 }).catch(()=>{status.textContent='Interface indisponible. Recharge la page.'});
}
