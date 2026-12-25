import {rates} from './playback.mjs';

const PLAYBACK_CUE=/\b(?:playback|animation|animat\w*|play at|playback rate|frame rate|video|render|run at)\b|एनिमेशन|प्लेबैक|ऑनिमेशन/iu;
const LAUNCH_CUE=/\b(?:launch|projectile|initial velocity|launch speed|m\/s|meters? per second|metres? per second|throw speed|ball speed)\b|प्रक्षेपण|लॉन्च|फेंकने/iu;
const AMBIGUOUS_SPEED=/\b(?:double|twice|2\s*[×x])\s+(?:the\s+)?speed\b|\bspeed\s*(?:ko\s*)?(?:double|twice|2\s*[×x]|dogna|doguna)\b|\b(?:speed|गति)\s*(?:को\s*)?(?:double|doguni|दोगुनी)\b|गति\s*(?:को\s*)?दोगुनी/i;

const isIndic=text=>/[\u0900-\u097f]/.test(text);
const isHinglish=text=>/\b(?:kya|hai|hain|karo|ka|ki|ko|aur|ya|matlab|badlo)\b/i.test(text)&&!isIndic(text);

function clarifyQuestion(text){
  if(isIndic(text))
    return {
      question:'क्या आप launch speed (m/s में) बदलना चाहते हैं या playback rate (animation चलने की गति)?',
      options:[
        {id:'launch',label:'Launch speed (m/s)'},
        {id:'playback',label:'Playback rate (animation की गति)'},
        {id:'cancel',label:'Cancel — change nothing'}
      ]
    };
  if(isHinglish(text))
    return {
      question:'Aap launch speed (m/s) badalna chahte hain ya playback rate (animation ki speed)?',
      options:[
        {id:'launch',label:'Launch speed (m/s)'},
        {id:'playback',label:'Playback rate (animation ki speed)'},
        {id:'cancel',label:'Cancel — kuch mat badlo'}
      ]
    };
  return {
    question:'Do you mean the launch speed (in m/s) or the playback rate (how fast the animation runs)?',
    options:[
      {id:'launch',label:'Launch speed (m/s)'},
      {id:'playback',label:'Playback rate (×)'},
      {id:'cancel',label:'Cancel — change nothing'}
    ]
  };
}

// Detect a request such as "double the speed" when both quantities are plausible.
export function detectAmbiguity(question,lessonId,state){
  const text=String(question??'').trim();
  if(!AMBIGUOUS_SPEED.test(text))return null;
  if(PLAYBACK_CUE.test(text)||LAUNCH_CUE.test(text))return null;
  if(lessonId!=='flight')return null;
  if(!Number.isFinite(state?.speed))return null;
  const q=clarifyQuestion(text);
  return {
    kind:'clarify-speed',
    target:'speed',
    options:q.options,
    question:q.question,
    originalQuestion:text.slice(0,200),
    lessonId,
    factor:2
  };
}

