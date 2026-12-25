import test from 'node:test';
import assert from 'node:assert/strict';
import {createProviderClient,providerConfig,capabilityStates,ProviderError} from '../providers.mjs';
import {teach} from '../tutor.mjs';
import {defaults} from '../core.mjs';
import {lookup} from '../catalog.mjs';
import {createVoiceInput} from '../voice-input.mjs';
import {buildNarration,createCaptionedNarration} from '../narration-speech.mjs';
import {createUtteranceQueue} from '../utterance.mjs';
import {replayMultilingualSuite} from '../multilingual-suite.mjs';

const flight={id:'flight',state:defaults(lookup('flight')),question:'',history:[],revision:3,playback:{speed:1,playing:false}};

function fakeFetch(plans){
  const calls=[];
  let i=0;
  const fn=async (url,init)=>{calls.push({url,init,body:JSON.parse(init.body)});
    const next=plans[Math.min(i++,plans.length-1)];
    if(next instanceof Error)throw next;
    if(next?.status)return {ok:false,status:next.status,json:async()=>({})};
    return {ok:true,json:async()=>({choices:[{message:{content:typeof next==='string'?next:JSON.stringify(next)}}]})};
  };
  return {fn,calls};
}

test('#39 DeepSeek and Sarvam adapters map the same tutor interface without partial edits or silent fallback',async()=>{
  const env={OPENCODE_API_KEY:'deep-secret',SARVAM_API_KEY:'sarvam-secret'};
  const plan={mode:'simulate',scene:'flight',patch:{angle:55},play:false};
  for(const provider of ['deepseek','sarvam']){
    const {fn,calls}=fakeFetch([plan,{reply:'Angle changed to 55 degrees.'},{reply:'Angle changed to 55 degrees.'}]);
    const client=createProviderClient({provider,env,fetchImpl:fn,session:'session-1',now:()=>0});
    const result=await teach({...flight,question:'Set angle to 55 degrees'},client.completion());
    assert.equal(result.command.id,'flight');assert.equal(result.command.state.angle,55);
    assert.ok(calls.length>=2);
    if(provider==='deepseek'){
      assert.match(calls[0].url,/opencode\.ai/);
      assert.equal(calls[0].init.headers.Authorization,'Bearer deep-secret');
      assert.equal(calls[0].body.model,'deepseek-v4.1-flash');
    }else{
      assert.match(calls[0].url,/api\.sarvam\.ai/);
      assert.equal(calls[0].init.headers['api-subscription-key'],'sarvam-secret');
      assert.equal(calls[0].body.model,'sarvam-105b');
    }
    assert.equal(JSON.stringify(client.telemetry()).includes('secret'),false);
    assert.equal(JSON.stringify(client.overallStatus()).includes('secret'),false);
  }
  // Unknown provider never falls back silently.
  assert.throws(()=>providerConfig('other',env),/Unsupported/);
  // Missing Sarvam key is unavailable and does not use DeepSeek key.
  const missing=createProviderClient({provider:'sarvam',env:{OPENCODE_API_KEY:'deep-only'},fetchImpl:fakeFetch([plan]).fn});
  await assert.rejects(()=>missing.complete('s',{question:'x'},20),e=>e.code==='unavailable');
  assert.equal(missing.overallStatus().capabilities.text,'unavailable');
  // Invalid JSON, malformed plan/out-of-range and aborted replies never apply a partial edit.
  const badJson=createProviderClient({provider:'deepseek',env,fetchImpl:fakeFetch(['not json']).fn});
  await assert.rejects(()=>badJson.complete('s',{question:'x'},20),e=>e.code==='invalid-json'&&!(e instanceof SyntaxError));
  const outOfRange=createProviderClient({provider:'deepseek',env,fetchImpl:fakeFetch([
    {mode:'simulate',scene:'flight',patch:{speed:99},play:false},
    {mode:'simulate',scene:'flight',patch:{speed:99},play:false},
    {reply:'should not reach teacher'}
  ]).fn});
  const rejected=await teach({...flight,question:'Set speed 99'},outOfRange.completion());
  assert.equal(rejected.command,null);assert.equal(rejected.mode,'unsupported');
  let controller=new AbortController();controller.abort();
  const cancelled=createProviderClient({provider:'deepseek',env,fetchImpl:async()=>{throw Object.assign(Error('Aborted'),{name:'AbortError'});}});
  await assert.rejects(()=>cancelled.complete('s',{question:'x'},20,{signal:controller.signal}),e=>e.code==='timeout');
  // Unsupported visual is rejected by the shared core action before confirmation.
  const unsupported=await teach({...flight,question:'Show a hologram'},async(_,input)=>input.task?{reply:'No hologram.'}:{mode:'simulate',scene:'flight',patch:{drag:1},play:false});
  assert.equal(unsupported.command,null);
});

