// node tests/geometry312.cjs DIR_WITH_WEBP_FILES [alternate source directory]
// Needs sharp and the repository's OpenCV runtime.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const cv=require(process.env.OPENCV||'../scanner/vendor/opencv.js'),sharp=require('sharp');
const dir=path.resolve(process.argv[3]||path.join(__dirname,'../v3/scanner'));
const V=require(path.join(dir,'vision.js')),code=fs.readFileSync(path.join(dir,'v2.js'),'utf8');
const crop=Function(code.slice(code.indexOf('function mapping('),code.indexOf("$('#view').onclick"))+';return crop')();
const rect={width:540,height:800,left:0,top:0,right:540,bottom:800};
const box={width:378,height:528,left:81,top:136,right:459,bottom:664};
const area=crop(540,800,rect,box).map(Math.round);
const cases={
 center:[81,136,459,136,459,664,81,664],
 left:[20,136,398,136,398,664,20,664],
 right:[142,136,520,136,520,664,142,664],
 high:[81,60,459,60,459,588,81,588],
 low:[81,212,459,212,459,740,81,740],
 perspective:[99,90,443,135,488,675,52,711],
 tilt:[136,102,508,178,404,698,32,622],
 diagonal:[140,115,492,93,517,622,90,676],
 foreshortened:[139,151,408,161,482,694,55,668],
 small:[122,200,395,167,441,590,129,613]
};
(async()=>{
 if(!cv.Mat)await new Promise(r=>cv.onRuntimeInitialized=r);
 let total=0,good=0,located=0,verified=0;const errors=[],summary={};
 for(const file of fs.readdirSync(process.argv[2]).filter(x=>x.endsWith('.webp')).sort()){
  const data=await sharp(path.join(process.argv[2],file)).resize(252,352,{fit:'fill'}).ensureAlpha().raw().toBuffer();
  const card=cv.matFromArray(352,252,cv.CV_8UC4,data),ref=V.features(cv,card);
  const src=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,251,0,251,351,0,351]);
  for(const [name,pts] of Object.entries(cases)){
   const dst=cv.matFromArray(4,1,cv.CV_32FC2,pts),h=cv.getPerspectiveTransform(src,dst),scene=new cv.Mat();
   cv.warpPerspective(card,scene,h,new cv.Size(540,800),cv.INTER_LINEAR,cv.BORDER_CONSTANT,new cv.Scalar(45,55,48,255));
   const roi=scene.roi(new cv.Rect(...area)),d=V.detect(cv,roi,true);
   total++;let error=Infinity;
   if(d){
    located++;
    error=Math.max(...d.points.map((p,i)=>Math.hypot(p.x+area[0]-pts[i*2],p.y+area[1]-pts[i*2+1])));
    const corrected=V.warp(cv,roi,d.points),m=V.verify(cv,V.features(cv,corrected),ref);
    if(m.inliers>=24&&m.coverage>=.22)verified++;
    corrected.delete();errors.push(error);
   }
   if(error<=10)good++;
   (summary[name]??=[]).push(Math.round(error));
   V.dispose(roi,scene,h,dst);
  }
  V.dispose(src,card)
 }
 assert(total);
 console.log(area,summary,{total,located,good,verified,median:errors.sort((a,b)=>a-b)[Math.floor(errors.length/2)]});
 if(!process.argv[3])assert(good>=total*.9&&verified>=total*.9);
})().catch(err=>{console.error(err);process.exitCode=1});