export function parseExplicitSpeed(question,lessonId,state){
  const text=String(question??'').trim();
  // Speculative or conditional questions never mutate the lesson.
  if(/what\s+if|\bif\b|\bwere\b|\bwould\b|\bsuppose\b|\bagar\b|hypothetical|क्या\s+होता|यदि|अगर|kya\s+hoga/i.test(text))return null;
  // "play at 2×", "play at half speed", "set playback to 0.5x".
  // A compound request such as "pause at half speed" stays with the planner.
  const startsPlayback=/^(?:please\s+)?(?:play|run|set\s+(?:the\s+)?playback(?:\s+(?:speed|rate))?|playback(?:\s+(?:speed|rate))?)\b/i.test(text);
  const playback=text.match(/\b(?:play|run|set\s+playback|playback)\b[^.\n]{0,24}?(\d*\.\d+|\d+)\s*[x×]/i);
  const words=startsPlayback&&/half[- ]speed/i.test(text)?0.5:
    startsPlayback&&/quarter[- ]speed/i.test(text)?0.25:
    startsPlayback&&/double[- ]speed/i.test(text)?2:null;
  const rateValue=startsPlayback?(playback?Number(playback[1]):words):null;
  if(rateValue!==null&&Number.isFinite(rateValue)){
    if(!rates.includes(rateValue))return {status:'clarify',kind:'speed-bounds',
      message:`Playback rate must be one of ${rates.join(', ')}×. Which speed should I use?`};
    return {status:'ok',plan:{mode:'transport',operation:{kind:'speed',value:rateValue}},
      action:'transport',value:rateValue};
  }
  // "launch at 30 m/s" / "set launch speed to 30 m/s"
  const launch=text.match(/(?:launch|initial|projectile|throw|speed)[^.\n]{0,30}?(\d+(?:\.\d+)?)\s*(?:m\/s|meters?\s+per\s+second|metres?\s+per\s+second|मीटर\/सेकंड)/i)
    ?? text.match(/(\d+(?:\.\d+)?)\s*(?:m\/s|meters?\s+per\s+second|metres?\s+per\s+second)[^.\n]{0,20}?(?:launch|speed)/i);
  if(launch){
    const value=Number(launch[1]);
    if(lessonId!=='flight')return {status:'clarify',kind:'no-launch-speed',
      message:'Launch speed in m/s only applies to the projectile lesson.'};
    const speedStep=1,min=1,max=60;
    if(!Number.isFinite(value)||value<min||value>max||Math.abs(value-speedStep)>max)return {status:'clarify',kind:'speed-bounds',message:`Launch speed must be between ${min} and ${max} m/s.`};
    return {status:'ok',plan:{mode:'simulate',scene:'flight',patch:{speed:value},play:false},
      action:'simulate',value};
  }
  return null;
}

export function isCancel(text){
  return /^\s*(?:cancel|nevermind|never mind|stop|no|nothing|rehne do|radd|रद्द|कुछ नहीं|नहीं)\b/i.test(String(text??'').trim());
}

// Resolve a pending clarification using the learner's next message.
export function resolveClarification(pending,answer,{lessonId,state,speed=1}={}){
  if(!pending||pending.kind!=='clarify-speed')return {discarded:true,reason:'no-pending-clarification'};
  if(lessonId!==pending.lessonId)return {discarded:true,reason:'lesson-changed',plan:null};
  const text=String(answer??'').trim();
  const lower=text.toLowerCase();
  if(isCancel(text)||lower==='cancel'||/\bcancel\b/.test(lower)||/\bradd\b|रद्द/.test(lower))
    return {resolved:true,cancelled:true,plan:null,target:null,noChange:true};
  let target=null;
  if(lower==='launch'||/\b(?:launch|projectile|initial|m\/s|velocity|launch speed)\b/i.test(text)||/प्रक्षेपण|लॉन्च/.test(text))target='launch';
  else if(lower==='playback'||/\b(?:playback|animation|play|rate|times|×|x)\b/i.test(text)||/एनिमेशन|प्लेबैक|गति/.test(text))target='playback';
  if(!target)return {resolved:false,clarify:true,message:clarifyQuestion(text).question,
    options:clarifyQuestion(text).options,pending};
  const factor=pending.factor??2;
  if(target==='launch'){
    if(lessonId!=='flight'||!Number.isFinite(state?.speed))return {clarify:true,message:'Launch speed is not a setting in this lesson.'};
    const next=Number((state.speed*factor).toFixed(8));
    if(next<1||next>60)return {clarify:true,message:`That would make launch speed ${next} m/s, outside 1–60 m/s. Choose a launch speed or cancel.`};
    return {resolved:true,cancelled:false,target:'launch',value:next,
      plan:{mode:'simulate',scene:'flight',patch:{speed:next},play:false},action:'simulate'};
  }
  const nextRate=Number((speed*factor).toFixed(8));
  if(!rates.includes(nextRate))
    return {clarify:true,message:`Doubling the current ${speed}× playback rate would leave the supported rates (${rates.join(', ')}×). Choose another action or cancel.`};
  return {resolved:true,cancelled:false,target:'playback',value:nextRate,
    plan:{mode:'transport',operation:{kind:'speed',value:nextRate}},action:'transport'};
}
