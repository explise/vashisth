// Reviewed derivative practice bank. Held-out variants are never selected by
// normal recommendation and never expose their answers through selection.
const practice=(id,skillId,prompt,answer,unit,hint,distractors)=>({id,skillId,prompt,answer,unit:unit??'',hint,distractors,heldOut:false});
const heldOut=(id,skillId,prompt,answer,unit,hint,distractors)=>({...practice(id,skillId,prompt,answer,unit,hint,distractors),heldOut:true});

export const derivativeBank=[
  practice('secant-x2-1-05','secant-slope','For y = x², find the secant slope between x = 1 and x = 1.5.',2.5,'',
    'Evaluate y at both x values, subtract, and divide by the change in x.',
    [{answer:2,feedback:'That is the derivative at x = 1, not the slope over the interval [1, 1.5].'},
     {answer:4,feedback:'Check the y values: 1² = 1 and 1.5² = 2.25; the rise is 1.25 over a run of 0.5.'}]),
  practice('secant-x2-2-01','secant-slope','For y = x², find the secant slope between x = 2 and x = 2.1.',4.1,'',
    'Compute (2.1² − 2²) / (2.1 − 2).',
    [{answer:4,feedback:'4.1 is close to the tangent slope, but the secant over 0.1 still includes the extra 0.1.'},
     {answer:21,feedback:'Divide the rise by 0.1, not by 1.'}]),
  practice('secant-x3-1-05','secant-slope','For y = x³, find the secant slope between x = 1 and x = 1.5.',4.75,'',
    'Use (1.5³ − 1³) / 0.5.',
    [{answer:3,feedback:'That is the tangent slope at x = 1; this is the average over the step.'},
     {answer:2.375,feedback:'That is the rise; divide by the run 0.5 as well.'}]),
  heldOut('secant-2x2-3-02','secant-slope','For y = 2x², find the secant slope between x = 3 and x = 3.2.',12.4,'',
    'Evaluate 2(3.2² − 3²) and divide by 0.2.',
    [{answer:12,feedback:'That is the tangent slope at x = 3, not the secant over 0.2.'},
     {answer:24.8,feedback:'Stop the doubling: 2 × (10.24 − 9) = 2.48, then divide by 0.2.'}]),

  practice('limit-2x2-3','limiting-slope','For y = 2x², what slope do the secant lines approach at x = 3?',12,'',
    'Differentiate 2x² using the power rule, then substitute x = 3.',
    [{answer:6,feedback:'That is 2x at x = 3; the derivative of 2x² is 4x.'},
     {answer:36,feedback:'That is y(3); the question asks for the slope.'}]),
  practice('limit-x3-1','limiting-slope','For y = x³, what slope do the secant lines approach at x = 1?',3,'',
    'Apply the power rule to x³ and evaluate at x = 1.',
    [{answer:1,feedback:'The value of y at x = 1 is 1, but the slope of x³ at 1 is 3x².'},
     {answer:2,feedback:'Check the exponent: d/dx x³ = 3x².'}]),
  practice('limit-3x2-x-2','limiting-slope','For y = 3x² − x, what slope do the secant lines approach at x = 2?',11,'',
    'Differentiate term by term: 6x − 1, then substitute x = 2.',
    [{answer:12,feedback:'You differentiated 3x² correctly but forgot the −x term contributes −1.'},
     {answer:10,feedback:'At x = 2, 6x − 1 = 12 − 1 = 11.'}]),
  heldOut('limit-x2-4','limiting-slope','For y = x², what slope do the secant lines approach at x = 4?',8,'',
    'The derivative of x² is 2x; evaluate at 4.',
    [{answer:16,feedback:'That is y(4); the limiting slope is 2x.'},
     {answer:4,feedback:'Use 2x, not x itself.'}]),

  practice('vel-2t3-2','instantaneous-velocity','A particle’s position is s(t) = 2t³ metres. What is its instantaneous velocity at t = 2 s?',24,'m/s',
    'Velocity is the derivative of position: differentiate 2t³, then substitute t = 2.',
    [{answer:16,feedback:'That is the position s(2); differentiate first to get 6t².'},
     {answer:12,feedback:'At t = 2, 6t² = 6 × 4 = 24, not 12.'}]),
  practice('vel-t2-3','instantaneous-velocity','Position is s(t) = t² metres. What is the instantaneous velocity at t = 3 s?',6,'m/s',
    'Differentiate t² to get 2t, then substitute t = 3.',
    [{answer:9,feedback:'9 m is the position at t = 3; velocity is the derivative.'},
     {answer:3,feedback:'The derivative of t² is 2t, so at t = 3 it is 6.'}]),
  practice('vel-3t2-t-1','instantaneous-velocity','Position is s(t) = 3t² + t metres. What is the instantaneous velocity at t = 1 s?',7,'m/s',
    'Differentiate 3t² + t term by term, then set t = 1.',
    [{answer:4,feedback:'Differentiate both terms: 6t + 1; at t = 1 that is 7.'},
     {answer:6,feedback:'The +t term contributes +1 to the velocity.'}]),
  heldOut('vel-t4-2','instantaneous-velocity','Position is s(t) = t⁴ metres. What is the instantaneous velocity at t = 2 s?',32,'m/s',
    'Differentiate t⁴ to get 4t³, then substitute t = 2.',
    [{answer:16,feedback:'That is the position at t = 2; velocity is 4t³.'},
     {answer:8,feedback:'4t³ at t = 2 is 4 × 8 = 32.'}])
];

