// Pinned-comparison readouts and relative-edit language. Works on physical
// inputs (time in seconds, drive frequency in Hz), never equating progress.
import {feedback,response} from './scenes/engineering.mjs';
import {SELECTABLES,selectionInfo} from './selection.mjs';

export function createBaseline(lessonId,state,label=''){
  if(!['control','vibration'].includes(lessonId))return null;
  const params={};
  for(const [k,v] of Object.entries(state))if(k!=='t')params[k]=v;
  return {lessonId,label:label||('baseline '+(lessonId==='control'?'K='+params.gain:'fn='+params.natural+' Hz')),params};
}

export function baselineSummary(baseline){
  if(!baseline)return 'No baseline pinned';
  if(baseline.lessonId==='control')return `Pinned baseline · gain K = ${baseline.params.gain}`;
  return `Pinned baseline · natural frequency ${baseline.params.natural} Hz, damping ${baseline.params.damping}`;
}

const num4=v=>Number.isFinite(v)?Number(v.toFixed(4)):null;
const fmt4=v=>v===null||v===undefined?'Unavailable':Number(v).toFixed(4);

export function compareReadout(lessonId,liveState,baseline,t){
  if(!baseline||baseline.lessonId!==lessonId)return null;
  if(lessonId==='control'){
    const live=feedback(liveState,t),ref=feedback(baseline.params,t);
    return {
      lessonId,available:true,input:{kind:'time',label:'Physical time',unit:'s',value:num4(8*t)},
      baseline:baselineSummary(baseline),
      rows:[
        {id:'output',label:'Output',reference:num4(ref.value),live:num4(live.value),difference:num4(live.value-ref.value),unit:''},
        {id:'error',label:'Error',reference:num4(ref.error),live:num4(live.error),difference:num4(live.error-ref.error),unit:''}
      ],
      equation:`Output = 1 − error at t = ${(8*t).toFixed(3)} s (same physical time for both runs).`
    };
  }
  if(lessonId==='vibration'){
    const live=response(liveState,t);
    const frequencyHz=live.frequency;
    const baseNatural=baseline.params.natural;
    const baselineT=frequencyHz/(2.5*baseNatural);
    const refInDomain=baselineT>=0&&baselineT<=1;
    const ref=refInDomain?response(baseline.params,baselineT):null;
    return {
      lessonId,available:refInDomain,input:{kind:'frequency',label:'Drive frequency',unit:'Hz',value:num4(frequencyHz)},
      baseline:baselineSummary(baseline),
      rows:[
        {id:'frequency',label:'Drive frequency',reference:num4(frequencyHz),live:num4(frequencyHz),difference:0,unit:'Hz'},
        {id:'magnification',label:'Magnification',reference:ref?num4(ref.magnification):null,live:num4(live.magnification),
          difference:ref?num4(live.magnification-ref.magnification):null,unit:'×'},
        {id:'phase',label:'Phase lag',reference:ref?num4(ref.phase):null,live:num4(live.phase),
          difference:ref?num4(live.phase-ref.phase):null,unit:'°'}
      ],
      unavailable:refInDomain?null:'Outside the pinned baseline domain (drive frequency above its sweep).',
      equation:`Paired at the same drive frequency ${fmt4(frequencyHz)} Hz (live natural frequency ${liveState.natural} Hz; baseline ${baseNatural} Hz).`
    };
  }
  return null;
}

export function formatReadoutRows(readout){
  if(!readout)return [];
  return readout.rows.map(row=>({...row,
    referenceText:row.reference===null?'Unavailable':fmt4(row.reference)+(row.unit?' '+row.unit:''),
    liveText:row.live===null?'Unavailable':fmt4(row.live)+(row.unit?' '+row.unit:''),
    differenceText:row.difference===null?'Unavailable':(row.difference>0?'+':'')+fmt4(row.difference)+(row.unit?' '+row.unit:'')
  }));
}

function langOf(question){
  if(/[\u0900-\u097f]/.test(question))return 'hi';
  if(/\b(?:kya|badla|badla|current|baseline|batao|hai)\b/i.test(question))return 'hinglish';
  return 'en';
}

export function formatComparisonReply(readout,lang='en'){
  const rows=formatReadoutRows(readout);
  const parts=[`${readout.baseline}.`,readout.equation];
  for(const row of rows)parts.push(`${row.label}: pinned ${row.referenceText}; live ${row.liveText} (live − pinned ${row.differenceText}).`);
  if(readout.unavailable)parts.push(readout.unavailable);
  if(lang==='hi')return `तुलना — ${parts.join(' ')}`;
  if(lang==='hinglish')return `Pinned comparison — ${parts.join(' ')}`;
  return parts.join(' ');
}

