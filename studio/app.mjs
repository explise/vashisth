import {lessons,lookup} from './catalog.mjs';
import {defaults,apply,controls,read} from './core.mjs';
import {graphics} from './drawing.mjs';
import {shortcut,transport} from './playback.mjs';
import {summarize} from './summary.mjs';
import {renderTransfer} from './transfer.mjs';
import {checks} from './practice.mjs';
import {capacitorWrongFeedback,resolveCapacitorFollowup} from './capacitor-tutor.mjs';
import {createHintFlow} from './hints.mjs';
import {createReasoningCheck,FRESH_CASE} from './reasoning-check.mjs';
import {attachAttemptToPayload,createActiveAttempt,shouldAttachAttempt} from './active-attempt.mjs';
import {createPracticeStore} from './practice-store.mjs';
import {selectNextDerivative,gradeDerivative,findItem} from './derivative-bank.mjs';
import {createEvidenceLedger} from './evidence.mjs';
import {recommendNext,skipRecommendation} from './recommend.mjs';
import {prerequisitePath,concepts} from './concepts.mjs';
import {applyScenePlan,tryApplyScenePlan} from './sceneplan.mjs';
import {renderComposedFrame} from './composed.mjs';
import {flightSyncedPlan} from './synced.mjs';

const $=q=>document.querySelector(q);
function create(tag,text,cls=''){
  const el=document.createElement(tag);
  el.textContent=text; el.className=cls; return el;
}
const canvas=$('canvas'),g=graphics(canvas),input=$('textarea'),thread=$('#thread');
const dialog=$('dialog'),filter=$('#filter'),time=$('#time'),play=$('#play');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let scene,state,frame=0,revision=0,pending=null,pairs=[],gesture=null,bindings=[];
let undoButton,previous,activeAttempt=null,pendingClarify=null,practiceHintStage=0,derivativeFieldValue='';
let composedFrame=null,syncedFlight=false;
const practiceStore=createPracticeStore();
const derivativeEvidence=createEvidenceLedger();
const derivativeSolved=[];
let derivativeSkill='limiting-slope',derivativePrevSkill=null;
function announce(event){
 $('#summary').textContent=summarize(scene,state,previous,event);
 previous={...state};
}
function discardUndo(){
 undoButton?.remove();undoButton=null;
}
function receiptFor(before){
 discardUndo();
 const receipt=create('div',[scene.title,$('#live').textContent,$('#percent').textContent,
   ...Object.entries(read(scene,state)).map(([label,value])=>label+' '+value)].join(' · '),'receipt');
 const button=create('button','Undo');
 button.setAttribute('aria-label','Undo tutor edit');
 undoButton=button;
 button.onclick=()=>{
   if(button!==undoButton)return;
   interrupt();discardUndo();
   $('#speed').value=before.speed;
   configure(before.lesson,before.state);
   receipt.append(' · Undone');
   pairs.push({question:'Undo the last tutor edit.',reply:'Edit undone. Restored '+scene.title+' and paused playback.'});
   publish('undo');announce('Edit undone. Paused');
   canvas.focus();
 };
 receipt.append(' ',button);
 return receipt;
}
const session=crypto.randomUUID();
let seq=0,wasPlaying=false,throttle,lastTick=0;
const rate=()=>Number($('#speed').value);
const snapshot=event=>({session,seq:++seq,revision,event,id:scene.id,state:{...state},speed:rate(),playing:!!frame});
function publish(event,ack){
 clearTimeout(throttle);
 const data={...snapshot(event),ack};
 const send=()=>fetch('/frame',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
   .then(r=>{if(!r.ok)throw Error('Playback sync failed');return r.json()});
 if(ack)return send();
 if(['edit','drag','seek'].includes(event))throttle=setTimeout(()=>send().catch(()=>{}),80);
 else send().catch(()=>{});
}
const clamp=v=>Math.max(0,Math.min(1,v));
const titleCase=v=>v.charAt(0).toUpperCase()+v.slice(1);
const labels={sin:'sin x',cos:'cos x',abs:'|x|',square:'x²',cube:'x³'};
function draw(){
 const {s,t}=controls(scene,state);
 g.c.clearRect(0,0,g.w,g.h);g.c.save();
 try{
   if(composedFrame)renderComposedFrame(g,composedFrame,{width:g.w,height:g.h});
   else if(syncedFlight&&scene.id==='flight'){
     const frame=applyScenePlan(flightSyncedPlan({angle:s.angle,speed:s.speed},t));
     renderComposedFrame(g,frame,{width:g.w,height:g.h});
     const current=frame.views.find(v=>v.type==='plot').current;
     const readout=$('#synced-readout');
     if(readout){
       const sign=current.y>0?'+':'';
       readout.textContent=`Vertical velocity ${sign}${current.y.toFixed(2)} ${current.unit} · physical time ${current.x.toFixed(3)} s · playback ${rate()}×`;
       readout.hidden=false;
     }
   }else scene.draw(g,s,t);
 }finally{g.c.restore()}
 $('#formula').textContent=composedFrame?composedFrame.title:syncedFlight&&scene.id==='flight'?'Synchronized projectile views':scene.formula;
 const stats=Object.entries(read(scene,state));
 const container=$('#stats');
 if(container.childElementCount!==stats.length){
   container.replaceChildren(...stats.map(()=>{const d=create('div','');d.append(create('span',''),create('b',''));return d}));
 }
 stats.forEach(([label,v],i)=>{
   const d=container.children[i];
   if(d.firstChild.textContent!==label)d.firstChild.textContent=label;
   if(d.lastChild.textContent!==String(v))d.lastChild.textContent=v;
 });
 $('#live').textContent=(frame?'Playing':t===1?'Ended':'Paused')+' · '+rate()+'×';
 $('#live').classList.toggle('running',!!frame);
 time.value=t;
 $('#percent').textContent=(t===1?100:Math.min(99,Math.round(t*100)))+'%';
 scene.questions.forEach((q,i)=>{
   if(typeof q!=='function')return;
   const label=q(s),button=$('#ideas').children[i];
   if(button.textContent!==label)button.textContent=label;
 });
 $('#back').disabled=t<=0;$('#step').disabled=t>=1;
 const caption=frame?'Ⅱ  Pause':t===1?'↻  Replay':'▶  Play';
 if(play.textContent!==caption){play.textContent=caption;play.setAttribute('aria-label',frame?'Pause':t===1?'Replay':'Play')}
 for(const [key,el,out,unit] of bindings){
   if(el.value!==String(state[key]))el.value=state[key];
   if(out)out.textContent=String(state[key])+(unit?(unit==='°'||unit==='%'?'':' ')+unit:'');
 }
}
function stop(){
 cancelAnimationFrame(frame);frame=0;
}
function interrupt(){
 stop();revision++;wasPlaying=false;
 if(pending){
   pending.controller.abort();
   pending.el.textContent=pending.applied?'Edit applied. Explanation stopped.':'Stopped before applying changes.';
   pending=null;updateSend();
 }
}
function limitClamp(lesson,snapshot){
 if(!lesson.limitT)return snapshot;
 const lim=lesson.limitT(snapshot);
 return lim!==null&&lim!==undefined&&lim<1&&snapshot.t>lim?{...snapshot,t:lim}:snapshot;
}
function edit(patch,event='edit'){
 discardUndo();
 const keep=!!frame&&event==='edit';
 interrupt();state=limitClamp(scene,apply(scene,state,patch));if(keep)animate();else draw();publish(event);
}
function animate(){
 stop();
 if(state.t>=1)state.t=0;
 let last=performance.now();
 function tick(now){
   state.t=clamp(state.t+Math.min(100,Math.max(0,now-last))*Number($('#speed').value)/(1000*scene.duration));
   last=now;
   const lim=scene.limitT?scene.limitT(state):null;
   if(lim!==null&&lim!==undefined&&lim<1&&state.t>=lim){
     state.t=lim;frame=0;draw();publish('ended');announce('Reached geometric limit');return;
   }
   frame=state.t>=1?0:requestAnimationFrame(tick);draw();
   if(!frame){publish('ended');announce('Ended')}
   else if(now-lastTick>1000){lastTick=now;publish('tick')}
 }
 tick(last);
}
function operate(op){
 if(op.kind!=='pause')discardUndo();
 const {start,...operation}=op;
 const next=transport(scene,state,{speed:rate(),playing:!!frame||!!start},operation);
 interrupt();state=limitClamp(scene,next.state);$('#speed').value=next.speed;
 if(next.playing)animate();else draw();
 publish(op.kind);
 const status={next:'Stepped forward',previous:'Stepped back',pause:'Paused',seek:'Seek complete'}[op.kind];
 if(status)announce(status);
}
function step(direction){operate({kind:direction>0?'next':'previous'})}
play.onclick=()=>operate({kind:frame?'pause':'play'});
$('#speed').onchange=()=>operate({kind:'speed',value:rate()});
$('#step').onclick=()=>step(1);$('#back').onclick=()=>step(-1);
time.oninput=()=>edit({t:Number(time.value)},'seek');
time.onchange=()=>announce('Seek complete');
function keys(e){
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
 if(e.key===' '){e.preventDefault();play.click()}
}
canvas.onkeydown=keys;time.onkeydown=keys;
function pointer(e){
 const {s,t}=controls(scene,state);
 const patch=scene.drag?scene.drag(g,s,t,e.offsetX,e.offsetY,gesture):{t:clamp(e.offsetX/g.w)};
 if(!patch)return;
 for(const [k,v] of Object.entries(patch)){
   if(k==='t'){patch[k]=clamp(v);continue}
   const [,lo,hi,inc]=scene.params[k];
   if(typeof lo==='number')patch[k]=Number(Math.max(lo,Math.min(hi,lo+Math.round((v-lo)/inc)*inc)).toFixed(8));
 }
 gesture.changed=true;
 edit(patch,'drag');
}
canvas.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 const defer=e.pointerType==='touch'&&scene.id==='flight';
 gesture={id:e.pointerId,defer,x0:e.clientX,y0:e.clientY};
 canvas.setPointerCapture(e.pointerId);
 // Let the browser claim vertical scrolling before committing a flight scrub.
 if(!defer)pointer(e);
};
canvas.onpointermove=e=>{
 if(gesture?.id!==e.pointerId)return;
 if(gesture.defer){
   const dx=Math.abs(e.clientX-gesture.x0),dy=Math.abs(e.clientY-gesture.y0);
   if(dx<6||dx<=dy)return;
   gesture.defer=false;
 }
 pointer(e);
};
canvas.onpointerup=e=>{
 if(gesture?.id!==e.pointerId)return;
 if(gesture.defer&&Math.abs(e.clientY-gesture.y0)<6)pointer(e);
 if(gesture.changed)announce('Graph adjusted');
 gesture=null;
};
canvas.onlostpointercapture=canvas.onpointercancel=e=>{
 if(gesture?.id===e.pointerId)gesture=null;
};
new ResizeObserver(()=>{g.fit();draw()}).observe(canvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame){stop();draw();publish("hidden")}});
function setUpParams(){
 bindings=[];$('#params').replaceChildren();
 for(const [key,[name,lo,hi,inc,initial,unit]] of Object.entries(scene.params)){
   const label=create('label',''),title=create('span',name);
   const choice=Array.isArray(lo);
   const control=document.createElement(choice?'select':'input');
   control.setAttribute('aria-label',name);
   let out;
   if(choice){
     for(const v of lo)control.add(new Option(labels[v]??titleCase(v),v));
   }else{
     Object.assign(control,{type:'range',min:lo,max:hi,step:inc});
     out=create('output','');out.setAttribute('aria-live','off');title.append(out);
   }
   control.oninput=()=>edit({[key]:choice?control.value:Number(control.value)});
   control.onchange=()=>announce('Parameter changed');
   label.append(title,control);$('#params').append(label);
   bindings.push([key,control,out,unit]);
 }
}
function bubble(text,cls=''){
 const el=create('article',text,cls);thread.append(el);thread.scrollTop=thread.scrollHeight;return el;
}
function showDetail(value){
  if(value===undefined||value===null)return '';
  if(Array.isArray(value))return value.map(showDetail).join('; ');
  if(typeof value==='object')return Object.entries(value).map(([k,v])=>k+': '+showDetail(v)).join(' · ');
  return String(value);
}
function checkPanels(checks){
  const wrap=create('div','','checks');
  for(const c of checks){
    if(!c)continue;
    const details=document.createElement('details');
    details.className='check'+(c.verified?' verified':' unverified');
    const summary=create('summary',c.verified?'Checked calculation':'Not verified · inputs and limits');
    details.append(summary);
    const list=create('dl','');
    const add=(term,value)=>{
      const text=showDetail(value);
      if(!text)return;
      list.append(create('dt',term),create('dd',text));
    };
    if(c.kind)add('Kind',c.kind);
    add('Inputs',c.inputs);add('Normalized',c.normalized);add('Formula',c.formula);
    add('Substitution',c.substitution);add('Units',c.units);add('Rounding',c.rounding);
    add('Assumptions',c.assumptions);add('Limits',c.limits);add('Undefined ratios',c.undefinedRatios);
    details.append(list);wrap.append(details);
  }
  return wrap;
}
function tab(quiz){
 $('#exercise').hidden=!quiz;$('#chat').hidden=quiz;
 $('#ask').setAttribute('aria-pressed',!quiz);$('#quiz').setAttribute('aria-pressed',quiz);
}
$('#ask').onclick=()=>tab(false);
$('#quiz').onclick=()=>{interrupt();draw();publish('practice');tab(true)};
function renderRevisionControls(panel){
 const details=document.createElement('details');details.className='revision';
 details.append(create('summary','Practice record and privacy'));
 const status=create('p','','revision-status');
 const keep=create('button','I understand — keep on this device');keep.type='button';
 const erase=create('button','Erase practice record');erase.type='button';
 const listWrap=create('div','','revision-list');
 const refresh=()=>{
   const rows=practiceStore.review();
   listWrap.textContent=rows.length?rows.slice(0,20).map(r=>`${r.conceptId} · ${r.itemId} · ${r.outcome} · day ${r.day}`).join('\n'):'No saved practice records.';
   status.textContent=(practiceStore.optedIn()?'Kept on this device for this browser. ':'Tab-only by default. ')+practiceStore.disclosure;
 };
 keep.onclick=()=>{const result=practiceStore.optIn();if(!result.ok)status.textContent=result.reason;refresh();};
 erase.onclick=()=>{const result=practiceStore.erase();refresh();status.textContent=result.note||'Practice record erased.';};
 details.append(status,keep,erase,listWrap);
 refresh();panel.append(details);
}
function renderHintControls(panel){
 if(!['rc','search'].includes(scene.id))return;
 const details=document.createElement('details');details.className='hints';
 details.append(create('summary','Need a hint or an explanation?'));
 const box=create('p','Choose Hint when you want one guiding question.','hint-box');box.setAttribute('role','status');
 const row=create('div','','hint-controls');
 const flow=createHintFlow({lessonId:scene.id,onStageChange:s=>{practiceHintStage=s;if(activeAttempt)activeAttempt={...activeAttempt,hintStage:Math.min(2,s)};}});
 const add=(label,fn)=>{const b=create('button',label);b.type='button';b.onclick=fn;row.append(b);};
 add('Hint',()=>{const r=flow.next();box.textContent=r.blocked?r.reason:r.hint?r.hint.text:r.message;});
 add('Another hint',()=>{const r=flow.next();box.textContent=r.blocked?r.reason:r.hint?r.hint.text:r.message;});
 add('Explain',()=>{const r=flow.explain();box.textContent=r.blocked?r.reason:r.text;});
 add('Back to problem',()=>{flow.backToProblem();box.textContent='Back at the practice question.';});
 add('Cancel guidance',()=>{flow.cancel();box.textContent='Guidance closed.';});
 details.append(row,box);panel.append(details);
}
function renderReasoningCheck(panel,back){
 const check=createReasoningCheck();
 let lastNumber='',lastReason='';
 function showNumber(error=''){
   panel.replaceChildren();
   const root=create('div','','reasoning-check');
   root.append(create('h3','Fresh case'),create('p',check.question));
   const field=create('input','','reasoning-input');field.setAttribute('aria-label','Filled percent');field.inputMode='decimal';field.autocomplete='off';field.value=lastNumber;
   const submit=create('button','Lock answer','primary');submit.type='button';
   const msg=create('p',error,'reasoning-error');msg.setAttribute('role','status');
   submit.onclick=()=>{const r=check.submitNumber(field.value);if(r.error){msg.textContent=r.error;return;}lastNumber=field.value;showReason();};
   root.append(field,submit,msg);panel.append(root);
 }
 function showReason(error=''){
   panel.replaceChildren();
   const root=create('div','','reasoning-check');
   root.append(create('h3','Fresh case'),create('p','Answer locked (not yet judged). '+FRESH_CASE.whyPrompt));
   const field=create('textarea','','reasoning-input');field.setAttribute('aria-label','Your reason');field.rows=2;field.value=lastReason;
   const submit=create('button','Submit reason','primary');submit.type='button';
   const skip=create('button','Skip','');skip.type='button';
   const msg=create('p',error,'reasoning-error');msg.setAttribute('role','status');
   submit.onclick=()=>{
     const r=check.submitReason(field.value);
     if(r.needsClarification){msg.textContent=r.prompt;return;}
     lastReason=field.value;showOutcome(r.feedback);
   };
   skip.onclick=()=>{const r=check.skip();showOutcome(r.feedback);};
   root.append(field,submit,skip,msg);panel.append(root);
 }
 function showOutcome(feedback){
   panel.replaceChildren();
   const root=create('div','','reasoning-check');
   root.append(create('h3','Fresh case result'),create('p',feedback.text),
     create('p','Kept separate from regular practice and the projectile pilot.'));
   const go=create('button','Back to practice','primary');go.type='button';go.onclick=back;
   root.append(go);panel.append(root);
 }
 showNumber();
}
function renderDerivativePractice(panel){
 const wrap=document.createElement('details');wrap.className='derivative-practice';
 wrap.append(create('summary','Fresh derivative problems'));
 const body=create('div','');wrap.append(body);
 let item=null,hintUsed=false,feedback='',recommendation=null;
 const loadItem=()=>{const picked=selectNextDerivative({skillId:derivativeSkill,solved:derivativeSolved});item=picked.item;feedback=picked.message||'';hintUsed=false;derivativeFieldValue='';};
 loadItem();
 const render=()=>{
   body.replaceChildren();
   const path=prerequisitePath('instantaneous-velocity');
   const map=create('div','','concept-map');map.setAttribute('aria-label','Derivative prerequisite path');
   for(const id of path){
     const b=create('button',concepts[id].title+(derivativeSkill===id?' ✓':''),'concept-button');b.type='button';
     b.setAttribute('aria-pressed',String(derivativeSkill===id));
     b.onclick=()=>{if(derivativeSkill!==id){derivativePrevSkill=derivativeSkill;derivativeSkill=id;recommendation=null;loadItem();render();}};
     map.append(b);
   }
   const back=create('button','Back','concept-back');back.type='button';back.disabled=!derivativePrevSkill;
   back.onclick=()=>{if(derivativePrevSkill){const prev=derivativePrevSkill;derivativePrevSkill=derivativeSkill;derivativeSkill=prev;recommendation=null;loadItem();render();}};
   map.append(back);body.append(map);
   const status=derivativeEvidence.skill(derivativeSkill);
   const summary=create('p',`Independent evidence (${concepts[derivativeSkill]?.title||derivativeSkill}): ${status.independentCount}/2 first-try successes · assisted ${status.assistedCount} · fresh misses ${status.misses} · ${status.status}`,'derivative-evidence');
   const rule=document.createElement('details');rule.append(create('summary','How independent evidence is counted'),create('p',derivativeEvidence.rule));
   body.append(summary,rule);
   if(!item){
     body.append(create('p','No reviewed unseen practice variant remains for this skill. Repeating a solved item cannot add independent credit.'));
     return;
   }
   body.append(create('p',item.prompt));
   const field=create('input','','derivative-answer');field.setAttribute('aria-label','Derivative answer'+(item.unit?' in '+item.unit:''));field.inputMode='decimal';field.autocomplete='off';field.value=derivativeFieldValue;
   field.oninput=()=>{derivativeFieldValue=field.value;};
   const submit=create('button','Check derivative','primary');submit.type='button';
   const hint=create('button','Show hint');hint.type='button';
   const skip=create('button','Skip');skip.type='button';
   const fb=create('p',feedback,'derivative-feedback');fb.setAttribute('role','status');
   hint.onclick=()=>{hintUsed=true;feedback='Hint: '+item.hint;render();};
   skip.onclick=()=>{feedback=skipRecommendation(derivativeEvidence.attempts()).explanation;recommendation=null;render();};
   submit.onclick=()=>{
     const res=gradeDerivative(item,field.value);
     if(!res.valid){feedback=res.message;render();return;}
     derivativeEvidence.recordResponse({skillId:item.skillId,itemId:item.id,correct:res.correct,hintUsed});
     if(res.correct){
       if(!derivativeSolved.includes(item.id))derivativeSolved.push(item.id);
       const rec=recommendNext({skillId:item.skillId,history:derivativeEvidence.attempts(),solved:derivativeSolved});
       recommendation=rec;derivativeFieldValue='';
       feedback='Correct. '+rec.explanation;
     }else feedback=res.message;
     render();
   };
   const row=create('div','','derivative-controls');row.append(field,submit,hint,skip);
   body.append(row,fb);
   if(recommendation){
     const recItem=recommendation.item;
     const go=create('button',recItem?'Next: '+recommendation.skillId:'Dismiss','primary');go.type='button';
     go.onclick=()=>{
       if(recItem){derivativePrevSkill=derivativeSkill;derivativeSkill=recommendation.skillId;item=findItem(recItem.id);recommendation=null;hintUsed=false;feedback='';derivativeFieldValue='';render();}
       else{recommendation=null;render();}
     };
     body.append(go);
   }
 };
 render();panel.append(wrap);
}
function practice(){
 const panel=$('#exercise'),[question,right,b,c,hint,why]=checks[scene.id];
 practiceHintStage=0;derivativeFieldValue='';
 const feedback=create('p','Choose an answer to check your reasoning.','practice-feedback');
 feedback.setAttribute('role','status');
 const followupWrap=create('div','','followup');
 const actions=create('div','','practice-actions');
 const extraActions=create('div','','practice-extra');
 const updateAttemptActions=()=>{
   actions.replaceChildren();
   if(!activeAttempt)return;
   const askBtn=create('button','Ask Vashisth about this answer');askBtn.type='button';
   askBtn.onclick=()=>{tab(false);input.value='Why was my answer wrong?';input.focus();pairs.push({question:'Switched to chat with my practice attempt.',reply:'Your attempt is ready to discuss. Ask why your answer was wrong.'});};
   const clearBtn=create('button','Clear active attempt');clearBtn.type='button';
   clearBtn.onclick=()=>{activeAttempt=null;updateAttemptActions();};
   actions.append(askBtn,clearBtn);
 };
 const options=[right,b,c],offset=(lessons.indexOf(scene)*7+1)%3;
 if(scene.id==='flight'){
   const sync=create('button',syncedFlight?'Hide synchronized views':'Show synchronized views','synced-toggle');sync.type='button';
   sync.onclick=()=>{
     syncedFlight=!syncedFlight;
     let readout=$('#synced-readout');
     if(syncedFlight&&!readout){
       readout=create('p','','synced-readout');readout.id='synced-readout';readout.setAttribute('role','status');readout.setAttribute('aria-live','polite');
       $('.deck').append(readout);
     }
     if(readout)readout.hidden=!syncedFlight;
     sync.textContent=syncedFlight?'Hide synchronized views':'Show synchronized views';
     draw();announce(syncedFlight?'Synchronized views shown':'Lesson view shown');
   };
   extraActions.append(sync);
 }
 panel.replaceChildren(create('h3',question));
 for(let i=0;i<3;i++){
   const ans=options[(i+offset)%3];
   const el=create('button',ans,'option');
   el.onclick=()=>{
     for(const btn of panel.querySelectorAll('.option'))btn.setAttribute('aria-pressed',btn===el);
     activeAttempt=createActiveAttempt({lessonId:scene.id,question,chosen:ans,hintStage:practiceHintStage});
     if(ans===right){
       followupWrap.replaceChildren();
       feedback.textContent='Correct. '+why;
       el.classList.add('right');
       practiceStore.record({conceptId:scene.id,itemId:'practice-'+scene.id,outcome:practiceHintStage?'assisted':'independent',day:0});
       const next=create('button','Explore next lesson','primary');
       next.onclick=()=>load(lessons[(lessons.indexOf(scene)+1)%lessons.length]);
       for(const btn of panel.querySelectorAll('.option'))btn.disabled=true;
       renderTransfer(panel,scene);
       panel.append(next);
     }else{
       const fb=scene.id==='rc'?capacitorWrongFeedback(ans,why):{feedback:'Try again. '+hint};
       feedback.textContent=fb.feedback;
       practiceStore.record({conceptId:scene.id,itemId:'practice-'+scene.id,outcome:'missed',day:0});
       followupWrap.replaceChildren();
       if(scene.id==='rc'&&fb.kind==='followup'&&fb.options){
         const fq=create('h4',fb.question,'followup-question');
         const fopts=create('div','','followup-options');
         const ffb=create('p','','followup-feedback');ffb.setAttribute('role','status');
         for(const opt of fb.options){
           const ob=create('button',opt.label,'followup-option');ob.type='button';
           ob.onclick=()=>{
             const res=resolveCapacitorFollowup(ans,opt.id);
             for(const b of fopts.querySelectorAll('button'))b.setAttribute('aria-pressed',b===ob);
             ffb.textContent=res.feedback;
             if(res.retryLabel){
               const retry=create('button',res.retryLabel,'followup-retry');retry.type='button';
               retry.onclick=()=>followupWrap.replaceChildren();
               ffb.append(' ',retry);
             }
           };
           fopts.append(ob);
         }
         followupWrap.append(fq,fopts,ffb);
       }
       if(scene.id==='rc'&&!panel.querySelector('.fresh-case')){
         const fresh=create('button','Try a fresh case (18% unfilled)','fresh-case');fresh.type='button';
         fresh.onclick=()=>renderReasoningCheck(panel,()=>practice());
         extraActions.append(fresh);
       }
     }
     updateAttemptActions();
   };
   panel.append(el);
 }
 panel.append(feedback,followupWrap,actions,extraActions);
 renderHintControls(panel);
 if(scene.id==='derivative')renderDerivativePractice(panel);
 renderRevisionControls(panel);
}
function configure(lesson,snapshot){
 composedFrame=null;
 const switching=scene&&scene!==lesson;
 if(switching){activeAttempt=null;pendingClarify=null;}
 previous=switching?null:state&&{...state};
 scene=lesson;state=snapshot;gesture=null;
 canvas.classList.toggle('horizontal-scrub',scene.id==='flight');
 if(location.hash!=='#'+scene.id){
   if(switching)history.pushState(null,'','#'+scene.id);
   else history.replaceState(null,'','#'+scene.id);
 }
 document.title=scene.title+' · Vashisth';$('h1').textContent=scene.title;
 $('#group').textContent=scene.group;$('#formula').textContent=scene.formula;
 $('#progress').textContent=scene.progress;
 time.setAttribute('aria-label',scene.progress);
 canvas.setAttribute('aria-label',scene.title+'. '+scene.intro+' Use arrow keys to step or Space to play.');
 setUpParams();practice();tab(false);
 const prompts=scene.questions.map(q=>{
   const btn=create('button',typeof q==='function'?'':q);
   btn.onclick=()=>ask(btn.textContent);return btn;
 });
 $('#ideas').replaceChildren(...prompts);
 draw();
}
function load(lesson,event='open'){
 discardUndo();interrupt();pairs=[];thread.replaceChildren();input.value='';$('#speed').value='1';
 activeAttempt=null;pendingClarify=null;practiceHintStage=0;composedFrame=null;syncedFlight=false;
 syncedReadoutRemove();
 configure(lesson,defaults(lesson));bubble(lesson.intro);publish(event);previous={...state};$('#summary').textContent='';
 window.scrollTo(0,0);
}
function syncedReadoutRemove(){
 const readout=$('#synced-readout');if(readout)readout.remove();
}
$('#reset').onclick=()=>load(scene,'reset');
$('#focus').onclick=()=>{
 const mode=document.body.classList.toggle('focus');
 $('#focus').setAttribute('aria-pressed',mode);
};
function renderLibrary(){
 const list=$('#list');list.replaceChildren();
 const subjects=['Physics','Mathematics','Engineering','Computer science','Other sciences'];
 const paths=['M2 19 Q12 -11 22 19 M2 20H22','M2 12Q7 -3 12 12T22 12','M2 12H6L8 6L12 18L16 6L18 12H22','M8 6L2 12L8 18M16 6L22 12L16 18M14 3L10 21','M3 19V14M9 19V8M15 19V3M21 19V11'];
 subjects.forEach((name,i)=>{
   const items=lessons.filter(l=>(subjects.indexOf(l.group)===i||i===4&&!subjects.includes(l.group))&&
    (l.title+' '+l.id+' '+l.group+' '+l.intro+' '+name).toLowerCase().includes(filter.value.trim().toLowerCase()));
   if(!items.length)return;
   const group=create('div','');group.append(create('h3',name));
   for(const item of items){
     const b=create('button',item.title);
     const ns='http://www.w3.org/2000/svg';
     const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
     svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','20');svg.setAttribute('height','20');
     p.setAttribute('d',paths[i]);p.setAttribute('stroke','currentColor');p.setAttribute('fill','none');p.setAttribute('stroke-width','1.7');svg.append(p);b.prepend(svg);
     b.setAttribute('aria-current',item.id===scene.id);
     b.onclick=()=>{dialog.close();if(item!==scene)load(item);canvas.focus({preventScroll:true})};
     group.append(b);
   }
   list.append(group);
 });
 if(!list.children.length)list.append(create('p','No matching lesson. Try a subject or ask Vashisth in chat.'));
}
$('#total').textContent=lessons.length;
$('#browse').onclick=()=>{interrupt();draw();publish('library');filter.value='';renderLibrary();dialog.showModal();filter.focus()};
filter.oninput=renderLibrary;
filter.onkeydown=e=>{
 if(e.key!=='Enter'||e.isComposing)return;
 e.preventDefault();$('#list button')?.click();
};
$('#close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog){
 const r=dialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
}};
function updateSend(){
 const stopping=!!pending;
 $('#send').textContent=stopping?'■':'↑';$('#send').setAttribute('aria-label',stopping?'Stop response':'Send question');
}
async function ask(question){
 if(!question.trim())return;
 const quick=shortcut(question,rate());
 if(quick){
   // Only a submitted speed command can resume a lesson interrupted by typing.
   operate({...quick,start:quick.start||(quick.kind==='speed'&&wasPlaying)});
   bubble(question,'user');
   const reply=scene.title+' · '+$('#live').textContent+' · '+$('#percent').textContent;
   bubble(reply);pairs.push({question,reply});updateSend();return;
 }
 const interrupted=wasPlaying||!!frame;
 interrupt();draw();bubble(question,'user');
 const el=bubble('Checking the lesson…'),controller=new AbortController();
 const message=create('span',el.textContent,'answer');el.replaceChildren(message);
 const token=revision;pending={controller,el:message,applied:false};updateSend();
 const current={...snapshot('ask'),interrupted};
 function commit(command){
   const lesson=lookup(command.id);
   const next=limitClamp(lesson,apply(lesson,{},command.state));
   const before={lesson:scene,state:{...state},speed:rate()};
   if(command.speed)$('#speed').value=command.speed;
   configure(lesson,next);
   if(command.play&&!motion.matches)animate();
   pending.applied=true;
   el.prepend(receiptFor(before));
   announce(frame?'Tutor edit. Playing':'Tutor edit. Paused');
   if(innerWidth<=880)window.scrollTo(0,0);
 }
 try{
   const payload={question,id:scene.id,state,history:pairs.slice(-3),revision:token,frame:current};
   const outgoing=attachAttemptToPayload(payload,activeAttempt,{assessment:false});
   if(composedFrame){
     const node=composedFrame.plan.nodes[0];
     outgoing.composedContext={model:node.model,params:node.params};
   }
   const clarifyRelevant=pendingClarify&&pendingClarify.lessonId===scene.id&&
     (question.length<=100||/launch|playback|animation|speed|m\/s|cancel|never|radd|नहीं|रद्द|प्रक्षेपण|एनिमेशन|प्लेबैक|गति/i.test(question));
   if(clarifyRelevant)outgoing.clarification=pendingClarify;
   else if(pendingClarify&&pendingClarify.lessonId!==scene.id)pendingClarify=null;
   const res=await fetch('/ask',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/x-ndjson'},signal:controller.signal,
     body:JSON.stringify(outgoing)});
   let result;
   if(res.headers.get('content-type')?.includes('ndjson')){
     let buffer='';
     for await(const chunk of res.body.pipeThrough(new TextDecoderStream())){
       buffer+=chunk;
       const lines=buffer.split('\n');buffer=lines.pop();
       for(const line of lines){
         if(!line.trim())continue;
         if(revision!==token)return;
         const packet=JSON.parse(line);
         if(packet.error)throw Error(packet.error);
         if(packet.ack&&packet.revision===token&&!pending.applied){
           commit(packet.command);
           message.textContent='Scene updated. Explaining the change…';
           const confirmation=await publish('applied',packet.ack);
           if(!confirmation.accepted)throw Error('The lesson has moved on.');
         }
         if(packet.result)result=packet.result;
       }
     }
   }else result=await res.json();
   if(revision!==token)return;
   if(!res.ok||!result)throw Error(result?.error||'Could not reach Vashisth.');
   const {command,reply}=result;
   if(result.revision!==token)throw Error('The lesson changed. Ask again from this point.');
   if(result.clarification)pendingClarify=result.clarification;else pendingClarify=null;
   if(command&&!pending.applied)commit(command);
   message.textContent=reply+(command?.play&&motion.matches?'\nPress Play or step through the scene.':'');
   if(result.evidence)el.append(create('div',result.evidence,'evidence'));
   if(Array.isArray(result.checks)&&result.checks.length)el.append(checkPanels(result.checks));
   if(result.composed?.plan){
     const applied=tryApplyScenePlan(result.composed.plan,composedFrame);
     if(applied.ok){
       composedFrame=applied.frame;draw();
       const back=create('button','Return to lesson');back.type='button';
       back.onclick=()=>{composedFrame=null;draw();back.remove();};
       el.append(back);
     }else{
       message.textContent='The composed view was rejected; the previous frame was kept.';
     }
   }
   if(result.clarification?.options?.length){
     const box=create('div','','clarify-options');
     for(const opt of result.clarification.options){
       const button=create('button',opt.label,'clarify-option');button.type='button';
       button.onclick=()=>{box.remove();ask(opt.label);};
       box.append(button);
     }
     el.append(box);
   }
   pairs.push({question:question.slice(0,500),reply:reply.slice(0,900)});
 }catch(error){
   if(controller.signal.aborted)return;
   el.className='error';message.textContent=error.message+' ';
   const retry=create('button',pending?.applied?'Explain this state':'Retry');
   const nextQuestion=pending?.applied?'Explain the current scene without changing it.':question;
   retry.onclick=()=>ask(nextQuestion);el.append(retry);
 }finally{
   if(token===revision){pending=null;updateSend();thread.scrollTop=thread.scrollHeight}
 }
}
input.oninput=()=>{if(frame||pending){const running=!!frame;interrupt();wasPlaying=running;draw();publish('typing');if(running)announce('Paused')}updateSend()};
input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('form').requestSubmit()}};
$('form').onsubmit=e=>{
 e.preventDefault();
 if(pending){interrupt();draw();publish('stop');return}
 const question=input.value;
 if(!question.trim())return;
 input.value='';ask(question);
};
fetch('/status').then(r=>r.json()).then(({connected})=>{if(!connected)$('#status').textContent='Tutor offline'}).catch(()=>$('#status').textContent='Disconnected');
window.onhashchange=()=>{
 if(dialog.open)dialog.close();
 load(lookup(location.hash.slice(1))||lessons[0]);
};
load(lookup(location.hash.slice(1))||lessons[0]);
