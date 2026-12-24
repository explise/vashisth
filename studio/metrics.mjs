// Binary classification counts. Null indicates an undefined ratio, never 0%.
export function classification({total,positives,truePositives,falsePositives}){
 const counts=[total,positives,truePositives,falsePositives];
 if(!counts.every(v=>Number.isSafeInteger(v)&&v>=0)||total===0||
    positives>total||truePositives>positives||falsePositives>total-positives)throw Error('Invalid counts');
 const TN=total-positives-falsePositives, FN=positives-truePositives;
 const pct=(n,d)=>d?Number((100*(n/d)).toFixed(6)):null;
 return {population:total,TP:truePositives,TN,FP:falsePositives,FN,
  correct:truePositives+TN,accuracyPct:pct(truePositives+TN,total),
  precisionPct:pct(truePositives,truePositives+falsePositives),recallPct:pct(truePositives,positives),
  alwaysNegativeAccuracyPct:pct(total-positives,total)};
}
export function wantsCounts(question){
 return /classifier|classification|confusion matrix|true positive|false alarm|false positive|precision and recall|वर्गीकरण/i.test(question)
   && /\d/.test(question);
}

// Unambiguous count statements can be checked without model extraction.
export function explicitCounts(question){
 const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
 const clean=question.toLowerCase().replace(/\b[a-z]+\b/g,w=>words.includes(w)?String(words.indexOf(w)):w).replace(/(\d),(?=\d{3}\b)/g,'$1');
 const hits=clean.match(/\b(?:detects?|identifies|finds?|catches|caught|found)\s+(\d+)\s+(?:out\s+)?of\s+(?:the\s+)?(\d+)\s+(?:actual\s+)?positives?\s+(?:among|in|from|out of)\s+(\d+)\s+(?:items|examples|records|cases|samples|instances)\b/);
 const alarms=[...clean.matchAll(/\b(\d+)\s+false\s+(?:positives?|alarms?)\b/g)];
 if(hits&&alarms.length===1)return {total:+hits[3],positives:+hits[2],truePositives:+hits[1],falsePositives:+alarms[0][1]};
 const tpOfPos=clean.match(/\b(\d+)\s+true\s+positives?\s+(?:out\s+of|from|among|of)\s+(\d+)\s+(?:actual\s+)?positives?\b/);
 const totalItems=clean.match(/\b(?:among|in|out\s+of|of)\s+(\d+)\s+(?:items|examples|records|cases|samples|instances)\b/);
 if(tpOfPos&&totalItems&&alarms.length===1)return {total:+totalItems[1],positives:+tpOfPos[2],truePositives:+tpOfPos[1],falsePositives:+alarms[0][1]};
 const population=clean.match(/\b(\d+)\s+(?:items|examples|records|cases|samples|instances)\b[ ,:]+(\d+)\s+(?:are\s+)?(?:actual\s+)?positives?\b/);
 const detected=clean.match(/\b(?:detects?|identifies|finds?|catches|caught|found)\s+(\d+)\b(?![.%]\d|%)/);
 if(population&&detected&&alarms.length===1)return {total:+population[1],positives:+population[2],truePositives:+detected[1],falsePositives:+alarms[0][1]};
 return null;
}
