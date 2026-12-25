// Offline only. Accept fixed aggregate fields, never names, raw answers or study codes.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const rules={
  27:[6,5,'english hindi hinglish phone keyboard help leaks'],
  28:[6,4,'bothCorrect'],
  64:[6,5,'disclosures altered'],
  74:[6,4,'skips solutions leaks'],
  75:[12,8,'assisted missed unattempted'],
  76:[6,5,'wholeAnswerTrustErrors'],
  77:[6,5,'timeEdits phone keyboard'],
  78:[12,10,'english hindi hinglish unintendedEdits plantedErrors'],
  79:[6,5,'stillTrials']
};
function validate(data,keys,ceiling){
  if(!data||Object.getPrototypeOf(data)!==Object.prototype||
    Object.keys(data).length!==keys.length||keys.some(k=>!Number.isInteger(data[k])||data[k]<0||data[k]>ceiling))
    throw Error('Expected only the specified aggregate counts in range');
}
export function score(id,d){
  if(!Object.hasOwn(rules,id))throw Error('No automatic decision for this issue');
  const [assigned,target,extra]=rules[id];
  validate(d,['observed','completed','qualified',...extra.split(' ')],assigned);
  if(d.completed>d.observed||d.qualified>d.completed||Object.values(d).some(x=>x>d.observed))
    throw Error('Inconsistent totals');
  if('help' in d&&d.help+d.qualified>d.observed)throw Error('Assisted submission counted as independent');
  const holds=[];
  if(d.observed!==assigned)holds.push('Incomplete cohort');
  if('english' in d){
    if(d.english+d.hindi+d.hinglish!==d.observed)throw Error('Language count mismatch');
    if([d.english,d.hindi,d.hinglish].some(n=>n!==assigned/3))holds.push('Language balance');
  }
  if('phone' in d&&(!d.phone||!d.keyboard))holds.push('Device coverage');
  if('bothCorrect' in d&&(d.bothCorrect<d.qualified||d.bothCorrect>d.completed))throw Error('Invalid reasoning totals');
  if('assisted' in d&&(d.qualified+d.assisted+d.missed+d.unattempted!==d.observed||
     d.completed!==d.observed-d.unattempted))throw Error('Review outcome mismatch');
  for(const k of ['disclosures','altered','timeEdits','unintendedEdits','leaks','wholeAnswerTrustErrors'])
    if(d[k])holds.push('Investigate '+k);
  if('plantedErrors' in d&&d.plantedErrors!==assigned)holds.push('Incomplete planted-error check');
  if('stillTrials' in d&&d.stillTrials!==assigned)holds.push('Missing still comparison');
  return {assigned,target,completed:d.completed,qualified:d.qualified,holds,
    ...(Number(id)===28?{correctWithoutReason:d.bothCorrect-d.qualified}:{}),
    signal:holds.length?'hold':d.qualified>=target?'threshold met — review required':'revise'};
}
function wilson(x,n){
  const p=x/n,z=1.95996398454,a=z*z/n;
  const mid=(p+a/2)/(1+a),half=z*Math.sqrt((p*(1-p)+a/4)/n)/(1+a);
  return [Math.max(0,mid-half),Math.min(1,mid+half)];
}
export function flight(d){
  validate(d,['interactiveReturns','interactiveBoth','staticReturns','staticBoth'],20);
  const {interactiveReturns:a,interactiveBoth:x,staticReturns:b,staticBoth:y}=d;
  if(x>a||y>b)throw Error('Success count exceeds returns');
  const p=x/20,q=y/20,diff=p-q,[pl,pu]=wilson(x,20),[ql,qu]=wilson(y,20);
  return {assignedPerArm:20,returnRates:[a/20,b/20],primary:[p,q],returnersOnly:[a?x/a:null,b?y/b:null],
    difference:diff,newcombe95:[diff-Math.hypot(p-pl,qu-q),diff+Math.hypot(pu-p,q-ql)],
    missingBounds:[(x-y-(20-b))/20,(x+20-a-y)/20],
    signal:a>=16&&b>=16&&x-y>=3?'consider #44 after review':'revise or stop'};
}
// Planning only. Independent equal arms, two-sided alpha .05, power .80.
export function planningSize(baseline,delta,attrition){
  if(![baseline,delta,attrition].every(Number.isFinite)||baseline<=0||delta<=0||
    baseline+delta>=1||attrition<0||attrition>=1)throw Error('Review planning inputs');
  const p=baseline,q=p+delta,m=(p+q)/2;
  const complete=Math.ceil(((1.959964*Math.sqrt(2*m*(1-m))+.841621*Math.sqrt(p*(1-p)+q*(1-q)))/delta)**2);
  return {completePerArm:complete,invitePerArm:Math.ceil(complete/(1-attrition)),requiresQualifiedReview:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const id=Number(process.argv[2]);
  const data=JSON.parse(readFileSync(0,'utf8'));
  console.log(JSON.stringify(id===29?flight(data):score(id,data),null,2));
}