const FACTOR_WORDS={
  double:2,twice:2,'2x':2,'2×':2,halve:.5,half:.5
};

function parseFactor(question){
  const m=question.match(/\b(double|twice|halve|half)\b|(\d+(?:\.\d+)?)\s*[x×]/i);
  if(!m)return null;
  if(m[1])return FACTOR_WORDS[m[1].toLowerCase()];
  const n=Number(m[2]);
  return Number.isFinite(n)&&n>0?n:null;
}

// Returns null for all ordinary questions, so the regular tutor handles them.
export function parseCompareCommand(question,{lessonId,state,t,baseline,selection}={}){
  const text=String(question??'').trim();
  if(!['control','vibration'].includes(lessonId))return null;
  const lang=langOf(text);

  if(/what\s+(?:just\s+)?changed|why\s+did\s+(?:it|the\s+output)\s+change|क्या\s+बदला|kya\s+badla|kya\s+change\s+hua/i.test(text)){
    if(!baseline)return null;
    const readout=compareReadout(lessonId,state,baseline,t);
    if(!readout)return null;
    return {status:'answer',reply:formatComparisonReply(readout,lang),readout};
  }

  const factor=parseFactor(text);
  if(factor===null)return null;
  if(!/\b(?:gain|magnification|value|selected|this)\b|गेन|मान/i.test(text))return null;

  // Baseline edits are never implicit.
  if(/\bbaseline\b|pinned/i.test(text)&&!/\b(?:current|live)\b/i.test(text)){
    return {status:'clarify',reply:'The pinned baseline is frozen. A baseline replacement is a deliberate action: unpin or use “Replace baseline” first; the live run was not changed.'};
  }
  const explicitLive=/\b(?:current|live|selected|this)\b/i.test(text);
  if(baseline&&!explicitLive){
    const liveVal=state.gain??selectionInfo(lessonId,selection?.id??'',state,t)?.value;
    const refVal=baseline.params.gain;
    return {status:'clarify',
      reply:`Do you mean the live gain${Number.isFinite(liveVal)?' (K = '+liveVal+')':''} or the pinned baseline gain (K = ${refVal})? The pinned baseline is frozen; replace it deliberately before editing.`};
  }

  // Determine the target of an explicit relative edit.
  let field=null,currentValue=null,label='';
  if(/\b(?:selected|this)\b/i.test(text)&&selection?.id){
    const meta=SELECTABLES[lessonId]?.[selection.id];
    if(!meta)return {status:'clarify',reply:'The selected object is no longer available; the scene was not changed.'};
    if(!meta.editable)return {status:'clarify',reply:`${meta.label} is derived and read-only, so it cannot be changed relatively. The scene was not changed.`};
    field=meta.editable;
    currentValue=selection.id==='gain'?state.gain:state[field];
    label=meta.label;
  }else if(lessonId==='control'&&/\bgain\b/i.test(text)){
    field='gain';currentValue=state.gain;label='Gain K';
  }else if(selection?.id&&SELECTABLES[lessonId]?.[selection.id]?.editable){
    const meta=SELECTABLES[lessonId][selection.id];
    field=meta.editable;currentValue=state[field];label=meta.label;
  }
  if(field===null||!Number.isFinite(currentValue*1))
    return {status:'clarify',reply:'Select an editable numeric object before asking for a relative change.'};
  const nextValue=Number((currentValue*factor).toFixed(8));
  const key=field==='gain'?'gain':field;
  if(key!=='gain')
    return {status:'clarify',reply:`Relative edits are supported for the loop gain in this comparison; ${label} was not changed.`};
  if(!(nextValue>=.25&&nextValue<=16&&Math.abs((nextValue-.25)/.25-Math.round((nextValue-.25)/.25))<1e-7))
    return {status:'clarify',reply:`That would make gain ${nextValue}, outside the supported range or increment. The scene was not changed.`};
  return {status:'plan',plan:{mode:'simulate',scene:lessonId,patch:{gain:nextValue},play:false},
    target:'live',value:nextValue,
    reply:`${label} changed from ${currentValue} to ${nextValue} on the live run. Pinned baseline stays at gain ${baseline?.params.gain??'—'}.`};
}
