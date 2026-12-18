// Alternate retrieval only. All candidates still need geometric verification.
(function(root){
 'use strict';
 // Two 6x6 RGB grids: full card and art. Subtract neighbouring rows or
 // columns to suppress gradual changes in illumination. The RGB differences
 // provide a second signal independent of a neutral additive highlight.
 function project(v,out){
  let k=0;
  for(let offset=0;offset<216;offset+=108){
   const start=k;
   for(let j=offset;j<offset+108;j+=3){
    out[k++]=v[j]-v[j+1];
    out[k++]=v[j+1]-v[j+2];
    out[k++]=v[j+2]-v[j];
   }
   normalize(out,start,k);
   for(const step of [3,18]){
    const begin=k;
    for(let i=0;i<108-step;i++){
     if(step===3&&i%18>=15)continue;
     out[k++]=v[offset+i]-v[offset+i+step];
    }
    normalize(out,begin,k);
   }
  }
  return out;
 }
 function normalize(out,start,end){
  let sum=0;
  for(let i=start;i<end;i++)sum+=out[i]*out[i];
  const scale=1/Math.sqrt(Math.max(1,sum));
  for(let i=start;i<end;i++)out[i]*=scale;
 }
 function rank(queries,entries,limit=4){
  const best=[];
  if(!queries.length||limit<=0)return best;
  const samples=queries.map(q=>project(q,new Float32Array(576)));
  const buffer=new Float32Array(576);
  for(let index=0;index<entries.length;index++){
   project(entries[index].v,buffer);
   let score=0;
   for(const sample of samples){
    let dot=0;
    for(let j=0;j<buffer.length;j++)dot+=sample[j]*buffer[j];
    score=Math.max(score,dot);
   }
   if(score<2.4||best.length===limit&&score<=best[limit-1].score)continue;
   let pos=best.length;
   while(pos&&score>best[pos-1].score)pos--;
   best.splice(pos,0,{index,score});
   if(best.length>limit)best.pop();
  }
  return best;
 }
 root.ScannerGlare={rank};
 if(typeof module!=='undefined')module.exports=root.ScannerGlare;
})(globalThis);
