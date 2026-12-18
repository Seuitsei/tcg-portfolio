import {locale,euros,photo,identity,options,fetchJSON,lookup,links,addPoint,total} from './market-v3.js?v=3';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const key='tcgPortfolio:3',uid=()=>crypto.randomUUID();
const pretty=d=>new Date(d+'T00:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'});
let serial=0,searchSerial=0,current='capture',stop,language,timer;
function read(){
 const raw=localStorage.getItem(key);
 const db=raw===null?{cards:[],history:{}}:JSON.parse(raw);
 if(!Array.isArray(db.cards)||!db.history||typeof db.history!=='object'||Array.isArray(db.history))throw Error();
 return db;
}
function write(edit){
 try{
  const db=read();edit(db);localStorage.setItem(key,JSON.stringify(db));
  return true;
 }catch{toast('Enregistrement impossible. Vérifie le stockage ou recharge le classeur.');return false}
}
function toast(text){
 clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=text;
 timer=setTimeout(()=>$('toast').hidden=true,3500);
}
function thumbnail(c){
 const url=photo(c);
 return url?'<img loading="lazy" alt="" src="'+esc(url)+'">':'<span class="placeholder">TCG</span>';
}
function meta(c){
 const number=String(c.printedNumber||c.localId||c.id.split('-').pop());
 const display=/^\d+$/.test(number)&&Number(c.total)>0&&c.setId!=='cel25cc'?number+'/'+String(c.total).padStart(/^\d{3}$/.test(number)?3:1,'0'):number;
 return [locale[c.lang],c.setName||c.setId||c.id.split('-').slice(0,-1).join('-'),display].filter(Boolean).join(' · ')}
