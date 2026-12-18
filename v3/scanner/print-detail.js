// Match the printed corner as an image. This is not character recognition.
(function(root){
 'use strict';
 const width=252,height=352;
 // Limit the patch to the line that usually carries the set symbol and number.
 // Search a few pixels around it to allow minor registration errors.
 function patch(rgba,x,y,w,h,dx,dy){
  const values=new Float32Array(w*h);
  let mean=0,i=0;
  for(let row=0;row<h;row++)for(let col=0;col<w;col++){
   const k=((y+dy+row)*width+x+dx+col)*4;
   mean+=values[i++]=(rgba[k]+2*rgba[k+1]+rgba[k+2])*.25;
  }
  mean/=values.length;
  let energy=0;
  for(let j=0;j<values.length;j++){
   values[j]-=mean;
   energy+=values[j]*values[j];
  }
  if(energy<values.length*100)return null;
  const scale=1/Math.sqrt(energy);
  for(let j=0;j<values.length;j++)values[j]*=scale;
  return values;
 }
 function correlation(a,b){
  if(!a||!b)return 0;
  let score=0;
  for(let i=0;i<a.length;i++)score+=a[i]*b[i];
  return score;
 }
 // Narrow the comparison to a symbol or number that actually differs.
 // Select using the two references alone, never the query.
 function distinctiveArea(a,b,x,y,w,h){
  let selected=null,lowest=.90;
  for(let dx=0;dx<=w-18;dx+=2){
   const rect=[x+dx,y,18,h];
   const l=patch(a,...rect,0,0),r=patch(b,...rect,0,0);
   if(!l||!r)continue;
   const overlap=correlation(l,r);
   if(overlap<lowest){lowest=overlap;selected=rect}
  }
  return selected;
 }
 // Compare two adjacent printed fields with the same registration.
 // An occluded number or a disagreement between fields cannot promote a rival.
 function fields(query,a,b){
  const A=[17,331,25,11],B=[42,331,31,11];
  const refs=[a,b].map(img=>[A,B].map(rect=>patch(img,...rect,0,0)));
  if(refs.flat().some(p=>!p))return -1;
  const sep=refs[0].map((p,i)=>1-correlation(p,refs[1][i]));
  if(Math.max(...sep)<.065||Math.min(...sep)<.015)return -1;
  let best=-1,matched=null;
  for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
   const q=[A,B].map(rect=>patch(query,...rect,dx,dy));
   if(!q[0]||!q[1])continue;
   const scores=refs.map(pair=>pair.map((p,i)=>correlation(p,q[i])));
   const fit=Math.max(...scores.map(([x,y])=>x+y));
   if(fit>best){best=fit;matched=scores}
  }
  if(!matched||best<1.38)return -1;
  const [l,r]=matched,d=l.map((x,i)=>(x-r[i])/sep[i]);
  if(d[0]*d[1]<=0||Math.min(...d.map(Math.abs))<.12||Math.abs(d[0]+d[1])<.9)return -1;
  const winner=d[0]>0?0:1;
  return Math.min(...matched[winner])>=.55?winner:-1;
 }
 function choose(query,a,b,classic=false){
  if(![query,a,b].every(v=>v?.length===width*height*4))return -1;
  let winner=-1;
  const areas=classic?[[194,328,44,12],[215,183,25,19]]:[[14,329,62,11],[194,328,44,12]];
  for(const area of areas){
   const rect=distinctiveArea(a,b,...area);
   if(!rect)continue;
   const left=patch(a,...rect,0,0),right=patch(b,...rect,0,0);
   if(!left||!right||correlation(left,right)>.94)continue;
   let first=0,second=0;
   for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
    const sample=patch(query,...rect,dx,dy);
    first=Math.max(first,correlation(sample,left));
    second=Math.max(second,correlation(sample,right));
   }
   if(Math.max(first,second)<.78||Math.abs(first-second)<.075)continue;
   const choice=first>second?0:1;
   if(winner!==-1&&winner!==choice)return -1;
   winner=choice;
  }
  const cross=classic?-1:fields(query,a,b);
  if(winner>=0&&cross>=0&&winner!==cross)return -1;
  return winner>=0?winner:cross;
 }
 root.ScannerPrintDetail={choose};
 if(typeof module!=='undefined')module.exports=root.ScannerPrintDetail;
})(globalThis);
