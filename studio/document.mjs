import {supported} from './locales.mjs';
const base='https://api.sarvam.ai/doc-ai/v1/job/';
export function readBlocks(result){
 const doc=result.documents?.[0];
 const blocks=doc?.pages?.[0]?.blocks;
 if(!Array.isArray(blocks))throw Error('Missing text');
 const raw=blocks.slice().sort((a,b)=>a.reading_order-b.reading_order)
  .map(b=>typeof b.text==='string'?b.text.trim():'').filter(Boolean).join('\n');
 if(!raw||raw.length>12000)throw Error('Check page size');
 const text=raw.replace(/([0-9])\s*\^\s*[○∘°]/gu,'$1°');
 return {text,normalized:text!==raw,incomplete:!!doc.partial||doc.status!=='completed'};
}
export async function readDocument(image,key,code,request=fetch,delay=ms=>new Promise(r=>setTimeout(r,ms))){
 const signal=AbortSignal.timeout(45000);
 async function call(path,body){
   const response=await request(base+path,{method:body?'POST':'GET',body,signal,
     headers:{'api-subscription-key':key},redirect:'error'});
   if(!response.ok)throw Error('Document unavailable');
   return response.json();
 }
 const form=new FormData();
 form.set('file',new Blob([image],{type:'image/jpeg'}),'page.jpg');
 form.set('language',supported(code)?code:'indic');
 form.set('output_format','json');
 const {job_id:id}=await call('parse',form);
 if(typeof id!=="string"||!/^[a-z0-9-]{1,100}$/i.test(id))throw Error('Invalid job');
 for(let i=0;i<20;i++){
   await delay(Math.min(600+i*250,2000));
   const {status}=await call(id+'/status');
   if(['completed','partially_completed'].includes(status)){
     const result=readBlocks(await call(id+'/results'));
     return {...result,incomplete:result.incomplete||status!=='completed'};
   }
   if(['failed','rejected'].includes(status))break;
 }
 throw Error('Document not ready');
}