test('#51 provider states, failure boundaries, session budget and content-free telemetry',async()=>{
  const env={OPENCODE_API_KEY:'key'};
  assert.deepEqual(capabilityStates(env,'deepseek').capabilities,{text:'configured',transcription:'unavailable',narration:'unavailable'});
  assert.deepEqual(capabilityStates({OPENCODE_API_KEY:'key',SARVAM_API_KEY:'s'},'deepseek').capabilities,{text:'configured',transcription:'configured',narration:'configured'});
  assert.equal(capabilityStates({},'deepseek').states.text.reason,'missing-key');
  assert.equal(capabilityStates(env,'deepseek',new ProviderError('x','unauthorized')).capabilities.text,'failed');
  const cases=[
    [{status:401},'unauthorized'],[{status:429},'rate-limited'],[{status:500},'provider-unavailable'],
    [Object.assign(Error('aborted'),{name:'AbortError'}),'timeout']
  ];
  for(const [response,code] of cases){
    const fetchMock=async()=>{if(response instanceof Error)throw response;return {ok:false,status:response.status,json:async()=>({})};};
    const client=createProviderClient({provider:'deepseek',env,fetchImpl:fetchMock,budget:5});
    await assert.rejects(()=>client.complete('s',{question:'private prompt'},20),e=>e.code===code);
    assert.equal(client.telemetry().failures,1);
    assert.equal(JSON.stringify(client.telemetry()).includes('private prompt'),false);
    assert.equal(client.overallStatus().capabilities.text,'failed');
  }
  // Budget exhaustion and no automatic retry.
  let calls=0;
  const budgetClient=createProviderClient({provider:'deepseek',env,budget:1,
    fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({choices:[{message:{content:'{"reply":"ok"}'}}]})};}});
  assert.deepEqual(await budgetClient.complete('s',{question:'one'},20),{reply:'ok'});
  await assert.rejects(()=>budgetClient.complete('s',{question:'two'},20),e=>e.code==='budget');
  assert.equal(calls,1);
  assert.equal(budgetClient.telemetry().requests,1);
  assert.equal(budgetClient.telemetry().remaining,0);
  // Local lesson/practice state is untouched when the provider fails.
  const state={angle:30,speed:20,t:0};
  const before=JSON.stringify(state);
  const failing=createProviderClient({provider:'deepseek',env,fetchImpl:async()=>({ok:false,status:503,json:async()=>({})})});
  await assert.rejects(()=>teach({...flight,state,question:'Set angle to 55'},failing.completion()));
  assert.equal(JSON.stringify(state),before);
});

test('#61 push-to-talk review keeps drafts, requires explicit submit and discards stale transcripts',async()=>{
  let resolveTranscript;
  const transcribe=()=>new Promise(r=>{resolveTranscript=r;});
  const sender=[];const events=[];
  const input=createVoiceInput({transcribe,language:'hi',onState:s=>events.push(s)});
  assert.match(input.disclosure,/Microphone audio/);
  assert.equal((await input.start({typed:'draft'})).ok,true);
  assert.equal(input.state,'recording');
  const track={stopped:0,stop(){this.stopped++}};
  input.attachStream({getTracks:()=>[track]});
  const stopped=input.release();
  assert.equal(track.stopped,1);
  assert.equal(input.state,'transcribing');
  // Cancel while transcription is in flight: late transcript is discarded and draft restored.
  assert.equal(input.cancel().typedDraft,'draft');
  resolveTranscript({transcript:'55°'});
  await stopped;
  assert.equal(input.state,'idle');
  assert.equal(input.getDraft().transcript,'');
  // Normal flow: transcript review, editable correction, single explicit send.
  let second;
  const secondInput=createVoiceInput({transcribe:async()=>({transcript:'Set angle to 55°'}),onState:()=>{}});
  await secondInput.start({typed:''});
  const result=await secondInput.stop();
  assert.equal(result.state,'review');assert.equal(result.transcript,'Set angle to 55°');
  secondInput.edit('Set angle to 15°');
  const sent=await secondInput.submit(async text=>{sender.push(text);return {ok:true};});
  assert.equal(sent.sent,true);assert.deepEqual(sender,['Set angle to 15°']);
  const duplicate=await secondInput.submit(async text=>{sender.push(text);});
  assert.equal(duplicate.duplicate,true);assert.equal(sender.length,1);
  // Cancel preserves original typed draft and never sends.
  let resolveLate;
  const cancelInput=createVoiceInput({transcribe:()=>new Promise(r=>resolveLate=r)});
  await cancelInput.start({typed:'my original draft'});
  const stopPromise=cancelInput.stop();
  const cancelResult=cancelInput.cancel();
  resolveLate({transcript:'Set angle to 99°'});
  await stopPromise;
  assert.equal(cancelResult.typedDraft,'my original draft');
  assert.equal(cancelInput.state,'idle');
  assert.equal(sender.length,1);
  // Navigation drops late transcripts; denied permission and unavailable provider preserve draft.
  let resolveNav;
  const navInput=createVoiceInput({transcribe:()=>new Promise(r=>resolveNav=r)});
  await navInput.start({typed:'keep me'});
  const navStop=navInput.stop();
  navInput.navigate('rc');
  resolveNav({transcript:'late lesson'});
  assert.equal((await navStop).discarded,true);
  assert.equal(navInput.state,'idle');
  const denied=createVoiceInput({transcribe:async()=>{throw Object.assign(Error('denied'),{name:'NotAllowedError'});}});
  await denied.start({typed:'typed'});
  const dr=await denied.stop();
  assert.equal(dr.denied,true);assert.equal(denied.getDraft().typedDraft,'typed');
  assert.equal((await denied.start({typed:'x',canListen:false})).denied,true);
  const unavailable=createVoiceInput({transcribe:null});
  assert.equal((await unavailable.start({typed:'stay'})).unavailable,true);
  const assessment=createVoiceInput({transcribe:async()=>({transcript:'x'}),assessment:true});
  assert.equal((await assessment.start({typed:'x'})).blocked,true);
});

