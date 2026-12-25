// Private review gateway. TLS termination and host preservation belong to the edge.
import {createServer,request} from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from "node:url";
import {spawn} from 'node:child_process';
const origin=new URL(process.env.PREVIEW_ORIGIN||'http://127.0.0.1:18381');
const port=Number(process.env.PORT||18381);
const local=origin.protocol==='http:'&&origin.hostname==='127.0.0.1'&&origin.port===String(port);
if(!local&&origin.protocol!=='https:')throw Error('HTTPS required');
if(origin.href!==origin.origin+'/'||!Number.isInteger(port)||port<1||port>65535||port===18382)
 throw Error('Use an origin without a path and a valid port.');
const key=process.env.PREVIEW_PASSWORD;
if(!key||key.length<20)throw Error('Set a private review password of at least 20 characters.');
const hash=value=>createHash('sha256').update(value).digest();
const expected=hash('Basic '+Buffer.from('judge:'+key).toString('base64'));
const env={...process.env,PORT:'18382',VASHISTH_STUDY_FIXTURES:'0',VASHISTH_STUDY_SPEECH:'0'};
delete env.PREVIEW_PASSWORD;
// The gateway only forwards after the intended child reports a successful bind.
const backend=spawn(process.execPath,[fileURLToPath(new URL('../studio/server.mjs',import.meta.url))],{env,stdio:['ignore','pipe','inherit']});
const server=createServer((req,res)=>{
 const end=(status,extra={})=>{res.writeHead(status,{'Cache-Control':'no-store',...extra});res.end()};
 if(req.headers.host!==origin.host)return end(403);
 if(!timingSafeEqual(expected,hash(req.headers.authorization||'')))
   return end(401,{'WWW-Authenticate':'Basic realm="Vashisth private preview", charset="UTF-8"'});
 if(!['GET','POST'].includes(req.method)||!req.url.startsWith('/')||req.url.startsWith('//'))return end(405);
 if(req.method==='POST'&&req.headers.origin!==origin.origin)return end(403);
 const headers={host:'127.0.0.1:18382',origin:'http://127.0.0.1:18382'};
 for(const field of ['content-type','accept','x-page-language'])if(req.headers[field])headers[field]=req.headers[field];
 const upstream=request({host:'127.0.0.1',port:18382,path:req.url,method:req.method,headers},reply=>{
   res.writeHead(reply.statusCode,{...reply.headers,'Referrer-Policy':'no-referrer',
     'Permissions-Policy':'camera=(), geolocation=(), microphone=(self)'});
   reply.on('error',()=>res.destroy());reply.pipe(res);
 });
 upstream.on('error',()=>{if(!res.headersSent)end(502);else res.destroy()});
 res.once('close',()=>upstream.destroy());
 req.pipe(upstream);
});
backend.stdout.once('data',()=>server.listen(port,local?'127.0.0.1':'0.0.0.0',()=>console.log('Private preview ready')));
backend.on('exit',code=>{server.close();process.exit(code||0)});
process.on('exit',()=>backend.kill());
for(const event of ['SIGINT','SIGTERM'])process.once(event,()=>{server.close();backend.kill()});
