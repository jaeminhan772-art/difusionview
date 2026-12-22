import {available,cached} from './diffusion.js'
const $=id=>document.getElementById(id), video=document.querySelector('video'),dialog=document.querySelector('dialog')
const presets=[
 ['판타지',5,'보랏빛 밤하늘과 커다란 달, 반딧불이 반짝이는 신비로운 풍경','Magical fantasy art, luminous colors and atmospheric light'],
 ['시네마틱',0,'황금빛 햇살과 깊은 그림자, 영화의 한 장면처럼','Cinematic film photography'],
 ['사이버펑크',1,'푸른빛과 자홍색 네온이 빛나는 미래 도시','Cyberpunk neon sci-fi'],
 ['애니메이션',2,'선명한 윤곽선과 부드러운 파스텔 톤의 배경','Hand drawn animated film, cel shading'],
 ['유화',3,'두툼한 붓 자국과 따뜻한 색감이 느껴지는 풍경','Impressionist oil painting'],
 ['흑백',4,'빛과 그림자의 대비가 돋보이는 흑백 필름 사진','Black and white fine art photography']]
let current=0,records=[],busy=false,stream,active={source:'./lake.jpg',result:'./dream.jpg',sample:true}
const show=(id,on)=>$(id).hidden=!on
function select(i,text=presets[i][2],power=70){
 current=i
 Array.from($('styles').children).forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
 $('prompt').value=text;$('prompt').oninput();$('strength').value=power;$('strength').oninput()
}
presets.forEach(([name,id],i)=>{
 const b=document.createElement('button');b.innerHTML=`<img alt="" src="./${id}.jpg"><i data-lucide="check"></i>${name}`
 b.onclick=()=>select(i,presets[i][2],$('strength').value);$('styles').append(b)
})
lucide.createIcons({attrs:{'aria-hidden':'true'}})
$('prompt').oninput=()=>$('counter').value=`${$('prompt').value.length} / 300`
$('strength').oninput=()=>{const amount=$('strength').value+'%';$('power').value=amount;$('strength').style.setProperty('--amount',amount)}
$('drag').oninput=()=>$('stage').style.setProperty('--pos',$('drag').value+'%')
function render(){
 $("right").lastChild.textContent=active.filter?"필터 결과":"생성 결과"
 const compare=!!active.result&&!stream
 for(const id of ['after','right','split','drag','save'])show(id,compare)
 for(const id of ['camera','upload','reset','before'])show(id,!stream)
 for(const id of ['capture','stop'])show(id,!!stream)
 video.hidden=!stream
 $('left').textContent=stream?'카메라':'원본';show('sample',active.sample&&!stream)
 $('stage').classList.toggle('real',!active.sample)
 $('before').src=active.source
 if(compare){$('after').src=active.result;$('after').alt='생성 결과'}
 $('drag').value=compare?(active.sample?46:40):100;$('drag').oninput()
 document.querySelectorAll('main button:not(#closeZoom),textarea,#strength,#history').forEach(b=>b.disabled=busy)
 $('create').disabled=$('filter').disabled=busy||!!stream
 show('waiting',busy)
}
function message(text=''){$('message').textContent=text}
function stop(){stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;render()}
$('stop').onclick=stop;window.addEventListener('pagehide',stop)
$('camera').onclick=async()=>{
 message();$('camera').disabled=true
 try{
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1600}},audio:false})
  video.srcObject=stream;render();$('capture').disabled=true;await video.play();$('capture').disabled=false
 }catch{stop();message('카메라를 열지 못했어요. 브라우저에서 카메라를 허용하거나 이미지 불러오기를 이용해 주세요.')}
}
function frame(media,w,h){
 const c=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(w,h));c.width=w*scale;c.height=h*scale
 c.getContext('2d').drawImage(media,0,0,c.width,c.height)
 active={source:c.toDataURL('image/jpeg',.94)};message();stop()
}
$('capture').onclick=()=>frame(video,video.videoWidth,video.videoHeight)
$('upload').onclick=()=>$('file').click()
async function load(src){const img=new Image();img.src=src;await img.decode();return img}
$('file').onchange=async()=>{
 const f=$('file').files[0];if(!f)return
 const url=URL.createObjectURL(f)
 try{const im=await load(url);frame(im,im.width,im.height)}catch{message('이미지를 읽지 못했어요. JPG나 PNG로 다시 시도해 주세요.')}
 finally{URL.revokeObjectURL(url);$('file').value=''}
}
$('reset').onclick=()=>{active={source:'./lake.jpg',result:'./dream.jpg',sample:true};select(0);render();message()}
function zoom(on){$('stage').classList.toggle('zoom',on);show('closeZoom',on);$(on?'closeZoom':'expand').focus()}
$('expand').onclick=()=>zoom(true);$('closeZoom').onclick=()=>zoom(false)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('closeZoom').hidden)zoom(false)})
$('save').onclick=()=>{const a=document.createElement('a');a.href=active.result;a.download=`RealityView-${Date.now()}.jpg`;a.click()}
function modal(title,text){$('modalTitle').textContent=title;$('content').textContent=text;dialog.showModal()}
$('close').onclick=()=>dialog.close()
$('help').onclick=()=>modal('사용 방법','촬영하거나 사진을 불러온 뒤 스타일과 강도를 선택하세요. 예시로도 시작할 수 있어요.\n\n디퓨전은 WebGPU와 16비트 연산을 지원하는 그래픽 장치에서 실행돼요. 사진과 설명은 기기 밖으로 보내지 않아요. 영어로 짧게 입력하면 더 잘 반영돼요.\n\n필터는 모델 없이 색과 질감만 바꿔요. 프롬프트는 디퓨전에만 적용돼요.\n\n가운데 선으로 비교하고 내려받기 버튼으로 저장하세요. 최근 8개 결과는 새로고침하면 사라져요.')
$('history').onclick=()=>{
 modal('생성 기록',records.length?'새로고침하면 기록이 사라져요.':'아직 생성한 이미지가 없어요. 사진을 찍거나 예시로 이미지를 만들어 보세요.')
 records.forEach(r=>{const b=document.createElement('button'),img=new Image();img.src=r.result;img.alt='';b.append(img,`${presets[r.i][0]} · ${r.power}%${r.filter?" · 필터":""}`);b.onclick=()=>{active=r;select(r.i,r.text,r.power);render();message();dialog.close()};$('content').append(b)})
}
function filterImage(img,index,power){
 const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height
 const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0)
 const pixels=ctx.getImageData(0,0,img.width,img.height),d=pixels.data
 for(let i=0;i<d.length;i+=4){
  const r=d[i],g=d[i+1],b=d[i+2],l=.299*r+.587*g+.114*b
  let rgb
  switch(index){
   case 0:rgb=[r*.95+42,g*.68+12,b*1.14+58];break
   case 1:rgb=[r*1.18-10,g*1.08-8,b*.72+44-l*.14];break
   case 2:rgb=[r*1.6-g*.62,g*.7+b*.3-34,b*1.55+40];break
   case 3:rgb=[r,g,b].map(v=>Math.round((v*1.4-l*.32)/40)*40+10);break
   case 4:{const grain=Math.random()*18-9;rgb=[r,g,b].map((v,c)=>Math.round(v/23)*23+grain+15-c*8);break}
   default:rgb=[l,l,l].map(v=>v*1.25-32)
  }
  for(let c=0;c<3;c++)d[i+c]+=(rgb[c]-d[i+c])*power/100
 }
 ctx.putImageData(pixels,0,0);return canvas.toDataURL('image/jpeg',.95)
}
const descriptions=['violet night sky, large glowing full moon and fireflies','golden sunlight, dramatic shadows','futuristic city, blue and pink neon','pastel colors, crisp outlines','thick brush strokes and warm colors','high contrast monochrome, film grain']
let job
function generate(img,prompt,power){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./render.js',import.meta.url),{type:'module'});job={worker,reject}
  worker.onmessage=({data})=>{
   if(data.progress)$('waiting').querySelector('p').textContent=data.progress
   else if(data.error)reject(Error(data.error))
   else resolve(data.result)
  }
  worker.onerror=()=>reject(Error('worker'))
  worker.postMessage({img,prompt,power},[img])
 })
}
$('cancel').onclick=()=>job?.reject(Error('cancel'))
async function transform(ai){
 if(busy||stream)return
 const text=$('prompt').value,power=+$('strength').value,source=active.source
 const prompt=presets[current][3]+', '+(text===presets[current][2]?descriptions[current]:text)
 $('waiting').querySelector('p').textContent=ai?'모델 준비 중':'필터 적용 중'
 busy=true;message();render();$('stage').scrollIntoView({block:'nearest'})
 show('cancel',ai);$('cancel').disabled=false
 const start=Date.now();$('elapsed').textContent='';const timer=setInterval(()=>$('elapsed').textContent=`${Math.floor((Date.now()-start)/1000)}초`,1000)
 try{
  const img=await load(source)
  const result=ai?await generate(await createImageBitmap(img),prompt,power):filterImage(img,current,power)
  active={result,source,text,power,i:current,filter:!ai};records.unshift(active);records.length=Math.min(8,records.length)
 }catch(e){message(e.message==='cancel'?'생성을 취소했어요.':'처리하지 못했어요. 인터넷 연결과 그래픽 메모리를 확인한 뒤 다시 시도하거나 필터를 이용해 주세요.')}
 finally{job?.worker.terminate();job=null;clearInterval(timer);busy=false;render()}
}
$('filter').onclick=()=>transform(false)
$('create').onclick=async()=>{
 if(!await available().catch(()=>false)){
  modal('디퓨전 실행 조건','이 브라우저에서 WebGPU 16비트 연산을 사용할 수 없어요. 지원하는 PC의 최신 Chrome 또는 Edge에서 그래픽 가속을 켜 주세요.\n\n지금은 사진의 색과 질감을 바꾸는 필터를 사용할 수 있어요.')
  offer('필터 적용',()=>transform(false));return
 }
 if(await cached().catch(()=>false))return transform(true)
 modal('디퓨전 모델 준비','처음 실행할 때 약 2.6GB의 SD-Turbo 모델을 내려받아요. 브라우저에 공간이 있으면 다음에도 재사용해요. 사진과 설명은 이 기기에서만 처리해요.\n\n이 모델은 비상업적 연구용이에요. ')
 const link=document.createElement('a');link.href='https://huggingface.co/schmuell/sd-turbo-ort-web/blob/main/LICENSE';link.target='_blank';link.rel='noopener noreferrer';link.textContent='모델 이용 조건 보기';$('content').append(link)
 offer('다운로드하고 생성',()=>transform(true))
}
function offer(text,fn){const b=document.createElement('button');b.textContent=text;b.className='action';b.onclick=()=>{dialog.close();fn()};$('content').append(b)}
select(0);render()
