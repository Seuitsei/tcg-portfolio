// Compare compact vectors before loading a single full language catalogue.
(function(root){
 const codes=['fr','ja','en'];
 function rank(bytes,queries){
  let distance=Infinity,index=-1;
  for(let offset=0;offset<bytes.length;offset+=216)for(const q of queries){
   let a=0,b=0;
   for(let j=0;j<108;j++)a+=Math.abs(bytes[offset+j]-q[j]);
   if(a*.55>=distance*3348)continue;
   for(let j=108;j<216;j++)b+=Math.abs(bytes[offset+j]-q[j]);
   const d=(.55*a+.45*b)/3348;
   if(d<distance){distance=d;index=offset/216}
  }
  return {index,distance};
 }
 function decide(rows){
  const [first,second]=rows,gap=second.distance-first.distance;
  if(first.distance<.36&&gap>.085||first.distance<.10&&gap>.022)return {code:first.code,sure:true};
  const [best,runner]=rows.filter(r=>r.checked).sort((a,b)=>b.matches-a.matches);
  if(best?.matches>=16){
   const complete=rows.every(r=>r.checked||r.distance>first.distance+.17);
   const sure=complete&&best.matches>=25&&best.coverage>=.2&&best.ratio>=.55&&
      best.matches-(runner?.matches||0)>=Math.max(9,best.matches*.09);
   return {code:best.code,sure};
  }
  return {code:first.code,sure:false};
 }
 root.TCGLanguages={codes,rank,decide};
 if(typeof module!=='undefined')module.exports=root.TCGLanguages;
})(globalThis);
