// A printed number is a manual navigation aid, never an Auto decision.
function normalized(value){
 return String(value??'').toUpperCase().replace(/\s/g,'').replace(/(^|\/)([A-Z]*)0+(?=\d)/g,'$1$2');
}
export function matchingEditions(cards,input){
 const number=normalized(input);
 if(!/^[A-Z]*\d+[A-Z]?(?:\/[A-Z]*\d+)?$/.test(number))return [];
 return cards.flatMap((card,i)=>{
  const [id,total]=normalized(card.printedNumber||card.localId).split('/');
  if(!id)return [];
  const count=total||(card.setId==='cel25cc'?'':normalized(card.total));
  return number===id||(count&&number===id+'/'+count)?[i]:[];
 });
}
// On-demand comparison. Pixels stay in memory only while the result is open.
export function compareCards(preview,candidates,initial=0,onSelect=null){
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
 <div class="compare-zoom"><button type="button" class="left-number" style="width:auto;font-size:13px">Bas gauche</button><button type="button" class="right-number" style="width:auto;font-size:13px">Bas droit</button></div>
 <div class="compare-zoom" style="gap:8px"><button type="button" class="symbol" style="width:auto;font-size:13px" hidden>Logo sous l’illustration</button><button type="button" class="whole" style="width:auto;font-size:13px">Carte entière</button></div>
 <small>Vérifie le numéro, le logo et l’année sur les deux cartes.</small>
 <div class="lookup" hidden>
  <input type="search" aria-label="Numéro imprimé sur la carte" placeholder="N° imprimé, ex. 004/102" maxlength="24" style="box-sizing:border-box;width:100%;margin-top:10px;padding:10px;border:1px solid #525861;border-radius:10px;background:#101215;color:white;font-size:16px">
  <small role="status"></small>
 </div>
 <p class="edition" aria-live="polite"></p>
 <div class="compare-nav"><button type="button">Précédente</button><span></span><button type="button">Suivante</button></div>
 <button type="button" class="use" hidden style="width:100%;margin-top:12px;background:#bcff78;color:#101215;font-weight:650">Choisir cette édition</button>`;
 const $=s=>dialog.querySelector(s),all=s=>dialog.querySelectorAll(s);
 const canvas=$('canvas'),views=all('.viewport'),ref=views[1];
 canvas.width=preview.width;canvas.height=preview.height;
 canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(preview.data),preview.width,preview.height),0,0);
 const [prev,next]=all('.compare-nav button'),[minus,plus]=all('.compare-zoom button');
 let pos=initial,zoom=1,anchor=.5,vertical=1;
 const classic=c=>/^base[1-6]$/.test(c.setId);
 $('.symbol').hidden=!candidates.some(classic);
 $('.symbol').onclick=()=>{anchor=1;vertical=.56;scale(4)};
 $('.whole').onclick=()=>scale(1);
 $('.left-number').onclick=()=>{anchor=.055;vertical=1;scale(4)};
 $('.right-number').onclick=()=>{anchor=1;vertical=1;scale(4)};
 function scale(value){
  zoom=Math.min(4,Math.max(1,value));
  if(zoom===1){anchor=.5;vertical=1}
  $('.whole').disabled=zoom===1;
  dialog.style.setProperty('--magnification',zoom*100+'%');
  $('output').textContent=zoom+'×';
  minus.disabled=zoom===1;plus.disabled=zoom===4;
  for(const view of views){
   view.scrollLeft=(view.scrollWidth-view.clientWidth)*anchor;
   view.scrollTop=(view.scrollHeight-view.clientHeight)*vertical;
  }
 }
 function show(index){
  pos=index;
  const c=candidates[pos];
  const printed=c.printedNumber||c.localId||'';
  const display=/^\d+$/.test(printed)&&Number(c.total)>0&&c.setId!=='cel25cc'?printed+'/'+String(c.total).padStart(/^\d{3}$/.test(printed)?3:1,'0'):printed;
  $('.edition').textContent=[c.name,c.setName,c.id,display, c.referenceLang?.toUpperCase(),c.unverified?'Non vérifiée':''].filter(Boolean).join(' · ');
  $('.compare-nav span').textContent=(pos+1)+' / '+candidates.length;
  prev.disabled=pos===0;next.disabled=pos===candidates.length-1;
  ref.textContent='Image indisponible';
  if(!c.image)return;
  const img=new Image();
  img.alt=c.name;
  img.onload=()=>{
   if(ref.firstChild!==img)return;
   ref.scrollTop=(ref.scrollHeight-ref.clientHeight)*vertical;
   ref.scrollLeft=(ref.scrollWidth-ref.clientWidth)*anchor;
  };
  img.onerror=()=>{if(ref.firstChild===img)ref.textContent='Image indisponible'};
  ref.replaceChildren(img);
  img.src=c.image+(/\.(png|jpe?g|webp)$/i.test(c.image)?'':'/low.webp');
 }
 $('.exit').onclick=()=>dialog.close();
 const input=$('.lookup input'),notice=$('.lookup small'),use=$('.use');
 use.hidden=!onSelect||candidates.length<2;
 use.onclick=()=>{
  if(!onSelect||use.disabled)return;
  onSelect(pos);dialog.close();
 };
 $('.lookup').hidden=candidates.length<2;
 input.oninput=()=>{
  const hits=matchingEditions(candidates,input.value);
  use.disabled=!!input.value.trim()&&hits.length!==1;
  if(!input.value.trim()){notice.textContent='';show(initial);return}
  if(hits.length===1){
   show(hits[0]);
   notice.textContent='Une proposition correspond au numéro. Vérifie le logo et l’année.';
  }else{
   notice.textContent=hits.length?hits.length+' propositions possibles. Compare les logos.':'Aucun numéro correspondant parmi les propositions affichées.';
  }
 };
 function navigate(index){use.disabled=false;input.value='';notice.textContent='';show(index)}
 prev.onclick=()=>navigate(pos-1);next.onclick=()=>navigate(pos+1);
 minus.onclick=()=>scale(zoom-1);plus.onclick=()=>scale(zoom+1);
 dialog.onclose=()=>{canvas.width=0;dialog.remove()};
 document.body.append(dialog);
 dialog.showModal();
 show(pos);
 const first=candidates[pos];
 if(candidates.some((c,i)=>i!==pos&&c.name===first.name)){
  anchor=classic(first)?1:.055;
  scale(4);
 }else scale(1);
}
