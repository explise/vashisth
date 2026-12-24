import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {requestData,teach} from './tutor.mjs';
import {receive,frame} from './harness.mjs';
const waiting=new Map();
const port=Number(process.env.PORT||8321),key=process.env.OPENCODE_API_KEY;
const session=randomUUID();
const host='127.0.0.1';
const files=new Set(['playback.mjs','index.html','style.css','app.mjs','drawing.mjs','catalog.mjs','core.mjs','practice.mjs',
 ...['math','engineering','physics','science','computing'].map(f=>'scenes/'+f+'.mjs'),
 ...['search','circle','flight'].map(f=>'lab/models/'+f+'.mjs')]);
const headers={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff'};
function provider(signal){
 return async (system,input,max_tokens)=>{
   const response=await fetch('https://opencode.ai/zen/go/v1/chat/completions',{
     method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(35000)]),
     headers:{Authorization:'Bearer '+key,'x-opencode-session':session,'Content-Type':'application/json','User-Agent':'AstraLocal/2.0'},
     body:JSON.stringify({model:'deepseek-v4.1-flash',messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(input)}],thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens})
   });
   if(!response.ok)throw Error('Provider status '+response.status);
   const content=(await response.json()).choices[0].message.content;
   return JSON.parse(content.trim().replace(/^```(?:json)?\s*|\s*```$/g,''));
 };
}
let active=0;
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
 if(req.method==='GET'&&name==='status')return send(200,{connected:!!key});
 if(req.method!=='POST'||!['/ask','/frame'].includes(req.url)||req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')return send(403,{});
 if(!key&&req.url==='/ask')return send(503,{error:'Tutor offline. Start with your OpenCode key to chat.'});
 if(active>=5&&req.url==='/ask')return send(429,{error:'Tutor busy. Try again in a moment.'});
 let data;
 try{
   const parts=[];let length=0;
   for await(const part of req){length+=part.length;if(length>40000)return send(413,{});parts.push(part)}
   const body=JSON.parse(Buffer.concat(parts).toString());
   if(req.url==='/frame'){
     const result=receive(body);
     if(result.accepted&&body.event==='applied'&&body.ack)waiting.get(body.ack)?.(frame(body));
     return send(200,result);
   }
   data=requestData(body);
   data.session=body.frame?.session;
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
   waiting.set(ack,f=>{
     if(f.session!==data.session||f.revision!==data.revision||f.id!==command.id||
       Object.keys(command.state).some(k=>command.state[k]!==f.state[k]))return cancel();
     finish(f);
   });
   res.writeHead(200,{...headers,'Content-Type':'application/x-ndjson'});
   write({ack,command,revision:data.revision});
 });
 try{
   const result=await teach(data,provider(controller.signal),streaming?confirm:null);
   if(res.headersSent){if(!res.destroyed){write({result});res.end()}}
   else send(200,result);
 }
 catch(e){
   const message=/^Provider status \d+$/.test(e.message)?e.message:'No usable tutor response';
   if(res.headersSent){if(!res.destroyed){write({error:'The lesson changed but its explanation was unavailable.'});res.end()}}
   else send(502,{error:message+'. The lesson stayed paused.'});
 }finally{active--}
}).listen(port,host,()=>console.log('Astra Studio at http://'+host+':'+port));
