// Separate fresh-case reasoning check after guided help. Not part of regular
// practice scoring or the projectile pilot.
const parsePercent=raw=>{
  const text=String(raw??'').trim().replace(/,/g,'.');
  const match=text.match(/^(-?\d+(?:\.\d+)?)\s*%?$/);
  if(!match)return null;
  const value=Number(match[1]);
  if(!Number.isFinite(value))return null;
  if(!text.includes('%')&&value<=1&&value>0)return value*100;
  return value;
};

const REASON_PATTERNS={
  complement:/(?:\b100\s*[-−]\s*18\b|\b1\s*[-−]\s*0?\.18\b|\b18\s*%?\s*(?:is|are|of the total|unfilled|remaining|missing|empty|blank|nahi bhara|शेष|बाकी)|(?:unfilled|remaining|missing|empty|शेष|बाकी)[^.\n]{0,30}18|82\s*%?\s*(?:is\s+)?(?:filled|charged|stored|भरा|चार्ज)|(?:filled|charged|stored)[^.\n]{0,25}82|complement|पूरक)/iu,
  wrong:/\b(?:because\s+)?(?:18\s*%?\s*(?:is|are)\s*(?:filled|charged|stored)|filled\s*(?:is|=)\s*18|it\s+is\s+18|because\s+the\s+question\s+says\s+18)\b|18\s*%\s*(?:भरा|चार्ज)/iu,
  direct:/^\s*(?:82|0?\.82)\s*%?\s*$/u,
  noReason:/^\s*(?:nothing|no reason|i don'?t know|idk|just is|pata nahi|पता नहीं|not sure)\b/iu,
  unclear:/^\s*(?:because\s+)?(?:it'?s?\s+obvious|it\s+is\s+right|my\s+answer|just\s+because|kyunki|क्योंकि)\s*[.!]?\s*$/iu
};

export function classifyReason(raw){
  const text=String(raw??'').trim();
  if(!text)return {kind:'unclear',prompt:'What makes 82% the filled fraction rather than the unfilled one?'};
  if(REASON_PATTERNS.noReason.test(text)||text.length<3)
    return {kind:'unclear',prompt:'Try to say how the 18% unfilled fraction relates to the 82% filled fraction.'};
  if(REASON_PATTERNS.direct.test(text)||REASON_PATTERNS.unclear.test(text))
    return {kind:'unclear',prompt:'That repeats the number without a reason. Why does 18% unfilled imply 82% filled?'};
  if(REASON_PATTERNS.wrong.test(text))return {kind:'incorrect',reason:'wrong-relation'};
  if(REASON_PATTERNS.complement.test(text))return {kind:'valid',reason:'complement'};
  return {kind:'unclear',prompt:'I cannot tell yet whether you mean the complement. Say that the 18% unfilled leaves the other 82% filled.'};
}

export const FRESH_CASE={unfilledPct:18,filledPct:82,separate:true,
  question:'Suppose 18% of the final charge is still unfilled. What percent is filled?',
  whyPrompt:'Why is that the filled fraction? Explain how the unfilled portion relates to 100%.'};

export function createReasoningCheck(){
  let stage='awaiting-number';
  let lockedNumber=null;
  let numberCorrect=null;
  let outcome=null;
  let clarifyPrompt=null;
  let feedback=null;
  let skipped=false;
  const state=()=>({stage,lockedNumber,numberCorrect,outcome,clarifyPrompt,feedback,skipped,separate:true});
  return {
    state,
    question:FRESH_CASE.question,
    submitNumber(raw){
      if(stage!=='awaiting-number')
        return {error:'The first answer is locked; continue with the reason or skip.',lockedNumber};
      const value=parsePercent(raw);
      if(value===null)return {error:'Enter a percent between 0 and 100.'};
      lockedNumber=value;
      numberCorrect=Math.abs(value-FRESH_CASE.filledPct)<1e-9;
      stage='awaiting-reason';
      clarifyPrompt=null;
      // No correctness feedback is revealed before the reason or an explicit skip.
      return {locked:true,numberCorrect:null,next:'why',prompt:FRESH_CASE.whyPrompt,feedbackVisible:false};
    },
    submitReason(raw){
      if(stage!=='awaiting-reason')
        return {error:'Lock a number first, or skip.'};
      const classified=classifyReason(raw);
      if(classified.kind==='unclear'){
        clarifyPrompt=classified.prompt;
        return {needsClarification:true,prompt:classified.prompt,feedbackVisible:false,outcome:null};
      }
      clarifyPrompt=null;
      const reasonCorrect=classified.kind==='valid';
      if(!numberCorrect)outcome='incorrect-number';
      else outcome=reasonCorrect?'correct-with-reason':'reason-incorrect';
      feedback={
        numberCorrect,
        reasonCorrect,
        overall:outcome,
        text:!numberCorrect
          ?`18% is the unfilled portion, so the filled fraction is 100% − 18% = 82%.`
          :reasonCorrect
            ?`Correct: 18% unfilled means 82% filled because the two parts sum to 100%.`
            :`The number 82% is right, but the reason needs work: 18% unfilled leaves the remaining 82% filled.`
      };
      stage='completed';
      return {feedback,feedbackVisible:true,outcome,separate:true};
    },
    skip(){
      skipped=true;stage='completed';outcome='skipped';
      feedback={numberCorrect,reasonCorrect:false,overall:'skipped',
        text:'Skipped. No feedback is forced and this check is not recorded in regular practice or the pilot.'};
      return {feedback,feedbackVisible:true,outcome,skipped:true,separate:true};
    },
    reset(){stage='awaiting-number';lockedNumber=null;numberCorrect=null;outcome=null;clarifyPrompt=null;feedback=null;skipped=false;}
  };
}
