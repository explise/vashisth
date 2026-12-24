import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {lookup} from '../catalog.mjs';
import {defaults} from '../core.mjs';
if(!process.argv.includes('--live'))throw Error('Add --live for two tutor requests');
const results=[];
const origin='http://127.0.0.1:8321';
for(const [question,expected] of [
 ['Of 1000 cases 10 are positive. A classifier finds eight with 32 false alarms. Better than predicting negative?',96.6],
 ['A classifier detects 30 of 40 positives among 200 items. It makes 10 false positives. What accuracy did it achieve?',90]
]){
 const data={id:'flight',state:defaults(lookup('flight')),question,history:[],revision:0};
 const r=await fetch(origin+'/ask',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
 const result=await r.json();
 console.log(result.evidence,result.reply?.slice(0,160));
 results.push({question,expected,result});
}
await writeFile(new URL('count-results.json',import.meta.url),JSON.stringify(results,null,2));
for(const {result,expected} of results)assert.ok(result.evidence.endsWith(expected+'%')&&result.reply.includes(String(expected)));
