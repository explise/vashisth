import {lessons,lookup} from './catalog.mjs';
import {defaults,apply,controls,read} from './core.mjs';
import {graphics} from './drawing.mjs';
import {shortcut,transport} from './playback.mjs';
import {summarize} from './summary.mjs';
import {renderTransfer} from './transfer.mjs';
import {checks} from './practice.mjs';

const $=q=>document.querySelector(q);
function create(tag,text,cls=''){
  const el=document.createElement(tag);
  el.textContent=text; el.className=cls; return el;
}
const canvas=$('canvas'),g=graphics(canvas),input=$('textarea'),thread=$('#thread');
const dialog=$('dialog'),filter=$('#filter'),time=$('#time'),play=$('#play');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let scene,state,frame=0,revision=0,pending=null,pairs=[],gesture=null,bindings=[];
let undoButton,previous;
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
 try{scene.draw(g,s,t)}finally{g.c.restore()}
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
function edit(patch,event='edit'){
 discardUndo();
 const keep=!!frame&&event==='edit';
 interrupt();state=apply(scene,state,patch);if(keep)animate();else draw();publish(event);
}
function animate(){
 stop();
 if(state.t>=1)state.t=0;
 let last=performance.now();
 function tick(now){
   state.t=clamp(state.t+Math.min(100,Math.max(0,now-last))*Number($('#speed').value)/(1000*scene.duration));
   last=now;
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
 interrupt();state=next.state;$('#speed').value=next.speed;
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
function practice(){
 const panel=$('#exercise'),[question,right,b,c,hint,why]=checks[scene.id];
 const feedback=create('p','Choose an answer to check your reasoning.');
 feedback.setAttribute('role','status');
 const options=[right,b,c],offset=(lessons.indexOf(scene)*7+1)%3;
 panel.replaceChildren(create('h3',question));
 for(let i=0;i<3;i++){
   const ans=options[(i+offset)%3];
   const el=create('button',ans,'option');
   el.onclick=()=>{
     for(const btn of panel.querySelectorAll('.option'))btn.setAttribute('aria-pressed',btn===el);
     feedback.textContent=ans===right?'Correct. '+why:'Try again. '+hint;
     if(ans===right){
       el.classList.add('right');
       const next=create('button','Explore next lesson','primary');
       next.onclick=()=>load(lessons[(lessons.indexOf(scene)+1)%lessons.length]);
       for(const btn of panel.querySelectorAll('.option'))btn.disabled=true;
       renderTransfer(panel,scene);
       panel.append(next);
     }
   };
   panel.append(el);
 }
 panel.append(feedback);
}
function configure(lesson,snapshot){
 const switching=scene&&scene!==lesson;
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
 configure(lesson,defaults(lesson));bubble(lesson.intro);publish(event);previous={...state};$('#summary').textContent='';
 window.scrollTo(0,0);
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
   const next=apply(lesson,{},command.state);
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
   const res=await fetch('/ask',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/x-ndjson'},signal:controller.signal,
     body:JSON.stringify({question,id:scene.id,state,history:pairs.slice(-3),revision:token,frame:current})});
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
   if(command&&!pending.applied)commit(command);
   message.textContent=reply+(command?.play&&motion.matches?'\nPress Play or step through the scene.':'');
   if(result.evidence)el.append(create('div',result.evidence,'evidence'));
   if(Array.isArray(result.checks)&&result.checks.length)el.append(checkPanels(result.checks));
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
