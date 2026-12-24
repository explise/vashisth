// Capacitor practice distractor responses. Each wrong option gets a distinct
// conceptual question; none diagnoses a lasting trait.
export const CAPACITOR_CORRECT='About 63%';

const followups={
  '37%':{
    prompt:'Which fraction does the exponential exp(−t/RC) describe: the amount already stored or the amount still missing?',
    options:[
      {id:'missing',label:'The missing fraction still uncharged',correctness:'This is the missing fraction. At one time constant exp(−1) ≈ 0.37 remains missing.'},
      {id:'filled',label:'The fraction already stored',correctness:'The stored fraction is 1 − exp(−t/RC); the exponential alone tracks what is still missing.'},
      {id:'correct-it',label:'Please correct my reasoning',correctness:'At t = τ the capacitor is 1 − e⁻¹ ≈ 63% charged, not 37%. The 37% is the fraction still missing.'},
      {id:'unsure',label:'I am not sure yet',correctness:'No conclusion about you is needed: at t = τ, 1 − e⁻¹ is about 63% charged and e⁻¹ is about 37% missing.'}
    ]
  },
  '90%':{
    prompt:'Are you thinking of a later time constant (well after the first one), or estimating how much charge arrives during the first interval?',
    options:[
      {id:'later',label:'A later time constant',correctness:'Yes—90% is reached near ln(10)τ ≈ 2.30τ, not at one time constant.'},
      {id:'first',label:'The first interval',correctness:'During one time constant only 1 − e⁻¹ ≈ 63% is charged; 90% comes later.'},
      {id:'correct-it',label:'Please correct my reasoning',correctness:'At t = τ the capacitor is 1 − e⁻¹ ≈ 63% charged. Reaching 90% needs about 2.30 time constants.'},
      {id:'unsure',label:'I am not sure yet',correctness:'That is a neutral place to start: one time constant charges about 63%, and 90% needs roughly 2.30 time constants.'}
    ]
  }
};

function normalizeChoice(choice){
  const text=String(choice??'');
  if(text.includes('37'))return '37%';
  if(text.includes('90'))return '90%';
  return text;
}
export function capacitorCorrectFeedback(why){
  return {kind:'correct',feedback:'Correct. '+why,done:true,followup:null};
}

export function capacitorWrongFeedback(choice,why){
  const followup=followups[normalizeChoice(choice)];
  if(!followup)return {kind:'wrong',feedback:'Try again. '+why,done:false,followup:null};
  return {kind:'followup',question:followup.prompt,options:followup.options,done:false,
    feedback:'Let us check that idea before moving on.'};
}

export function resolveCapacitorFollowup(choice,followupChoice){
  const key=normalizeChoice(choice);
  const followup=followups[key];
  if(!followup)return {kind:'none',feedback:'Choose an answer first.',done:false};
  const option=followup.options.find(o=>o.id===followupChoice);
  if(!option)return {kind:'clarify',feedback:'Choose one of the listed possibilities (or “not sure yet”).',done:false};
  if(option.id==='unsure')return {kind:'unsure',feedback:option.correctness,done:false,neutral:true,
    retryLabel:'Try the original question again'};
  if(option.id==='correct-it')return {kind:'corrected',feedback:option.correctness,done:true};
  // Treat every offered explanation as a possibility; let the learner revise or retry.
  const explainsCorrectly=(key==='37%'&&option.id==='missing')||(key==='90%'&&option.id==='later');
  return {kind:explainsCorrectly?'explained':'revision',feedback:option.correctness,done:false,
    retryLabel:explainsCorrectly?'Back to the original practice question':'Try another possibility'};
}

export const capacitorFollowups=followups;
