import test from 'node:test';
import assert from 'node:assert/strict';
import {routing} from '../routing.mjs';
import {teach,requestData} from '../tutor.mjs';
import {readDocument,readBlocks} from '../document.mjs';
import {projector} from '../space.mjs';
import {locales,supported} from '../locales.mjs';
import {flightAt,pendulumAt} from '../scenes/physics.mjs';
import {reactions} from '../scenes/engineering.mjs';
const env={OPENCODE_API_KEY:'fixture-A',SARVAM_API_KEY:'fixture-B'};
const turn=()=>requestData({question:'Set the launch to 55 degrees and pause at the apex.',history:[],id:'flight',state:{angle:30,speed:20,t:0},revision:1});
const edit={mode:'simulate',scene:'flight',patch:{angle:55,t:.5},play:false};
function reply(content){return Response.json({choices:[{message:{content}}]})}
test('DeepSeek repairs the plan and Sarvam only explains the confirmed edit',async()=>{
 const endpoints=[];
 const client=routing(env,'test',async(url,init)=>{
   const {headers}=init,body=JSON.parse(init.body);
   const host=new URL(url).hostname;endpoints.push(host);
   if(host==='opencode.ai'){
     assert.equal(headers.Authorization,'Bearer fixture-A');
     assert.equal(headers['api-subscription-key'],undefined);
     return reply(endpoints.length===1?'invalid':JSON.stringify(edit));
   }
   assert.equal(headers.Authorization,undefined);
   assert.equal(headers['api-subscription-key'],'fixture-B');
   assert.equal(body.reasoning_effort,null);
   assert.match(body.messages[0].content,/Tamil/);
   assert.ok(JSON.parse(body.messages[1].content).playback.confirmed);
   return reply(JSON.stringify({reply:'கோணம் மாறியது.'}));
 });
 const {explain,plan}=client.forTurn(undefined,'ta-IN');
 let edits=0;
 const result=await teach(turn(),explain,async cmd=>{edits++;return {...cmd,playing:false}},plan);
 assert.equal(result.command.state.t,.5);assert.equal(edits,1);
 assert.deepEqual(endpoints,['opencode.ai','opencode.ai','api.sarvam.ai']);
 assert.equal(client.status().animation.telemetry.requests,2);
 assert.equal(client.status().telemetry.requests,1);
 assert.ok(!JSON.stringify(client.status()).includes('fixture'));
});
test('Missing teacher or planner in explicit split mode disables the pair',()=>{
 for(const key of Object.keys(env))assert.equal(routing({...env,[key]:'',ANIMATION_PROVIDER:'deepseek',TUTOR_PROVIDER:'sarvam'},'t').connected,false);
});
test('Planner outages never call the tutor or apply a command',async()=>{
 let calls=0;
 const {plan,explain}=routing(env,'t',async()=>{calls++;return new Response(null,{status:429})}).forTurn();
 await assert.rejects(()=>teach(turn(),explain,()=>assert.fail(),plan),e=>e.code==='rate-limited');
 assert.equal(calls,1);
});
test('Document AI keeps reading order, marks uncertainty and omits URLs',async()=>{
 const queue=[{job_id:'abc-123'},{status:'completed'},{documents:[{status:'completed',partial:true,source_file:{url:'private'},pages:[{blocks:[
  {reading_order:2,text:'55^○'},{reading_order:1,text:'Set x² to'}]}]}]}];
 const result=await readDocument(Buffer.of(1),'mock','od-IN',async(url,init)=>{
   assert.equal(init.redirect,'error');
   assert.equal(init.headers['api-subscription-key'],'mock');
   if(init.body)assert.equal(init.body.get('language'),'od-IN');
   return Response.json(queue.shift());
 },async()=>{});
 assert.deepEqual(result,{incomplete:true,normalized:true,text:'Set x² to\n55°'});
 assert.throws(()=>readBlocks({}));
});
test('Only declared language codes are selectable',()=>{
 assert.equal(Object.keys(locales).length,11);
 for(const code of ['__proto__','toString','fr-FR',null])assert.ok(!supported(code));
});
for(const yaw of [-48,0,48])test('Rotating the camera preserves trajectory and beam equilibrium at '+yaw,()=>{
 const project=projector(320,278,yaw);
 const left=project(-4,0),right=project(4,0);
 assert.ok(left[0]<right[0]);assert.ok(project(0,2)[1]<project(0,0)[1]);
 assert.equal(flightAt({angle:55,speed:20},.5).vy,0);
 assert.ok(Math.abs(pendulumAt({length:1,angle:10},.25).theta)<1e-10);
 for(const t of [0,.25,1]){
   const r=reactions({load:12,span:6},t);assert.equal(r.left+r.right,12);
 }
});

test('Sarvam alone handles both roles when only its key is supplied',()=>{
 const client=routing({SARVAM_API_KEY:'fixture'},'test');
 assert.equal(client.connected,true);
 assert.equal(client.status().provider,'sarvam');
 assert.equal(client.status().animation.provider,'sarvam');
});

test('Compatible planner uses an isolated bearer key and a standard chat request',async()=>{
 const cfg={...env,ANIMATION_PROVIDER:'compatible',COMPATIBLE_BASE_URL:'https://example.org/v1/',
   COMPATIBLE_MODEL:'test-model',COMPATIBLE_API_KEY:'fixture-C'};
 let request;
 const client=routing(cfg,'test',async(url,init)=>{
   request={url,headers:init.headers,body:JSON.parse(init.body)};
   return reply(JSON.stringify(edit));
 });
 assert.deepEqual(await client.forTurn().plan('Return JSON',{},512),edit);
 assert.equal(request.url,'https://example.org/v1/chat/completions');
 assert.deepEqual(request.headers,{Authorization:'Bearer fixture-C','Content-Type':'application/json'});
 assert.equal(request.body.model,'test-model');
 assert.deepEqual(Object.keys(request.body).sort(),['max_tokens','messages','model']);
 assert.equal(routing({...cfg,COMPATIBLE_API_KEY:''},'test').connected,false);
 for(const url of ['http://example.org','https://user@example.org','https://example.org/?key=test'])
   assert.throws(()=>routing({...cfg,COMPATIBLE_BASE_URL:url},'test'),/safe base URL/);
});
