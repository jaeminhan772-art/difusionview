import {diffuse} from './diffusion.js'
self.onmessage=async({data:{img,prompt,power}})=>{
 try{
  const result=await diffuse(img,prompt,power,progress=>postMessage({progress}))
  postMessage({result})
 }catch(e){postMessage({error:e.message||'failed'})}
}
