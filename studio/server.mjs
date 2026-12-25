import {transcribe} from './studies/speech.mjs';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {requestData,teach} from './tutor.mjs';
import {receive} from './harness.mjs';
import {createProviderClient,ProviderError} from './providers.mjs';
const waiting=new Map();
const port=Number(process.env.PORT||8321);
const providerName=process.env.TUTOR_PROVIDER||'deepseek';
const session=randomUUID();
const host='127.0.0.1';
let tutorClient;
try{tutorClient=createProviderClient({provider:providerName,env:process.env,session,timeoutMs:Number(process.env.TUTOR_TIMEOUT_MS)||35000,budget:Number(process.env.TUTOR_SESSION_BUDGET)||40});}
catch(error){console.error(error.message);process.exit(1);}
const hasTextKey=!!tutorClient.config.key;
const files=new Set(['review.mjs','review-panel.mjs','summary.mjs','transfer.mjs','transfer.css','playback.mjs','index.html','style.css','app.mjs','drawing.mjs','catalog.mjs','core.mjs','practice.mjs',
 'capacitor-tutor.mjs','hints.mjs','reasoning-check.mjs','active-attempt.mjs','practice-store.mjs','derivative-bank.mjs','evidence.mjs','recommend.mjs','concepts.mjs',
 'sceneplan.mjs','composed.mjs','adapters.mjs','primitives.mjs','fourbar.mjs','synced.mjs','selection.mjs','compare.mjs','checkpoint.mjs','study-sheet.mjs','scene-file.mjs','prediction.mjs',
 ...['math','engineering','physics','science','computing'].map(f=>'scenes/'+f+'.mjs'),
 ...['search','circle','flight'].map(f=>'lab/models/'+f+'.mjs')]);
if(process.env.VASHISTH_STUDY_FIXTURES==='1')for(const path of ['studies/voice.html','studies/voice.mjs','pdf-select.mjs','import-review.mjs','studies/worksheet.html','studies/worksheet.mjs','studies/worksheet.css'])files.add(path);
const headers={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff'};
function providerForRequest(signal){return tutorClient.completion(signal);}
let active=0,studyRequests=0;
const studySpeech=process.env.VASHISTH_STUDY_FIXTURES==='1'&&
  process.env.VASHISTH_STUDY_SPEECH==='1'&&!!process.env.SARVAM_API_KEY;
createServer(async(req,res)=>{
 const send=(code,obj,mime='application/json')=>{
   if(res.destroyed)return;
   res.writeHead(code,{...headers,'Content-Type':mime+'; charset=utf-8'});
   res.end(Buffer.isBuffer(obj)?obj:JSON.stringify(obj));
 };
 if(![host+':'+port,'localhost:'+port].includes(req.headers.host))return send(403,{});
 const name=req.url.split('?')[0].slice(1)||'index.html';
 if(req.method==='GET'&&files.has(name)){
   try{
     const path=new URL((name.startsWith('lab/')?'../':'./')+name,import.meta.url);
     return send(200,await readFile(path),name.endsWith('html')?'text/html':name.endsWith('css')?'text/css':'text/javascript');
   }catch{return send(404,{})}
 }
 if(req.method==='GET'&&name==='study-speech')return send(200,{enabled:studySpeech});
 if(req.method==='POST'&&name==='study-speech'){
   if(!studySpeech||req.headers.origin!=='http://'+req.headers.host||
      req.headers['content-type']!=='audio/webm')return send(403,{});
   if(studyRequests>=24)return send(429,{});
   try{
     let size=0;const chunks=[];
     for await(const chunk of req){
       size+=chunk.length;
       if(size>1000000)return send(413,{});
       chunks.push(chunk);
     }
     if(!size)return send(400,{});
     if(studyRequests>=24)return send(429,{});
     studyRequests++;
     const mode=req.headers['x-study-mode'];
     const transcript=await transcribe(Buffer.concat(chunks),mode,process.env.SARVAM_API_KEY);
     return send(200,{transcript});
   }catch{return send(502,{})}
 }
 if(req.method==='GET'&&name==='status'){
   const overall=tutorClient.overallStatus();
   return send(200,{connected:hasTextKey,provider:overall.provider,
     capabilities:overall.capabilities,states:overall.states,telemetry:tutorClient.telemetry()});
 }
 if(req.method!=='POST'||!['/ask','/frame'].includes(req.url)||req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')return send(403,{});
 if(!hasTextKey&&req.url==='/ask')return send(503,{error:'Tutor offline. No server-side provider key is configured for chat.'});
 if(active>=5&&req.url==='/ask')return send(429,{error:'Tutor busy. Try again in a moment.'});
 let data;
 try{
   const parts=[];let length=0;
   for await(const part of req){length+=part.length;if(length>40000)return send(413,{});parts.push(part)}
   const body=JSON.parse(Buffer.concat(parts).toString());
   if(req.url==='/frame'){
     return send(200,receive(body,waiting));
   }
   data=requestData(body);
   data.session=body.frame?.session;
   data.seq=body.frame?.seq;
 }catch{return send(400,{error:'This lesson state is invalid. Reset and retry.'})}
 const controller=new AbortController();
 res.on('close',()=>controller.abort());
 active++;
 const streaming=req.headers.accept==='application/x-ndjson'&&data.session;
 const write=packet=>res.write(JSON.stringify(packet)+'\n');
 const confirm=command=>new Promise((resolve,reject)=>{
   if(controller.signal.aborted)return reject(Error('Cancelled'));
   const ack=randomUUID();
   const finish=(value)=>{
     clearTimeout(timer);waiting.delete(ack);
     controller.signal.removeEventListener('abort',cancel);
     if(value)resolve(value);else reject(Error('Not confirmed'));
   };
   const cancel=()=>finish(null);
   const timer=setTimeout(cancel,7000);
   controller.signal.addEventListener('abort',cancel,{once:true});
   waiting.set(ack,{session:data.session,seq:data.seq,revision:data.revision,
     speed:command.speed??data.playback.speed,command,finish});
   res.writeHead(200,{...headers,'Content-Type':'application/x-ndjson'});
   write({ack,command,revision:data.revision});
 });
 try{
   const result=await teach(data,providerForRequest(controller.signal),streaming?confirm:null);
   if(res.headersSent){if(!res.destroyed){write({result});res.end()}}
   else send(200,result);
 }
 catch(e){
   const messages={
     unauthorized:'Provider key was rejected',
     'rate-limited':'Provider is rate-limited',
     unavailable:'Provider offline',
     budget:'Provider session budget exhausted',
     timeout:'Provider timed out',
     network:'Provider is unreachable',
     'invalid-json':'Provider returned invalid JSON',
     'invalid-response':'Provider response was malformed'
   };
   const statusMatch=e.message.match(/^Provider status (\d+)$/);
   const message=statusMatch?(statusMatch[1]==='401'?messages.unauthorized:
     statusMatch[1]==='429'?messages['rate-limited']:e.message):(messages[e.code]||'No usable tutor response');
   if(res.headersSent){if(!res.destroyed){write({error:'The lesson changed but its explanation was unavailable.'});res.end()}}
   else send(502,{error:message+'. The lesson stayed paused and your draft was kept.'});
 }finally{active--}
}).listen(port,host,()=>console.log('Vashisth Studio at http://'+host+':'+port));
