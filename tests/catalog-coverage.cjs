// Run node tests/catalog-coverage.cjs to print the coverage of the shipped vector files and default packs.
// Optional local packs can extend this baseline on individual devices.
const fs=require('node:fs'),path=require('node:path');
function audit(catalog,sets,vectors,details,extra){
 const group=id=>id.slice(0,id.lastIndexOf('-'));
 const index=new Set(vectors.cards.map(c=>c.id)),known=new Set(catalog.map(c=>c.id));
 const duplicateVectors=vectors.cards.length-index.size;
 for(const c of extra)index.add(c.id);
 const fine=new Set(details?.ids||[]);
 const buckets=new Map(sets.map(s=>[s.id,{id:s.id,name:s.name,total:0,indexed:0,detail:0}]));
 let covered=0,withDetail=0,withoutImage=0;
 for(const c of catalog){
  const key=group(c.id);
  if(!buckets.has(key))buckets.set(key,{id:key,total:0,indexed:0,detail:0});
  const row=buckets.get(key);row.total++;
  if(index.has(c.id)){covered++;row.indexed++}
  else if(!c.image)withoutImage++;
  if(fine.has(c.id)){withDetail++;row.detail++}
 }
 const rows=[...buckets.values()];
 return {total:catalog.length,indexed:covered,detail:withDetail,missing:catalog.length-covered,withoutImage,
  extraVectors:[...index].filter(id=>!known.has(id)).length,duplicateVectors,
  duplicateCards:catalog.length-known.size,full:rows.filter(r=>r.total&&r.total===r.indexed).length,
  partial:rows.filter(r=>r.indexed&&r.total>r.indexed).length,empty:rows.filter(r=>r.total&&!r.indexed).length,noCards:rows.filter(r=>!r.total).length,sets:rows};
}
function reports(read){
 const western=read('catalog'),sets=read('sets');
 return Object.fromEntries(['fr','ja','en'].map(lang=>{
  const jp=lang==='ja',dir=jp?'japanese-test/':'';
  // Three starter sets already have full vector coverage. Include the extra classic collection and Mew.
  const extra=jp?[]:read(lang+'-cel25cc');
  if(lang==='fr')extra.push(...read('fr-cel25-extra'));
  return [lang,audit(jp?read(dir+'catalog-ja'):western[lang],jp?read(dir+'sets-ja'):sets[lang],
   read(dir+'vectors-'+lang),read(dir+'detail-index').packs.find(p=>p.lang===lang),extra)];
 }));
}
const data=reports(p=>JSON.parse(fs.readFileSync(path.join(__dirname,'../scanner/data',p+'.json'),'utf8')));
if(process.argv.includes('--write')){
 fs.writeFileSync(path.join(__dirname,'../scanner/coverage.json'),JSON.stringify(data)+'\n');
}else console.log(JSON.stringify(data,null,2));
if(Object.values(data).some(r=>r.duplicateVectors||r.duplicateCards||!r.indexed))process.exitCode=1;
