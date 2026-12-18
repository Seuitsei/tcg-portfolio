// Synthetic geometry checks. Run with node tests/geometry3110.cjs.
const assert=require('node:assert/strict');
const cv=require('../scanner/vendor/opencv.js');
const V=require('../v3/scanner/vision.js');
(async()=>{
 if(!cv.Mat)await new Promise(r=>cv.onRuntimeInitialized=r);
 const W=480,H=580;
 for(const angle of [0,29,60,90,121,172,-80]){
  const t=angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
  const x=angle===0?144:244,y=angle===0?162:310;
  const corners=[[-90,-126],[90,-126],[90,126],[-90,126]].map(([u,v])=>({x:x+c*u-s*v,y:y+s*u+c*v}));
  const image=new cv.Mat(H,W,cv.CV_8UC4),pixels=image.data;
  try{
   for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const u=(i-x)*c+(j-y)*s,v=(j-y)*c-(i-x)*s;
    const k=4*(j*W+i),gray=((i>>5)^(j>>5))%2?170:55;
    const ink=Math.abs(u)<72&&Math.abs(v)<110&&Math.cos(u*.3+v*.45)>0;
    const inside=Math.abs(u)<90&&Math.abs(v)<126;
    pixels[k]=inside?ink?76:226:gray+12;
    pixels[k+1]=inside?ink?68:190:gray;
    pixels[k+2]=inside?ink?196:55:gray-7;
    pixels[k+3]=255;
   }
   const result=V.detect(cv,image,true);
   assert(result,'Missing contour at '+angle);
   assert([0,2].some(turn=>result.points.every(({x,y},i)=>{
    const goal=corners[(i+turn)%4];
    return Math.hypot(x-goal.x,y-goal.y)<8;
   })),'Wrong corner order or location at '+angle);
  }finally{image.delete()}
 }
 for(const blank of [true,false]){
  const mat=new cv.Mat(H,W,cv.CV_8UC4,new cv.Scalar(73,80,89,255));
  try{
   if(!blank)cv.rectangle(mat,new cv.Point(135,143),new cv.Point(345,437),new cv.Scalar(215,135,88,255),-1);
   assert.equal(V.detect(cv,mat,true),null);
  }finally{mat.delete()}
 }
 console.log('Rotated and off-centre contours, blank image and flat rectangle OK');
})().catch(err=>{console.error(err);process.exitCode=1});
