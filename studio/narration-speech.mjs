// Captioned narration of a confirmed lesson state. Speech uses Bulbul through
// an explicit provider; captions remain readable without any provider.
import {read,controls} from './core.mjs';
import {summarize} from './summary.mjs';

const UNITS={
  en:{'°':'degrees','°C':'degrees Celsius','kΩ':'kilo-ohms','Ω':'ohms','µF':'microfarads','uF':'microfarads',
    '×':'times','−':'-', '–':'-','τ':'tau','%':'percent','m/s':'meters per second','s':'seconds','m':'meters','V':'volts','mA':'milliamps'},
  hi:{'°':'डिग्री','°C':'डिग्री सेल्सियस','kΩ':'किलो-ओम','Ω':'ओम','µF':'माइक्रोफैराड','uF':'माइक्रोफैराड',
    '×':'गुना','−':'माइनस','–':'माइनस','τ':'टाउ','%':'प्रतिशत','m/s':'मीटर प्रति सेकंड','s':'सेकंड','m':'मीटर','V':'वोल्ट','mA':'मिलीएम्पियर'},
  hinglish:{'°':'degrees','°C':'degrees Celsius','kΩ':'kilo-ohm','Ω':'ohm','µF':'microfarad','uF':'microfarad',
    '×':'times','−':'minus','–':'minus','τ':'tau','%':'percent','m/s':'meters per second','s':'seconds','m':'meters','V':'volts','mA':'milliamps'}
};
const LABELS={
  en:{paused:'Paused',playing:'Playing',at:'at',playback:'playback',lesson:'Lesson',pinned:'Pinned baseline'},
  hi:{paused:'रुका हुआ',playing:'चल रहा',at:'पर',playback:'प्लेबैक',lesson:'पाठ',pinned:'स्थिर आधार'},
  hinglish:{paused:'Paused',playing:'Playing',at:'par',playback:'playback',lesson:'Lesson',pinned:'Pinned baseline'}
};

function expandUnits(text,lang){
  const map=UNITS[lang]??UNITS.en;
  let result=String(text);
  for(const [from,to] of Object.entries(map).sort((a,b)=>b[0].length-a[0].length)){
    if(/^[A-Za-z]+$/.test(from)){
      const esc=from.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      result=result.replace(new RegExp('(?<![A-Za-z])'+esc+'(?![A-Za-z])','g'),' '+to+' ');
    }else result=result.split(from).join(' '+to+' ');
  }
  return result
    .replace(/(?<!\w)-(?=\d)/g,' minus ')
    .replace(/\s+/g,' ').replace(/\s+([.,;])/g,'$1').trim();
}

export function buildNarration({scene,state,language='en',playing=false,playbackRate=1}={}){
  const lang=['en','hi','hinglish'].includes(language)?language:'en';
  const labels=LABELS[lang];
  const seconds=Number.isFinite(playbackRate)?playbackRate:1;
  const percent=state.t===1?100:Math.min(99,Math.round(state.t*100));
  const metrics=read(scene,state);
  const params=Object.entries(scene.params).map(([key,spec])=>{
    const label=spec[0],unit=spec[5]||'';
    const value=state[key];
    return `${label} ${value}${unit?' '+unit:''}`;
  });
  const moment=`${scene.title} · ${playing?labels.playing:labels.paused} ${labels.at} ${percent}% · ${labels.playback} ${seconds}×`;
  const metricText=Object.entries(metrics).map(([k,v])=>`${k} ${v}`).join(' · ');
  const caption=[moment,...params,metricText].filter(Boolean).join(' · ');
  const speech=lang==='en'
    ? expandUnits(`${scene.title}. ${playing?labels.playing:labels.paused} ${labels.at} ${percent} percent. ${labels.playback} ${seconds} times. ${params.join('. ')}. ${metricText}.`,lang)
    : expandUnits(`${scene.title}. ${moment}. ${params.join('. ')}. ${metricText}.`,lang);
  return {
    lessonId:scene.id,title:scene.title,progress:state.t,percent,playbackRate:seconds,
    language:lang,caption,speech,
    values:{params:Object.fromEntries(Object.keys(scene.params).map(k=>[k,state[k]])),metrics},
    capturedMoment:caption
  };
}

const texts={
  en:n=>({stop:'Stop narration',replay:'Replay caption',start:'Play captioned narration'}),
  hi:n=>({stop:'नैरेशन रोकें',replay:'कैप्शन फिर चलाएँ',start:'कैप्शन के साथ नैरेशन चलाएँ'}),
  hinglish:n=>({stop:'Narration stop karo',replay:'Caption replay karo',start:'Captioned narration chalao'})
};

export function createCaptionedNarration({provider=null,assessment=false,language='en',onChunk=()=>{},onStop=()=>{}}={}){
  let current=null,token=0,stopped=false;
  const labels=(texts[language]??texts.en)();
  function start(request={}){
    if(request.confirmed!==true)
      return {blocked:true,reason:'Start narration only after explicit confirmation of this lesson state.'};
    const {scene,state,playing=false,playbackRate=1,revision}=request;
    const built=buildNarration({scene,state,language,playing,playbackRate});
    if(assessment)
      return {blockedSpeech:true,mode:'text-only',captions:built.caption,language,lessonId:scene.id,revision,progress:state.t,graphIntact:true};
    if(!provider)
      return {mode:'captions',available:false,captions:built.caption,speech:null,language,lessonId:scene.id,
        revision,progress:state.t,graphIntact:true,controls:{stop:false,replay:false}};
    token++;
    stopped=false;
    const id='narration-'+token;
    current={id,token:token,revision,lessonId:scene.id,progress:state.t,built};
    provider.speak?.({utteranceId:id,text:built.speech,language,lessonId:scene.id,revision,progress:state.t});
    return {mode:'speech+captions',available:true,captions:built.caption,speech:built.speech,
      lessonId:scene.id,revision,progress:state.t,utteranceId:id,controls:{stop:true,replay:true},labels};
  }
  function stop(reason='stop'){
    if(!current)return {stopped:false};
    token++;current.stopped=true;stopped=true;
    try{provider?.cancel?.(current.id);}catch{}
    onStop({reason,utteranceId:current.id,revision:current.revision});
    current=null;
    return {stopped:true,reason,graphIntact:true};
  }
  function replay(){
    if(!lastRequest)return {requiresStart:true};
    return start(lastRequest);
  }
  let lastRequest=null;
  function requestWithReplay(options){
    lastRequest=options;
    return start(options);
  }
  return {start:requestWithReplay,stop,replay,
    state(){return {active:!!current,stopped,token,labels};},
    chunkAllowed({utteranceId,revision,progress}){
      if(!current||stopped)return false;
      return current.id===utteranceId&&current.revision===revision&&Math.abs(current.progress-progress)<1e-9;
    },
    receiveChunk(chunk){
      if(!this.chunkAllowed(chunk))return {accepted:false,stale:true};
      onChunk(chunk);return {accepted:true};
    }
  };
}
