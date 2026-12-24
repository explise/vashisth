import {classification, wantsCounts, explicitCounts} from './metrics.mjs';
import {rcCalculation} from './units.mjs';
import {checkDerivative, derivativeExpression} from './polynomial.mjs';

const round = (v, d = 6) => Number(Number(v).toPrecision(d));
const fmt = (v, d = 6) => String(round(v, d));
const pctText = v => v === null ? 'undefined' : String(Number(v.toFixed(6)))+'%';

// ---------- classification counts ----------
export function countsCheck(input){
  const v = classification(input);
  v.positives = input.positives;
  const undefinedRatios = [];
  if(v.precisionPct === null)undefinedRatios.push('precision (no predicted positives: TP + FP = 0)');
  if(v.recallPct === null)undefinedRatios.push('recall (no actual positives: TP + FN = 0)');
  const check = {
    kind:'counts',
    topic:'classification',
    inputs:{...input},
    normalized:{TP:v.TP,TN:v.TN,FP:v.FP,FN:v.FN,total:v.population},
    metrics:{accuracyPct:v.accuracyPct,precisionPct:v.precisionPct,recallPct:v.recallPct},
    formula:'Accuracy = (TP + TN) / total; Precision = TP / (TP + FP); Recall = TP / (TP + FN)',
    substitution:{
      accuracy:`(${v.TP} + ${v.TN}) / ${v.population} = ${pctText(v.accuracyPct)}`,
      precision:`${v.TP} / (${v.TP} + ${v.FP}) = ${pctText(v.precisionPct)}`,
      recall:`${v.TP} / (${v.TP} + ${v.FN}) = ${pctText(v.recallPct)}`
    },
    rounding:'Percentages rounded to at most 6 decimal places; counts are exact integers.',
    assumptions:['Counts are explicit integers from the question.','TP = correctly detected positives; FP = false alarms among negatives.'],
    limits:['Accuracy, precision and recall answer different questions; do not substitute one for another.'],
    undefinedRatios,
    verified:true,
    v
  };
  return check;
}

export function countsEvidence(check){
  const v = check.v;
  // Keep the compact count summary; full ratio details live in checkDetails.
  return ['TP '+v.TP,'TN '+v.TN,'FP '+v.FP,'FN '+v.FN].join(' · ')+'\n'+v.correct+' / '+v.population+' = '+v.accuracyPct+'%';
}

export function canonicalCountReply(v){
  const line = (name, val, detail) => `${name}: ${pctText(val)} (${detail}).`;
  const lines = [
    line('Accuracy', v.accuracyPct, `${v.correct} of ${v.population}`),
    line('Precision', v.precisionPct, v.precisionPct===null ? 'no predicted positives, so TP + FP = 0' : `${v.TP} of ${v.TP + v.FP} predicted positives`),
    line('Recall', v.recallPct, v.recallPct===null ? 'no actual positives, so TP + FN = 0' : `${v.TP} of ${v.positives} actual positives`)
  ];
  if(v.precisionPct===null || v.recallPct===null){
    lines.push('An undefined ratio has no percentage value; it is not 0%.');
  }
  return lines.join(' ');
}

const METRIC_WORDS = [
  {key:'accuracyPct', re:/\b(?:accuracy|overall accuracy)\b/iu},
  {key:'precisionPct', re:/\b(?:precision|positive predictive value|ppv)\b/iu},
  {key:'recallPct', re:/\b(?:recall|sensitivity|true positive rate|tpr)\b/iu}
];

