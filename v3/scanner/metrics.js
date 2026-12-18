const key=r=>JSON.stringify([r.expected,r.view]);
function rows(report){
 const map=new Map();
 for(const r of report.rows){
  if(r.verdict==='skipped')continue;
  if(map.has(key(r))||!Array.isArray(r.ids)||!Number.isFinite(r.ms)||r.ms<0||
    typeof r.view!=='string'||!(r.expected===null||typeof r.expected==='string'))throw Error('Rapport invalide');
  map.set(key(r),r);
 }
 return map;
}
const hit=r=>!!r.expected&&r.ids[0]===r.expected&&r.kind!=='reject';
const falseStrong=r=>r.kind==='strong'&&!hit(r);
function timing(times){
 times.sort((a,b)=>a-b);
 const n=times.length;
 return n?{median:Math.round((times[(n-1)>>1]+times[n>>1])/2),p95:times[Math.ceil(.95*n)-1]}:{median:null,p95:null};
}
export function summarize(report){
 const all=[...rows(report).values()],cards=all.filter(r=>r.expected);
 const views=[...new Set(cards.map(r=>r.view))];
 return {count:cards.length,first:cards.filter(hit).length,top3:cards.filter(r=>r.kind!=='reject'&&r.ids.slice(0,3).includes(r.expected)).length,
 strong:cards.filter(r=>hit(r)&&r.kind==='strong').length,falseStrong:all.filter(falseStrong).length,
 blanks:all.length-cards.length,rejected:all.filter(r=>!r.expected&&r.kind==='reject').length,
 incomplete:report.planned-all.length,unavailable:all.filter(r=>r.unavailable>0).length,
 ...timing(cards.map(r=>r.ms)),views:views.map(view=>{
  const group=cards.filter(r=>r.view===view);
  return {view,count:group.length,first:group.filter(hit).length,...timing(group.map(r=>r.ms))};
 })};
}
export function compare(before,after){
 if(['language','series','protocol','planned','catalog'].some(k=>before[k]!==after[k]))throw Error('Choisis la même langue, le même lot et le même catalogue.');
 const a=rows(before),b=rows(after);
 if(!a.size||a.size!==before.planned||b.size!==a.size||[...a.keys()].some(k=>!b.has(k)))throw Error('Deux tests complets sur les mêmes vues sont nécessaires.');
 const changes=[];
 for(const [k,r] of b){
  const old=a.get(k),notes=[];
  if(falseStrong(r)&&!falseStrong(old))notes.push('nouvelle erreur forte');
  if(falseStrong(old)&&!falseStrong(r))notes.push('erreur forte supprimée');
  if(r.expected&&hit(old)!==hit(r))notes.push(hit(r)?'bonne carte retrouvée':'première place perdue');
  if(hit(old)&&hit(r)&&(old.kind==='strong')!==(r.kind==='strong'))notes.push(r.kind==='strong'?'devenue forte':'à confirmer désormais');
  if(!r.expected&&old.kind!==r.kind)notes.push(r.kind==='reject'?'fond rejeté':'fond non rejeté');
  if(notes.length)changes.push([r.expected||'Fond',r.view,notes.join(', ')].join(' · '));
 }
 return {before:summarize(before),after:summarize(after),changes};
}
