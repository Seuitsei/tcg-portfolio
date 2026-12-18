// node tests/glare313.cjs /tmp/tcg-scenes (see geometry312.md)
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp'),assert=require('node:assert/strict');
const src=fs.readFileSync(require.resolve('../v3/scanner/v2.js'),'utf8');
const {highlight,recoverLight}=Function(src.slice(src.indexOf('function highlight('),src.indexOf('function preferFrame('))+';return {highlight,recoverLight}')();
const frame=data=>({width:252,height:352,data:new Uint8ClampedArray(data)});
function shine(original,cx,cy,r,soft=false){
 const f=frame(original.data);
 for(let y=0;y<352;y++)for(let x=0;x<252;x++){
  const t=Math.hypot(x-cx,y-cy)/r,alpha=soft?Math.min(1,Math.max(0,2-t)):Number(t<=1);
  if(alpha)for(let k=0;k<3;k++){
   const j=4*(y*252+x)+k;
   f.data[j]+=(255-f.data[j])*alpha;
  }
 }
 return f;
}
function error(a,b){
 let sum=0;
 for(let i=0;i<a.data.length;i+=4)for(let j=i;j<i+3;j++)sum+=Math.abs(a.data[j]-b.data[j]);
 return sum;
}
(async()=>{
 const images=[];
 for(const file of fs.readdirSync(process.argv[2]).filter(x=>x.endsWith('.webp')).sort()){
  const data=await sharp(path.join(process.argv[2],file)).resize(252,352,{fit:'fill'}).ensureAlpha().raw().toBuffer();
  images.push(frame(data));
 }
 assert(images.length>=2);
 let total=0,located=0,recovered=0,clean=0,wrong=0,moved=0,staticWhite=0;
 for(const [i,card] of images.entries()){
  if(highlight(card))clean++;
  const white=shine(card,100,100,44);
  if(recoverLight(white,frame(white.data)))staticWhite++;
  for(const soft of [false,true])for(const y of [83,176,265]){
   const a=shine(card,78,y,31,soft),b=shine(card,175,y,31,soft);
   const p=highlight(a),q=highlight(b);total++;
   if(p&&q&&Math.abs(p.y-y/352)<.18&&p.x<.5&&q.x>.5)located++;
   if(recoverLight(frame(a.data),shine(images[(i+1)%images.length],175,y,31,soft)))wrong++;
   const shift=frame(b.data);shift.data.set(b.data.subarray(12));
   if(recoverLight(frame(a.data),shift))moved++;
   const before=error(a,card);
   if(recoverLight(a,b)&&error(a,card)<before*.8)recovered++;
  }
 }
 console.log({total,located,recovered,clean,wrong,moved,staticWhite});
 assert(!wrong&&!moved&&!staticWhite&&!clean&&recovered>=total*.9&&located>=total*.95);
})().catch(e=>{console.error(e);process.exitCode=1});