function metricClaims(draft){
  const claims = [];
  const clauses = String(draft).split(/(?<![\d])[.!?।](?=\s|$)|[,;\n]+/u).map(part=>part.trim()).filter(Boolean);
  for(const clause of clauses){
    for(const metric of METRIC_WORDS){
      if(!metric.re.test(clause))continue;
      const numbers = [...clause.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map(m=>Number(m[1]));
      if(numbers.length)claims.push({key:metric.key,clause,numbers});
      // A numeric claim without a percent sign can still conflict if it is
      // explicitly attached to the metric name, e.g. "precision = 17".
      const bare = [...clause.matchAll(new RegExp(metric.re.source+'[^\\d%\\n]{0,24}(\\d+(?:\\.\\d+)?)', 'giu'))];
      if(!numbers.length && bare.length)claims.push({key:metric.key,clause,numbers:bare.map(m=>Number(m[1])),bare:true});
    }
  }
  return claims;
}

// Keep a reviewed draft only when no metric claim contradicts the local matrix.
export function groundCountReply(draft, check, question=''){
  const v = check.v;
  const expected = {accuracyPct:v.accuracyPct, precisionPct:v.precisionPct, recallPct:v.recallPct};
  const claims = metricClaims(draft);
  let conflict = false;
  for(const claim of claims){
    const target = expected[claim.key];
    for(const number of claim.numbers){
      if(target === null){conflict = true; break;}
      if(Math.abs(number - target) > Math.max(.006, Math.abs(target)*1e-4)){conflict = true; break;}
    }
    if(conflict)break;
  }
  if(conflict)return {reply:canonicalCountReply(v), rejectedDraft:true, reason:'Metric claim contradicted the locally calculated confusion matrix.'};
  let reply = String(draft).trim();
  // Requested metrics that the draft omitted are appended from the local matrix.
  const additions = [];
  if(/\baccuracy\b/i.test(question) && !/\baccuracy\b/i.test(reply) && v.accuracyPct!==null)
    additions.push(`Accuracy: ${pctText(v.accuracyPct)} (${v.correct} of ${v.population}).`);
  if(/\bprecision\b/i.test(question) && !/\bprecision\b/i.test(reply))
    additions.push(`Precision: ${pctText(v.precisionPct)} (${v.precisionPct===null?'undefined: no predicted positives':v.TP+' of '+(v.TP+v.FP)}).`);
  if(/\brecall\b/i.test(question) && !/\brecall\b/i.test(reply))
    additions.push(`Recall: ${pctText(v.recallPct)} (${v.recallPct===null?'undefined: no actual positives':v.TP+' of '+v.positives}).`);
  if(additions.length)reply = (reply ? reply+' ' : '')+additions.join(' ');
  if(v.precisionPct===null && /\bprecision\b/i.test(reply) && !/undefined/i.test(reply))
    reply += ' Precision is undefined because there are no predicted positives; it is not 0%.';
  return {reply, rejectedDraft:false};
}

// ---------- Euler method ----------
export function eulerCheck({rate, dt, y0 = 1, iterations = 4}){
  if(!Number.isFinite(rate) || !Number.isFinite(dt) || !Number.isFinite(y0) || rate <= 0 || dt <= 0)
    return {status:'clarify', message:'I need a positive decay rate k and a positive step size Δt for the Euler calculation.'};
  const factor = round(1 - rate * dt, 10);
  const iterates = [y0];
  for(let i = 0; i < Math.max(2, Math.min(8, iterations)); i++)iterates.push(iterates.at(-1) * factor);
  const magnitude = Math.abs(factor);
  let behavior, signPattern;
  if(Math.abs(magnitude - 1) < 1e-12){
    if(factor > 0){behavior='constant'; signPattern='no sign changes';}
    else {behavior='constant-magnitude alternating'; signPattern='sign alternates every step';}
  }else if(magnitude < 1){
    behavior = factor < 0 ? 'decaying alternating' : 'decaying';
    signPattern = factor < 0 ? 'sign alternates every step' : 'stays positive';
  }else{
    behavior = factor < 0 ? 'growing alternating' : 'growing';
    signPattern = factor < 0 ? 'sign alternates every step' : 'stays positive';
  }
  const stability = magnitude < 1 ? 'stable decay' : Math.abs(magnitude - 1) < 1e-12 ? 'constant magnitude' : 'unstable growth';
  const continuous = t => y0 * Math.exp(-rate * t);
  return {
    status:'ok', kind:'euler', topic:'euler',
    inputs:{rate, dt, y0, iterations},
    factor,
    iterates:iterates.map(v=>round(v,10)),
    behavior, signPattern, stability,
    continuousAtStep:iterates.map((_,i)=>round(continuous(i*dt),10)),
    continuousNote:'The exact solution y = y₀ exp(−k t) remains positive; the Euler approximation can change sign.',
    formula:'factor = 1 − k Δt; yₙ₊₁ = factor × yₙ; exact yₙ = y₀ exp(−k n Δt)',
    substitution:`factor = 1 − ${fmt(rate)} × ${fmt(dt)} = ${fmt(factor)}; y₁ = ${fmt(iterates[1])}; y₂ = ${fmt(iterates[2])}`,
    rounding:'Iterates rounded to 10 significant digits; comparisons use exact finite double arithmetic.',
    assumptions:['Forward Euler with constant step Δt on y′ = −k y.','y₀ = 1 unless stated otherwise.'],
    limits:['A hypothetical step size does not change the current graph unless applied to the lesson.'],
    verified:true
  };
}

export function parseEulerQuestion(question){
  const raw = String(question ?? '').replace(/[−–—]/g,'-').replace(/[′’]/g,'\'');
  if(!/\beuler\b|y\s*'\s*=|decay rate|multiplier|y[₁₂₃1-3]|iterate/iu.test(raw))return null;
  if(/y\s*'\s*=.*(?:y\s*\^\s*[2-9]|y\s*[²³⁴]|(?:sin|cos|exp|sqrt)\s*\()/iu.test(raw))
    return {status:'unsupported',kind:'euler',topic:'euler',verified:false,
      message:'This Euler checker only verifies linear decay y′ = −k y with a constant step; nonlinear equations are outside the declared subset.'};
  let rate = null, dt = null, y0 = 1;
  const ode = raw.match(/y\s*'\s*=\s*-\s*(\d+(?:\.\d+)?)\s*y/iu);
  if(ode)rate = Number(ode[1]);
  if(rate === null){
    const k = raw.match(/\bk\s*=\s*(\d+(?:\.\d+)?)/iu) ?? raw.match(/(?:rate|decay rate)\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)/iu);
    if(k)rate = Number(k[1]);
  }
  const step = raw.match(/(?:Δt|delta\s*t|\bh\b|\bdt\b|step(?:\s*size)?)\s*(?:=|of|is)?\s*(\d*\.\d+|\d+)/iu);
  if(step)dt = Number(step[1]);
  const init = raw.match(/y\s*\(\s*0\s*\)\s*=\s*(-?\d+(?:\.\d+)?)/iu) ?? raw.match(/\by\s*0?\s*=\s*(-?\d+(?:\.\d+)?)/iu);
  if(init)y0 = Number(init[1]);
  if(rate === null && dt === null)return null;
  if(rate === null)return {status:'clarify',kind:'euler',topic:'euler',verified:false,
    message:'I need the positive decay rate k from the equation y′ = −k y before computing the Euler multiplier.'};
  if(dt === null)return {status:'clarify',kind:'euler',topic:'euler',verified:false,
    message:'I need the Euler step size Δt (for example h = 0.6) before computing the multiplier and iterates.'};
  if(!Number.isFinite(rate) || !Number.isFinite(dt) || rate <= 0 || dt <= 0)return {status:'clarify',kind:'euler',topic:'euler',verified:false,message:'The Euler calculation needs positive k and Δt.'};
  return eulerCheck({rate, dt, y0});
}

export function canonicalEulerReply(check){
  return `For y′ = −${fmt(check.inputs.rate)}y with Δt = ${fmt(check.inputs.dt)} and y₀ = ${fmt(check.inputs.y0)}, the Euler multiplier is 1 − kΔt = ${fmt(check.factor)}. The approximation is ${check.behavior} (${check.stability}); y₁ = ${fmt(check.iterates[1])}, y₂ = ${fmt(check.iterates[2])}. The exact continuous solution remains positive: y₁ = ${fmt(check.continuousAtStep[1])}, y₂ = ${fmt(check.continuousAtStep[2])}.`;
}

export function eulerEvidence(check){
  return `Euler · multiplier ${fmt(check.factor)} · y₁ ${fmt(check.iterates[1])} · y₂ ${fmt(check.iterates[2])} · ${check.behavior}`;
}

export function groundEulerReply(draft, check){
  const text = String(draft);
  const normalized = text.replace(/[−–—]/g,'-');
  let conflict = false;
  const clauses = normalized.split(/(?<![\d])[.!?।](?=\s|$)|[;\n]+/u).map(part=>part.trim()).filter(Boolean);
  const subDigits = {'₁':1,'₂':2,'₃':3,'₄':4,'1':1,'2':2,'3':3,'4':4};
  for(const clause of clauses){
    // Multiplier/factor claim: take the value after the last '=' if present.
    if(/\b(?:multiplier|factor)\b/i.test(clause)){
      const numbers = [...clause.matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0]));
      const rhs = clause.includes('=') ? clause.slice(clause.lastIndexOf('=')+1) : clause;
      const candidates = [...rhs.matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0]));
      const claimed = candidates.length ? candidates.at(-1) : numbers.at(-1);
      if(Number.isFinite(claimed) && Math.abs(claimed - check.factor) > Math.max(1e-6, Math.abs(check.factor)*1e-6)){
        // Ignore a statement that only names the given rate or step.
        if(![check.inputs.rate,check.inputs.dt].some(x=>Math.abs(claimed-x)<1e-9))conflict = true;
      }
    }
    // Iterate claims such as y2 = 1.96 or y₂ = 1.96.
    for(const m of clause.matchAll(/\by\s*(?:[_]?([1-4])|([₁-₄]))\s*(?:=|is|equals|≈)[^\d\n-]{0,12}(-?\d+(?:\.\d+)?)/giu)){
      const n = subDigits[m[1] ?? m[2]];
      const claimed = Number(m[3]);
      const expected = check.iterates[n];
      if(Number.isFinite(expected) && Number.isFinite(claimed) &&
         Math.abs(claimed - expected) > Math.max(1e-6, Math.abs(expected)*1e-6)){conflict = true; break;}
    }
    if(conflict)break;
  }
  if(conflict)return {reply:canonicalEulerReply(check), rejectedDraft:true, reason:'Euler claim contradicted the locally computed multiplier or iterates.'};
  let reply = text.trim();
  if(!new RegExp(check.behavior.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i').test(reply))
    reply += ` The approximation is ${check.behavior} (${check.stability}), unlike the positive continuous solution.`;
  return {reply, rejectedDraft:false};
}

// ---------- RC units ----------
export function rcCheck(question){
  const check = rcCalculation(question);
  if(check.status === 'not-applicable')return null;
  return {...check, kind:'rc', topic:'rc', verified:check.status==='ok'};
}

export function canonicalRcReply(check){
  if(check.status !== 'ok')return check.message;
  if(check.hintOnly)return `Use τ = R × C with resistance in ohms and capacitance in farads. Convert kΩ to 1000 Ω and µF to 10⁻⁶ F before multiplying.`;
  const ms = v => String(Number(Number(v).toFixed(2)));
  const parts = [
    `Resistance ${check.inputs.resistance.original} = ${fmt(check.normalized.resistanceOhms)} Ω; capacitance ${check.inputs.capacitance.original} = ${fmt(check.normalized.capacitanceFarads,12)} F.`,
    `Time constant τ = R × C = ${fmt(check.tauSeconds)} s (${ms(check.tauMs)} ms).`
  ];
  if(check.timeToTargetSeconds !== null)
    parts.push(`Reaching ${check.targetLabel} takes −τ ln(1 − ${check.targetFraction}) = ${fmt(check.timeToTargetSeconds)} s = ${ms(check.timeToTargetMs)} ms.`);
  parts.push('This assumes an ideal DC step charging an initially empty capacitor.');
  return parts.join(' ');
}

export function rcEvidence(check){
  if(check.status !== 'ok')return '';
  const ms = v => String(Number(Number(v).toFixed(2)));
  const target = check.timeToTargetMs === null ? '' : ` · t(${check.targetLabel}) ${ms(check.timeToTargetMs)} ms`;
  return `RC · τ ${ms(check.tauMs)} ms${target}`;
}

export function groundRcReply(draft, check){
  if(check.status !== 'ok')return {reply:check.message, rejectedDraft:!!draft, reason:'Missing or incompatible units require clarification.', clarify:true};
  if(check.hintOnly)return {reply:draft, rejectedDraft:false};
  const text = String(draft);
  const allowedSeconds = [check.tauSeconds, check.timeToTargetSeconds, check.secondsTo90].filter(v=>v!==null);
  let conflict = false;
  // Reject a percentage attached to the time constant or charging time.
  const targetPct = check.targetFraction === null ? null : check.targetFraction * 100;
  for(const m of text.matchAll(/(?:τ|tau|time constant|takes|charge time|time to reach)[^.\n]{0,40}?(\d+(?:\.\d+)?)\s*%/giu)){
    const value = Number(m[1]);
    if(targetPct !== null && Math.abs(value - targetPct) < 1e-6)continue;
    if(Math.abs(value - 63.212) < .05)continue; // one time constant fraction in explanation
    conflict = true; break;
  }
  if(!conflict)for(const m of text.matchAll(/(-?\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|seconds?)\b/giu)){
    const value = Number(m[1]);
    const seconds = /^m/i.test(m[2]) ? value/1000 : value;
    // Ignore values that are inputs or the normalized formula restatement.
    if([check.normalized.resistanceOhms,check.normalized.capacitanceFarads].some(x=>Math.abs(x-seconds)<1e-9))continue;
    if(allowedSeconds.some(expected=>Math.abs(seconds-expected) <= Math.max(1e-6, Math.abs(expected)*.005)))continue;
    // A statement such as "1 s = 1000 ms" is a conversion, not an answer.
    if(/\b1\s*s\b[^.\n]{0,12}\b1000\s*ms\b/i.test(m[0]))continue;
    conflict = true; break;
  }
  if(conflict)return {reply:canonicalRcReply(check), rejectedDraft:true, reason:'Time value contradicted the local RC calculation.'};
  let reply = text.trim();
  if(!/ideal DC step|initially empty/i.test(reply))
    reply += ' This assumes an ideal DC step charging an initially empty capacitor.';
  if(check.timeToTargetSeconds !== null && !/ms|millisecond|s\b/.test(reply.replace(/\bR\s*[=×]|\bC\s*[=×]/g,'')) )
    reply += ' '+canonicalRcReply(check);
  return {reply, rejectedDraft:false};
}

// ---------- polynomial derivative prompts ----------
export function parseDerivativePrompt(question){
  const raw = String(question ?? '').replace(/[−–—]/g,'-').replace(/²/g,'^2').replace(/³/g,'^3');
  if(!/derivative|differentiate/i.test(raw))return null;
  const reverse = raw.match(/is\s+([^?]+?)\s+the\s+derivative\s+of\s+([^?]+?)[?.!]*$/iu);
  if(reverse)return {original:reverse[2].trim(), candidate:reverse[1].trim()};
  const check = raw.match(/(?:check|verify|does)\s+([^?]+?)\s+(?:is\s+|equals\s+)?the\s+derivative\s+of\s+([^?]+?)[?.!]*$/iu);
  if(check)return {original:check[2].trim(), candidate:check[1].trim()};
  // Hindi / Hinglish word order: "क्या 2x+2, (x+1)^2 का derivative है?"
  const indic = raw.match(/(?:क्या|kya)\s*[:,]?\s*([^?:,]+?)\s*[,;]?\s*([^?:,]+?)\s*(?:का|ka|ki)\s+derivative\s*(?:hai|है)?[?.!।]*$/iu);
  if(indic)return {original:indic[2].trim(), candidate:indic[1].trim()};
  const derive = raw.match(/differentiate\s+([^?:.,?]+)[?.]?$/iu);
  if(derive)return {original:derive[1].trim(), candidate:null};
  return null;
}

export function polyCheck(original, candidate){
  if(candidate === null)return derivativeExpression(original);
  return checkDerivative(original, candidate);
}

export function canonicalPolyReply(check){
  if(check.verdict === 'verified' && check.candidate === undefined)
    return `The derivative of ${check.original} is ${check.expected}.`;
  if(check.verdict === 'verified')return `Yes: the derivative of ${check.original} is exactly ${check.expected}.`;
  if(check.verdict === 'mismatch')return `No. The derivative of ${check.original} is ${check.expected}, not ${check.candidate}. At x = ${check.witness?.x}, the derivative is ${check.witness?.expected} but the candidate gives ${check.witness?.got}.`;
  return check.message;
}

// ---------- generic check evidence ----------
export function evidenceFor(check){
  if(!check)return '';
  if(check.kind === 'counts')return countsEvidence(check);
  if(check.kind === 'rc')return rcEvidence(check);
  if(check.kind === 'euler')return eulerEvidence(check);
  return '';
}

// Structured record attached to a turn so learners can inspect inputs/limits.
export function checkDetails(check){
  if(!check)return null;
  const base = {kind:check.kind ?? check.topic, status:check.status ?? check.verdict, verified:!!check.verified};
  if(check.kind === 'counts')return {...base,
    inputs:check.inputs, normalized:check.normalized, formula:check.formula,
    substitution:check.substitution, units:'counts; ratios in percent', rounding:check.rounding,
    assumptions:check.assumptions, limits:check.limits, undefinedRatios:check.undefinedRatios};
  if(check.kind === 'rc'){
    if(check.status !== 'ok')return {...base, inputs:check.original ?? {}, assumptions:check.assumptions ?? [], limits:[check.message]};
    return {...base,
      inputs:{resistance:check.inputs.resistance,capacitance:check.inputs.capacitance},
      normalized:check.normalized, formula:check.formula, substitution:check.substitution,
      units:'Ω, F, s; time also shown in ms', rounding:check.rounding,
      assumptions:check.assumptions, limits:check.limits ?? ['Ideal capacitor and source; no series resistance beyond R.']};
  }
  if(check.kind === 'euler')return {...base,
    inputs:check.inputs, normalized:{factor:check.factor,iterates:check.iterates},
    formula:check.formula, substitution:check.substitution, units:'k in s⁻¹, Δt in s, y dimensionless',
    rounding:check.rounding, assumptions:check.assumptions, limits:check.limits};
  if(check.topic === 'poly' || check.verdict)return {...base,
    inputs:{original:check.original,candidate:check.candidate},
    normalized:{expected:check.expected}, formula:'Exact rational polynomial coefficient comparison',
    substitution:check.witness?`At x = ${check.witness.x}: expected ${check.witness.expected}, got ${check.witness.got}`:check.message,
    units:'dimensionless polynomial coefficients', rounding:'Exact rational arithmetic',
    assumptions:['Single variable x; degree ≤ 4; rational coefficients within bounds.'],
    limits:['Non-polynomial or nonsmooth expressions and division by a variable are outside the subset.']};
  return base;
}

// Find a deterministic local verification for the question, if any.
export function verifyQuestion(question, lessonId, priorCheck = null){
  const text = String(question ?? '');
  if(/\b(?:just|only)\s+(?:a\s+)?hint\b|hint[- ]only|without\s+(?:giving|revealing|showing)\s+(?:the\s+)?answer/i.test(text))
    return null;
  if(/\bhint\b|संकेत|हिंट/i.test(text)&&!/\b(?:explain|explanation|solution|worked)\b/i.test(text))
    return null;
  const wants = wantsCounts(text);
  if(wants && !priorCheck)return {kind:'counts-pending'};
  if(!priorCheck){
    const rc = rcCheck(text);
    if(rc){
      // A purely conceptual capacitor question without quantities stays with the tutor.
      if(rc.status === 'clarify' && rc.reason === 'missing-quantity' && !(rc.findings?.length))
        return null;
      return rc;
    }
    const euler = parseEulerQuestion(text);
    if(euler)return euler;
    const poly = parseDerivativePrompt(text);
    if(poly){
      const check = polyCheck(poly.original, poly.candidate);
      return {...check, topic:'poly', kind:'poly'};
    }
  }
  return null;
}

export {explicitCounts, wantsCounts};
