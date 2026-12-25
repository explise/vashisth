import {reviewWindow,createDelayedReview} from './review.mjs';
import {heldOutItems} from './derivative-bank.mjs';

// The practice record eraser clears this prefix. Never persist an answer.
const key='vashisth.practice.review.v1';
function read(){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function node(tag,text){
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}
function button(text,action){
  const el=node('button',text);
  el.type='button';el.onclick=action;return el;
}
function container(panel){
  const box=node('section','');
  box.className='delayed-review';
  box.setAttribute('aria-label','Optional review');
  panel.querySelector('.delayed-review')?.remove();
  panel.prepend(box);
  return box;
}
export function offerReview(panel,skillId){
  if(read()||panel.querySelector('.delayed-review'))return;
  const box=container(panel), assistedAt=Date.now();
  const save=button('Schedule review',()=>{
    if(read())return updateReview(panel);
    try{
      localStorage.setItem(key,JSON.stringify({skillId,assistedAt}));
      updateReview(panel);
    }catch{box.textContent='Storage unavailable. No review scheduled.'}
  });
  box.append(node('strong','Try a new problem in two days?'),
    node('p','Return to Derivatives → Practice after 48–72 hours. This saves the skill, exact time and result on this device, visible to other users. No reminders. Erase under Practice record and privacy.'),
    save,button('No thanks',()=>box.remove()));
  save.focus();
}
export function updateReview(panel){
  const saved=read();
  if(!saved)return panel.querySelector('.delayed-review')?.remove();
  const {skillId,assistedAt,outcome}=saved;
  const item=heldOutItems(skillId)[0];
  if(!item||!Number.isFinite(assistedAt))return;
  const box=container(panel);
  const status=node('p','');
  status.setAttribute('role','status');
  const display=(text,...actions)=>{
    box.replaceChildren(node('strong','Delayed review'),status,...actions);
    status.textContent=text;
  };
  const persist=(result,expected)=>{
    try{
      const current=read();
      if(current?.assistedAt!==assistedAt||current.outcome!==expected)return false;
      localStorage.setItem(key,JSON.stringify({skillId,assistedAt,outcome:result}));
      return true;
    }catch{return false}
  };
  const labels={'delayed-unaided':'Correct without help.','delayed-missed':'First attempt missed.','delayed-assisted':'Correct after help.',unattempted:'Review skipped.'};
  if(outcome)return display(labels[outcome]||'Review closed.');
  const review=createDelayedReview({skillId,item,assistedAt});
  const dismiss=button('Dismiss',()=>{
    if(persist('unattempted'))box.remove();
    else display('Review changed or storage unavailable.');
  });
  const w=reviewWindow(assistedAt,Date.now());
  if(w.state==='early')return display('Return in '+Math.ceil(w.sinceDueHours)+' hours for one new problem. No reminders.',dismiss);
  if(w.state!=='due')return display('Review window closed. No attempt recorded.');
  const start=button('Start review',()=>{
    if(!review.start().started)return updateReview(panel);
    const input=node('input','');
    input.inputMode='decimal';
    input.autocomplete='off';
    input.setAttribute('aria-label','Review answer'+(item.unit?' in '+item.unit:''));
    const form=node('form','');
    const submit=node('button','Lock answer');
    submit.type='submit';
    form.append(input,submit);
    let assisted=false;
    form.onsubmit=e=>{
      e.preventDefault();
      const result=assisted?review.submitFinal(input.value):review.submitFirst(input.value);
      if(result.error){status.textContent=result.error;return}
      if(!persist(result.outcome??'delayed-missed',assisted?'delayed-missed':undefined)){
        display('Review changed or storage unavailable. Reopen Practice.');return;
      }
      if(result.outcome)return display(labels[result.outcome]);
      display('First attempt locked. Try once with help?',button('Show hint',()=>{
        const help=review.requestHelp();
        if(help.error)return display(help.error);
        assisted=true;input.value='';submit.textContent='Check retry';
        display(item.prompt+' '+help.hint,form);input.focus();
      }),button('Finish',()=>display(labels['delayed-missed'])));
    };
    display(item.prompt,form,dismiss);input.focus();
  });
  display('One fresh problem. Submit your first answer before asking for help.',start,dismiss);
}