test('#62 captioned Bulbul narration expands signs/units in 12 cases and needs explicit confirmation',()=>{
  const cases=[
    {scene:lookup('flight'),state:{angle:30,speed:20,t:.5},rate:.5,symbols:['°','×']},
    {scene:lookup('rc'),state:{resistance:2,capacitance:100,voltage:5,t:.2},rate:1,symbols:['kΩ','µF','×']},
    {scene:lookup('derivative'),state:{curve:'square',x:-1,h:-2,tangent:'show',zoom:1,t:0},rate:2,symbols:['-','×']},
    {scene:lookup('euler'),state:{rate:4,dt:.6,count:8,t:.375},rate:.25,symbols:['-','×']}
  ];
  let count=0;
  for(const c of cases)for(const language of ['en','hi','hinglish']){
    const built=buildNarration({...c,language});
    count++;
    assert.ok(built.caption.length>20,language);
    assert.ok(built.speech.length>20,language);
    for(const symbol of c.symbols)assert.ok(built.caption.includes(symbol),`${c.scene.id} ${language} ${symbol}`);
    assert.equal(built.speech.includes('×'),false);
    assert.equal(built.speech.includes('kΩ'),false);
    assert.equal(built.speech.includes('µF'),false);
    if(c.scene.id==='rc')assert.match(built.speech,/kilo-?ohm|किलो-ओम/i);
    if(c.scene.id==='flight')assert.match(built.speech,/degree|डिग्री/i);
    if(c.scene.id==='euler'||c.scene.id==='derivative')assert.match(built.speech,/minus|माइनस/i);
  }
  assert.equal(count,12);
  const flightScene=lookup('flight'),state={angle:30,speed:20,t:.5};
  const provider={spoken:[],cancelled:[],speak(e){this.spoken.push(e);},cancel(id){this.cancelled.push(id);}};
  const narration=createCaptionedNarration({provider,language:'hi'});
  assert.equal(narration.start({scene:flightScene,state,confirmed:false}).blocked,true);
  const blockedAssessment=createCaptionedNarration({provider,assessment:true});
  const assessment=blockedAssessment.start({scene:flightScene,state,confirmed:true});
  assert.equal(assessment.blockedSpeech,true);assert.equal(assessment.speech,undefined);assert.ok(assessment.captions);
  const unavailable=createCaptionedNarration({provider:null});
  const captionsOnly=unavailable.start({scene:flightScene,state,revision:2,confirmed:true});
  assert.equal(captionsOnly.mode,'captions');assert.equal(captionsOnly.speech,null);assert.equal(captionsOnly.available,false);
  assert.ok(captionsOnly.captions);assert.equal(captionsOnly.graphIntact,true);
  const started=narration.start({scene:flightScene,state,revision:3,progress:.5,confirmed:true});
  assert.equal(started.mode,'speech+captions');assert.equal(provider.spoken.length,1);
  assert.equal(provider.spoken[0].lessonId,'flight');assert.equal(provider.spoken[0].revision,3);
  assert.equal(narration.chunkAllowed({utteranceId:started.utteranceId,revision:3,progress:.5}),true);
  assert.equal(narration.chunkAllowed({utteranceId:started.utteranceId,revision:3,progress:.3}),false);
  assert.equal(narration.receiveChunk({utteranceId:started.utteranceId,revision:3,progress:.5,text:'ok'}).accepted,true);
  assert.equal(narration.receiveChunk({utteranceId:started.utteranceId,revision:2,progress:.5}).accepted,false);
  assert.equal(narration.stop().stopped,true);assert.equal(provider.cancelled.length,1);
  assert.equal(narration.receiveChunk({utteranceId:started.utteranceId,revision:3,progress:.5}).accepted,false);
  assert.equal(narration.replay().mode,'speech+captions');assert.equal(provider.spoken.length,2);
});

