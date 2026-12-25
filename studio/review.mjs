import {gradeDerivative,publicItem} from './derivative-bank.mjs';

export const HOUR=60*60*1000;
export const WINDOW_START_HOURS=48;
export const WINDOW_END_HOURS=72;

export function reviewWindow(assistedAt,now,dismissed=false){
  if(dismissed)return {state:'dismissed',available:false,assistedAt};
  if(!Number.isFinite(assistedAt))return {state:'no-assisted-success',available:false};
  const hours=(now-assistedAt)/HOUR;
  if(hours<WINDOW_START_HOURS)return {state:'early',available:false,hours,sinceDueHours:WINDOW_START_HOURS-hours};
  if(hours<=WINDOW_END_HOURS)return {state:'due',available:true,hours,remainingHours:WINDOW_END_HOURS-hours};
  return {state:'overdue',available:false,hours,overdueHours:hours-WINDOW_END_HOURS};
}

// One optional delayed review of a held-out item. No timers, notifications,
// outbound requests or claims of causal improvement.
export function createDelayedReview({skillId,item,assistedAt,now=()=>Date.now()}){
  let dismissed=false;
  let startedAt=null;
  let firstAnswer=null;
  let firstGraded=null;
  let helpUsed=false;
  let finalAnswer=null;
  let finalGraded=null;
  let revealed=false;
  const outcome=()=>{
    if(startedAt===null||firstAnswer===null)return 'unattempted';
    const finalCorrect=(finalGraded??firstGraded).correct;
    if(helpUsed)return finalCorrect?'delayed-assisted':'delayed-missed';
    return firstGraded.correct?'delayed-unaided':'delayed-missed';
  };
  return {
    skillId,
    item:publicItem(item),
    // Returns an offer only while the 48–72 hour window is open.
    offer(at=now()){
      const w=reviewWindow(assistedAt,at,dismissed);
      if(w.state!=='due'||revealed||startedAt!==null)return null;
      return {
        available:true,state:'due',skillId,item:publicItem(item),
        note:'Optional review. No notification was sent; first attempt is locked before any help.'
      };
    },
    window(at=now()){return reviewWindow(assistedAt,at,dismissed);},
    dismiss(){
      if(firstAnswer!==null&&!revealed)revealed=true;
      dismissed=true;
      return {dismissed:true,outcome:outcome()};
    },
    start(){
      const w=reviewWindow(assistedAt,now(),dismissed);
      if(dismissed)return {started:false,reason:'dismissed'};
      if(w.state!=='due')return {started:false,reason:w.state};
      if(revealed||startedAt!==null)return {started:false,reason:'already started'};
      startedAt=now();
      return {started:true,item:publicItem(item)};
    },
    // Locks the very first response; later calls cannot replace it.
    submitFirst(raw,at=now()){
      if(startedAt===null)return {error:'start review first'};
      if(dismissed)return {error:'dismissed'};
      if(firstAnswer!==null)return {locked:true,alreadyLocked:true,firstGraded};
      if(revealed||!reviewWindow(assistedAt,at).available)return {error:'Review window closed'};
      if(!gradeDerivative(item,raw).valid)return {error:'Enter a finite number'};
      firstAnswer=String(raw??'');
      firstGraded=gradeDerivative(item,firstAnswer);
      if(firstGraded.correct){revealed=true;return {locked:true,graded:firstGraded,outcome:outcome(),feedbackVisible:true};}
      return {locked:true,graded:{valid:firstGraded.valid,correct:false},feedbackVisible:false};
    },
    requestHelp(){
      if(revealed||dismissed||!reviewWindow(assistedAt,now()).available)return {error:'Review closed'};
      if(firstAnswer===null)return {error:'lock the first attempt before asking for help'};
      helpUsed=true;
      return {helpUsed:true,hint:item.hint,answerWithheld:true};
    },
    submitFinal(raw){
      if(firstAnswer===null)return {error:'lock the first attempt first'};
      if(!helpUsed)return {error:'no help was requested; first attempt is final'};
      if(revealed||dismissed||!reviewWindow(assistedAt,now()).available)return {error:'Review closed'};
      if(!gradeDerivative(item,raw).valid)return {error:'Enter a finite number'};
      finalAnswer=String(raw??'');
      finalGraded=gradeDerivative(item,finalAnswer);
      revealed=true;
      const cats={};
      for(const o of ['delayed-unaided','delayed-assisted','delayed-missed','unattempted'])cats[o]=outcome()===o;
      return {graded:finalGraded,outcome:outcome(),categories:cats,feedbackVisible:true};
    },
    skip(){revealed=true;dismissed=true;return {outcome:outcome(),skipped:true};},
    finish(){revealed=true;return {outcome:outcome(),feedbackVisible:revealed};},
    state(){return {dismissed,started:startedAt!==null,firstLocked:firstAnswer!==null,helpUsed,finished:revealed||dismissed,revealed,outcome:outcome()};}
  };
}

// Feasibility rule for a later consented calculus check (not a substitute for participants).
export function feasibilityDecision({assigned,succeededUnaided}){
  if(!Number.isInteger(assigned)||!Number.isInteger(succeededUnaided)||assigned<0||succeededUnaided<0||succeededUnaided>assigned)
    throw Error('Invalid feasibility counts');
  const met=assigned===12&&succeededUnaided>=8;
  return {assigned,succeededUnaided,threshold:'at least 8 of 12 assigned learners succeed unaided within 48–72 hours',
    met,decision:met?'proceed-to-plan-controlled-comparison':'do-not-plan-controlled-comparison-yet',
    caveat:'Small, non-randomized feasibility counts only; do not claim causal improvement.'};
}
