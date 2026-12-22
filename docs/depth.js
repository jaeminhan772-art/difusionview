import * as ort from './lib/ort.webgpu.min.mjs'
ort.env.wasm.wasmPaths=new URL('./lib/',import.meta.url).href
ort.env.wasm.numThreads=1
const mean=[.485,.456,.406],std=[.229,.224,.225]
let model
self.onmessage=async ({data:{pixels,id,width,height}})=>{
 try{
  model??=await ort.InferenceSession.create('./lib/depth.onnx',{executionProviders:['wasm']})
  const n=width*height,input=new Float32Array(3*n)
  for(let c=0;c<3;c++)for(let i=0;i<n;i++)input[c*n+i]=(pixels[i*4+c]/255-mean[c])/std[c]
  const result=await model.run({[model.inputNames[0]]:new ort.Tensor('float32',input,[1,3,height,width])})
  const tensor=result[model.outputNames[0]],values=tensor.data
  const sample=values.filter((_,i)=>i%13===0).sort(),low=sample[Math.floor(sample.length*.02)],high=sample[Math.floor(sample.length*.99)]
  const map=Uint8Array.from(values,v=>Math.max(0,Math.min(255,255*(v-low)/Math.max(.0001,high-low))))
  self.postMessage({id,map,w:tensor.dims.at(-1),h:tensor.dims.at(-2)},[map.buffer])
 }catch(err){self.postMessage({error:String(err)})}
}
