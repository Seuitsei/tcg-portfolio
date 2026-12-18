const requests=new Map(),prices=new Map();
export const locale={fr:'FR',ja:'JP',en:'EN'};
export const euros=n=>Number.isFinite(n)?n.toLocaleString('fr-FR',{style:'currency',currency:'EUR'}):'—';
export const photo=c=>/^https:\/\/(assets\.tcgdex\.net|www\.pokemon-card\.com)\//.test(c.image||'')?c.image+(/\.(webp|jpg|png|jpeg)$/i.test(c.image)?'':'/low.webp'):'';
export const identity=c=>JSON.stringify([c.lang,c.id,c.variant||'']);
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const product=n=>/^[1-9]\d*$/.test(String(n))?String(n):'';
export function options(data){
 const detailed=data.variants_detailed?.length?data.variants_detailed:[];
 const choices=detailed.length?detailed:[{type:'Cote générale',variantId:'general'}];
 return choices.map(v=>{
  const label=[v.type,v.subtype,...(Array.isArray(v.stamp)?v.stamp:[]),v.size!=='Standard'&&v.size].filter(Boolean).join(' · ');
  const fallback=!detailed.length||(choices.length===1&&v.variantId==='generated');
  const cm=v.pricing?.cardmarket||(fallback?data.pricing?.cardmarket:null);
  const id=product(cm?.idProduct)||product(v.thirdParty?.cardmarket);
  const valid=cm&&(!cm.unit||cm.unit==='EUR');
  const date=Date.parse(cm?.updated);
  return {key:v.variantId||label,label:fallback?'Cote générale':label,id,
   date:Number.isFinite(date)&&date<=Date.now()+300000?new Date(date).toISOString().slice(0,10):'',
   price:valid&&positive(cm.trend)?cm.trend:null,avg:valid&&positive(cm.avg30)?cm.avg30:null};
 });
}
export async function fetchJSON(lang,path){
 if(!Object.hasOwn(locale,lang))throw Error('Langue inconnue');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);
 try{
  const res=await fetch('https://api.tcgdex.net/v2/'+lang+'/cards'+path,{signal:ctrl.signal,credentials:'omit'});
  if(!res.ok)throw Error('Réponse indisponible');
  return await res.json();
 }finally{clearTimeout(timer)}
}
export function lookup(c,force=false){
 const key=c.lang+':'+c.id,old=prices.get(key);
 if(!force&&old&&Date.now()-old.at<3600000)return Promise.resolve(old.data);
 if(requests.has(key))return requests.get(key);
 const request=fetchJSON(c.lang,'/'+encodeURIComponent(c.id)).then(d=>{
  if(d.id!==c.id)throw Error('Identifiant différent');
  if(prices.size>=300)prices.delete(prices.keys().next().value);
  prices.set(key,{data:d,at:Date.now()});return d;
 }).finally(()=>requests.delete(key));
 requests.set(key,request);return request;
}
export function links(c,choice){
 const lang={fr:2,ja:7,en:1}[c.lang],origin='https://www.cardmarket.com/fr/Pokemon/';
 const keywords=[c.name,c.localId||c.id.split('-').pop()].join(' ');
 const query=encodeURIComponent([keywords,c.setName||c.setId||'',locale[c.lang]].join(' '));
 return [choice?.id?origin+'Products?idProduct='+choice.id+'&language='+lang:
  origin+'Products/Search?searchString='+encodeURIComponent(keywords),
  'https://www.ebay.fr/sch/i.html?_nkw='+query+'&LH_Sold=1&LH_Complete=1'];
}
export function addPoint(db,c,choice){
 if(!choice||choice.key!==c.variant||!positive(choice.price)||!choice.date)return;
 const key=identity(c),rows=db.history[key]||[];
 db.history[key]=[...rows.filter(x=>x.date!==choice.date),{date:choice.date,price:choice.price}]
  .sort((a,b)=>a.date.localeCompare(b.date)).slice(-365);
}
export function total(db){
 let cents=0,priced=0,count=0;
 for(const c of db.cards){
  count+=c.qty;
  const point=db.history[identity(c)]?.at(-1);
  if(!positive(point?.price))continue;
  priced+=c.qty;cents+=Math.round(point.price*100)*c.qty;
 }
 return {count,priced,value:priced?cents/100:null};
}
