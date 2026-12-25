import {lookup} from '../catalog.mjs';
import {graphics} from '../drawing.mjs';
const $=s=>document.querySelector(s);
const params=new URLSearchParams(location.search);
const spoken=params.get('mode')==='spoken';
const target=params.get('set')==='B'?55:35;
const status=$('[role=status]'),field=$('#draft'),start=$('#start'),stop=$('#stop'),cancel=$('#cancel');
const lang=params.get('lang');
const demo=spoken&&params.get('demo')==='1';
const scene=lookup('flight');
let stream,recorder,timer,controller,token=0,began,committed=false;
$('#task').textContent=(spoken?'Say':'Type')+' the angle '+target+'° as a number. Check the draft before confirming. Explain the graph afterwards.';
$('#notice').textContent=!spoken?'Typed input stays on this device.':demo?'Synthetic rehearsal only. No microphone or provider.':
 'Only start with consent. Stop sends up to 10 seconds of microphone audio to Sarvam for transcription. The app saves no audio. Cancel before stopping to discard. Do not include personal details.';
const enabled=!spoken||demo||((await (await fetch('/study-speech')).json()).enabled&&
  globalThis.MediaRecorder?.isTypeSupported('audio/webm')&&navigator.mediaDevices?.getUserMedia);
if(!enabled)status.textContent='Speech unavailable. Check configuration and microphone support before the study.';
start.disabled=!enabled;
function cleanup(){
  clearTimeout(timer);
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  stop.hidden=true;
}
function reset(){
  ++token;
  controller?.abort();
  if(recorder?.state==='recording')recorder.stop();
  cleanup();field.value='';$('form').hidden=true;cancel.hidden=true;
  start.hidden=committed;status.textContent='Cancelled.';
}
cancel.onclick=reset;
window.addEventListener('pagehide',reset);
function review(text){
  const digits=text.replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x966));
  // Introduce one prespecified error in the spoken trial only.
  if(spoken&&!new RegExp('^\\D*'+target+'\\D*$').test(digits)){
    reset();status.textContent='Transcript did not contain the target numeral. Record a recognition failure.';return;
  }
  field.value=spoken?digits.replace(String(target),'45'):'';
  $('form').hidden=false;status.textContent='Confirm only after checking the number.';field.focus();
}
start.onclick=async()=>{
  const current=++token;
  began=performance.now();start.hidden=true;cancel.hidden=false;
  if(!spoken||demo){review(String(target));return}
  try{
    const live=await navigator.mediaDevices.getUserMedia({audio:true});
    if(current!==token){live.getTracks().forEach(t=>t.stop());return}
    stream=live;
    const chunks=[];
    const capture=recorder=new MediaRecorder(stream,{mimeType:'audio/webm'});
    capture.ondataavailable=e=>{if(current===token)chunks.push(e.data)};
    capture.onerror=()=>{if(current===token)reset()};
    capture.onstop=async()=>{
      if(current!==token)return;
      cleanup();status.textContent='Transcribing…';
      controller=new AbortController();
      try{
        const res=await fetch('/study-speech',{method:'POST',body:new Blob(chunks),
          signal:controller.signal,headers:{'Content-Type':'audio/webm','X-Study-Mode':lang==='hinglish'?'codemix':'transcribe'}});
        if(!res.ok)throw Error();
        const {transcript}=await res.json();
        if(current===token)review(transcript);
      }catch{if(current===token){reset();status.textContent='Transcription failed. No edit applied.'}}
      finally{chunks.length=0}
    };
    capture.start();stop.hidden=false;status.textContent='Recording. Stops after ten seconds.';
    stop.onclick=()=>{if(capture.state==='recording')capture.stop();stop.hidden=true};
    timer=setTimeout(()=>stop.click(),10000);
  }catch{if(current===token){reset();status.textContent='Microphone unavailable. No edit applied.'}}
};
$('form').onsubmit=e=>{
  e.preventDefault();
  if(committed||$('form').hidden)return;
  const digits=field.value.trim().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x966));
  if(!new RegExp('^'+target+'(?:\\s*(?:°|degrees?|डिग्री))?[.।]?$', 'i').test(digits)){
    status.textContent='Check the number. Enter only the requested angle. Nothing applied.';return;
  }
  committed=true;field.value='';$('form').hidden=true;cancel.hidden=true;
  const s={angle:target,speed:20},canvas=$('canvas');
  canvas.hidden=false;
  const g=graphics(canvas);
  const draw=()=>{g.fit();g.c.clearRect(0,0,g.w,g.h);scene.draw(g,s,.5)};
  new ResizeObserver(draw).observe(canvas);draw();
  const readings=Object.entries(scene.metrics(s,.5)).map(pair=>pair.join(' ')).join(' · ');
  status.textContent=target+'° · '+readings+' · '+((performance.now()-began)/1000).toFixed(1)+' seconds to confirm.';
};
