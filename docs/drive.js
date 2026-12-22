const $=id=>document.getElementById(id),video=$('video'),scene=$('scene'),ctx=scene.getContext('2d')
const make=()=>document.createElement('canvas').getContext('2d',{willReadFrequently:true})
const frame=make(),tiny=make(),view=make(),grid=make()
const worker=new Worker('./depth.js',{type:'module'})
const modes=[...document.querySelectorAll('nav button')],dialog=document.querySelector('dialog')
let mode=0,lift=10,camera,url,depth,generation=0,pending=false,failed=false,lastFrame=-1,lastRequest=0,dirty=true,example=true
const poster=new Image();poster.src='./road.jpg';poster.onload=()=>dirty=true
const clamp=(v,max=1)=>Math.max(0,Math.min(max,v))
const format=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':')
function invalidate(){generation++;depth=null;dirty=true;lastFrame=-1}
function status(){
 $('state').classList.toggle('ready',!!depth)
 $('state').textContent=mode===1?'전방 카메라 원본':failed?'깊이 분석 불가 · 평면 추정':!depth?'기기에서 깊이 분석 중…':mode===2?'상대 깊이 · 밝을수록 가까움':'단일 카메라 · 깊이 추정 적용'
}
worker.onmessage=({data})=>{
 pending=false
 if(data.error){failed=true;status();return}
 if(data.id!==generation){dirty=true;return}
 if(depth&&depth.w===data.w&&depth.h===data.h){
  for(let i=0;i<data.map.length;i++)data.map[i]=Math.round(.73*data.map[i]+.27*depth.map[i])
 }
 depth=data;dirty=true;status()
}
worker.onerror=()=>{failed=true;pending=false;status()}
function estimate(img,ratio){
 if(failed||pending)return
 const w=280,h=Math.max(112,Math.round(20/ratio)*14)
 tiny.canvas.width=w;tiny.canvas.height=h
 tiny.drawImage(img,0,0,w,h)
 const pixels=tiny.getImageData(0,0,w,h).data
 pending=true;lastRequest=performance.now()
 worker.postMessage({id:generation,width:w,height:h,pixels},[pixels.buffer])
}
function prepare(w,h){
 for(const g of [view,grid]){g.canvas.width=w;g.canvas.height=h}
 const bg=grid.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#6f93b7');bg.addColorStop(.45,'#435367');bg.addColorStop(1,'#111d2b');grid.fillStyle=bg;grid.fillRect(0,0,w,h)
 grid.strokeStyle='#abddfe35';grid.beginPath()
 for(let n=-30;n<=30;n++){grid.moveTo(w/2,h*.32);grid.lineTo(w/2+n*h*.18,h)}
 for(let n=0;n<=24;n++){const y=h*(.32+.68/(1+n*.19));grid.moveTo(0,y);grid.lineTo(w,y)}
 grid.stroke()
}
// Inverse perspective warp. For each output pixel solve for its source ray
// after pulling the camera back and lifting it in normalized inverse-depth units.
function reproject(w,h){
 const ratio=w/h,sw=frame.canvas.width,sh=frame.canvas.height
 const rgb=frame.getImageData(0,0,sw,sh).data
 const out=view.createImageData(w,h),dst=out.data
 const {map,w:dw,h:dh}=depth||{},horizon=example?.59:.5,bottom=example?.918:1
 const height=lift*.033,back=.39,cy=.315-(lift-10)*.009
 const sx=1.17*sw/sh/ratio,sy=1.17
 for(let y=0,k=0;y<h;y++){
  const dy=y/h-cy,ground=clamp(dy/((bottom-horizon)*sy+height-back*dy))
  for(let x=0;x<w;x++,k+=4){
   const dx=(x/w-.5)/sx
   let d=ground,u,v
   for(let step=0;step<3;step++){
    u=.5+dx*(1+back*d);v=horizon+(dy*(1+back*d)-height*d)/sy
    if(!map||u<0||u>=1||v<0||v>=1)break
    const mx=u*(dw-1),my=v*(dh-1),p=(my|0)*dw+(mx|0),tx=mx-(mx|0),ty=my-(my|0)
    const top=map[p]+tx*(map[p+1]-map[p])
    const base=map[p+dw]+tx*(map[p+dw+1]-map[p+dw])
    const near=(top+(base-top)*ty)/255
    const plane=clamp((v-horizon)/(bottom-horizon))
    const target=near*(example?1.43:1.1)
    d=.56*d+.44*(plane*.46+target*.54)
   }
   if(u<0||u>=1||v<0||v>=bottom)continue
   const i=4*((v*sh|0)*sw+(u*sw|0))
   dst[k]=rgb[i];dst[k+1]=rgb[i+1];dst[k+2]=rgb[i+2]
   dst[k+3]=255*clamp(Math.min(u,1-u,bottom-v)*22)
  }
 }
 view.putImageData(out,0,0);ctx.drawImage(grid.canvas,0,0,w,h)
 ctx.drawImage(view.canvas,0,0,w,h)
}
function paint(img){
 const w=scene.width,h=scene.height,iw=img.videoWidth||img.naturalWidth,ih=img.videoHeight||img.naturalHeight
 if(!iw||!w)return
 const ratio=Math.max(1,Math.min(2.4,iw/ih)),sw=960,sh=Math.round(sw/ratio)
 if(frame.canvas.height!==sh){frame.canvas.width=sw;frame.canvas.height=sh}
 const s=Math.max(sw/iw,sh/ih)
 frame.drawImage(img,(sw-iw*s)/2,(sh-ih*s)/2,iw*s,ih*s)
 if(!depth||(!video.paused&&performance.now()-lastRequest>180))estimate(frame.canvas,ratio)
 if(mode===0){reproject(w,h);return}
 ctx.fillStyle='#08131f';ctx.fillRect(0,0,w,h)
 let src=img
 if(mode===2){
  if(!depth)return
  const {map,w:dw,h:dh}=depth
  tiny.canvas.width=dw;tiny.canvas.height=dh
  const pixels=tiny.createImageData(dw,dh)
  for(let i=0;i<map.length;i++){
   const t=map[i]/255
   pixels.data.set([15+240*t*t,18+234*Math.sqrt(t),52+165*Math.sin(t*2.3),255],i*4)
  }
  tiny.putImageData(pixels,0,0);src=tiny.canvas
 }
 const a=mode===1?iw/ih:ratio,bw=Math.min(w,h*a),bh=bw/a
 ctx.drawImage(src,(w-bw)/2,(h-bh)/2,bw,bh)
}
new ResizeObserver(()=>{
 const scale=Math.min(1.5,1440/scene.clientWidth,900/scene.clientHeight)
 scene.width=Math.round(scene.clientWidth*scale);scene.height=Math.round(scene.clientHeight*scale)
 prepare(scene.width,scene.height);dirty=true
}).observe(scene)
function loop(){
 requestAnimationFrame(loop)
 if(!dirty&&lastFrame===video.currentTime)return
 const img=video.readyState>=2?video:example?poster:null
 if(!img||img===poster&&!poster.naturalWidth)return
 dirty=false;lastFrame=video.currentTime;paint(img)
 if(!camera&&Number.isFinite(video.duration)){
  $('seek').max=video.duration;$('seek').value=video.currentTime;$('clock').textContent=format(video.currentTime)+' / '+format(video.duration)
 }
}
function setMode(index){mode=index;modes.forEach((b,i)=>b.setAttribute('aria-pressed',i===index));$('car').hidden=$('tools').hidden=!!index;dirty=true;status()}
modes.forEach((b,i)=>b.onclick=()=>setMode(i))
function change(n){lift=clamp(lift+n-5,12)+5;$('height').value=(lift/10).toFixed(1)+'×';dirty=true}
$('up').onclick=()=>change(1);$('down').onclick=()=>change(-1)
function icon(){
 $('play').innerHTML=`<i data-lucide="${video.paused?'play':'pause'}"></i>`;$('play').setAttribute('aria-label',video.paused?'재생':'일시 정지');lucide.createIcons({attrs:{'aria-hidden':'true'}})
}
video.onplay=video.onpause=icon
video.onloadeddata=()=>{invalidate();status()}
video.onerror=()=>{$('error').textContent='영상을 열 수 없어요. 브라우저에서 재생 가능한 MP4나 WebM 파일을 선택해 주세요.'}
$('play').onclick=()=>video.paused?video.play().catch(()=>video.onerror()):video.pause()
$('seek').oninput=()=>{video.currentTime=+$('seek').value;invalidate()}
video.onseeked=()=>{invalidate();status()}
function cleanup(){
 camera?.getTracks().forEach(t=>t.stop());camera=null;video.pause();video.srcObject=null
 if(url)URL.revokeObjectURL(url);url=null
}
async function source(type,input){
 cleanup();invalidate();$('error').textContent='';example=type==='example'
 if(type==='camera'){
  camera=input;video.removeAttribute('src');video.srcObject=camera
  camera.getVideoTracks()[0].onended=()=>source('example')
 }else video.src=example?'./drive.webm':(url=URL.createObjectURL(input))
 $('source').textContent=camera?'카메라 연결됨':example?'예시 영상':'내 영상'
 $('camera').querySelector('span').textContent=camera?'카메라 끄기':'카메라 켜기'
 for(const id of ['seek','clock','play'])$(id).hidden=!!camera
 status();if(!example)await video.play().catch(()=>video.onerror())
}
$('camera').onclick=async()=>{
 if(camera)return source('example')
 $('camera').disabled=true
 try{const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},aspectRatio:{ideal:16/9}},audio:false});await source('camera',stream)}
 catch{$('error').textContent='카메라를 열 수 없어요. 브라우저 권한을 확인하거나 녹화 영상을 불러오세요.'}
 finally{$('camera').disabled=false}
}
$('file').onchange=()=>{const file=$('file').files[0];if(file)source('file',file);$('file').value=''}
$('upload').onclick=()=>$('file').click();$('reset').onclick=()=>{change(10-lift);setMode(0);source('example')}
$('snapshot').onclick=()=>{
 const c=make();c.canvas.width=scene.width;c.canvas.height=scene.height;c.drawImage(scene,0,0)
 if(!mode){const rect=$('car').getBoundingClientRect(),box=scene.getBoundingClientRect(),s=scene.width/box.width;c.drawImage($('car'),(rect.left-box.left)*s,(rect.top-box.top)*s,rect.width*s,rect.height*s)}
 const link=document.createElement('a');link.href=c.canvas.toDataURL('image/jpeg',.94);link.download=`RealityView-${Date.now()}.jpg`;link.click()
}
$('expand').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if($('viewer').requestFullscreen)await $('viewer').requestFullscreen().catch(()=> $('viewer').classList.toggle('wide'));else $('viewer').classList.toggle('wide')}
$('help').onclick=()=>dialog.showModal();dialog.querySelector('button').onclick=()=>dialog.close()
window.addEventListener('pagehide',cleanup)
icon();loop()
