// Run with Node and sharp. See the fixture paths in scanner314.md.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const assert=require('node:assert/strict');
const {choose}=require(path.resolve(process.argv[3]||path.join(__dirname,'../v3/scanner/print-detail.js')));
const root=process.argv[2];
const pairs=[['en-sv-sv02-004','en-sv-sv04.5-001'],['fr-sv-sv02-004','fr-sv-sv04.5-001'],['ja-S-S10b-030','ja-S-S12a-050']];
async function get(name){
 return sharp(path.join(root,name+'.webp')).resize(252,352,{fit:'fill'}).ensureAlpha().raw().toBuffer();
}
(async()=>{
 let total=0,right=0,wrong=0;
 for(const names of pairs){
  const pair=await Promise.all(names.map(get));
  for(let side=0;side<2;side++){
   for(const shift of [0,2,4,-4]){
    for(const light of [1,.65]){
     const q=Buffer.alloc(pair[0].length);
     for(let i=0;i<q.length;i++)q[i]=Math.round((pair[side][i+4*shift*252]||0)*light);
     const choice=choose(q,...pair);
     total++;if(choice===side)right++;else if(choice!==-1)wrong++;
    }
   }
   const hidden=Buffer.from(pair[side]);hidden.fill(125,320*252*4);
   assert.equal(choose(hidden,...pair),-1);
   assert.equal(choose(pair[side],pair[0],pair[0]),-1);
  }
 }
 console.log({total,right,wrong,uncertain:total-right-wrong});
 if(!process.argv[3])assert(!wrong&&right>=36);
})().catch(err=>{console.error(err);process.exitCode=1});
