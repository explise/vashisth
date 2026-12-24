import {readFile,writeFile} from 'node:fs/promises';
import {defaults} from '../core.mjs';
import {lookup} from '../catalog.mjs';
const origin='http://127.0.0.1:8321';
if(!process.argv.includes('--live'))throw Error('Add --live to send questions to the configured tutor');
const cases=JSON.parse(await readFile(new URL('routes.json',import.meta.url)));
let i=0;
const results=[];
async function run(){
 while(i<cases.length){
   const index=i++,row=cases[index];
   const input={revision:index,id:'flight',state:defaults(lookup('flight')),question:row.question,history:[]};
   const res=await fetch(origin+'/ask',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(input)});
   const result=await res.json();
   const pass=res.ok&&(result.command?.id??null)===(row.scene?.type??null)&&(!row.scene?.curve||result.command?.state.curve===row.scene.curve);
   console.log(index,pass,result.mode,result.command?.id,result.error??'');
   results[index]={...row,pass,result};
 }
}
await Promise.all([run(),run()]);
await writeFile(new URL('live-results.json',import.meta.url),JSON.stringify(results,null,2));
if(results.some(r=>!r.pass))process.exitCode=1;
