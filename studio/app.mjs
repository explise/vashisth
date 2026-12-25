import {mountBook} from './book.mjs';
import {setupLanguage} from './languages.mjs';
import {renderSpace,spatial} from './space.mjs';
import {mountTalk} from './talk.mjs';
import {updateReview,offerReview} from './review-panel.mjs';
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
import {lessonSelectables,selectionInfo,formatSelection} from './selection.mjs';
import {createBaseline,compareReadout,formatReadoutRows,baselineSummary} from './compare.mjs';
import {feedback as engineeringFeedback,response as engineeringResponse} from './scenes/engineering.mjs';
import {createCheckpointStore,restoreCheckpoint} from './checkpoint.mjs';
import {buildStudySheet} from './study-sheet.mjs';
import {sceneFileText,previewSceneFile,acceptSceneImport} from './scene-file.mjs';
import {createPilotPrediction,createPairAssessment,nextAssignedVersion,stringsFor,LANGUAGES} from './prediction.mjs';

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
let depth=false;
let composedFrame=null,syncedFlight=false;
let activeSelection=null,pinnedBaseline=null,markedPoint=null;
let compareSignature='',markSignature='',selectionSignature='',checkpointPending=null,sceneImportPending=null;
const checkpointStore=createCheckpointStore();
let predictionActive=false,pilot=null; // pilot persisted in this tab's sessionStorage
let activePrediction=null;
let lessonHiddenState=null;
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
 if($('#lite').checked&&!ack&&['tick','seek','drag','edit'].includes(event))return;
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
   }else if(depth)renderSpace(g,scene.id,s,t,Number($('#view-angle').value));
   else scene.draw(g,s,t);
 }finally{g.c.restore()}
 if(!composedFrame&&!syncedFlight&&!depth){
   if(pinnedBaseline&&pinnedBaseline.lessonId===scene.id&&scene.compareCurve){
     const segments=scene.compareCurve(g,s,pinnedBaseline.params);
     for(const seg of segments)if(seg.length>=2)g.path(seg,'#b6a2ff',2,[6,4]);
     g.text('Pinned baseline',g.w-12,34,'#b6a2ff',11,'right',600);
   }
   if(activeSelection&&scene.selectionBounds){
     const b=scene.selectionBounds(g,s,t,activeSelection.id);
     if(b){
       g.rect(b.x,b.y,b.w,b.h,'#ffc47718',6);
       g.path([[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h],[b.x,b.y]],'#ffc477',2,[5,3]);
     }
   }
   if(markedPoint&&markedPoint.lessonId===scene.id)drawMarkedPoint(g,s,t);
 }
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
 fillRange(time);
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
   if(out)fillRange(el);
   if(out)out.textContent=String(state[key])+(unit?(unit==='°'||unit==='%'?'':' ')+unit:'');
 }
 if($('#selection-status'))updateSelectionUI(s,t);
 if($('#compare-panel'))updateCompareUI(s,t);
 if($('#marker-status'))updateMarkerUI(s,t);
}
function stop(){
 cancelAnimationFrame(frame);frame=0;
}
const book=mountBook({pause(){interrupt();draw();publish('typing')},
 ask(text){pairs=[];pendingClarify=null;activeAttempt=null;ask(text,false,true)}});
