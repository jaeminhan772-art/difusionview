// SD-Turbo img2img. Only static, versioned model files are requested.
const root = 'https://huggingface.co/schmuell/sd-turbo-ort-web/resolve/ace89b7d2cd849f9a73914cdbb8a3ea60c853dd1/'
const sizes = {text_encoder:681393168,vae_encoder:68430468,unet:1733430199,vae_decoder:99094314}
const cacheName = 'realityview-sdturbo-1'
const side = 512, area = side*side
const dims = [1,4,64,64]

export async function available(){
 const gpu = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
 return !!gpu?.features.has('shader-f16') && gpu.limits.maxBufferSize >= 268435456
}
export async function cached(){
 const cache = await caches.open(cacheName)
 const files = await cache.keys()
 return Object.keys(sizes).every(name=>files.some(r=>r.url===root+name+'/model.onnx'))
}
async function file(path){
 const url=root+path
 const cache=await caches.open(cacheName).catch(()=>null)
 let response=await cache?.match(url)
 if(!response){
  response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'})
  if(response.status!==200)throw Error('download')
  // Consume both branches concurrently to avoid queuing a whole model in JS.
  if(cache)cache.put(url,response.clone()).catch(()=>{})
 }
 return response
}

// CLIP byte-level BPE, including the OpenCLIP end token and zero padding.
export async function tokenize(prompt){
 const [vocab,merges]=await Promise.all([file('tokenizer/vocab.json').then(r=>r.json()),file('tokenizer/merges.txt').then(r=>r.text())])
 const ranks=new Map(merges.trim().split(/\r?\n/).slice(1).map((s,i)=>[s,i]))
 let extra=256
 const chars=Array.from({length:256},(_,i)=>String.fromCharCode(i>=33&&i<=126||i>=161&&i<=172||i>=174?i:extra++))
 const ids=[49406], encoder=new TextEncoder()
 for(const word of prompt.normalize('NFC').toLowerCase().match(/'s|'t|'re|'ve|'m|'ll|'d|\p{L}+|\p{N}|[^\s\p{L}\p{N}]+/gu)||[]){
  const tokens=Array.from(encoder.encode(word),b=>chars[b]);tokens[tokens.length-1]+='</w>'
  while(tokens.length>1){
   let best=Infinity,pair
   for(let i=1;i<tokens.length;i++){
    const p=tokens[i-1]+' '+tokens[i],rank=ranks.get(p)
    if(rank<best){best=rank;pair=p}
   }
   if(!pair)break
   for(let i=1;i<tokens.length;i++)if(tokens[i-1]+' '+tokens[i]===pair)tokens.splice(i-1,2,tokens[i-1]+tokens[i])
  }
  ids.push(...tokens.map(t=>vocab[t]??49407));if(ids.length>=76)break
 }
 const result=new Int32Array(77);result.set(ids.slice(0,76));result[Math.min(76,ids.length)]=49407
 return result
}

async function session(ort,name,report){
 const response=await file(name+'/model.onnx'), reader=response.body.getReader()
 const data=new Uint8Array(sizes[name]);let pos=0,last=-1
 while(true){
  const {done,value}=await reader.read();if(done)break
  data.set(value,pos);pos+=value.length
  const percent=Math.floor(pos/data.length*100)
  if(last!==percent){report(`모델 준비 ${percent}%`);last=percent}
 }
 if(pos!==data.length)throw Error('incomplete model')
 report('연산 준비 중')
 return ort.InferenceSession.create(data,{executionProviders:['webgpu'],graphOptimizationLevel:'basic',enableMemPattern:false})
}

// Convert normalized pixels to IEEE binary16 for this encoder's FP16 input.
function half(x){
 if(!x)return 0
 const sign=x<0?32768:0,a=Math.abs(x),e=Math.floor(Math.log2(a))
 return sign+((e+15)<<10)+Math.round((a/2**e-1)*1024)
}
function float(h){
 const exp=h>>10&31
 return (h&32768?-1:1)*(exp?1+(h&1023)/1024:(h&1023)/1024)*2**(exp?exp-15:-14)
}
export function sigma(t){
 let alpha=1
 for(let i=0;i<=t;i++)alpha*=1-(Math.sqrt(.00085)+(Math.sqrt(.012)-Math.sqrt(.00085))*i/999)**2
 return Math.sqrt(1/alpha-1)
}
const noise=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(2*Math.PI*Math.random())

export async function diffuse(img,prompt,strength,progress){
 const ort=await import('./lib/ort.webgpu.min.mjs')
 ort.env.wasm.numThreads=1
 ort.env.wasm.wasmPaths=new URL('./lib/',import.meta.url).href
 const canvas=new OffscreenCanvas(side,side)
 const ctx=canvas.getContext('2d'),scale=side/Math.max(img.width,img.height)
 const w=Math.max(1,Math.round(img.width*scale)),h=Math.max(1,Math.round(img.height*scale)),x=Math.floor((side-w)/2),y=Math.floor((side-h)/2)
 ctx.drawImage(img,x,y,w,h)
 const pixels=ctx.getImageData(0,0,side,side),bytes=pixels.data
 const planar=new Uint16Array(3*area)
 for(let i=0;i<area;i++)for(let c=0;c<3;c++)planar[c*area+i]=half(bytes[4*i+c]/127.5-1)
 const ids=await tokenize(prompt)
 async function run(name,label,fn){
  const report=s=>progress(`${label} · ${s}`)
  const model=await session(ort,name,report)
  try{report('처리 중');return await fn(model)}finally{await model.release()}
 }
 const text=await run('text_encoder','1/4 설명 읽기',async m=>(await m.run({input_ids:new ort.Tensor('int32',ids,[1,77])})).last_hidden_state)
 const encoded=await run('vae_encoder','2/4 사진 분석',async m=>(await m.run({sample:new ort.Tensor('float16',planar,[1,3,512,512])})).latent_sample)
 const raw=new Uint16Array(encoded.data.buffer,encoded.data.byteOffset,encoded.data.length)
 const z=Float32Array.from(raw,n=>float(n)*.18215)
 const start=Math.round(110+strength*6.4),steps=[start,...[499,249].filter(t=>t<start-80)]
 const initial=sigma(start)
 for(let i=0;i<z.length;i++)z[i]+=noise()*initial
 await run('unet','3/4 디퓨전',async m=>{
  for(const [k,t] of steps.entries()){
   progress(`3/4 디퓨전 · ${k+1}/${steps.length}단계`)
   const s=sigma(t),delta=(k+1<steps.length?sigma(steps[k+1]):0)-s
   const input=z.map(v=>v/Math.sqrt(1+s*s))
   const {out_sample}=await m.run({sample:new ort.Tensor('float32',input,dims),timestep:new ort.Tensor('int64',BigInt64Array.of(BigInt(t)),[1]),encoder_hidden_states:text})
   for(let i=0;i<z.length;i++)z[i]+=delta*out_sample.data[i]
  }
 })
 const decoded=await run('vae_decoder','4/4 이미지 복원',async m=>(await m.run({latent_sample:new ort.Tensor('float32',z.map(v=>v/.18215),dims)})).sample.data)
 if(!decoded.every(Number.isFinite))throw Error('invalid pixels')
 for(let i=0;i<area;i++){
  for(let c=0;c<3;c++)bytes[4*i+c]=(decoded[c*area+i]+1)*127.5
  bytes[4*i+3]=255
 }
 canvas.width=w;canvas.height=h;ctx.putImageData(pixels,-x,-y)
 const reader=new FileReaderSync()
 return reader.readAsDataURL(await canvas.convertToBlob({type:'image/jpeg',quality:.95}))
}
