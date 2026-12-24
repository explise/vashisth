// Reviewed local hint ladders. Final values appear only on an explicit
// explanation request, never from a hint step or an injected model draft.
export const hintLadders={
  rc:{
    lessonId:'rc',
    steps:[
      {stage:0,kind:'guiding',text:'Does the exponential exp(−t/RC) describe the fraction already charged or the fraction still missing?'},
      {stage:1,kind:'stronger',text:'The charging law is 1 − exp(−t/RC). At one time constant, substitute t = RC and evaluate the dimensionless factor exp(−1) before subtracting from 1.'}
    ],
    solution:'At t = RC, 1 − exp(−1) ≈ 0.632, so about 63% of the final voltage is reached.',
    answerTokens:[/\b63(?:\.\d+)?\s*%|\b0\.63\d*|\bsixty[- ]three\s*percent\b|63\s*प्रतिशत/giu]
  },
  search:{
    lessonId:'search',
    steps:[
      {stage:0,kind:'guiding',text:'What are the first and last array indices? Average them and round down.'},
      {stage:1,kind:'stronger',text:'Use the lower midpoint floor((lo + hi) / 2), not the upper midpoint; then read the value at that index.'}
    ],
    solution:'For indices 0 through 7, floor((0 + 7) / 2) = 3. Index 3 holds the value 7.',
    answerTokens:[/\bindex\s*(?:is|=|:)?\s*3\b|\bvalue\s*(?:is|=|:)?\s*7\b|\banswer\s*(?:is|=|:)?\s*7\b|\bmid(?:point)?\s*(?:is|=|:)?\s*7\b/giu]
  }
};

export function createHintFlow({lessonId,assessment=false,onStageChange=()=>{}}={}){
  const ladder=hintLadders[lessonId];
  if(!ladder)throw Error('No reviewed hints for '+lessonId);
  let stage=0,status='problem',hintsShown=[];
  const blocked=()=>assessment;
  return {
    assessment,
    next(){
      if(blocked())return {blocked:true,reason:'Hints are unavailable during unaided assessments.'};
      if(stage>=ladder.steps.length)return {exhausted:true,canExplain:true,message:'No further hint remains; request an explanation when ready.'};
      const hint=ladder.steps[stage++];
      hintsShown.push(hint);
      status='hint';
      onStageChange(stage);
      return {hint,stage,exhausted:false};
    },
    explain(){
      if(blocked())return {blocked:true,reason:'Explanations are unavailable during unaided assessments.'};
      status='explain';stage=ladder.steps.length;
      return {kind:'explain',text:ladder.solution,final:true};
    },
    backToProblem(){
      if(blocked())return {blocked:true};
      status='problem';
      return {display:'problem',text:null,hintsShown:hintsShown.length};
    },
    cancel(){
      if(blocked())return {blocked:true};
      status='problem';stage=0;hintsShown=[];
      onStageChange(0);
      return {cancelled:true,display:'problem'};
    },
    state(){return {lessonId,assessment,stage,status,hints:hintsShown.map(h=>({...h}))};}
  };
}

// Guard a model draft at a hint stage: no final answer may leak before an
// explicit explanation request, even if the model draft contains it.
export function guardHintDraft(draft,{lessonId,stage=0}={}){
  const ladder=hintLadders[lessonId];
  if(!ladder)return {reply:String(draft??''),blocked:false};
  if(stage==='explain'||stage>=ladder.steps.length){
    return {reply:String(draft??'').trim()||ladder.solution,final:true,blocked:false};
  }
  const text=String(draft??'');
  let leak=false;
  for(const re of ladder.answerTokens){re.lastIndex=0;if(re.test(text)){leak=true;break;}}
  // Also catch equivalent percentage spellings or "answer is ..." phrasing.
  if(!leak&&/\b(?:final answer|the answer is|it is about|equals about)\b/i.test(text)&&/\d/.test(text))leak=true;
  if(leak){
    const hint=ladder.steps[Math.min(Math.max(0,stage),ladder.steps.length-1)];
    return {reply:hint.text,blocked:true,stripped:true,final:false,
      reason:'A final answer appeared before an explicit explanation request.'};
  }
  return {reply:text,blocked:false,stripped:false,final:false};
}

export function isHintRequest(question){
  return /\b(?:hint|clue|nudge|explanation|explain|solution|worked)\b|संकेत|हिंट|समझाओ|व्याख्या|explain karo/i.test(String(question??''));
}

export function requestedHintStage(question){
  if(/\b(?:explain|explanation|solution|worked answer|full answer)\b|समझाओ|व्याख्या|explain karo/i.test(String(question??'')))return 'explain';
  if(/\b(?:stronger|another|second)\s+hint\b|और\s*संकेत/i.test(String(question??'')))return 1;
  return 0;
}
