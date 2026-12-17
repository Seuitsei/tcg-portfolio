import {configureCamera,cameraConstraints} from './camera.js';

const $=s=>document.querySelector(s);
const video=$('video'), still=$('#still'), guide=$('#guide'), tools=$('.tools');
const start=$('#start'), snap=$('#snap'), stop=$('#stop'), torch=$('#torch');
const lang=$('#lang'), hint=$('#hint'), status=$('#status'), dialog=$('dialog');
let stream, track, session=0, busy=false, opening=false, focusTimer;
const cancel=$('#cancel'),retry=$('#retry'),idleStatus=status.textContent;
let engine, language, seq=0, abortRequest, retrying=false;
function pending(active){
  cancel.hidden=!active;
  snap.hidden=active;
  $('#view').setAttribute('aria-busy',String(active));
}
cancel.onclick=()=>abortRequest?.();

function controls(){
  start.hidden=!!stream||busy;
  start.disabled=opening;
  stop.disabled=!stream;
  snap.disabled=busy||!track||video.readyState<2;
  lang.disabled=$('#album').disabled=busy||opening;
  $('#grid').disabled=busy;
  torch.disabled=busy||!track?.getCapabilities?.().torch;
  tools.hidden=busy||!track||!tools.childElementCount;
}
function closeCamera(){
  clearInterval(previewTimer);
  session++;
  stream?.getTracks().forEach(t=>t.stop());
  stream=track=null;
  opening=false;
  video.srcObject=null;
  torch.setAttribute('aria-pressed','false');
  tools.replaceChildren();
  $('#reticle').hidden=true;
  if(!busy)hint.textContent='Une seule carte, bien éclairée';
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
    if(!navigator.mediaDevices?.getUserMedia)throw Error('HTTPS requis');
    const source=await navigator.mediaDevices.getUserMedia(cameraConstraints());
    if(token!==session){source.getTracks().forEach(t=>t.stop());return}
    stream=source;
    video.srcObject=source;
    const [active]=source.getVideoTracks();
    active.onended=()=>{if(token===session)closeCamera()};
    await video.play();
    if(token!==session)return;
    await configureCamera(active,()=>session===token);
    if(token!==session)return;
    track=active;
    const range=active.getCapabilities?.().zoom;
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
    hint.textContent='Aligne la carte avec les quatre coins';
  }catch(e){
    if(token!==session)return;
    closeCamera();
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
  try{
    await active.applyConstraints({advanced:[change]});
    if(active!==track)return;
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
  const dx=box.width*.1,dy=box.height*.1;
  const left=x(Math.max(rect.left,box.left-dx)),top=y(Math.max(rect.top,box.top-dy));
  return [left,top,x(Math.min(rect.right,box.right+dx))-left,y(Math.min(rect.bottom,box.bottom+dy))-top];
}
$('#view').onclick=async e=>{
  if(!track||busy||e.target.closest('button,.tools'))return;
  adviceCount=0;
  const active=track,rect=video.getBoundingClientRect();
  if(!navigator.mediaDevices.getSupportedConstraints?.().pointsOfInterest){
    hint.textContent='Mise au point tactile indisponible dans ce navigateur';
    return;
  }
  const {x,y}=mapping(video.videoWidth,video.videoHeight,rect);
  const point={x:x(e.clientX)/video.videoWidth,y:y(e.clientY)/video.videoHeight};
  try{
    await active.applyConstraints({advanced:[{pointsOfInterest:[point]}]});
    if(active!==track||busy)return;
    const mark=$('#reticle');
    mark.style.left=e.clientX-rect.left+'px';
    mark.style.top=e.clientY-rect.top+'px';
    mark.hidden=false;
    clearTimeout(focusTimer);
    focusTimer=setTimeout(()=>mark.hidden=true,900);
    hint.textContent='Zone de mise au point demandée';
  }catch{hint.textContent='Mise au point tactile indisponible'}
};

function request(type,data,transfer=[]){
  const id=++seq,worker=engine;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>fail('Délai dépassé. Vérifie ta connexion.'),type==='init'?180000:60000);
    abortRequest=()=>fail('Analyse annulée.',true);
    function done(){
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
      if(m.type==='progress'){status.textContent=m.text;return}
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
async function scan(){
  pending(true);
  retry.hidden=true;
  hint.textContent='Analyse de la carte…';
  // Read a fresh buffer for every attempt. The worker takes ownership of it.
  const image=still.getContext('2d').getImageData(0,0,still.width,still.height);
  if(!engine||language!==lang.value){
    engine?.terminate();
    engine=new Worker('scanner/worker.js?jp=20261010');
    language=lang.value;
    hint.textContent='Préparation du catalogue…';
    status.textContent='Chargement des références…';
    await request('init',{lang:language});
  }
  hint.textContent='Analyse de la carte…';
  status.textContent='Recherche des correspondances…';
  const before=performance.now();
  const result=await request('analyse',{image,manual:true,alreadyCropped:false,independent:true},[image.data.buffer]);
  const elapsed=Math.round(performance.now()-before);
  $('#title').textContent=({strong:'Correspondance forte',candidates:'À confirmer',reject:'Carte non reconnue'})[result.kind]||'Résultat';
  $('#detail').textContent=[result.reason,elapsed+' ms hors initialisation',language==='ja'?'Catalogue japonais partiel':''].filter(Boolean).join(' · ');
  const list=$('#list');
  list.replaceChildren();
  if(result.kind!=='reject')for(const c of (result.candidates||[]).slice(0,3)){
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
    meta.textContent=[c.setName||c.setId,c.printedNumber||c.localId,c.unverified?'Référence non vérifiée':'',c.referenceLang&&c.referenceLang!==language?'Image de référence en '+c.referenceLang.toUpperCase():''].filter(Boolean).join(' · ');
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
  dialog.showModal();
}
function reset(){
  busy=false;
  still.hidden=true;
  still.width=still.height=0;
  guide.hidden=false;
  hint.textContent=track?'Aligne la carte avec les quatre coins':'Une seule carte, bien éclairée';
  status.textContent=idleStatus;
  controls();
}
async function run(getSource){
  if(busy)return;
  busy=true;
  controls();
  try{
    const [source,area]=await getSource();
    freeze(source,area);
    await analyseStill();
  }catch(error){
    reset();
    hint.textContent=error.message||'Photo illisible. Réessaie.';
  }
}
// Sample the guide interior. These are capture hints, never recognition gates.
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
function startPreview(){
  clearInterval(previewTimer);
  const sample=document.createElement('canvas');
  sample.width=120;sample.height=168;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  previousAdvice=null;
  previewTimer=setInterval(()=>{
    if(busy||!track||document.hidden||video.readyState<2){adviceCount=0;return}
    try{
      const box=guide.getBoundingClientRect();
      const {x,y}=mapping(video.videoWidth,video.videoHeight,video.getBoundingClientRect());
      const dx=box.width*.08,dy=box.height*.08;
      const left=x(box.left+dx),top=y(box.top+dy);
      ctx.drawImage(video,left,top,x(box.right-dx)-left,y(box.bottom-dy)-top,0,0,120,168);
      const {advice}=frameQuality(ctx.getImageData(0,0,120,168));
      adviceCount=advice===previousAdvice?adviceCount+1:1;
      previousAdvice=advice;
      if(adviceCount>=3&&hint.textContent!==guidance[advice])hint.textContent=guidance[advice];
    }catch{clearInterval(previewTimer)}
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
  const deadline=performance.now()+150;
  hint.textContent='Garde la carte immobile…';
  let high=-1;
  for(let n=0;n<3;n++){
    if(n){
      if(performance.now()>=deadline)break;
      await waitFrame(deadline-performance.now());
      if(token!==session)throw Error('Capture interrompue.');
      if(video.readyState<2||video.videoWidth!==w||video.videoHeight!==h||performance.now()>deadline)break;
    }
    let score;
    try{
      ctx.drawImage(video,x+width*.15,y+height*.15,width*.7,height*.7,0,0,sample.width,sample.height);
      score=frameQuality(ctx.getImageData(0,0,sample.width,sample.height)).score;
    }catch{
      if(!n)return [video,area];
      break;
    }
    // Keep the frame at shutter time when the difference is negligible.
    if(score>high*1.05){
      output.drawImage(video,...area,0,0,best.width,best.height);
      high=score;
    }
  }
  return [best,[0,0,best.width,best.height]];
}
snap.onclick=()=>run(captureCard);
$('#album').onclick=()=>$('#file').click();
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
  if(!retrying){reset();return}
  retrying=false;
  void analyseStill();
};
controls();