const talk=mountTalk({input,update:updateSend,pause(){
 const running=!!frame;interrupt();wasPlaying=running;draw();publish('typing');
}});
const languages=setupLanguage({input,lesson:()=>scene,interrupt:()=>{interrupt();draw()},update:updateSend});
$('#lite').onchange=()=>{
 interrupt();draw();
 $('#help').textContent=$('#lite').checked?'Smaller uploads · text replies · fewer syncs':'Typing pauses playback';
};
function setDepth(value){
 depth=!!value&&spatial.includes(scene.id);
 $('#space').setAttribute('aria-pressed',String(depth));
 $('#orbit-label').hidden=!depth;
}
$('#space').onclick=()=>{
 interrupt();composedFrame=null;
 if(syncedFlight)$('#exercise .synced-toggle')?.click();
 setDepth(!depth);draw();announce(depth?'3D view':'Diagram view');
};
$('#view-angle').oninput=()=>{interrupt();draw()};
function interrupt(){
 languages.clear();
 talk.stop();
 stop();revision++;wasPlaying=false;
 if(activeSelection)activeSelection={...activeSelection,revision};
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
 const patch=depth?{t:clamp(e.offsetX/g.w)}:scene.drag?scene.drag(g,s,t,e.offsetX,e.offsetY,gesture):{t:clamp(e.offsetX/g.w)};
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
 const selectionGesture=lessonSelectables(scene.id).length>0;
 gesture={id:e.pointerId,defer,x0:e.clientX,y0:e.clientY,moved:false,selectionGesture};
 canvas.setPointerCapture(e.pointerId);
 // Let the browser claim vertical scrolling before committing a flight scrub.
 // Selectable diagrams wait for movement so a tap selects without scrubbing.
 if(!defer&&!selectionGesture)pointer(e);
};
canvas.onpointermove=e=>{
 if(gesture?.id!==e.pointerId)return;
 if(gesture.defer){
   const dx=Math.abs(e.clientX-gesture.x0),dy=Math.abs(e.clientY-gesture.y0);
   if(dx<6||dx<=dy)return;
   gesture.defer=false;
 }
 if(gesture.selectionGesture&&!gesture.moved){
   const dx=Math.abs(e.clientX-gesture.x0),dy=Math.abs(e.clientY-gesture.y0);
   if(Math.hypot(dx,dy)<6)return;
   gesture.moved=true;
 }
 pointer(e);
};
canvas.onpointerup=e=>{
 if(gesture?.id!==e.pointerId)return;
 const current=gesture;
 gesture=null;
 if(current.selectionGesture&&!current.moved){
   if(e.shiftKey)markCurrentPoint();
   else{
     const {s,t}=controls(scene,state);
     const id=scene.selectionAt?.(g,s,t,e.offsetX,e.offsetY);
     if(id)selectComponent(id);
   }
   return;
 }
 if(current.defer&&Math.abs(e.clientY-current.y0)<6)pointer(e);
 if(current.changed)announce('Graph adjusted');
};
canvas.onlostpointercapture=canvas.onpointercancel=e=>{
 if(gesture?.id===e.pointerId)gesture=null;
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&activeSelection&&!dialog.open){e.preventDefault();clearSelection();}
});
new ResizeObserver(()=>{g.fit();draw()}).observe(canvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame){stop();draw();publish("hidden")}});
function fillRange(control){
 const fraction=(control.valueAsNumber-Number(control.min))/(Number(control.max)-Number(control.min));
 control.style.setProperty('--fill',100*fraction+'%');
}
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
function updateSelectionUI(s,t){
 const status=$('#selection-status');
 const info=activeSelection&&activeSelection.lessonId===scene.id?selectionInfo(scene.id,activeSelection.id,s,t):null;
 const text=info?formatSelection(info):'Nothing selected';
 if(status&&status.textContent!==text)status.textContent=text;
 document.querySelectorAll('.selection-bar .select-object').forEach(btn=>{
   const sel=!!(activeSelection&&activeSelection.lessonId===scene.id&&activeSelection.id===btn.dataset.objectId);
   if(btn.getAttribute('aria-pressed')!==String(sel))btn.setAttribute('aria-pressed',String(sel));
 });
}
function selectComponent(id){
 if(!lessonSelectables(scene.id).includes(id))return;
 if(activeSelection&&activeSelection.lessonId===scene.id&&activeSelection.id===id){
   $('#summary').textContent='Selected '+formatSelection(selectionInfo(scene.id,id,state,state.t));
   return;
 }
 interrupt();
 activeSelection={id,lessonId:scene.id,revision};
 publish('select');
 const info=selectionInfo(scene.id,id,state,state.t);
 $('#summary').textContent='Selected '+formatSelection(info);
 draw();
}
function clearSelection(){
 if(!activeSelection)return;
 interrupt();
 activeSelection=null;
 publish('clear-selection');
 draw();
 $('#summary').textContent='Selection cleared';
}
function markParamsDiffer(s){
 if(!markedPoint)return true;
 return Object.keys(scene.params).some(k=>String(markedPoint.params[k])!==String(s[k]));
}
function drawMarkedPoint(g,s,t){
 if(!markedPoint)return;
 const differs=markParamsDiffer(s);const color=differs?'#b6a2ff':'#ffc477';const {w,h}=g;
 if(scene.id==='control'){
   const [l,r]=w<460?[45,w-29]:[68,w-54],top=h*.51,bottom=h-30;
   const X=l+(r-l)*Math.min(1,Math.max(0,markedPoint.x/8));
   const Y=bottom-(bottom-top)*markedPoint.y/2;
   g.line(X,top,X,bottom,color,1.5,[5,4]);g.dot(X,Y,5,color);
   g.text('Mark '+Number(markedPoint.x.toFixed(2))+' s',X,top-8,color,11,'center',600);
 }else if(scene.id==='vibration'){
   const [l,r]=w<460?[45,w-29]:[68,w-54],top=h*.51,bottom=h-30;
   const probe=engineeringResponse(s,0);
   const capacity=Math.ceil(engineeringResponse(s,probe.peak/2.5).magnification*1.1);
   const u=markedPoint.x/(2.5*s.natural);
   if(u>=0&&u<=1){
     const X=l+(r-l)*u,Y=bottom-(bottom-top)*markedPoint.y/capacity;
     g.line(X,top,X,bottom,color,1.5,[5,4]);g.dot(X,Y,5,color);
     g.text('Mark '+Number(markedPoint.x.toFixed(2))+' Hz',X,top-8,color,11,'center',600);
   }
 }else{
   const X=40+(w-80)*markedPoint.t;
   g.line(X,40,X,h-30,color,1.5,[5,4]);g.dot(X,Math.max(60,h*.5),5,color);
   g.text('Mark '+Math.round(markedPoint.t*100)+'%',X,44,color,11,'center',600);
 }
}
function markCurrentPoint(){
 const {s,t}=controls(scene,state);
 let label='Frame',x=t,y=0,xUnit='progress',yUnit='',valueText=Math.round(t*100)+'%';
 if(scene.id==='control'){
   const val=engineeringFeedback(s,t);
   label='Output';x=8*t;y=val.value;xUnit='s';yUnit='';valueText=val.value.toFixed(4);
 }else if(scene.id==='vibration'){
   const val=engineeringResponse(s,t);
   label='Magnification';x=val.frequency;y=val.magnification;xUnit='Hz';yUnit='×';valueText=val.magnification.toFixed(4);
 }
 const params={};for(const k of Object.keys(scene.params))params[k]=state[k];
 markedPoint={lessonId:scene.id,params,t,label,x,y,xUnit,yUnit,valueText,values:{...state},createdRevision:revision};
 markSignature='';
 publish('mark');
 draw();
 $('#summary').textContent='Point marked';
}
function applyMarkedRestore(){
 if(!markedPoint)return;
 interrupt();
 const patch={...markedPoint.params,t:markedPoint.t};
 let next;
 try{next=apply(scene,state,patch);}catch{next={...state,...patch};}
 state=limitClamp(scene,next);
 const box=$('#mark-confirm');if(box){box.hidden=true;box.replaceChildren();}
 markSignature='';
 publish('restore-mark');
 draw();
 $('#summary').textContent='Returned to marked point';
}
function returnToMark(){
 if(!markedPoint||markedPoint.lessonId!==scene.id)return;
 const {s}=controls(scene,state);
 if(markParamsDiffer(s)){
   const box=$('#mark-confirm');if(!box)return;
   box.hidden=false;box.replaceChildren();
   const diffs=Object.keys(scene.params).filter(k=>String(markedPoint.params[k])!==String(s[k]))
     .map(k=>`${scene.params[k][0]}: marked ${markedPoint.params[k]}${scene.params[k][5]?' '+scene.params[k][5]:''}, current ${s[k]}${scene.params[k][5]?' '+scene.params[k][5]:''}`);
   box.append(create('p','Marked context differs — '+diffs.join('; ')+'. Restore the marked parameter values and pause at the marked moment?'));
   const restore=create('button','Restore marked values','restore-mark');restore.type='button';restore.onclick=applyMarkedRestore;
   const cancel=create('button','Cancel','cancel-restore');cancel.type='button';
   cancel.onclick=()=>{box.hidden=true;box.replaceChildren();publish('cancel-restore');$('#summary').textContent='Restoration cancelled; newer values kept';};
   box.append(restore,cancel);
   const status=$('#marker-status');if(status)status.textContent='Return requires explicit restoration; choose Restore or Cancel.';
   return;
 }
 applyMarkedRestore();
}
function removeMarkedPoint(){
 if(!markedPoint)return;
 markedPoint=null;markSignature='';
 const box=$('#mark-confirm');if(box){box.hidden=true;box.replaceChildren();}
 publish('remove-mark');
 draw();
 $('#summary').textContent='Marker removed';
}
function updateMarkerUI(s,t){
 const status=$('#marker-status');
 if(status)status.classList.toggle('idle',markedPoint?.lessonId!==scene.id);
 const markBtn=$('#mark-point'),remove=$('#remove-mark');
 if(markBtn)markBtn.textContent=markedPoint&&markedPoint.lessonId===scene.id?'Return to mark':'Mark graph point';
 if(remove)remove.hidden=!markedPoint||markedPoint.lessonId!==scene.id;
 if(!status)return;
 if(!markedPoint||markedPoint.lessonId!==scene.id){
   if(markSignature!=='none'){markSignature='none';status.textContent='No marker set.';}
   return;
 }
 const differs=markParamsDiffer(s);
 const sig=JSON.stringify([markedPoint.params,markedPoint.x,markedPoint.y,markedPoint.t,differs]);
 if(sig===markSignature)return;markSignature=sig;
 const paramText=Object.entries(markedPoint.params).map(([k,v])=>`${scene.params[k]?.[0]||k} = ${v}${scene.params[k]?.[5]?' '+scene.params[k][5]:''}`).join(', ');
 status.textContent=`Marked ${markedPoint.label} ${markedPoint.valueText}${markedPoint.yUnit?' '+markedPoint.yUnit:''} at ${markedPoint.x} ${markedPoint.xUnit}${paramText?' · '+paramText:''}${differs?' · context differs from current parameters; Restore requires confirmation.':''}`;
}
function pinBaseline(){
 if(!['control','vibration'].includes(scene.id))return;
 pinnedBaseline=createBaseline(scene.id,state);
 compareSignature='';
 publish('pin');
 draw();
 $('#summary').textContent='Baseline pinned · '+baselineSummary(pinnedBaseline);
}
function unpinBaseline(){
 if(!pinnedBaseline)return;
 interrupt();
 pinnedBaseline=null;compareSignature='';
 publish('unpin');
 draw();
 updateCompareUI(controls(scene,state).s,controls(scene,state).t);
 $('#summary').textContent='Baseline unpinned';
}
function updateCompareUI(s,t){
 if(!$('#compare-panel'))return;
 const pin=$('#pin-baseline'),unpin=$('#unpin-baseline');
 if(pin)pin.textContent=pinnedBaseline?'Replace pinned baseline':'Pin baseline';
 if(unpin)unpin.hidden=!pinnedBaseline;
 const cap=$('#compare-caption'),wrap=$('#compare-table-wrap');
 if(!pinnedBaseline){
   if(compareSignature!=='none'){compareSignature='none';if(cap)cap.textContent='No baseline pinned.';if(wrap)wrap.replaceChildren();}
   return;
 }
 const readout=compareReadout(scene.id,state,pinnedBaseline,t);
 if(!readout)return;
 const rows=formatReadoutRows(readout);
 const sig=JSON.stringify([readout.input,rows,readout.unavailable,pinnedBaseline.label]);
 if(sig===compareSignature)return;compareSignature=sig;
 if(cap)cap.textContent=`${readout.baseline}. ${readout.input.label}: ${readout.input.value} ${readout.input.unit}. ${readout.equation}`;
 if(!wrap)return;
 const table=document.createElement('table');table.className='compare-table';table.setAttribute('aria-label','Pinned baseline comparison');
 const thead=document.createElement('thead'),hr=document.createElement('tr');
 for(const h of ['Quantity','Pinned','Live','Live − pinned']){const th=document.createElement('th');th.scope='col';th.textContent=h;hr.append(th);}
 thead.append(hr);table.append(thead);
 const tbody=document.createElement('tbody');
 for(const row of rows){
   const tr=document.createElement('tr');
   for(const val of [row.label,row.referenceText,row.liveText,row.differenceText]){const td=document.createElement('td');td.textContent=val;tr.append(td);}
   tbody.append(tr);
 }
 table.append(tbody);wrap.replaceChildren(table);
 if(readout.unavailable){const note=create('p',readout.unavailable,'compare-note');wrap.append(note);}
}
function setupLessonTools(){
 const deck=document.querySelector('.deck');
 let tools=$('#lesson-tools');
 if(!tools){tools=create('div','','lesson-tools');tools.id='lesson-tools';deck.append(tools);}
 tools.replaceChildren();compareSignature='';markSignature='';selectionSignature='';
 if(scene.id==='flight'){
   const rangeBar=create('div','','practice-assessment-bar');
   const apex=create('button','Jump to apex','jump-apex');
   apex.type='button';
   apex.onclick=()=>{edit({t:.5},'seek');announce('Paused at the apex')};
   rangeBar.append(apex);
   const rangeBtn=create('button','Equal vs unequal ranges','open-range-check');rangeBtn.type='button';
   rangeBtn.onclick=openAssessmentSetup;
   rangeBar.append(rangeBtn);tools.append(rangeBar);
 }
 if(['control','vibration'].includes(scene.id)){
   const bar=create('div','','compare-bar');
   const pin=create('button',pinnedBaseline?'Replace pinned baseline':'Pin baseline','pin-baseline');pin.id='pin-baseline';pin.type='button';pin.onclick=pinBaseline;
   const unpin=create('button','Unpin baseline','unpin-baseline');unpin.id='unpin-baseline';unpin.type='button';unpin.hidden=!pinnedBaseline;unpin.onclick=unpinBaseline;
   bar.append(pin,unpin);tools.append(bar);
   const panel=create('div','','compare-panel');panel.id='compare-panel';
   const cap=create('p','No baseline pinned.','compare-caption');cap.id='compare-caption';cap.setAttribute('role','status');
   const wrap=create('div','','compare-table-wrap');wrap.id='compare-table-wrap';
   panel.append(cap,wrap);tools.append(panel);
 }
 if(['control','vibration','flight','derivative'].includes(scene.id)){
   const bar=create('div','','marker-bar');
   const mark=create('button',markedPoint&&markedPoint.lessonId===scene.id?'Return to mark':'Mark graph point','mark-point');mark.id='mark-point';mark.type='button';
   mark.onclick=()=>{if(markedPoint&&markedPoint.lessonId===scene.id)returnToMark();else markCurrentPoint();};
   const remove=create('button','Remove marker','remove-mark');remove.id='remove-mark';remove.type='button';remove.hidden=!markedPoint||markedPoint.lessonId!==scene.id;remove.onclick=removeMarkedPoint;
   bar.append(mark,remove);tools.append(bar);
   const status=create('p','No marker set.','marker-status');status.id='marker-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   const confirm=create('div','','mark-confirm');confirm.id='mark-confirm';confirm.hidden=true;
   tools.append(status,confirm);
 }
 if(lessonSelectables(scene.id).length){
   const bar=create('div','','selection-bar');bar.setAttribute('role','group');bar.setAttribute('aria-label','Selectable diagram components');
   for(const id of lessonSelectables(scene.id)){
     const info=selectionInfo(scene.id,id,state,state.t);
     const btn=create('button','Select '+info.label,'select-object');btn.type='button';btn.dataset.objectId=id;
     btn.setAttribute('aria-pressed',String(!!(activeSelection&&activeSelection.lessonId===scene.id&&activeSelection.id===id)));
     btn.onclick=()=>selectComponent(id);bar.append(btn);
   }
   const clear=create('button','Clear selection','clear-selection');clear.type='button';clear.onclick=clearSelection;
   bar.append(clear);tools.append(bar);
   const status=create('p','Nothing selected','selection-status');status.id='selection-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   tools.append(status);
 }
 setupFileTools(tools);
}
function checkpointStatus(text){
 const el=$('#checkpoint-status');if(el){el.classList.remove('idle');el.textContent=text;}
}
function saveCheckpointAction(){
 const result=checkpointStore.save({lessonId:scene.id,state,speed:rate()});
 checkpointStatus(result.ok?'Checkpoint saved on this device.':'Could not save: '+result.reason);
}
function showCheckpointPreview(preview){
 const box=$('#checkpoint-preview');if(!box)return;
 box.hidden=false;box.replaceChildren();
 const summary=Object.entries(preview.params).map(([k,v])=>`${scene.params[k]?.[0]||k} ${v}${scene.params[k]?.[5]?' '+scene.params[k][5]:''}`).join(' · ');
 box.append(create('p',`Saved ${preview.title}: ${summary} · progress ${Math.round(preview.t*100)}% · playback ${preview.rate}×.`));
 const confirm=create('button','Confirm restore','confirm-restore');confirm.type='button';
 confirm.onclick=()=>{
   const restored=restoreCheckpoint(preview);
   if(!restored.ok){checkpointStatus(restored.error||restored.reason||'Restore failed.');return;}
   interrupt();
   $('#speed').value=String(restored.speed);
   configure(lookup(restored.lessonId),restored.state);
   checkpointStatus('Checkpoint restored, paused.');
   announce('Checkpoint restored. Paused');
   publish('restore-checkpoint');
 };
 const cancel=create('button','Cancel','cancel-restore-checkpoint');cancel.type='button';
 cancel.onclick=()=>{box.hidden=true;box.replaceChildren();checkpointStatus('Restore cancelled; current work kept.');};
 box.append(confirm,cancel);
}
function restoreCheckpointAction(){
 const read=checkpointStore.read();
 if(!read.ok){checkpointStatus(read.error||'No checkpoint available.');return;}
 showCheckpointPreview(read.preview);
}
function deleteCheckpointAction(){
 const result=checkpointStore.delete();
 const box=$('#checkpoint-preview');if(box){box.hidden=true;box.replaceChildren();}
 checkpointStatus(result.deleted?'Checkpoint deleted.':'No checkpoint to delete.');
}
function openStudySheet(){
 const sheet=buildStudySheet(scene,state);
 if(sheet.blocked){checkpointStatus(sheet.reason);return;}
 let dlg=$('#sheet-dialog');
 if(!dlg){
   dlg=document.createElement('dialog');dlg.id='sheet-dialog';
   document.body.append(dlg);
 }
 dlg.replaceChildren();
 const heading=document.createElement('h2');heading.textContent='Study sheet preview';
 const pre=document.createElement('pre');pre.className='study-sheet';pre.textContent=sheet.text;
 const row=create('div','','dialog-actions');
 const print=create('button','Print or save as PDF','primary');print.type='button';
 print.onclick=()=>{if(typeof window.print==='function')window.print();};
 const cancel=create('button','Cancel','cancel-study-sheet');cancel.type='button';cancel.onclick=()=>dlg.close();
 row.append(print,cancel);dlg.append(heading,pre,row);
 dlg.showModal();
}
function exportSceneFileAction(){
 const text=sceneFileText({lessonId:scene.id,state,speed:rate()});
 const blob=new Blob([text],{type:'application/json'});
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');link.href=url;link.download=scene.id+'.vashisth.json';
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),0);
 checkpointStatus('Scene file downloaded locally.');
}
function showSceneImportPreview(preview){
 const box=$('#checkpoint-preview');if(!box)return;
 box.hidden=false;box.replaceChildren();
 const summary=Object.entries(preview.params).map(([k,v])=>`${lookup(preview.lessonId)?.params[k]?.[0]||k} ${v}`).join(' · ');
 box.append(create('p',`Scene file preview · ${preview.title}: ${summary} · progress ${Math.round(preview.t*100)}% · playback ${preview.rate}×. Measurements will be recomputed locally.`));
 const confirm=create('button','Accept scene file','accept-scene-file');confirm.type='button';
 confirm.onclick=()=>{
   const accepted=acceptSceneImport(preview);
   if(!accepted.ok){checkpointStatus(accepted.error||'Import failed.');return;}
   interrupt();
   $('#speed').value=String(accepted.speed);
   configure(lookup(accepted.lessonId),accepted.state);
   checkpointStatus('Scene file imported, paused.');
   announce('Scene file imported. Paused');
   publish('import-scene-file');
 };
 const cancel=create('button','Cancel','cancel-scene-file');cancel.type='button';
 cancel.onclick=()=>{box.hidden=true;box.replaceChildren();checkpointStatus('Scene import cancelled.');};
 box.append(confirm,cancel);
}
function importSceneFileAction(){
 const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
 input.onchange=async()=>{
   const file=input.files?.[0];input.remove();
   if(!file)return;
   const text=await file.text();
   const preview=previewSceneFile(text);
   if(!preview.ok){checkpointStatus(preview.error);return;}
   checkpointStatus('Preview ready — confirm to replace the current lesson.');
   showSceneImportPreview(preview.preview);
 };
 document.body.append(input);input.click();
}
function setupFileTools(tools){
 const bar=create('div','','file-bar');bar.setAttribute('role','group');bar.setAttribute('aria-label','Lesson files and print');
 const paths={
   'save-checkpoint':'M5 3H16L21 8V21H3V3ZM8 3V10H16V3M8 21V14H16V21',
   'restore-checkpoint':'M3 10A9 9 0 1 1 5 18M3 4V10H9M12 7V12L16 14',
   'delete-checkpoint':'M3 6H21M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17',
   'open-study-sheet':'M5 3H14L19 8V21H5ZM14 3V8H19M9 12H15M9 16H15',
   'export-scene-file':'M12 3V15M7 10L12 15L17 10M4 15V21H20V15',
   'import-scene-file':'M12 15V3M7 8L12 3L17 8M4 15V21H20V15'
 };
 const add=(label,fn,cls)=>{
   const b=create('button','',cls);
   b.type='button';b.title=label;b.setAttribute('aria-label',label);
   const short=label==='Study sheet'?'Sheet':label.split(' ')[0];
   b.append(symbol(paths[cls]),create('span',label),create('small',short));b.onclick=fn;bar.append(b);
 };
 add('Save checkpoint',saveCheckpointAction,'save-checkpoint');
 add('Restore checkpoint',restoreCheckpointAction,'restore-checkpoint');
 add('Delete checkpoint',deleteCheckpointAction,'delete-checkpoint');
 add('Study sheet',openStudySheet,'open-study-sheet');
 add('Export scene file',exportSceneFileAction,'export-scene-file');
 add('Import scene file',importSceneFileAction,'import-scene-file');
 $('#file-tools').replaceChildren(bar);
 const status=create('p','No checkpoint saved.','checkpoint-status idle');status.id='checkpoint-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const preview=create('div','','checkpoint-preview');preview.id='checkpoint-preview';preview.hidden=true;
 tools.append(status,preview);
}
function closePredictionOverlay(){
 document.body.classList.remove('prediction-active');
 if(lessonHiddenState){
   for(const el of lessonHiddenState)el.hidden=false;
   lessonHiddenState=null;
 }
 const panel=$('#prediction-panel');if(panel)panel.remove();
 const ta=$('textarea');if(ta)ta.disabled=false;
 const send=$('#send');if(send)send.disabled=false;
 const ask=$('#ask');if(ask)ask.disabled=false;
 const quiz=$('#quiz');if(quiz)quiz.disabled=false;
 predictionActive=false;activePrediction=null;
 window.scrollTo(0,0);
}
function activatePredictionOverlay(){
 if(!predictionActive){
   interrupt();
   const els=[$('#file-tools'),$('.stage'),$('#stats'),$('.deck'),document.querySelector('main > aside'),$('#formula')];
   lessonHiddenState=els;
   for(const el of els)if(el)el.hidden=true;
   document.body.classList.add('prediction-active');
   const ta=$('textarea');if(ta)ta.disabled=true;
   const send=$('#send');if(send)send.disabled=true;
   const ask=$('#ask');if(ask)ask.disabled=true;
   const quiz=$('#quiz');if(quiz)quiz.disabled=true;
   predictionActive=true;
 }
 let panel=$('#prediction-panel');
 if(!panel){
   panel=create('section','','prediction-panel');panel.id='prediction-panel';
   panel.setAttribute('aria-live','off');
   const section=document.querySelector('main > section');
   section.prepend(panel);
 }
 return panel;
}
function predictionLanguageControl(pilotOrLang,onChange){
 const lang=typeof pilotOrLang==='string'?pilotOrLang:pilotOrLang.getState().language;
 const s=stringsFor(lang);
 const wrap=create('div','','prediction-language');
 const label=document.createElement('label');label.textContent=s.languageLabel+' ';
 const select=document.createElement('select');select.id='prediction-language';select.setAttribute('aria-label',s.languageLabel);
 for(const code of LANGUAGES){
   const opt=document.createElement('option');opt.value=code;opt.textContent=stringsFor(code).languageName;
   if(code===lang)opt.selected=true;select.append(opt);
 }
 select.onchange=()=>onChange(select.value);
 label.append(select);wrap.append(label);return wrap;
}
// The diagram uses the same radio controls as the keyboard and screen reader.
function mountDial(panel){
 const dial=$('#launch-sketch').content.firstElementChild.cloneNode(true);
 const scale=dial.querySelector('.graduations');
 for(let degree=1;degree<90;degree++){
   const tick=document.createElementNS(dial.namespaceURI,'path');
   const length=degree%15===0?26:degree%5===0?17:7;
   tick.setAttribute('transform','rotate('+-degree+' 75 397)');
   tick.setAttribute('d','M417 397h-'+length);
   scale.append(tick);
 }
 for(const vector of dial.querySelectorAll('[data-angle]')){
   vector.onclick=()=>panel.querySelector('input[value="'+vector.dataset.angle+'"]').click();
 }
 panel.prepend(dial);
}
function renderPilotPanel(){
 if(!pilot)pilot=createPilotPrediction({storage:sessionStorage});
 activePrediction={kind:'pilot'};
 const panel=activatePredictionOverlay();panel.replaceChildren();
 const state=pilot.getState(),s=pilot.strings();
 panel.setAttribute('aria-labelledby','prediction-heading');
 const heading=create('h2',state.lockedChoice?s.revealTitle:s.pilotTitle);heading.tabIndex=-1;heading.id='prediction-heading';panel.append(heading);
 panel.append(predictionLanguageControl(pilot,code=>{pilot.setLanguage(code);renderPilotPanel();}));
 if(state.lockedChoice){
   const selected=pilot.choices().find(c=>c.id===state.lockedChoice);
   const conditions=create('p',s.conditions,'prediction-conditions');panel.append(conditions);
   panel.append(create('p',`${s.yourChoice}: ${selected?.label??state.lockedChoice}`,'prediction-choice-locked'));
   const reveal=create('p',s.revealBody,'prediction-reveal');panel.append(reveal);
   const actions=create('div','','prediction-actions');
   const cont=create('button',s.continue,'primary prediction-continue');cont.type='button';
   cont.onclick=()=>{pilot.complete();closePredictionOverlay();canvas.focus({preventScroll:true});};
   actions.append(cont);
   const check=create('button',s.rangeCheck,'prediction-range-check');check.type='button';check.onclick=openAssessmentSetup;
   actions.append(check);panel.append(actions);
   const status=create('p',s.locked+'. '+s.revealBody,'prediction-status');status.id='prediction-status';
   status.setAttribute('role','status');status.setAttribute('aria-live','polite');panel.append(status);
   panel.dataset.state='revealed';
   panel.prepend($('#landing-sketch').content.cloneNode(true));
   return;
 }
 const conditions=create('p',s.conditions,'prediction-conditions');panel.append(conditions);
 const fieldset=document.createElement('fieldset');fieldset.className='prediction-choices';
 const legend=document.createElement('legend');legend.textContent=s.pilotQuestion;fieldset.append(legend);
 for(const choice of pilot.choices()){
   const label=document.createElement('label');label.className='prediction-option';
   const input=document.createElement('input');input.type='radio';input.name='pilot-choice';input.value=choice.id;
   input.checked=state.selected===choice.id;
   input.onchange=()=>{
     if(!input.checked)return;
     pilot.select(choice.id);
     const status=$('#prediction-status');
     if(status)status.textContent=`${s.selected}: ${choice.label}`;
     const submit=$('#prediction-submit');if(submit)submit.disabled=false;
   };
   label.append(input,create('span',choice.label));fieldset.append(label);
 }
 panel.append(fieldset);
 const actions=create('div','','prediction-actions');
 const submit=create('button',s.submit,'primary prediction-submit');submit.id='prediction-submit';submit.type='button';
 submit.disabled=!state.selected;
 submit.onclick=()=>{
   const res=pilot.submit();
   if(res.error){$('#prediction-status').textContent=res.error;return;}
   renderPilotPanel();
   const headingNext=$('#prediction-heading');if(headingNext)headingNext.focus?.();
 };
 const exit=create('button',s.exit,'prediction-exit');exit.type='button';
 exit.onclick=()=>{pilot.exit();closePredictionOverlay();$('#summary').textContent='Prediction exited without scoring.';canvas.focus({preventScroll:true});};
 actions.append(submit,exit);panel.append(actions);
 const status=create('p','','prediction-status');status.id='prediction-status';
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');panel.append(status);
 panel.dataset.state='predict';
 mountDial(panel);
}
function openAssessmentSetup(){
 activePrediction={kind:'assessment-setup'};
 activatePredictionOverlay();
 const suggested=nextAssignedVersion(sessionStorage);
 const render=(language='en',version=suggested)=>{
   const panel=$('#prediction-panel');panel.replaceChildren();
   const s=stringsFor(language);
   const heading=create('h2',s.assessmentTitle);heading.id='prediction-heading';panel.append(heading);
   panel.append(predictionLanguageControl(language,code=>render(code,version)));
   panel.append(create('p',s.assessmentConditions,'prediction-conditions'));
   const fieldset=document.createElement('fieldset');fieldset.className='prediction-choices';
   const legend=document.createElement('legend');legend.textContent=s.assessmentTitle;fieldset.append(legend);
   for(const [id,label] of [['A',s.setA],['B',s.setB]]){
     const lab=document.createElement('label');lab.className='prediction-option';
     const input=document.createElement('input');input.type='radio';input.name='assessment-set';input.value=id;input.checked=version===id;
     input.onchange=()=>{if(input.checked)render(language,id);};
     lab.append(input,create('span',label));fieldset.append(lab);
   }
   panel.append(fieldset);
   const actions=create('div','','prediction-actions');
   const start=create('button',s.startCheck,'primary assessment-start');start.type='button';
   start.onclick=()=>{
     let seed=Number(sessionStorage.getItem('vashisth.prediction.seed')||0);
     try{sessionStorage.setItem('vashisth.prediction.seed',String(seed+1));}catch{}
     const pair=createPairAssessment({version,language,seed,storage:sessionStorage});
     activePrediction={kind:'assessment',pair};
     renderAssessmentPanel();
   };
   const cancel=create('button',s.returnLesson,'assessment-cancel');cancel.type='button';cancel.onclick=closePredictionOverlay;
   actions.append(start,cancel);panel.append(actions);
 };
 render('en',suggested);
}
function renderAssessmentPanel(){
 if(activePrediction?.kind!=='assessment')return;
 const pair=activePrediction.pair,panel=activatePredictionOverlay();panel.replaceChildren();
 const s=pair.strings();
 const heading=create('h2',s.assessmentTitle);heading.id='prediction-heading';panel.append(heading);
 panel.append(create('p',s.assessmentConditions,'prediction-conditions'));
 const record=pair.record();
 const list=create('div','','assessment-items');
 let revealedView=pair.record().revealed?pair.record().result:null;
 if(!revealedView){
   for(const [idx,item] of pair.items().entries()){
     const fieldset=document.createElement('fieldset');fieldset.className='assessment-item';
     const legend=document.createElement('legend');legend.textContent=`${s['item'+(idx+1)]}: ${item.prompt}`;fieldset.append(legend);
     for(const choice of item.choices){
       const label=document.createElement('label');label.className='prediction-option';
       const input=document.createElement('input');input.type='radio';input.name=`assess-${item.id}`;input.value=choice.id;
       input.checked=item.response===choice.id;input.disabled=item.locked;
       input.onchange=()=>{
         if(!input.checked)return;
         pair.choose(item.id,choice.id);
         const status=$('#prediction-status');
         if(status)status.textContent=s.itemLocked(idx+1);
         renderAssessmentPanel();
       };
       label.append(input,create('span',choice.label));fieldset.append(label);
     }
     list.append(fieldset);
   }
   panel.append(list);
   const statusText=pair.bothLocked()?s.bothLocked:'';
   const status=create('p',statusText,'prediction-status');status.id='prediction-status';
   status.setAttribute('role','status');status.setAttribute('aria-live','polite');panel.append(status);
   const actions=create('div','','prediction-actions');
   const reveal=create('button',s.revealBoth,'primary assessment-reveal');reveal.type='button';reveal.disabled=!pair.bothLocked();
   reveal.onclick=()=>{
     const res=pair.reveal();
     if(res.error){$('#prediction-status').textContent=res.error;return;}
     renderAssessmentPanel();
   };
   const exit=create('button',s.returnLesson,'assessment-exit');exit.type='button';exit.onclick=closePredictionOverlay;
   actions.append(reveal,exit);panel.append(actions);
   return;
 }
 const result=pair.record().result;
 const resultWrap=create('div','','assessment-results');resultWrap.id='assessment-results';
 for(const row of result.items){
   const block=create('div','','assessment-result');
   const pairInfo=row.winner==='equal'
     ?s.tieFeedback(row.angles[0],row.angles[1],row.rA)
     :s.unequalFeedback(row.angles[0],row.angles[1],row.winner==='a'?row.angles[0]:row.angles[1],row.winner==='a'?row.rA:row.rB);
   const label=row.id.startsWith('A1')||row.id==='B1'?s.item1:s.item2;
   block.append(create('h3',label));
   block.append(create('p',pairInfo));
   block.append(create('p',`${s.yourChoice}: ${row.responseLabel} · ${row.correct?s.youWereRight:s.youWereWrong}`));
   resultWrap.append(block);
 }
 panel.append(resultWrap);
 const score=create('p',s.resultScore(result.correctCount),'assessment-score');panel.append(score);
 const status=create('p',s.resultScore(result.correctCount),'prediction-status');status.id='prediction-status';
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');panel.append(status);
 const actions=create('div','','prediction-actions');
 const back=create('button',s.returnLesson,'primary assessment-return');back.type='button';
 back.onclick=()=>{closePredictionOverlay();canvas.focus({preventScroll:true});};
 actions.append(back);
 const follow=create('button',s.followUp,'assessment-follow-up');follow.type='button';
 follow.onclick=()=>{
   const next=pair.followUpVersion();
   const seed=Number(sessionStorage.getItem('vashisth.prediction.seed')||0);
   try{sessionStorage.setItem('vashisth.prediction.seed',String(seed+1));}catch{}
   const nextPair=createPairAssessment({version:next,language:pair.strings().languageName==='हिंदी'?'hi':pair.strings().languageName==='Hinglish'?'hinglish':'en',seed,storage:sessionStorage});
   activePrediction={kind:'assessment',pair:nextPair};
   renderAssessmentPanel();
 };
 actions.append(follow);panel.append(actions);
}
function maybeOpenPilotPrediction(){
 if(scene.id!=='flight'||predictionActive)return;
 if(!pilot)pilot=createPilotPrediction({storage:sessionStorage});
 if(pilot.shouldShow())renderPilotPanel();
}
function tab(quiz){
 if(quiz&&scene.id==='derivative')updateReview($('#exercise'));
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
 erase.onclick=()=>{const result=practiceStore.erase();refresh();panel.querySelector(".delayed-review")?.remove();status.textContent=result.note||'Practice record erased.';};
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
       if(!derivativeSolved.includes(item.id)){
         derivativeSolved.push(item.id);
         if(hintUsed)offerReview(panel,item.skillId);
       }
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
     setDepth(false);syncedFlight=!syncedFlight;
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
       const specific={
         flight:['Trace the ball horizontally for one more step. Is the horizontal position still changing?',
                 'Compare the direction of gravity just before and just after the peak.'],
         beam:['Check which support the 4 kN reaction belongs to. Measure the load distance from the other support.',
               'Equal reactions require a centered load. Is 2 m halfway along a 6 m beam?'],
         pendulum:['How does the square root of four compare with four?',
                   'Mass drops out of the period formula. Does length drop out too?']
       }[scene.id];
       const fb=scene.id==='rc'?capacitorWrongFeedback(ans,why):{feedback:'Try again. '+(specific?.[ans===b?0:1]??hint)};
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
 if(switching){
   activeAttempt=null;pendingClarify=null;activeSelection=null;pinnedBaseline=null;markedPoint=null;
   syncedFlight=false;syncedReadoutRemove();
 }
 previous=switching?null:state&&{...state};
 scene=lesson;state=snapshot;gesture=null;
 $('#view-tools').hidden=!spatial.includes(scene.id);
 if(switching||!depth){setDepth(false);$('#view-angle').value=24}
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
 setUpParams();practice();setupLessonTools();tab(false);
 const prompts=scene.questions.map(q=>{
   const btn=create('button',typeof q==='function'?'':q);
   btn.onclick=()=>ask(btn.textContent);return btn;
 });
 $('#ideas').replaceChildren(...prompts);
 draw();
 maybeOpenPilotPrediction();
}
function load(lesson,event='open'){
 book.close();setDepth(false);
 if(predictionActive||activePrediction)closePredictionOverlay();
 discardUndo();interrupt();pairs=[];thread.replaceChildren();input.value='';$('#speed').value='1';
 activeAttempt=null;pendingClarify=null;practiceHintStage=0;composedFrame=null;syncedFlight=false;
 activeSelection=null;pinnedBaseline=null;markedPoint=null;compareSignature='';markSignature='';selectionSignature='';
 syncedReadoutRemove();
 configure(lesson,defaults(lesson));bubble(lesson.intro);publish(event);previous={...state};$('#summary').textContent='';
 window.scrollTo(0,0);
}
function syncedReadoutRemove(){
 const readout=$('#synced-readout');if(readout)readout.remove();
}
$('#reset').onclick=()=>{
 if(predictionActive){
   if(activePrediction?.kind==='assessment')renderAssessmentPanel();
   else if(activePrediction?.kind==='assessment-setup')openAssessmentSetup();
   else renderPilotPanel();
   // A reset during prediction/assessment never clears a locked first response.
   return;
 }
 load(scene,'reset');
};
// Keep one set of controls and preserve values across layout changes.
const wide=matchMedia('(min-width:881px)');
function placeControls(){
 const params=$('#params');
 if(wide.matches&&!document.body.classList.contains('focus'))$('#inspector').append(params);
 else $('.row').after(params);
}
wide.addEventListener('change',placeControls);
placeControls();
$('#focus').onclick=()=>{
 const mode=document.body.classList.toggle('focus');
 $('#focus').setAttribute('aria-pressed',mode);
 placeControls();
};
function symbol(path){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','18');svg.setAttribute('height','18');
 svg.setAttribute('aria-hidden','true');
 p.setAttribute('d',path);p.setAttribute('stroke','currentColor');p.setAttribute('fill','none');
 p.setAttribute('stroke-width','1.65');p.setAttribute('stroke-linejoin','round');p.setAttribute('stroke-linecap','round');
 svg.append(p);return svg;
}
const lessonGlyphs={
 flight:'M2 20Q12 -11 22 20M2 20H22',
 pendulum:'M6 3H18M12 3L18 15M21 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M4 16Q7 21 12 21',
 orbit:'M3 17C-2 7 17 1 21 8S6 26 3 17ZM15 11a2 2 0 1 1 4 0a2 2 0 1 1-4 0',
 wave:'M2 12Q7 -4 12 12T22 12M2 12Q7 28 12 12T22 12',
 derivative:'M3 4Q11 34 21 4M7 22L22 9',
 circle:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 12L18 5M3 12H21',
 integral:'M18 4Q12 1 12 10V14Q12 23 6 20M7 12H17',
 euler:'M3 20H9V15H14V10H20V4M3 16L16 4',
 rc:'M2 12H9M9 5V19M15 5V19M15 12H22',
 beam:'M2 15H22M3 20L6 15L9 20ZM15 20L18 15L21 20ZM12 2V12M8 8L12 12L16 8',
 vibration:'M2 12Q5 -5 9 12T15 12T20 12H22',
 control:'M6 6H18V14H6ZM2 10H6M18 10H22M20 10V19H4V10',
 fourbar:'M2 20L6 9L16 4L22 20ZM4 9H8M14 4H18',
 search:'M16 10a6 6 0 1 1-12 0a6 6 0 1 1 12 0M15 15L21 21',
 sort:'M4 20V15M10 20V10M16 20V5M22 20V2',
 bfs:'M9 3H15V9H9ZM12 9V12H5V16M12 12H19V16M2 16H8V22H2ZM16 16H22V22H16Z',
 recursion:'M3 3H17V7H7V17H3ZM11 11H21V21H11Z',
 melt:'M12 2Q-4 22 12 22Q28 22 12 2ZM8 15Q8 18 11 18',
 logistic:'M2 20C19 20 5 4 22 4',
 bayes:'M2 12a7 7 0 1 1 14 0a7 7 0 1 1-14 0M8 12a7 7 0 1 1 14 0a7 7 0 1 1-14 0',
 distribution:'M2 19C9 19 7 4 12 4S15 19 22 19M2 20H22'
};
const subjects=['Physics','Mathematics','Engineering','Computer science','Other sciences'];
let subject='All';
for(const name of ['All',...subjects]){
 const button=create('button',name);
 button.onclick=()=>{subject=name;renderLibrary()};
 $('#subjects').append(button);
}
function renderLibrary(){
 const list=$('#list');list.replaceChildren();
 for(const b of $('#subjects').children)b.setAttribute('aria-pressed',b.textContent===subject);
 subjects.forEach((name,i)=>{
   if(subject!=='All'&&subject!==name)return;
   const items=lessons.filter(l=>(l.group===name||i===4&&!subjects.includes(l.group))&&
    (l.title+' '+l.id+' '+l.group+' '+l.intro+' '+name).toLowerCase().includes(filter.value.trim().toLowerCase()));
   if(!items.length)return;
   const group=create('div','');group.dataset.subject=i;group.append(create('h3',name));
   for(const item of items){
     const b=create('button',item.title);
     b.prepend(symbol(lessonGlyphs[item.id]));
     b.setAttribute('aria-label',item.title);
     b.setAttribute('aria-current',item.id===scene.id);
     b.onclick=()=>{dialog.close();if(item!==scene)load(item);canvas.focus({preventScroll:true})};
     group.append(b);
   }
   list.append(group);
 });
 if(!list.children.length)list.append(create('p','No lessons found. Try a different subject or search term.'));
}
$('#total').textContent=lessons.length;
$('#browse').onclick=()=>{
 interrupt();draw();publish('library');filter.value='';subject='All';
 renderLibrary();dialog.showModal();dialog.scrollTop=0;filter.focus();
};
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
async function ask(question,spoken=false,fromBook=false){
 if(!question.trim())return;
 const quick=!fromBook&&shortcut(question,rate());
 if(quick){
   // Only a submitted speed command can resume a lesson interrupted by typing.
   operate({...quick,start:quick.start||(quick.kind==='speed'&&wasPlaying)});
   bubble(question,'user');
   const reply=scene.title+' · '+$('#live').textContent+' · '+$('#percent').textContent;
   bubble(reply);pairs.push({question,reply});updateSend();if(spoken&&!$("#lite").checked)talk.speak(reply);return;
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
   if($("#locale").value)payload.language=$("#locale").value;
   const outgoing=attachAttemptToPayload(payload,activeAttempt,{assessment:false});
   if(activeSelection&&activeSelection.lessonId===scene.id)
     outgoing.selection={id:activeSelection.id,lessonId:activeSelection.lessonId,revision:token};
   if(pinnedBaseline)
     outgoing.baseline={lessonId:pinnedBaseline.lessonId,params:{...pinnedBaseline.params}};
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
       setDepth(false);composedFrame=applied.frame;draw();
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
   if(spoken&&!$('#lite').checked&&revision===token&&!frame){
     // Keep the numerical receipt on screen. Read the explanation first.
     const words=message.textContent.split('\n').filter(line=>!line.includes(' · ')&&!line.includes('vᵧ = ')).join(' ');
     talk.speak(words.trim()||message.textContent);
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
 const spoken=talk.consume();input.value='';ask(question,spoken);
};
fetch('/status').then(r=>r.json()).then(status=>{
 book.configure(status);languages.configure(status.indic);
 talk.configure(status.lessonVoice&&status.connected);
 const states=status.states||{};
 const textState=states.text?.state??(status.connected?'configured':'unavailable');
 const provider=status.provider==='compatible'?'OpenAI-compatible':status.provider==='sarvam'?'Sarvam':'DeepSeek';
 const planner=status.animation?.provider==='compatible'?'OpenAI-compatible':status.animation?.provider==='deepseek'?'DeepSeek':'Sarvam';
 if(!status.connected)$('#status').textContent='Tutor offline';
 else if(status.animation&&status.animation.provider!==status.provider){
   $('#status').textContent=planner+' edits · '+provider+' tutor';
   $('#status').title='Questions and lesson context go to both providers.';
 }
 else $('#status').textContent=provider+(textState==='configured'?' configured':' unavailable');
 $('#status').dataset.textState=textState;
}).catch(()=>$('#status').textContent='Disconnected');
window.onhashchange=()=>{
 if(dialog.open)dialog.close();
 load(lookup(location.hash.slice(1))||lessons[0]);
};
load(lookup(location.hash.slice(1))||lessons[0]);
