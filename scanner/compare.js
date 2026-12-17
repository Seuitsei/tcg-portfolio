// On-demand comparison. Pixels stay in memory only while the result is open.
export function compareCards(preview,candidates,initial=0){
 if(!preview?.data||!candidates.length)return;
 const dialog=document.createElement('dialog');
 dialog.className='compare-dialog';
 dialog.setAttribute('aria-label','Comparaison des éditions');
 dialog.innerHTML=`
 <div class="compare-head"><strong>Comparer les éditions</strong><button type="button" class="exit">Fermer</button></div>
 <div class="panels">
  <div>Capture redressée<div class="viewport"><canvas></canvas></div></div>
  <div>Référence<div class="viewport"><span></span></div></div>
 </div>
 <div class="compare-zoom"><button type="button" aria-label="Réduire">−</button><output>1×</output><button type="button" aria-label="Agrandir">+</button></div>
 <small>Compare le logo, le numéro et l’année. Après agrandissement, fais défiler chaque image séparément.</small>
 <p class="edition" aria-live="polite"></p>
 <div class="compare-nav"><button type="button">Précédente</button><span></span><button type="button">Suivante</button></div>`;
 const $=s=>dialog.querySelector(s),all=s=>dialog.querySelectorAll(s);
 const canvas=$('canvas'),views=all('.viewport'),ref=views[1];
 canvas.width=preview.width;canvas.height=preview.height;
 canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(preview.data),preview.width,preview.height),0,0);
 const [prev,next]=all('.compare-nav button'),[minus,plus]=all('.compare-zoom button');
 let pos=initial,zoom=1;
 function scale(value){
  zoom=Math.min(4,Math.max(1,value));
  dialog.style.setProperty('--magnification',zoom*100+'%');
  $('output').textContent=zoom+'×';
  minus.disabled=zoom===1;plus.disabled=zoom===4;
  for(const view of views){
   view.scrollLeft=(view.scrollWidth-view.clientWidth)/2;
   view.scrollTop=view.scrollHeight-view.clientHeight;
  }
 }
 function show(index){
  pos=index;
  const c=candidates[pos];
  $('.edition').textContent=[c.name,c.setName,c.id,c.printedNumber,c.referenceLang?.toUpperCase(),c.unverified?'Non vérifiée':''].filter(Boolean).join(' · ');
  $('.compare-nav span').textContent=(pos+1)+' / '+candidates.length;
  prev.disabled=pos===0;next.disabled=pos===candidates.length-1;
  ref.textContent='Image indisponible';
  if(!c.image)return;
  const img=new Image();
  img.alt=c.name;
  img.onload=()=>{
   if(ref.firstChild!==img)return;
   ref.scrollTop=ref.scrollHeight-ref.clientHeight;
   ref.scrollLeft=(ref.scrollWidth-ref.clientWidth)/2;
  };
  img.onerror=()=>{if(ref.firstChild===img)ref.textContent='Image indisponible'};
  ref.replaceChildren(img);
  img.src=c.image+(/\.(png|jpe?g|webp)$/i.test(c.image)?'':'/low.webp');
 }
 $('.exit').onclick=()=>dialog.close();
 prev.onclick=()=>show(pos-1);next.onclick=()=>show(pos+1);
 minus.onclick=()=>scale(zoom-1);plus.onclick=()=>scale(zoom+1);
 dialog.onclose=()=>{canvas.width=0;dialog.remove()};
 document.body.append(dialog);
 dialog.showModal();
 show(pos);scale(1);
}
