// Parse STEM quantities with explicit dimensions before doing arithmetic.
// Values stay in SI internally; originals are retained for display.

const UNICODE_MINUS = /[\u2212\u2013\u2014]/g;
const clean = text => String(text ?? '').replace(UNICODE_MINUS, '-').replace(/\u00a0/g, ' ');

const UNITS = [
  // resistance (base ohm)
  {keys:['kiloohm','kiloohms','kohm','kohms','kΩ','kω','kΩ'],dimension:'resistance',si:1000,canonical:'kΩ'},
  {keys:['megaohm','megaohms','megohm','megohms','mΩ','MΩ'],dimension:'resistance',si:1e6,canonical:'MΩ'},
  {keys:['ohm','ohms','Ω','ω','Ω'],dimension:'resistance',si:1,canonical:'Ω'},
  // capacitance (base farad)
  {keys:['microfarad','microfarads','µF','μF','uF'],dimension:'capacitance',si:1e-6,canonical:'µF'},
  {keys:['nanofarad','nanofarads','nF'],dimension:'capacitance',si:1e-9,canonical:'nF'},
  {keys:['picofarad','picofarads','pF'],dimension:'capacitance',si:1e-12,canonical:'pF'},
  {keys:['millifarad','millifarads','mF'],dimension:'capacitance',si:1e-3,canonical:'mF'},
  {keys:['farad','farads','F'],dimension:'capacitance',si:1,canonical:'F'},
  // time (base second)
  {keys:['millisecond','milliseconds','msec','ms'],dimension:'time',si:1e-3,canonical:'ms'},
  {keys:['second','seconds','sec','s'],dimension:'time',si:1,canonical:'s'},
  {keys:['minute','minutes','min'],dimension:'time',si:60,canonical:'min'},
  // voltage (base volt)
  {keys:['millivolt','millivolts','mV'],dimension:'voltage',si:1e-3,canonical:'mV'},
  {keys:['volt','volts','V'],dimension:'voltage',si:1,canonical:'V'},
  // current (base ampere)
  {keys:['milliamp','milliamps','milliampere','milliamperes','mA'],dimension:'current',si:1e-3,canonical:'mA'},
  {keys:['ampere','amperes','amp','amps','A'],dimension:'current',si:1,canonical:'A'},
  // charge (base coulomb)
  {keys:['millicoulomb','millicoulombs','mC'],dimension:'charge',si:1e-3,canonical:'mC'},
  {keys:['coulomb','coulombs','C'],dimension:'charge',si:1,canonical:'C'}
];

const UNIT_LOOKUP = new Map();
for(const u of UNITS)for(const key of u.keys)UNIT_LOOKUP.set(key.toLowerCase(),u);

function unitFromToken(token){
  const t = token.trim();
  return UNIT_LOOKUP.get(t.toLowerCase()) ?? UNIT_LOOKUP.get(t) ?? null;
}

// Find explicit number+unit quantities. Longer unit spellings are tried first.
const QUANTITY = new RegExp(
  '(-?\\d+(?:[.,]\\d+)?(?:e[+-]?\\d+)?)\\s*(' +
  UNITS.flatMap(u=>u.keys).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).sort((a,b)=>b.length-a.length).join('|') +
  ')(?![A-Za-zΩµμ])',
  'giu'
);

export function quantities(text){
  const source = clean(text);
  const out = [];
  for(const match of source.matchAll(QUANTITY)){
    const number = Number(match[1].replace(',', '.'));
    if(!Number.isFinite(number))continue;
    const unit = unitFromToken(match[2]);
    if(!unit)continue;
    const cleanPhi = value => Number(value.toPrecision(12));
    out.push({
      original: match[0].trim(),
      value: number,
      unit: unit.canonical,
      dimension: unit.dimension,
      si: cleanPhi(number * unit.si),
      index: match.index
    });
  }
  return out;
}

export function convertQuantity(value, unitText, dimension){
  const unit = unitFromToken(String(unitText));
  if(!unit)return {error:'unknown-unit'};
  if(dimension && unit.dimension!==dimension)return {error:'incompatible-dimension',found:unit.dimension,expected:dimension};
  const number = Number(value);
  if(!Number.isFinite(number))return {error:'invalid-number'};
  return {value:number,unit:unit.canonical,dimension:unit.dimension,si:number*unit.si};
}