function tile(c,price='',note=''){
 const button=document.createElement('button');button.className='tile';
 button.innerHTML=thumbnail(c)+'<span>'+esc(c.name)+'<small>'+esc(meta(c))+'</small><small>'+esc(note)+'</small></span><strong>'+esc(price||'›')+'</strong>';
 return button;
}
function history(rows){
 if(!rows.length)return '<p class="muted">Les premières cotes datées apparaîtront ici.</p>';
 const vals=rows.map(r=>r.price),low=Math.min(...vals),high=Math.max(...vals);
 const start=Date.parse(rows[0].date),span=Date.parse(rows.at(-1).date)-start||1;
 const points=rows.map(r=>[8+284*(Date.parse(r.date)-start)/span,high===low?40:71-61*(r.price-low)/(high-low)]);
 const graph=rows.length>1?'<svg class="trend" viewBox="0 0 300 82" aria-label="Évolution des cotes" role="img"><polyline points="'+points.map(p=>p.join(',')).join(' ')+'"/>'+points.map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="2"/>').join('')+'</svg>':'';
 return graph+'<div class="points">'+rows.slice().reverse().map(r=>'<div>'+esc(pretty(r.date))+'<strong>'+euros(r.price)+'</strong></div>').join('')+'</div>';
}
export function camera(active,busy,opening){
 $('capture').classList.toggle('idle',!active&&!busy&&!opening);
 for(const id of ['scanTab','binderTab','searchTab'])$(id).disabled=busy||opening;
}
export function clear(){serial++}
function tab(id){
 if(current==='capture'&&id!=='capture')stop();
 if(id==='discover'&&current==='capture'&&!$('term').value&&$('searchLang').value!==language()){
  $('searchLang').value=language();$('searchLang').onchange();
 }
 current=id;
 for(const [page,button] of [['capture','scanTab'],['binder','binderTab'],['discover','searchTab']]){
  $(page).hidden=page!==id;
  if(page===id)$(button).setAttribute('aria-current','page');else $(button).removeAttribute('aria-current');
 }
 if(id==='binder')render();
 window.scrollTo(0,0);
}
function show(c){
 $('sheet').showModal();$('sheet').scrollTop=0;
 detail($('content'),c,()=>$('sheet').close());
}
export function result(list,cards,lang,close,batch=false){
 const input=document.createElement('select'),box=document.createElement('div');
 input.setAttribute('aria-label','Carte proposée');input.className='pick';
 cards.forEach((c,i)=>input.add(new Option((i+1)+'. '+c.name+' · '+meta({...c,lang})+(c.unverified?' · à vérifier':''),String(i))));
 if(cards.length>1)list.prepend(input);
 list.append(box);
 input.onchange=()=>detail(box,{...cards[input.selectedIndex],lang},close,batch);
 input.onchange();
}
function detail(root,c,close,batch=false){
 const token=++serial;
 let data,choices=[],choice,loaded=false;
 const editing=!!c.uid;
 root.innerHTML=`<div class="identity">${thumbnail(c)}<div><small class="meta"></small><h2>${esc(c.name)}</h2><strong class="quote" aria-live="polite">…</strong><small class="caption">Recherche de la cote…</small></div></div>
 <div class="variant"></div><div class="source"></div><div class="links"></div>
 <div class="duplicate" hidden><span></span><label><input type="checkbox"> Ajouter un autre exemplaire</label></div>
 <form class="save"><label>Quantité<input name="qty" type="number" min="1" max="999" required value="${esc(c.qty||1)}"></label><label>Achat unitaire (€)<input name="cost" inputmode="decimal" placeholder="Facultatif" value="${esc(c.buy??'')}"></label>
 <div class="error" role="alert"></div><button class="primary">${editing?'Enregistrer':batch?'Ajouter et continuer':'Ajouter au classeur'}</button></form>
 <details ${editing?'open':''}><summary>Historique des prix</summary><div class="history"></div></details>
 ${editing?'<button class="remove">Retirer du classeur</button>':''}`;
 const at=s=>root.querySelector(s),form=at('form');
 const item={...c};
 const warning=at('.duplicate'),confirmCopy=at('.duplicate input');
 let warned='';
 function duplicates(db,record){
  if(editing)return true;
  const own=db.cards.filter(x=>x.lang===record.lang&&x.id===record.id);
  const same=own.filter(x=>identity(x)===identity(record));
  const count=rows=>rows.reduce((n,x)=>n+Number(x.qty||1),0);
  const signature=JSON.stringify([identity(record),count(own),count(same)]);
  if(signature!==warned){warned=signature;confirmCopy.checked=false}
  warning.hidden=!own.length;
  const requireCopy=!!same.length||own.some(x=>!x.variant||!record.variant);
  at('.duplicate label').hidden=!requireCopy;
  at('.duplicate span').textContent='Déjà au classeur · '+count(own)+' au total'+(same.length&&record.variant?' dont '+count(same)+' avec cette finition':requireCopy?' · finition à vérifier':' · autre finition');
  return !requireCopy||confirmCopy.checked;
 }
 function update(){
  at('.error').textContent='';
  const version=choice?.key??c.variant??'';
  const record={...item,variant:version};
  const dated=choice?.price&&choice.date;
  let rows=[];
  try{
   if(editing&&version===c.variant&&dated){
    if(!write(db=>{if(db.cards.some(x=>x.uid===c.uid&&identity(x)===identity(record)))addPoint(db,record,choice)}))
     at('.error').textContent='Impossible de conserver ce relevé.';
    if(current==='binder')render();
   }
   const db=read();
   duplicates(db,record);
   rows=db.history[identity(record)]||[];
  }catch{at('.error').textContent='Stockage local inaccessible.'}
  const cached=rows.at(-1);
  const recent=cached&&(!choice?.price||cached.date>choice.date);
  const rate=recent?cached.price:choice?.price;
  const stamp=recent?cached.date:choice?.date;
  at('.meta').textContent=meta(item);
  at('.quote').textContent=(!loaded&&!rate)?'…':euros(rate);
  at('.caption').textContent=rate?(recent?'Dernière cote enregistrée':'Tendance Cardmarket'):(loaded?'Cote indisponible':'Recherche de la cote…');
  if(choices.length>1&&!choice&&!c.variant){
   const prices=choices.map(v=>v.price).filter(n=>n>0);
   if(prices.length)at('.quote').textContent=(Math.min(...prices)===Math.max(...prices)?'':'Dès ')+euros(Math.min(...prices));
   at('.caption').textContent='Choisis la finition pour vérifier la cote.';
  }
  const [cm,ebay]=links(item,choice);
  at('.links').innerHTML='<a target="_blank" rel="noopener noreferrer" href="'+esc(cm)+'">Cardmarket</a><a target="_blank" rel="noopener noreferrer" href="'+esc(ebay)+'">Ventes eBay</a>';
  at('.source').textContent=[choice?.avg?'Moy. 30 j · '+euros(choice.avg):'',stamp?pretty(stamp)+(Date.now()-Date.parse(stamp)>7*86400000?' (ancienne)':''):'',rate?'Prix indicatif via TCGdex, langues et états confondus.':''].filter(Boolean).join(' · ');
  at('.history').innerHTML=history(rows);
  if(!editing&&dated&&!rows.length)at('.history').textContent='Le premier relevé sera conservé dès l’ajout au classeur.';
 }
 function variants(){
  const field=at('.variant');field.replaceChildren();
  const select=document.createElement('select');select.setAttribute('aria-label','Variante de la carte');
  const saved=c.variant?choices.findIndex(v=>v.key===c.variant):-1;
  if(choices.length>1||c.variant&&saved===-1){
   select.add(new Option(c.variant&&saved===-1?'Conserver · '+c.label:'Choisir la finition',''));
   choices.forEach((v,i)=>select.add(new Option(v.label+' · '+(v.price?euros(v.price):'sans cote'),String(i))));
   select.value=saved<0?'':String(saved);
   select.onchange=()=>{choice=select.value===''?null:choices[+select.value];update()};
   field.append(select);select.onchange();

  }else{
   choice=choices[0];field.textContent=choice.label;update();
  }
 }
 async function load(force=false){
  try{
   data=await lookup(c,force);
   if(token!==serial)return;
   loaded=true;
   item.setName=data.set?.name||item.setName;item.localId=data.localId||item.localId;
   item.image=item.image||data.image;
   if(!photo(c)&&photo(item))at('.placeholder')?.replaceWith(Object.assign(new Image(),{src:photo(item),alt:''}));
   choices=options(data);variants();
  }catch{
   if(token!==serial)return;
   loaded=true;update();
   at('.variant').textContent=c.label||'Cote non chargée';
   const retry=document.createElement('button');retry.textContent='Réessayer';
   retry.onclick=()=>{retry.disabled=true;load(true)};at('.variant').append(retry);
  }
 }
 form.querySelector('button').disabled=true;update();load().finally(()=>form.querySelector('button').disabled=false);
 form.onsubmit=e=>{
  e.preventDefault();
  const cost=form.elements.cost.value.trim().replace(',','.'),qty=Number(form.elements.qty.value);
  const fail=text=>at('.error').textContent=text;
  if(cost&&(!/^\d{1,8}(\.\d{1,2})?$/.test(cost)))return fail('Vérifie ton prix d’achat.');
  if(!loaded)return fail('Chargement en cours…');
  if(choices.length>1&&!choice&&!c.variant)return fail('Choisis la finition de ta carte.');
  const saved={...item,uid:c.uid||uid(),qty,buy:cost,variant:choice?.key||c.variant||'',label:choice?.label||c.label||'À préciser'};
  try{if(!duplicates(read(),saved))return fail('Confirme le doublon en cochant la case ci-dessus.')}
  catch{return fail('Stockage local inaccessible.')}
  if(!write(db=>{
   if(editing){
    const i=db.cards.findIndex(x=>x.uid===c.uid);
    if(i<0||JSON.stringify(db.cards[i])!==JSON.stringify(c))throw Error();
    db.cards[i]=saved;
   }else db.cards.unshift(saved);
   addPoint(db,saved,choice);
  }))return fail('Enregistrement impossible. Rouvre la fiche et réessaie.');
  form.querySelector('button').disabled=true;if(close(saved)===true)return;tab('binder');toast(editing?'Modifications enregistrées':'Carte ajoutée au classeur');
 };
 if(editing)at('.remove').onclick=()=>{
  if(confirm('Retirer cette ligne du classeur ?')){if(write(db=>{db.cards=db.cards.filter(x=>x.uid!==c.uid)})){close();render()}}
 };
}
function render(){
 let db;
 try{db=read()}catch{$('notice').textContent='Classeur inaccessible. Les données existantes sont conservées.';return}
 const {value,count,priced}=total(db);
 $('value').textContent=euros(value);
 $('count').textContent=count+' carte'+(count!==1?'s':'')+' · '+priced+' sur '+count+' avec cote datée';
 $('backup').hidden=!count;
 $('refresh').disabled=!count||refreshing;
 const term=$('find').value.toLowerCase().trim();
 const items=db.cards.filter(c=>[c.name,c.id,meta(c),c.label].join(' ').toLowerCase().includes(term));
 const latest=c=>db.history[identity(c)]?.at(-1);
 if($('sort').value==='price')items.sort((a,b)=>(latest(b)?.price||0)-(latest(a)?.price||0));
 if($('sort').value==='name')items.sort((a,b)=>a.name.localeCompare(b.name));
 const cards=$('cards');cards.replaceChildren();
 if(!items.length){
  cards.innerHTML=count?'<p>Aucun résultat.</p>':'<div class="empty"><h2>Ta première carte</h2><p>Scanne-la ou retrouve-la par son nom.</p><button class="primary">Chercher une carte</button></div>';
  if(!count)cards.querySelector('button').onclick=()=>tab('discover');
 }
 for(const c of items){
  const point=latest(c);
  const row=tile(c,euros(point?.price),[c.label,'×'+c.qty,point?pretty(point.date):'Sans cote'].filter(Boolean).join(' · '));
  row.onclick=()=>show(c);cards.append(row);
 }
}
let refreshing=false;
async function refresh(){
 if(refreshing)return;
 refreshing=true;$('refresh').disabled=true;
 try{
  const queue=read().cards,all=queue.length;
  let done=0,priced=0;
  const tasks=new Map();
  async function next(){
   while(queue.length){
    const c=queue.shift(),id=c.lang+':'+c.id;
    try{
     if(!tasks.has(id))tasks.set(id,lookup(c,true));
     const opts=options(await tasks.get(id));
     const choice=opts.find(v=>v.key===c.variant)||(!c.variant&&opts.length===1?opts[0]:null);
     if(choice?.date&&choice.price&&write(db=>{
      const card=db.cards.find(x=>x.uid===c.uid);
      if(!card||card.variant!==c.variant)return;
      card.label=choice.label;card.variant=choice.key;addPoint(db,card,choice);
     }))priced++;
    }catch{}
    $('notice').textContent='Actualisation · '+(++done)+' / '+all;
   }
  }
  await Promise.all([next(),next(),next()]);
  $('notice').textContent=priced+' / '+all+' fiches actualisées. Les anciennes cotes restent disponibles.';
 }catch{$('notice').textContent='Actualisation impossible.'}
 finally{refreshing=false;render()}
}
function populate(cards){
 $('results').replaceChildren();
 for(const c of cards){
  const row=tile(c);row.onclick=()=>show(c);$('results').append(row);
 }
}
async function search(e){
 e.preventDefault();
 const n=++searchSerial,lang=$('searchLang').value,term=$('term').value.trim();
 if(!term)return;
 $('searchState').textContent='Recherche…';populate([]);
 try{
  const result=/^[\w.]+-\w+$/.test(term)?[await lookup({lang,id:term})]:
    await fetchJSON(lang,'?name='+encodeURIComponent(term)+'&pagination:itemsPerPage=40&pagination:page=1');
  if(n!==searchSerial)return;
  const cards=result.map(c=>({id:c.id,name:c.name,localId:c.localId,lang,image:c.image,setName:c.set?.name})).sort((a,b)=>Number(!!b.image)-Number(!!a.image));
  $('searchState').textContent=cards.length?cards.length+' résultat(s) affiché(s)':'Aucune carte trouvée.';
  populate(cards);
 }catch{if(n===searchSerial)$('searchState').textContent='Recherche indisponible. Vérifie la langue et le nom.'}
}
export function init(closeCamera,getLang){
 stop=closeCamera;language=getLang;
 $('binderTab').onclick=()=>tab('binder');$('scanTab').onclick=()=>tab('capture');$('searchTab').onclick=()=>tab('discover');
 document.addEventListener('error',e=>{
  if(e.target instanceof HTMLImageElement&&e.target.closest('.identity,.tile')){
   const fallback=document.createElement('span');fallback.className='placeholder';fallback.textContent='TCG';e.target.replaceWith(fallback);
  }
 },true);
 $('dismiss').onclick=()=>$('sheet').close();$('sheet').onclose=clear;
 $('find').oninput=$('sort').onchange=render;$('refresh').onclick=refresh;
 $('searchCards').onsubmit=search;
 $('searchLang').onchange=()=>{searchSerial++;populate([]);$('searchState').textContent=''};
 $('searchState').textContent='À découvrir · 151 · FR';
 populate([['199','Dracaufeu ex'],['198','Florizarre ex'],['201','Alakazam ex']].map(([n,name])=>({name,lang:'fr',id:'sv03.5-'+n,localId:n,setName:'151',image:'https://assets.tcgdex.net/fr/sv/sv03.5/'+n})));
 $('backup').onclick=()=>{
  const a=document.createElement('a');a.download='classeur-tcg-'+new Date().toISOString().slice(0,10)+'.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(read())],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 try{$('legacy').hidden=!JSON.parse(localStorage.getItem('tcgCards')||'[]').length||read().imported}catch{}
 $('legacy').onclick=()=>{
  if(write(db=>{
   if(db.imported)return;
   for(const c of JSON.parse(localStorage.getItem('tcgCards')||'[]')){
    if(!c.id||!c.name||!locale[c.lang])continue;
    db.cards.push({uid:uid(),id:c.id,name:c.name,image:c.image,lang:c.lang,buy:c.buy||'',qty:1,label:c.finish||'À préciser',variant:''});
   }
   db.imported=true;
  })){$('legacy').hidden=true;render()}
 };
 window.addEventListener('storage',e=>{if(e.key===key&&current==='binder')render()});
}

$('restore').onclick=()=>$('restoreFile').click();
$('restoreFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file)return;
 try{
  if(file.size>8*1024*1024)throw Error();
  const {cards,history,imported}=JSON.parse(await file.text());
  const ids=new Set();
  if(!Array.isArray(cards)||!cards.length||!history||typeof history!=='object'||Array.isArray(history))throw Error();
  for(const c of cards){
   if(!Object.hasOwn(locale,c.lang)||!['name','uid','id','lang'].every(k=>typeof c[k]==='string'&&c[k].trim())||
      !Number.isSafeInteger(c.qty)||c.qty<1||ids.has(c.uid)||Object.values(c).some(v=>v!==null&&typeof v==='object'))throw Error();
   ids.add(c.uid);
  }
  for(const [k,rows] of Object.entries(history)){
   if(!k.startsWith('[')||!Array.isArray(rows)||rows.some(p=>!Number.isFinite(p.price)||p.price<=0||
     !/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))))throw Error();
  }
  if(read().cards.length)return toast('Import possible uniquement dans un classeur vide.');
  if(!confirm('Importer '+cards.length+' fiche(s) et leur historique sur cet appareil ?'))return;
  if(write(db=>{
    if(db.cards.length)throw Error();
    db.cards=cards;db.history={...history,...db.history};db.imported=!!(db.imported||imported);
  })){render();toast('Classeur importé')}
 }catch{toast('Sauvegarde V3 illisible ou incompatible.')}
};
