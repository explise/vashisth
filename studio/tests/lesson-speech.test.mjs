import test from 'node:test';
import assert from 'node:assert/strict';
import {lessonSpeech} from '../lesson-speech.mjs';
import {Readable} from 'node:stream';

const env={VASHISTH_VOICE:'1',TUTOR_PROVIDER:'sarvam',SARVAM_API_KEY:'test'};
async function post(adapter,url,body,origin='http://localhost:8321'){
 const req=Readable.from([Buffer.from(body)]);
 Object.assign(req,{url,method:'POST',headers:{origin,host:'localhost:8321',
    'content-type':url==='/listen'?'audio/webm':'application/json'}});
 return adapter.handle(req,(status,data)=>({status,data}));
}
test('Lesson audio requires explicit opt-in, Sarvam, same origin and bounded inputs',async()=>{
 let calls=0;
 const mock=()=>calls++;
 for(const change of [{VASHISTH_VOICE:'0'},{SARVAM_API_KEY:''}]){
   assert.equal((await post(lessonSpeech({...env,...change},mock),'/listen','sample')).status,403);
 }
 const speech=lessonSpeech(env,mock);
 assert.equal((await post(speech,'/listen','sample','https://example.org')).status,403);
 assert.equal((await post(speech,'/listen',Buffer.alloc(1000001))).status,413);
 assert.equal((await post(speech,'/speak',JSON.stringify({language:'hi-IN',text:'x'.repeat(2501)}))).status,400);
 assert.equal(calls,0);
});
test('Lesson speech uses unmodified transcript and Bulbul v4 Flash with redirects blocked',async()=>{
 const calls=[];
 const speech=lessonSpeech(env,async(url,opts)=>{
   calls.push(opts);
   return Response.json(url.endsWith('speech-to-text')?{transcript:'55 degrees'}:{audios:['UklGRg==']});
 });
 assert.deepEqual((await post(speech,'/listen','sample')).data,{transcript:'55 degrees'});
 assert.equal(calls[0].body.get('model'),'saaras:v4');
 assert.equal(calls[0].body.get('mode'),'codemix');
 const result=await post(speech,'/speak',JSON.stringify({language:'hi-IN',text:'नमस्ते'}));
 assert.equal(result.data.toString(),'RIFF');
 assert.equal(JSON.parse(calls[1].body).model,'bulbul:v4-flash');
 assert.equal(JSON.parse(calls[1].body).language_code,'hi-IN');
 assert.ok(calls.every(c=>c.redirect==='error'));
});