const round = (v, digits = 6) => Number(v.toPrecision(digits));
const fmt = (v, digits = 6) => String(round(v, digits));
const fixed = (v, places = 2) => Number(Number(v).toFixed(places));
const msText = v => String(fixed(v, 2));

// Locate values explicitly associated with resistance/capacitance in a question.
function labelledQuantity(text, label){
  const re = new RegExp(label + '[^\\d\\n]{0,35}?(-?\\d+(?:[.,]\\d+)?(?:e[+-]?\\d+)?)\\s*([A-Za-zΩµμ]+)', 'iu');
  return text.match(re);
}

export function rcCalculation(question){
  const text = clean(question);
  const qs = quantities(text);
  const assumptions = [
    'Ideal DC step charging an initially empty capacitor.',
    'Resistance in ohms (Ω), capacitance in farads (F), time constant τ = R × C in seconds.',
    'Time to reach a fraction f of the source is −τ ln(1 − f).'
  ];
  const hintsOnly = /\bhint\b|only a hint|not the answer|without (?:giving|revealing) the answer/i.test(text);

  // A current value offered for capacitance is a dimension error, not a missing number.
  const capLabel = text.match(/capacitance[^.\n]{0,40}?(-?\d+(?:[.,]\d+)?(?:e[+-]?\d+)?)\s*([A-Za-zΩµμ]+)/iu)
    ?? text.match(/(?:replace|change|use)[^.\n]{0,30}?capacitance[^.\n]{0,20}?(\d+(?:[.,]\d+)?)\s*([A-Za-zΩµμ]+)/iu);
  if(capLabel){
    const unit = unitFromToken(capLabel[2]);
    if(unit && unit.dimension!=='capacitance'){
      return {status:'clarify',reason:'incompatible-dimension',
        message:`I need a capacitance in farads (F or µF); ${capLabel[1]} ${unit.canonical} is a ${unit.dimension}. What capacitance value in F or µF should I use?`,
        original:{[unit.dimension]:capLabel[0]},findings:[]};
    }
  }

  let resistance = qs.find(q=>q.dimension==='resistance');
  let capacitance = qs.find(q=>q.dimension==='capacitance');
  const labelledR = labelledQuantity(text, 'resistance');
  if(!resistance && labelledR){
    const unit = unitFromToken(labelledR[2]);
    if(unit?.dimension==='resistance')resistance = quantities(labelledR[0]).find(q=>q.dimension==='resistance');
    else if(unit && ['capacitance','time'].includes(unit.dimension))return {
      status:'clarify',reason:'incompatible-dimension',
      message:`Resistance must be in ohms (Ω or kΩ); ${labelledR[1]} ${unit.canonical} is a ${unit.dimension}. What resistance should I use?`,
      original:{[unit.dimension]:labelledR[0]},findings:qs};
  }
  const labelledC = labelledQuantity(text, 'capacitance');
  if(!capacitance && labelledC){
    const unit = unitFromToken(labelledC[2]);
    if(unit?.dimension==='capacitance')capacitance = quantities(labelledC[0]).find(q=>q.dimension==='capacitance');
    else if(unit && ['resistance','time','current'].includes(unit.dimension))return {
      status:'clarify',reason:'incompatible-dimension',
      message:`Capacitance must be in farads (F or µF); ${labelledC[1]} ${unit.canonical} is a ${unit.dimension}. What capacitance should I use?`,
      original:{[unit.dimension]:labelledC[0]},findings:qs};
  }

  const mentionsRC = /capacitor|\bRC\b|time constant|charging|charge time/i.test(text) ||
    qs.some(q=>q.dimension==='resistance') && qs.some(q=>q.dimension==='capacitance');
  if(!mentionsRC)return {status:'not-applicable'};

  const missing = [];
  if(!resistance){
    const bare = text.match(/resistance\s*(?:=|is|to)?\s*(\d+(?:[.,]\d+)?)(?!\s*[A-Za-zΩµμ])/iu);
    if(bare)missing.push('resistance unit (Ω or kΩ)');
    else missing.push('resistance in Ω or kΩ');
  }
  if(!capacitance){
    if(/\b(?:F|µF|uF|mF|nF|pF)\b/.test(text)&&!/\d/.test(text))missing.push('capacitance value');
    else missing.push('capacitance in F or µF');
  }
  if(missing.length)return {
    status:'clarify',reason:'missing-quantity',
    // An unrelated current/voltage value should be named rather than treated as C.
    message:`I can compute the RC time constant once I have ${missing.join(' and ')}. What are the missing values?`,
    missing,original:Object.fromEntries(qs.map(q=>[q.dimension,q.original])),findings:qs};

  const R = resistance.si, C = capacitance.si;
  if(!(R>0)||!(C>0))return {status:'clarify',reason:'non-positive',message:'Resistance and capacitance must both be positive.',original:{resistance:resistance.original,capacitance:capacitance.original}};
  const tau = R * C;

  let targetFraction = null, targetLabel = null;
  const pct = text.match(/(?:reach|to|at|until|for)\s*(\d+(?:\.\d+)?)\s*%|(\d+(?:\.\d+)?)\s*%\s*(?:charge|charged|of (?:the )?source|voltage|तक|tak)/i)
    ?? text.match(/(\d+(?:\.\d+)?)\s*%/);
  if(pct){
    targetFraction = Number(pct[1] ?? pct[2]) / 100;
    targetLabel = (pct[1] ?? pct[2]) + '%';
  }else if(/half|50\s*%/.test(text.toLowerCase())){
    targetFraction = .5; targetLabel = '50%';
  }else if(/one time constant|1\s*(?:×|\*|x)?\s*tau|τ/i.test(text)){
    targetFraction = 1 - Math.exp(-1); targetLabel = 'one time constant';
  }
  if(targetFraction!==null && (targetFraction<=0 || targetFraction>=1)){
    return {status:'clarify',reason:'invalid-fraction',
      message:'The charge fraction must be greater than 0% and less than 100%. What percentage should I use?',
      original:{resistance:resistance.original,capacitance:capacitance.original},findings:qs};
  }
  const timeToTarget = targetFraction===null ? null : -tau * Math.log(1 - targetFraction);
  const secondsTo90 = tau * Math.log(10);

  const result = {
    status:'ok',
    inputs:{
      resistance:{original:resistance.original,value:resistance.value,unit:resistance.unit,si:round(R)},
      capacitance:{original:capacitance.original,value:capacitance.value,unit:capacitance.unit,si:round(C,12)}
    },
    normalized:{resistanceOhms:round(R),capacitanceFarads:round(C,12)},
    tauSeconds:round(tau,9),
    tauMs:round(tau*1000,6),
    targetFraction,
    targetLabel,
    timeToTargetSeconds:timeToTarget===null?null:round(timeToTarget,9),
    timeToTargetMs:timeToTarget===null?null:fixed(timeToTarget*1000,2),
    secondsTo90:round(secondsTo90,9),
    millisecondsTo90:fixed(secondsTo90*1000,2),
    formula:'τ = R × C; t(f) = −τ ln(1 − f)',
    substitution:`τ = (${fmt(R)} Ω) × (${fmt(C,12)} F) = ${fmt(tau)} s` +
      (targetFraction===null?'':`; t(${targetLabel}) = −${fmt(tau)} s × ln(1 − ${targetFraction}) = ${fmt(timeToTarget)} s (${msText(timeToTarget*1000)} ms)`),
    rounding:'Time reported to 4 decimal places in milliseconds; SI values retained at 6 significant digits.',
    assumptions,
    hintOnly:hintsOnly,
    findings:qs,
    message:targetFraction===null
      ? `τ = R × C = ${fmt(tau)} s (${fixed(tau*1000,2)} ms).`
      : `τ = ${fmt(tau)} s; reaching ${targetLabel} takes ${msText(timeToTarget*1000)} ms.`
  };
  return result;
}

export function formatDurationSeconds(seconds){
  const s = Number(seconds);
  if(!Number.isFinite(s))return 'undefined';
  return Math.abs(s)<1 ? `${round(s*1000,4)} ms` : `${round(s,6)} s`;
}
