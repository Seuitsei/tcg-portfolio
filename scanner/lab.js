const $=s=>document.querySelector(s);
const canvas=$('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
const go=$('#go'),stop=$('#stop'),lang=$('#lang'),state=$('#state'),bar=$('progress');
const examples={
 fr:['base1-4','fr/base/base1/4'],
 en:['base1-4','en/base/base1/4'],
 ja:['S12a-177','ja/S/S12a/177']
};
const tests=['Sans carte','Nette','Inclinée','Faible lumière','Reflet','Partiellement masquée'];
let active,seq=0;
function draw(mode,image){
 ctx.fillStyle='#414751';
 ctx.fillRect(0,0,540,720);
 if(!mode)return;
 ctx.save();
 ctx.translate(270,360);
 if(mode===2)ctx.rotate(.18);
 ctx.drawImage(image,-207,-289,414,578);
 if(mode===3){ctx.fillStyle='#0009';ctx.fillRect(-207,-289,414,578)}
 if(mode===4){
  const band=ctx.createLinearGradient(-115,0,75,60);
  band.addColorStop(0,'#fff0');band.addColorStop(.5,'#ffff');band.addColorStop(1,'#fff0');
  ctx.fillStyle=band;ctx.fillRect(-207,-289,414,578);
 }
 if(mode===5){ctx.fillStyle='#ab8165';ctx.fillRect(-207,128,172,161)}
 ctx.restore();
}
function request(job,type,data,transfer=[]){
 const id=++seq;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>fail('Délai dépassé'),type==='init'?180000:60000);
  function clean(){
   clearTimeout(timer);
   job.worker.onmessage=job.worker.onerror=job.worker.onmessageerror=null;
   job.cancel=null;
  }
  function fail(reason){clean();reject(Error(reason))}
  job.cancel=()=>fail('Arrêt demandé');
  job.worker.onerror=job.worker.onmessageerror=()=>fail('Moteur indisponible');
  job.worker.onmessage=({data:m})=>{
   if(m.type==='progress'){state.textContent=m.text;return}
   if(m.id!==id)return;
   if(m.type==='error'){fail(m.error);return}
   if(m.type==='result'){clean();resolve(m.result)}
  };
  try{job.worker.postMessage({id,type,...data},transfer)}catch{fail('Image illisible')}
 });
}
function score(mode,expected,result){
 const best=result.candidates?.[0]?.id;
 if(result.kind==='strong'&&(!mode||best!==expected))return ['wrong','Fausse identification forte'];
 if(!mode)return result.kind==='reject'?['ok','Rejet correct']:['uncertain','Proposition sur fond vide'];
 if(result.kind==='reject')return ['miss','Carte non reconnue'];
 if(best===expected)return ['ok',result.kind==='strong'?'Correcte · forte':'Correcte en tête · à confirmer'];
 return ['miss',result.candidates?.some(c=>c.id===expected)?'Carte présente parmi les alternatives':'Carte attendue absente en tête'];
}
function line(mode,ok,label,description){
 const row=document.createElement('article'),title=document.createElement(ok?'b':'em'),detail=document.createElement('small');
 title.textContent=tests[mode]+' · '+label;
 detail.textContent=description;
 row.append(title,detail);
 $('#rows').append(row);
}
function cancel(){
 if(!active)return;
 active.stopped=true;
 active.controller.abort();
 active.cancel?.();
 active.worker?.terminate();
}
stop.onclick=cancel;
window.addEventListener('pagehide',cancel);
go.onclick=async()=>{
 if(active)return;
 const job=active={controller:new AbortController()};
 const [expected,path]=examples[lang.value];
 go.hidden=lang.disabled=true;stop.hidden=false;
 $('#rows').replaceChildren();bar.value=0;
 $('#result').textContent='Référence attendue · '+expected;
 draw(0);state.textContent='Préparation du moteur…';
 let ok=0,wrong=0,skipped=0,photo;
 try{
  job.worker=new Worker('scanner/worker.js?jp=20261010&v=2.4');
  const summary=await request(job,'init',{lang:lang.value});
  $('#result').textContent=summary.count+' entrées · référence '+expected;
  for(let mode=0;mode<tests.length;mode++){
   if(job.stopped)break;
   if(mode===1){
    state.textContent='Chargement de la référence…';
    const timer=setTimeout(()=>job.controller.abort(),20000);
    try{
     const r=await fetch('https://assets.tcgdex.net/'+path+'/low.webp',{signal:job.controller.signal});
     if(!r.ok)throw Error('Image non disponible');
     photo=await createImageBitmap(await r.blob());
    }catch{
     if(!job.stopped){
      skipped=tests.length-1;
      line(mode,false,'Référence indisponible','Les cinq essais avec carte sont ignorés. Vérifie la connexion au catalogue TCGdex.');
     }
     break;
    }finally{clearTimeout(timer)}
   }
   if(job.stopped)break;
   state.textContent=(mode+1)+' / '+tests.length+' · '+tests[mode];
   draw(mode,photo);
   const image=ctx.getImageData(0,0,540,720),start=performance.now();
   const result=await request(job,'analyse',{image,manual:true,alreadyCropped:false,independent:true},[image.data.buffer]);
   const [key,label]=score(mode,expected,result);
   if(key==='ok')ok++;
   if(key==='wrong')wrong++;
   line(mode,key==='ok',label,[result.candidates?.[0]?.id,Math.round(performance.now()-start)+' ms',result.reason].filter(Boolean).join(' · '));
   if(result.preview?.data&&result.candidates?.length){
    const button=document.createElement('button');
    button.className='compare-action';
    button.textContent='Comparer les images';
    button.onclick=async()=>{
     try{
      const {compareCards}=await import('./compare.js?v=1');
      if(button.isConnected)compareCards(result.preview,result.candidates);
     }catch{button.textContent='Comparaison indisponible · réessayer'}
    };
    $('#rows').lastElementChild.append(button);
   }
   bar.value=mode+1;
  }
  state.textContent=job.stopped?'Tests arrêtés':skipped?'Tests incomplets':'Tests terminés';
  $('#result').textContent=ok+' / '+bar.value+' résultats attendus · '+wrong+' erreur(s) forte(s) · '+(tests.length-bar.value)+' non exécuté(s)';
 }catch(e){state.textContent=job.stopped?'Tests arrêtés':'Test interrompu · '+e.message}
 finally{
  photo?.close();
  job.worker?.terminate();
  active=null;go.hidden=lang.disabled=false;stop.hidden=true;
 }
};
