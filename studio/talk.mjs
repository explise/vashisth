import {locales} from './locales.mjs';
// One turn at a time. Discard late results as soon as the learner moves on.
export function mountTalk({pause,input,update}){
 const $=id=>document.getElementById(id);
 const mic=$('mic'),cancel=$('discard'),note=$('voice-note'),bar=$('talk');
 let token=0,recorder,stream,timer,controller,context,source,review=false,enabled=false;
 function show(message,button='Talk',abort=false){
   note.textContent=message;cancel.hidden=!abort;
   mic.querySelector('span').textContent=button==='Talk'&&$('locale').value?locales[$('locale').value][5]:button;
   mic.disabled=['Opening…','Transcribing…'].includes(button);
   mic.setAttribute('aria-pressed',String(button==='Finish'));
 }
 function release(){
   clearTimeout(timer);
   stream?.getTracks().forEach(track=>track.stop());stream=null;
 }
 function stop(){
   if(!enabled)return;
   ++token;review=false;
   controller?.abort();controller=null;
   if(recorder?.state==='recording')recorder.stop();
   recorder=null;release();
   source?.stop();source=null;
   show('');
 }
 function ready(){
   context??=new AudioContext();
   context.resume().catch(()=>{});
 }
 async function listen(){
   pause();ready();
   const id=++token;
   show('Allow microphone access to ask a question.','Opening…',true);
   try{
     const audio=await navigator.mediaDevices.getUserMedia({audio:true});
     if(id!==token){audio.getTracks().forEach(t=>t.stop());return}
     stream=audio;
     const chunks=[];
     const capture=recorder=new MediaRecorder(audio,{mimeType:'audio/webm'});
     capture.ondataavailable=e=>{if(id===token)chunks.push(e.data)};
     capture.onerror=()=>{if(id===token){stop();show('Recording failed. Try typing.')}};
     capture.onstop=async()=>{
       if(id!==token)return;
       release();recorder=null;
       show('Listening finished. Checking the words…','Transcribing…',true);
       controller=new AbortController();
       try{
         const res=await fetch('/listen',{method:'POST',body:new Blob(chunks,{type:'audio/webm'}),signal:controller.signal});
         if(!res.ok)throw Error();
         const {transcript}=await res.json();
         if(id!==token)return;
         if(!transcript?.trim()||input.value.length+transcript.length+1>input.maxLength)throw Error();
         input.value=[input.value,transcript.trim()].filter(Boolean).join(' ');
         review=true;update();input.focus();
         show('Check numbers and units, then send for a spoken reply.');
       }catch{if(id===token)show('Transcription failed. You can still type.')}
       finally{chunks.length=0}
     };
     capture.start();
     timer=setTimeout(()=>{if(capture.state==='recording')capture.stop()},15000);
     show('Listening for up to 15 seconds.','Finish',true);
   }catch{if(id===token){stop();show('Microphone unavailable. You can still type.')}}
 }
 async function speak(text){
   if(!enabled||!text)return;
   stop();
   if(text.length>2500){show('Long answer available in the transcript.');return}
   const id=token;
   show('Preparing audio…','Talk',true);
   controller=new AbortController();
   try{
     const language=$('locale').value||(/[\u0900-\u097f]/.test(text)?'hi-IN':'en-IN');
     const res=await fetch('/speak',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({text,language}),signal:controller.signal});
     if(!res.ok)throw Error();
     const buffer=await context.decodeAudioData(await res.arrayBuffer());
     if(id!==token)return;
     if(context.state!=='running')throw Error();
     source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
     source.onended=()=>{if(id===token){source=null;show('')}};
     source.start();show('Speaking…','Talk',true);
   }catch{if(id===token)show('Audio unavailable. Your answer is in the transcript.')}
 }
 mic.onclick=()=>{
   if(recorder?.state==='recording'){recorder.stop();return}
   listen();
 };
 cancel.onclick=stop;
 window.addEventListener('pagehide',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 input.addEventListener('input',()=>{if(!review)stop()});
 return {stop,speak,consume(){
   const value=review&&!!input.value.trim();
   if(value)ready();
   stop();return value;
 },configure(active){
   enabled=!!(active&&globalThis.MediaRecorder?.isTypeSupported('audio/webm')&&navigator.mediaDevices?.getUserMedia&&globalThis.AudioContext);
   bar.hidden=$('speech-info').hidden=!enabled;
   $('help').textContent=enabled?'Check the transcript before sending':'Typing pauses playback';
 }};
}
