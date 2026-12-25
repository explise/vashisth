import {supported} from './locales.mjs';
import {transcribe} from './studies/speech.mjs';

// Keep the normal lesson flow separate from the study that plants errors.
export function lessonSpeech(env,request=fetch){
 const key=env.SARVAM_API_KEY;
 const enabled=!!key && env.VASHISTH_VOICE==='1';
 let calls=0;
 async function handle(req,send){
   const listen=req.url==='/listen';
   if(!enabled || req.method!=='POST' || req.headers.origin!=='http://'+req.headers.host ||
      req.headers['content-type']!==(listen?'audio/webm':'application/json'))return send(403,{});
   try{
     const chunks=[];
     let length=0;
     for await(const part of req){
       length+=part.length;
       if(length>(listen?1000000:12000))return send(413,{});
       chunks.push(part);
     }
     if(!length)return send(400,{});
     if(calls>=80)return send(429,{});
     const data=Buffer.concat(chunks);
     if(listen){
       calls++;
       return send(200,{transcript:await transcribe(data,'codemix',key,request)});
     }
     const {text,language}=JSON.parse(data.toString())??{};
     if(typeof text!=='string'||!text.trim()||text.length>2500||!supported(language))
       return send(400,{});
     calls++;
     const response=await request('https://api.sarvam.ai/text-to-speech',{
       method:'POST',headers:{'api-subscription-key':key,'Content-Type':'application/json'},
       body:JSON.stringify({model:'bulbul:v4-flash',text,language_code:language,output_audio_codec:'wav'}),
       signal:AbortSignal.timeout(20000),redirect:'error'
     });
     if(!response.ok)return send(502,{});
     const audio=(await response.json()).audios?.[0];
     if(typeof audio!=='string'||!audio.length)return send(502,{});
     return send(200,Buffer.from(audio,'base64'),'audio/wav');
   }catch{return send(502,{})}
 }
 return {enabled,handle};
}
