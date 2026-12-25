import {supported} from './locales.mjs';
export function indicTools(env,request=fetch){
 const key=env.SARVAM_API_KEY;
 const enabled=!!key&&env.VASHISTH_LANGUAGES==='1';
 let calls=0;
 async function handle(req,send){
   if(!enabled||req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||
      req.headers['content-type']!=='application/json')return send(403,{});
   try{
     let size=0;const parts=[];
     for await(const part of req){
       if((size+=part.length)>10000)return send(413,{});
       parts.push(part);
     }
     const {text,target,action}=JSON.parse(Buffer.concat(parts).toString());
     const roman=action==='transliterate';
     if(!supported(target)||target==='en-IN'||(!roman&&action!=='translate')||
        typeof text!=='string'||!text.trim()||text.length>1000)return send(400,{});
     if(calls>=100)return send(429,{});
     calls++;
     const response=await request('https://api.sarvam.ai/'+action,{
       method:'POST',headers:{'api-subscription-key':key,'Content-Type':'application/json'},
       redirect:'error',signal:AbortSignal.timeout(15000),
       body:JSON.stringify({input:text,source_language_code:'en-IN',target_language_code:target,
        ...(!roman?{model:'sarvam-translate:v1'}:{})})
     });
     if(!response.ok)return send(502,{});
     const result=(await response.json())[roman?'transliterated_text':'translated_text'];
     if(typeof result!=='string'||!result.trim()||result.length>4200)return send(502,{});
     return send(200,{text:result});
   }catch{return send(502,{})}
 }
 return {enabled,handle};
}