export const skillOrder=['secant-slope','limiting-slope','instantaneous-velocity'];

export function itemsForSkill(skillId){return derivativeBank.filter(item=>item.skillId===skillId);}
export function practiceItems(skillId){return itemsForSkill(skillId).filter(item=>!item.heldOut);}
export function heldOutItems(skillId){return itemsForSkill(skillId).filter(item=>item.heldOut);}
export function findItem(id){return derivativeBank.find(item=>item.id===id)??null;}
export function publicItem(item){
  if(!item)return null;
  return {id:item.id,skillId:item.skillId,prompt:item.prompt,unit:item.unit,hint:item.hint,heldOut:item.heldOut};
}

export function parseNumericAnswer(raw,unit=''){
  let text=String(raw??'').trim().toLowerCase().replace(/,/g,'.');
  if(unit){
    const escaped=unit.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    if(text.endsWith(unit.toLowerCase()))text=text.slice(0,-unit.length).trim();
    else if(text.includes(unit.toLowerCase()))text=text.replace(new RegExp('\\s*'+escaped+'\\s*g?$','i'),'').trim();
  }
  if(!/^-?\d+(?:\.\d+)?$/.test(text))return null;
  const value=Number(text);
  return Number.isFinite(value)?value:null;
}

export function gradeDerivative(item,raw){
  if(!item)return {valid:false,correct:false,message:'Unknown item.'};
  const value=parseNumericAnswer(raw,item.unit);
  if(value===null)return {valid:false,correct:false,message:'Enter a finite number'+(item.unit?' in '+item.unit:'')+'.'};
  const tolerance=item.tolerance??0.01;
  if(Math.abs(value-item.answer)<=tolerance)return {valid:true,correct:true,value,message:'Correct.'};
  const match=item.distractors?.find(d=>Math.abs(value-d.answer)<=tolerance);
  return {valid:true,correct:false,value,
    message:match?match.feedback:`Not quite. Check the calculation and try again.`+(item.hint?' '+item.hint:'')};
}

// Select one unseen practice item. Solved items and held-out variants never enter normal selection.
export function selectNextDerivative({skillId=null,solved=[]}={}){
  const solvedSet=new Set(solved);
  const pool=(skillId?practiceItems(skillId):derivativeBank.filter(item=>!item.heldOut));
  const next=pool.find(item=>!solvedSet.has(item.id));
  if(next)return {item:next,exhausted:false,repeats:[]};
  return {item:null,exhausted:true,repeats:pool.map(publicItem),
    message:'All reviewed practice variants for this skill have been solved. Repeating one will not count as independent evidence.'};
}

export function validateDerivativeBank(){
  const ids=new Set();
  for(const item of derivativeBank){
    if(ids.has(item.id))throw Error('Duplicate derivative item '+item.id);
    ids.add(item.id);
    if(!skillOrder.includes(item.skillId))throw Error('Unknown skill '+item.skillId);
    if(!Number.isFinite(item.answer))throw Error('Non-finite answer '+item.id);
    if(!item.hint)throw Error('Missing hint '+item.id);
    for(const d of item.distractors??[])if(!d.feedback)throw Error('Missing distractor feedback '+item.id);
  }
  for(const skill of skillOrder){
    if(itemsForSkill(skill).length<4)throw Error('Need four variants for '+skill);
    if(heldOutItems(skill).length!==1)throw Error('Need exactly one held-out variant for '+skill);
  }
  return true;
}