test('#70 interruption silences immediately and rejects delayed provider chunks for every trigger',()=>{
  let clock=1000;
  const plays=[];const announcements=[];const silences=[];const cancelled=[];
  const chunks={};
  const provider={
    speak({utteranceId,onChunk}){chunks[utteranceId]=onChunk;},
    cancel(id){cancelled.push(id);}
  };
  const queue=createUtteranceQueue({provider,now:()=>clock,onPlay:c=>plays.push(c),onAnnounce:a=>announcements.push(a),onSilence:s=>silences.push(s)});
  const triggers=[['stop','stop'],['pause','pause'],['scrub','scrub'],['typing','typing'],['recording','recording'],['undo','undo'],['navigation','navigation']];
  let utteranceIndex=0;
  for(const [method,reason] of triggers){
    utteranceIndex++;
    const started=queue.speak({lessonId:'flight',revision:utteranceIndex,progress:.2,text:'old fact '+utteranceIndex,utteranceId:'u'+utteranceIndex});
    assert.equal(started.started,true);
    chunks['u'+utteranceIndex]({text:'first chunk'});
    assert.equal(plays.length,utteranceIndex);
    const before=queue.stats().rejectedLate;
    clock+=120;
    const result=method==='navigation'?queue.navigate('rc'):queue.interrupt(reason);
    assert.equal(result.silenced,true);
    assert.ok(queue.state().silencedWithinMs<=200,method+' silence latency '+queue.state().silencedWithinMs);
    assert.ok(silences.at(-1).at-clock===0);
    // Simulate a delayed chunk arriving 1.6s after the interruption.
    clock+=1600;
    const lateResult=chunks['u'+utteranceIndex]({text:'stale chunk'});
    assert.equal(lateResult.late,true);
    assert.equal(lateResult.accepted,false);
    assert.equal(queue.stats().rejectedLate,before+1);
    assert.equal(plays.length,utteranceIndex);
    assert.equal(cancelled.length,utteranceIndex);
  }
  assert.ok(announcements.length>=triggers.length);
  assert.equal(announcements.filter(a=>a==='Narration stopped').length,triggers.length);
  assert.equal(queue.state().active,null);
  // Keyboard stop action exposes the same cancellation and announces once.
  const old=announcements.length;
  queue.speak({lessonId:'rc',revision:99,progress:.4,text:'cap',utteranceId:'k1'});
  queue.stopFromKeyboard();
  assert.equal(announcements.length,old+1);
  assert.equal(announcements.at(-1),'Narration stopped');
  // No auto-resume and no provider means captions-only unavailable result.
  assert.equal(queue.state().active,null);
  assert.equal(createUtteranceQueue({provider:null}).speak({text:'x'}).unavailable,true);
});

test('#50 multilingual replay covers 36 synthetic turns per provider with zero unintended edits',async()=>{
  for(const provider of ['deepseek','sarvam']){
    const report=await replayMultilingualSuite({provider});
    assert.equal(report.scripts,12);
    assert.equal(report.totalTurns,36);
    assert.equal(report.zeroUnintendedEdits,true,JSON.stringify(report.records.filter(r=>!r.changedOk)));
    assert.equal(report.allAmbiguousClarified,true);
    assert.equal(report.atLeast11of12PerLanguage,true,JSON.stringify(report.byLanguage));
    for(const lang of ['en','hi','hinglish']){
      assert.equal(report.byLanguage[lang].turns,12);
      assert.equal(report.byLanguage[lang].correct,12,provider+' '+lang);
      assert.ok(report.byLanguage[lang].explanationCorrect>=11);
    }
    assert.ok(report.records.every(r=>'intent' in r&&'changedOk' in r&&'explanationOk' in r));
  }
});
