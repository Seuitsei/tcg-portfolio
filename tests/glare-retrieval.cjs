// Isolated shortlist test. Synthetic glare on coarse vectors, not photos or full scans.
const fs=require('node:fs'),path=require('node:path');
const V=require('../scanner/vision.js'),G=require('../scanner/glare.js');
function simulate(vector,n){
 const angle=(n%13)*Math.PI/13,offset=((n*17)%19-9)/40;
 const q=new Int8Array(216);
 for(let region=0;region<2;region++){
  const block=new Float32Array(108),means=[0,0,0];
  for(let i=0;i<36;i++){
   let x=(i%6+.5)/6,y=(Math.floor(i/6)+.5)/6;
   if(region){x=.07+x*.86;y=.13+y*.43}
   const d=(x-.5)*Math.cos(angle)+(y-.5)*Math.sin(angle)-offset;
   const alpha=.86*Math.max(0,1-Math.abs(d)/.26);
   for(let c=0;c<3;c++){
    const j=i*3+c;
    block[j]=vector[region*108+j]*(1-alpha)+100*alpha;
    means[c]+=block[j]/36;
   }
  }
  let sum=0;
  for(let j=0;j<108;j++){block[j]-=means[j%3];sum+=block[j]**2}
  const rms=Math.sqrt(sum/108)||1;
  for(let j=0;j<108;j++)q[region*108+j]=Math.min(127,Math.max(-127,Math.round(block[j]*31/rms)));
 }
 return q;
}
for(const lang of ['fr','ja','en']){
 const file=process.argv[2]?path.join(process.argv[2],lang+'.bin'):
  path.join(__dirname,'../scanner/data',lang==='ja'?'japanese-test':'','vectors-'+lang+'.bin');
 const data=new Int8Array(fs.readFileSync(file));
 if(data.length%216||data.length<21600)throw Error('Incomplete descriptor index');
 const entries=Array.from({length:data.length/216},(_,i)=>({v:data.subarray(i*216,i*216+216)}));
 let before=0,after=0,attempts=0,sameBudget=0;
 for(let n=0;n<100;n++){
  const index=Math.floor((n+.5)*entries.length/100);
  const query=simulate(entries[index].v,n),base=V.rankVectors([query],entries,20);
  const found=base.slice(0,16).some(hit=>hit.index===index);
  if(found)before++;
  if(base.some(hit=>hit.index===index))sameBudget++;
  if(base[0].distance>.38){
   attempts++;
   if(found||G.rank([query],entries).some(hit=>hit.index===index))after++;
  }else if(found)after++;
 }
 console.log({lang,entries:entries.length,before,sameBudget,after,attempts});
}
