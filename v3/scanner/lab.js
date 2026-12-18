const $=s=>document.querySelector(s);
const canvas=$('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
const go=$('#go'),stop=$('#stop'),lang=$('#lang'),state=$('#state'),bar=$('progress');
const challenge=new URLSearchParams(location.search).get('series')==='2';
const extraSeries={
 fr:['swsh/swsh4/12','base/base2/12','sv/sv03.5/012'],
 en:['swsh/swsh4/12','base/base2/12','sv/sv03.5/012'],
 ja:['SV/SV2a/012','S/S11/012','SV/SV1S/012']
};
if(challenge){
 $('#batch').parentElement.hidden=true;
 $('#state').textContent='Deuxième lot · 3 cartes, 22 essais';
 $('#series').href='scanner-test.html';
 $('#series').textContent='Retour au lot principal';
 $('progress').max=22;
}
const examples={
 fr:['base1-4','fr/base/base1/4'],
 en:['base1-4','en/base/base1/4'],
 ja:['S12a-177','ja/S/S12a/177']
};
function reportRow(mode,expected,result,elapsed){
 const [verdict]=score(mode,expected,result);
 return {view:tests[mode],expected:mode?expected:null,verdict,kind:result.kind,
  ids:(result.candidates||[]).map(c=>c.id),ms:Math.round(elapsed),
  unavailable:result.unavailable||0,reason:result.reason||''};
}
function offerReport(report){
 const button=$('#report');
 button.hidden=!report.rows.length;
 button.onclick=()=>{
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  link.download='scanner-'+report.version+'-'+report.language+'-'+report.series+'.json';
  link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 };
}
const tests=['Sans carte','Nette','Inclinée','Faible lumière','Reflet','Partiellement masquée','Flou léger','Flou marqué'];
let active,seq=0;
function draw(mode,image){
 ctx.fillStyle='#414751';
 ctx.fillRect(0,0,540,720);
 if(!mode)return;
 ctx.save();
 ctx.translate(270,360);
 if(mode===2)ctx.rotate(challenge?-.21:.18);
 ctx.drawImage(image,-207,-289,414,578);
 if(mode===3){ctx.fillStyle='#0009';ctx.fillRect(-207,-289,414,578)}
 if(mode===4){
  const band=challenge?ctx.createLinearGradient(-30,-98,48,120):ctx.createLinearGradient(-115,0,75,60);
  band.addColorStop(0,'#fff0');band.addColorStop(.5,'#ffff');band.addColorStop(1,'#fff0');
  ctx.fillStyle=band;ctx.fillRect(-207,-289,414,578);
 }
 if(mode===5){ctx.fillStyle='#ab8165';ctx.fillRect(-207,128,172,161)}
 ctx.restore();
 // Two separable box passes. Identical pixel radius on browsers without Canvas filters.
 if(mode>=6){
  const frame=ctx.getImageData(0,0,540,720),a=frame.data,b=new Uint8ClampedArray(a.length);
  const radius=mode===6?2:6;
  function pass(src,dst,n,lines,step,stride){
   for(let l=0;l<lines;l++)for(let c=0;c<4;c++){
    const offset=l*stride+c,at=x=>src[offset+Math.max(0,Math.min(n-1,x))*step];
    let sum=0;
    for(let i=-radius;i<=radius;i++)sum+=at(i);
    for(let x=0;x<n;x++){
     dst[offset+x*step]=sum/(2*radius+1);
     sum+=at(x+radius+1)-at(x-radius);
    }
   }
  }
  for(let i=0;i<2;i++){pass(a,b,540,720,4,2160);pass(b,a,720,540,2160,4)}
  ctx.putImageData(frame,0,0);
 }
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
 $("#metrics").hidden=true;
 const job=active={controller:new AbortController()};
 const batch=$('#batch'),locale=lang.value;
 const report={version:'3.1.4',protocol:'v31-7',engine:'3.1.4',browser:navigator.userAgent,series:challenge?'additional':batch.checked?'extended':'quick',language:locale,source:'TCGdex / vues simulées',started:new Date().toISOString(),rows:[]};
 $('#report').hidden=true;
 const paths=locale==='ja'?['S/S12a/001','S/S12a/050','S/S12a/100','S/S12a/150','S/S12a/200']:
   ['base/base1/5','base/base1/25','xy/g1/3','xy/xy2/1','sv/sv02/004','sv/sv04.5/001','swsh/swsh1/1','sv/sv01/001'];
 const cards=challenge?[]:[examples[locale]];
 if(challenge||batch.checked)for(const path of (challenge?extraSeries[locale]:paths)){
  const [,set,num]=path.split('/');
  cards.push([set+'-'+num,locale+'/'+path]);
 }
 go.hidden=lang.disabled=batch.disabled=true;stop.hidden=false;
 $('#rows').replaceChildren();bar.value=0;bar.max=1+cards.length*(tests.length-1);
 $('#result').textContent='Préparation de '+cards.length+' référence(s)';
 draw(0);state.textContent='Préparation du moteur…';
 let ok=0,wrong=0,strong=0,seen=0,skipped=0,photo,blank=false;
 try{
  job.worker=new Worker('scanner/worker.js?jp=20261010&editions=1&glare=1&v=314');
  const initStart=performance.now();
  const summary=await request(job,'init',{lang:locale});
  report.initMs=Math.round(performance.now()-initStart);report.catalog=summary.count;
  $('#result').textContent=summary.count+' entrées';
  for(const [index,[expected,path]] of cards.entries()){
   if(job.stopped)break;
   photo?.close();photo=null;
   for(let mode=index?1:0;mode<tests.length;mode++){
    if(job.stopped)break;
    if(mode===1){
     state.textContent='Chargement de '+expected+'…';
     job.controller=new AbortController();
     const timer=setTimeout(()=>job.controller.abort(),20000);
     try{
      const r=await fetch('https://assets.tcgdex.net/'+path+'/low.webp',{signal:job.controller.signal});
      if(!r.ok)throw Error('Image non disponible');
      photo=await createImageBitmap(await r.blob());
     }catch{
      if(!job.stopped){
       report.rows.push({expected,verdict:'skipped',views:tests.slice(1)});
       skipped+=tests.length-1;
       bar.value+=tests.length-1;
       line(mode,false,expected+' · Référence indisponible','Sept essais ignorés.');
      }
      break;
     }finally{clearTimeout(timer)}
    }
    if(job.stopped)break;
    state.textContent=expected+' · '+(bar.value+1)+' / '+bar.max+' · '+tests[mode];
    draw(mode,photo);
    const image=ctx.getImageData(0,0,540,720),start=performance.now();
    const result=await request(job,'analyse',{image,manual:true,alreadyCropped:false,independent:true},[image.data.buffer]);
    const row=reportRow(mode,expected,result,performance.now()-start);
    report.rows.push(row);
    const [key,label]=score(mode,expected,result);
    if(mode){
     seen++;
     if(key==='ok'){ok++;if(result.kind==='strong')strong++}
    }else blank=key==='ok';
    if(key==='wrong')wrong++;
    line(mode,key==='ok',mode?expected+' · '+label:label,[result.candidates?.[0]?.id,row.ms+' ms',result.reason].filter(Boolean).join(' · '));
    if(result.preview?.data&&result.candidates?.length){
     const button=document.createElement('button');
     button.className='compare-action';
     button.textContent='Comparer les images';
     button.onclick=async()=>{
      try{
       const {compareCards}=await import('./compare.js?v=314');
       if(button.isConnected)compareCards(result.preview,result.candidates);
      }catch{button.textContent='Comparaison indisponible · réessayer'}
     };
     $('#rows').lastElementChild.append(button);
    }
    bar.value++;
   }
  }
  state.textContent=job.stopped?'Tests arrêtés':skipped?'Tests incomplets':'Tests terminés';
  $('#result').textContent=ok+' / '+seen+' vues avec la bonne carte en tête · '+strong+' fortes correctes · '+wrong+' erreurs fortes · fond vide '+(blank?'rejeté':'à vérifier')+' · '+(skipped+bar.max-bar.value)+' non exécuté(s)';
 }catch(e){state.textContent=job.stopped?'Tests arrêtés':'Test interrompu · '+e.message}
 finally{
  report.status=state.textContent;
  report.planned=bar.max;
  report.notRun=skipped+bar.max-bar.value;
  offerReport(report);
  present(report);
  photo?.close();
  job.worker?.terminate();
  active=null;go.hidden=lang.disabled=batch.disabled=false;stop.hidden=true;
 }
};

import {summarize,compare} from './metrics.js?v=310';
function present(report){
 const box=$('#metrics'),s=summarize(report);
 box.hidden=false;
 const ms=x=>x===null?'—':x.toLocaleString('fr-FR')+' ms';
 $('#totals').textContent='Dans les 3 premières propositions : '+s.top3+' / '+s.count+
  ' · Médiane : '+ms(s.median)+' · 95ᵉ percentile : '+ms(s.p95)+' · Initialisation : '+ms(report.initMs??null);
 $('#groups').replaceChildren();
 for(const v of s.views){
  const row=document.createElement('tr');
  for(const label of [v.view,v.first+' / '+v.count,ms(v.median)]){
   const cell=document.createElement('td');cell.textContent=label;row.append(cell)
  }
  $('#groups').append(row)
 }
 $('#compareFile').value='';
 $('#delta').textContent=s.incomplete?'Test incomplet. Comparaison désactivée.':'';
 $('#compareFile').disabled=!!s.incomplete;
 $('#compareFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
   if(file.size>2000000)throw Error('Fichier trop volumineux.');
   const {before,after,changes}=compare(JSON.parse(await file.text()),report);
   const transition=(name,k)=>name+' '+before[k]+' → '+after[k];
   $('#delta').textContent=[transition('En tête','first'),transition('Fortes correctes','strong'),transition('Erreurs fortes','falseStrong'),
    transition('Vues avec références indisponibles','unavailable'),transition('Médiane (ms)','median'),
    transition('95ᵉ percentile (ms)','p95'),...changes].join('\n');
  }catch(err){$('#delta').textContent=err instanceof SyntaxError?'JSON invalide.':err.message}
 };
}
