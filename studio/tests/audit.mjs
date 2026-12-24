import {readFile,writeFile} from 'node:fs/promises';
import {defaults} from '../core.mjs';
import {lookup} from '../catalog.mjs';
if(!process.argv.includes('--live'))throw Error('Use --live to run the STEM sample against the configured tutor');
const origin='http://127.0.0.1:8321';
const rows=(await readFile(new URL('../../lab/undergraduate/cases.tsv',import.meta.url),'utf8')).trim().split('\n').slice(1).map(r=>r.split('\t')).filter(([id])=>/^[MEPCB]\d+$/.test(id));
const results=[];
let i=0;
async function worker(){
 while(i<rows.length){
   const index=i++, [caseId,,,question]=rows[index];
   const input={id:'derivative',revision:index,state:defaults(lookup('derivative')),history:[],question};
   const res=await fetch(origin+'/ask',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(input)});
   const answer=await res.json();
   results[index]={caseId,question,answer};
   console.log(caseId,answer.mode,answer.command?.id||'-',res.status);
 }
}
await Promise.all([worker(),worker(),worker()]);
await writeFile(new URL('stem-results.json',import.meta.url),JSON.stringify(results,null,2));
