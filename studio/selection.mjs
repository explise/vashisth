// Shared selectable-component metadata and local resolution of
// "this selected object" commands. Inspection never mutates state.
export const SELECTABLES={
  control:{
    gain:{label:'Gain K',editable:'gain',unit:'',min:.25,max:16,step:.25},
    error:{label:'Error',editable:null,unit:''},
    output:{label:'Output',editable:null,unit:''}
  },
  derivative:{
    'point-a':{label:'Point A',editable:'x',unit:'',min:-3,max:3,step:.01},
    'point-b':{label:'Point B (initial gap h)',editable:'h',unit:'',min:-3,max:3,step:.01}
  }
};
const UNIT_WORDS=/\b(?:kg|g|mg|km|cm|mm|m|ms|s|min|h|V|mV|A|mA|Ω|kΩ|µF|uF|F|Hz|°|%|degrees?|rad|radians?|m\/s|×|x)\b/i;

export function lessonSelectables(lessonId){return Object.keys(SELECTABLES[lessonId]??{});}

function feedbackValue(gain,t){
  const time=8*t,d=Math.sqrt(Math.abs(gain-1)),u=d*time;
  const residual=gain===1?1+time:gain<1?Math.cosh(u)+Math.sinh(u)/d:Math.cos(u)+Math.sin(u)/d;
  const error=Math.exp(-time)*residual;
  return {error,value:1-error};
}

export function selectionInfo(lessonId,id,state,t){
  const meta=SELECTABLES[lessonId]?.[id];
  if(!meta)return null;
  let value;
  if(lessonId==='control'){
    if(id==='gain')value=state.gain;
    else if(id==='error')value=feedbackValue(state.gain,t).error;
    else value=feedbackValue(state.gain,t).value;
  }else if(lessonId==='derivative'){
    if(id==='point-a')value=state.x;
    else value=state.x+state.h*(1-t);
  }
  return {id,lessonId,label:meta.label,value,unit:meta.unit,editable:meta.editable,readOnly:!meta.editable,
    meta};
}

export function formatSelection(info){
  if(!info)return 'Nothing selected';
  const value=Number.isFinite(info.value)?Number(info.value.toPrecision(6)):info.value;
  return `${info.label} = ${value}${info.unit?' '+info.unit:''} (${info.editable?'editable':'derived, read-only'})`;
}

export function validateSelection(selection,lessonId,revision,{allowStale=false}={}){
  if(!selection||typeof selection!=='object'||Array.isArray(selection))return {ok:false,reason:'missing'};
  const keys=Object.keys(selection);
  if(keys.some(k=>!['id','lessonId','revision'].includes(k)))return {ok:false,reason:'invalid-shape'};
  if(typeof selection.id!=='string'||!Object.hasOwn(SELECTABLES[lessonId]??{},selection.id))
    return {ok:false,reason:'unknown-object'};
  if(selection.lessonId!==lessonId)return {ok:false,reason:'lesson-mismatch'};
  if(!Number.isSafeInteger(selection.revision)||selection.revision<0)return {ok:false,reason:'invalid-revision'};
  if(!allowStale&&revision!==undefined&&selection.revision!==revision)
    return {ok:false,reason:'stale-revision'};
  return {ok:true,selection:{id:selection.id,lessonId,revision:selection.revision}};
}

const SET_PATTERN=/\b(?:set|change|make)\s+(?:this|it|the\s+selected(?:\s+(?:object|element|value))?)\s+(?:to|=)\s*(-?\d+(?:\.\d+)?)\s*([A-Za-zµμΩ°%\/²³]*)/iu;
const HINGLISH_SET=/(?:इसे|इसको|\bisko|\bise)\s+(?:to\s+)?(-?\d+(?:\.\d+)?)\s*([A-Za-zµμΩ°%\/²³]*)\s*(?:karo|kar\s+do|set\s+karo|करो|सेट करो)?/iu;
const INSPECT_PATTERN=/\b(?:what\s+does\s+this\s+do|what\s+is\s+this|what\s+is\s+selected|inspect\s+this|tell\s+me\s+about\s+this|describe\s+this(?:\s+selected)?)\b|यह\s+क्या\s+है|इसे\s+देखो/iu;

export function parseSelectionQuestion(question,{lessonId,state,t,selection,revision}={}){
  const text=String(question??'').trim();
  const wantsInspect=INSPECT_PATTERN.test(text);
  const setMatch=text.match(SET_PATTERN)??text.match(HINGLISH_SET);
  if(!wantsInspect&&!setMatch)return null;
  const checked=selection?validateSelection(selection,lessonId,revision):{ok:false,reason:'missing'};
  if(wantsInspect){
    if(!checked.ok){
      if(checked.reason==='missing')return {status:'clarify',reply:'Nothing is selected. Select Gain K, Error, Output, Point A or Point B first.'};
      if(checked.reason==='unknown-object')return {status:'clarify',reply:'That selected object is not recognized; select a component again.'};
      if(checked.reason==='stale-revision')return {status:'clarify',reply:'The selection is stale after the lesson changed; select the component again.'};
      return {status:'clarify',reply:'That selection is not compatible with this lesson; select a component again.'};
    }
    const info=selectionInfo(lessonId,checked.selection.id,state,t);
    return {status:'inspect',reply:`${formatSelection(info)}. Inspection does not change the scene.`,
      selection:checked.selection};
  }
  if(!checked.ok){
    if(checked.reason==='missing')return {status:'clarify',reply:'Select a component first, then ask me to set it.'};
    if(checked.reason==='unknown-object')return {status:'clarify',reply:'That selected object is not recognized; the scene was not changed.'};
    if(checked.reason==='stale-revision')return {status:'clarify',reply:'The selection is stale after the lesson changed; select the component again.'};
    return {status:'clarify',reply:'The selected object is not compatible with this lesson; the scene was not changed.'};
  }
  const meta=SELECTABLES[lessonId][checked.selection.id];
  const info=selectionInfo(lessonId,checked.selection.id,state,t);
  const rawValue=setMatch[1],unitToken=(setMatch[2]??'').trim();
  if(!meta.editable)
    return {status:'clarify',reply:`${meta.label} is a derived read-only value. It cannot be edited; select an editable component such as ${lessonId==='control'?'Gain K':'Point A'}.`};
  if(unitToken&&UNIT_WORDS.test(unitToken))
    return {status:'clarify',reply:`${meta.label} is unitless here; I cannot apply the unit "${unitToken}". The scene was not changed.`};
  const value=Number(rawValue);
  if(!Number.isFinite(value))
    return {status:'clarify',reply:`"${rawValue}" is not a finite number. The scene was not changed.`};
  if(value<meta.min-1e-12||value>meta.max+1e-12)
    return {status:'clarify',reply:`${meta.label} must be between ${meta.min} and ${meta.max}. The scene was not changed.`};
  const steps=(value-meta.min)/meta.step;
  if(Math.abs(steps-Math.round(steps))>1e-7)
    return {status:'clarify',reply:`${meta.label} must use increments of ${meta.step}. The scene was not changed.`};
  return {status:'plan',selection:checked.selection,
    plan:{mode:'simulate',scene:lessonId,patch:{[meta.editable]:value},play:false},
    reply:`Set ${meta.label} to ${value}${meta.unit?' '+meta.unit:''}.`};
}
