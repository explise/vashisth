// Compact, tab-local record of the active practice attempt. Whitelisted
// fields only; never includes free-form notes, identity or assessment items.
export function createActiveAttempt({lessonId,question,chosen,hintStage=0,assessment=false}={}){
  if(assessment)return null;
  if(typeof lessonId!=='string'||!lessonId||typeof question!=='string'||!question.trim())return null;
  if(typeof chosen!=='string'||!chosen.trim())return null;
  const stage=Number.isInteger(hintStage)?Math.min(2,Math.max(0,hintStage)):0;
  return {
    lessonId:lessonId.slice(0,40),
    question:question.trim().slice(0,300),
    chosen:chosen.trim().slice(0,120),
    hintStage:stage
  };
}

export function validActiveAttempt(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  if(Object.keys(value).some(k=>!['lessonId','question','chosen','hintStage'].includes(k)))return null;
  return createActiveAttempt({...value,assessment:false});
}

export function shouldAttachAttempt(question){
  const text=String(question??'');
  return /\b(?:why (?:was|is|did) (?:my|this) answer|why (?:was|is|did) my|why wrong|why did i get|what went wrong with my|explain my (?:answer|mistake)|this attempt|my attempt)\b|मेरा उत्तर क्यों गलत|यह उत्तर क्यों गलत|kyun galat|kyu galat|mera jawab kyun|mera answer kyun/i.test(text);
}

export function formatActiveAttempt(attempt){
  if(!attempt)return '';
  return `Active practice attempt in lesson ${attempt.lessonId}: question "${attempt.question}"; chosen option "${attempt.chosen}"; hint stage ${attempt.hintStage}/2. This is the learner's latest attempt, not an assessment item.`;
}

export function clearAttemptOn(event,attempt){
  if(!attempt)return null;
  if(['reset','lesson-switch','new-question','clear','assessment'].includes(event))return null;
  return attempt;
}

// Payload builder keeps the attempt attached only when the learner asks about it.
export function attachAttemptToPayload(payload,attempt,{assessment=false}={}){
  if(assessment||!attempt)return payload;
  if(!shouldAttachAttempt(payload.question))return payload;
  const valid=validActiveAttempt(attempt);
  if(!valid)return payload;
  return {...payload,attempt:valid};
}
