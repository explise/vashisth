import {flightAt} from './scenes/physics.mjs';
import {trace} from '../lab/models/search.mjs';

// These problems have their own givens. They never change the student's graph.
const values=[2,4,7,9,12,16,21];
const probes=target=>trace({values,target}).filter(step=>step.mid!==null).map(step=>values[step.mid]);
const range=flightAt({angle:45,speed:20},1).range;
const apex=flightAt({angle:30,speed:20},.5).time;
export const problems={
 flight:[
  {question:'A ball leaves level ground at 20 m/s and 45°. Without drag, how far does it travel horizontally before landing? Use g = 9.81 m/s².',
   answer:range,unit:'m',hint:'Use the range formula. What is sin(2θ) when θ is 45°?',
   reason:'The range is 20² × sin(90°) / 9.81.'},
  {question:'Now launch at 20 m/s and 30° without drag. How long until the ball reaches its highest point? Use g = 9.81 m/s².',
   answer:apex,unit:'s',hint:'Find the upward component of the launch velocity. Gravity reduces it by 9.81 m/s each second.',
   reason:'The initial vertical speed is 20 sin(30°) = 10 m/s. It reaches zero after 10 / 9.81 seconds.'}
 ],
 derivative:[
  {question:'For y = x², what slope do the secant lines approach as B moves toward A at x = 2?',
   answer:4,hint:'Expand (2 + h)², subtract 2² and divide by h before taking the limit.',
   reason:'The secant slope is 4 + h. As h approaches zero the slope approaches 4.'},
  {question:'A particle’s position is s(t) = t³ metres, with t in seconds. What is its instantaneous velocity at t = 2 s?',
   answer:12,unit:'m/s',hint:'Velocity is the derivative of position. Apply the power rule before substituting the time.',
   reason:'Differentiating gives 3t². At 2 seconds this is 3 × 2² = 12 m/s.'}
 ],
 search:[
  {question:'Search [2, 4, 7, 9, 12, 16, 21] for 12. Binary search checks 9, then 16. Which value comes next?',
   answer:probes(12)[2],hint:'Discard the values at or below 9 and those at or above 16.',
   reason:'Only 12 remains between the first two probes.'},
  {question:'Search [2, 4, 7, 9, 12, 16, 21] for 6. How many array values does binary search inspect before ruling it out?',
   answer:probes(6).length,hint:'Track the remaining interval after each comparison. An empty interval adds no comparison.',
   reason:'The search checks 9, 4 and 7. The remaining interval is empty.'}
 ]
};

export function grade(problem,raw,previous){
 if(previous && previous!=='hint')return previous;
 const value=raw.trim().replace(',','.');
 if(!/^\d+(\.\d+)?$/.test(value)||!Number.isFinite(Number(value)))return null;
 const correct=Number.isInteger(problem.answer)?Number(value)===problem.answer:
   Number(value).toFixed(2)===problem.answer.toFixed(2);
 if(correct)return previous?'assisted':'independent';
 return previous?'missed':'hint';
}

// Only store one outcome per problem. No raw attempts, conversation or IDs.
const memory=new Map();
function outcomes(id){
 const key='vashisth.practice.v1.'+id;
 if(!memory.has(key)){
   let saved;
   try{saved=JSON.parse(sessionStorage.getItem(key)??sessionStorage.getItem('astra.practice.v1.'+id))}catch{}
   memory.set(key,problems[id].map((_,i)=>
     ['hint','independent','assisted','missed'].includes(saved?.[i])?saved[i]:null));
 }
 return memory.get(key);
}

function node(tag,text,cls=''){
 const el=document.createElement(tag);
 el.textContent=text;el.className=cls;
 return el;
}

export function renderTransfer(panel,{id}){
 const tasks=problems[id];
 if(!tasks)return;
 const results=outcomes(id);
 const root=node('div','','transfer');
 panel.append(root);
 const score=()=>{
   const count=kind=>results.filter(value=>value===kind).length;
   const tries=results.filter(Boolean).length, retries=count('assisted')+count('missed');
   const result=(kind,total)=>total?count(kind)+'/'+total+' correct':'—';
   return node('p',`This tab · First try ${result('independent',tries)} · After hint ${result('assisted',retries)}`,'transfer-score');
 };
 function show(i,focus=false){
   const task=tasks[i],previous=results[i];
   const title=node('h4',task.question);
   title.id='transfer-question';
   root.replaceChildren(node('strong',`Apply it · ${i+1} of ${tasks.length}`),title);
   if(previous && previous!=='hint'){
     const answer=Number(task.answer.toFixed(2))+(task.unit?' '+task.unit:'');
     const verdict={independent:'Correct on your first try.',assisted:'Correct after a hint.',missed:'Solution after two tries.'};
     const summary=node('p',verdict[previous]+' '+answer+'. '+task.reason);
     summary.setAttribute('role','status');
     root.append(summary,score());
     if(i+1<tasks.length){
       const next=node('button','Next problem');
       next.onclick=()=>show(i+1,true);
       root.append(next);
     }
     if(focus){summary.tabIndex=-1;summary.focus()}
     return;
   }
   const form=node('form','');
   const field=node('input','');
   field.inputMode='decimal';
   field.autocomplete='off';
   field.setAttribute('aria-label','Your answer');
   field.setAttribute('aria-describedby','transfer-question transfer-feedback');
   const unit=task.unit?'Answer in '+task.unit+'. ':'';
   const format=unit+(id==='flight'?'Round to two decimal places.':'Enter a number.');
   const feedback=node('p',previous?'Hint. '+task.hint+' '+format:format);
   feedback.id='transfer-feedback';
   feedback.setAttribute('role','status');
   const submit=node('button',previous?'Try again':'Check answer');
   form.append(field,submit);
   form.onsubmit=e=>{
     e.preventDefault();
     const result=grade(task,field.value,previous);
     if(!result){
       feedback.textContent='Enter a valid number. '+(previous?task.hint+' ':'')+format;
       field.focus();return;
     }
     results[i]=result;
     try{sessionStorage.setItem('vashisth.practice.v1.'+id,JSON.stringify(results))}catch{}
     show(i,true);
   };
   root.append(feedback,form,score());
   if(focus)field.focus();
 }
 const unfinished=results.findIndex(r=>!r||r==='hint');
 show(unfinished<0?0:unfinished);
}
