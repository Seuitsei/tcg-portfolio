// Feed the regular video element from a generated stream. No camera access.
const fixtures={
 fr:['base1-5','fr/base/base1/5'],
 ja:['S12a-177','ja/S/S12a/177'],
 en:['base1-5','en/base/base1/5']
};
export async function makeDemo(lang,video,guide,signal){
 const [id,path]=fixtures[lang];
 const canvas=document.createElement('canvas');
 if(!canvas.captureStream)throw Error('Ce navigateur ne prend pas en charge la simulation vidéo.');
 const response=await fetch('https://assets.tcgdex.net/'+path+'/low.webp',{signal});
 if(!response.ok)throw Error('Image de test indisponible.');
 const image=await createImageBitmap(await response.blob());
 if(signal.aborted){image.close();throw Error('Test interrompu.')}
 const rect=video.getBoundingClientRect();
 const scale=1440/Math.max(rect.width,rect.height);
 canvas.width=Math.max(2,2*Math.round(rect.width*scale/2));
 canvas.height=Math.max(2,2*Math.round(rect.height*scale/2));
 const ctx=canvas.getContext('2d',{alpha:false});
 let shiftedUntil=0,shifted=false,reset=false,started=0,reads=0,frames=0;
 function paint(){
  const view=video.getBoundingClientRect(),box=guide.getBoundingClientRect();
  if(!view.width||!box.width)return;
  const ratio=Math.max(view.width/canvas.width,view.height/canvas.height);
  const w=box.width/ratio,h=box.height/ratio;
  const offset=performance.now()<shiftedUntil?w*.33:0;
  ctx.fillStyle='#414751';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,(canvas.width-w)/2+offset,(canvas.height-h)/2,w,h);
  // A changing dot outside the card also makes identical frames available to the stream.
  ctx.fillStyle=frames++%2?'#414751':'#414752';ctx.fillRect(0,0,2,2);
 }
 let stream;
 try{paint();stream=canvas.captureStream(12)}catch(error){image.close();throw error}
 const timer=setInterval(paint,90);
 signal.addEventListener('abort',()=>{
  clearInterval(timer);stream.getTracks().forEach(t=>t.stop());image.close();
 },{once:true});
 return {
  stream,id,
  begin(){started=performance.now();reads=0;shifted=false;reset=false;shiftedUntil=0},
  read(count){
   reads++;
   if(count===1&&!shifted){
    shifted=true;shiftedUntil=performance.now()+820;
    paint();
   }
  },
  onMotion(){if(shifted)reset=true},
  report(winner){
   const seconds=((performance.now()-started)/1000).toFixed(1).replace('.',',');
   const success=winner===id&&reset&&reads>=4;
   return (success?'Test Auto réussi':'Test Auto non validé')+' · '+id+' attendu · '+reads+' lectures fortes · mouvement '+(reset?'détecté':'non détecté')+' · '+seconds+' s au total';
  }
 };
}
