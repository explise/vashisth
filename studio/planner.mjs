// Planner for unfamiliar diagram/view requests. Only returns validated,
// data-only scene plans; standard lesson requests return null so the existing
// tutor router handles them unchanged.
import {validateModelParams,MODEL_REGISTRY} from './adapters.mjs';
import {validateScenePlan} from './sceneplan.mjs';
import {quantities} from './units.mjs';

const DEFAULT_CLOCK={mode:'normalized',duration:10,steps:60,start:0};

function planBase(id,title,nodes,outputs,views,clock=DEFAULT_CLOCK){
  return {version:1,id,title,nodes,outputs,views,clock};
}

function looksLikeComposition(question){
  return /\b(?:compose|trace|rocker|four[- ]bar|linkage|crank|normalized voltage|voltage trace|charging curve)\b/i.test(question);
}

function circleRequest(question){
  if(!/\bcircle\b|unit circle/i.test(question))return null;
  const wantsSine=/\bsine\b|\bsin\b/i.test(question);
  const wantsCosine=/\bcosine\b|\bcos\b/i.test(question);
  if(!wantsSine&&!wantsCosine)return null;
  if(!/\btrace\b|\bcompose\b|\bplot\b|\bgraph\b/i.test(question))return null;
  const angleMatch=question.match(/(?:at|angle(?: of)?|stop(?:ped)? at)\s*(?:to\s+)?(\d+(?:\.\d+)?)\s*(?:°|degrees?|deg)?/i)
    ??question.match(/(\d+(?:\.\d+)?)\s*(?:°|degrees?)/i);
  const angleDeg=angleMatch?Number(angleMatch[1]):0;
  const outputKey=wantsCosine&&!wantsSine?'cosine':'sine';
  const params={angleDeg};
  try{validateModelParams('circle',params);}catch(error){return {status:'clarify',message:error.message,keepScene:true};}
  const plan=planBase('compose-circle-'+outputKey,'Unit circle '+outputKey+' trace',
    [{id:'circle',type:'model',model:'circle',params}],
    [{id:outputKey,node:'circle',key:outputKey}],
    [{id:'circle-diagram',type:'diagram',node:'circle'},
     {id:outputKey+'-trace',type:'plot',node:'circle',output:outputKey,axis:{kind:'angle',unit:'deg',label:'Angle θ'},at:angleDeg,samples:72},
     {id:'circle-equation',type:'equation',node:'circle'}]);
  return validatePlan(plan);
}

function rcRequest(question,{lessonId,state}){
  if(!/\b(?:capacitor|rc circuit|charging circuit|normalized voltage)\b/i.test(question))return null;
  if(!/\b(?:normalized voltage|voltage trace|charging curve|compose|plot.*voltage|voltage.*plot)\b/i.test(question))return null;
  const qs=quantities(question);
  const rQ=qs.find(q=>q.dimension==='resistance');
  const cQ=qs.find(q=>q.dimension==='capacitance');
  const current=lessonId==='rc'&&state?{resistance:state.resistance,capacitance:state.capacitance,voltage:state.voltage}:null;
  const resistance=rQ?rQ.si/1000:(current?.resistance??null);
  const capacitance=cQ?cQ.si*1e6:(current?.capacitance??null);
  const voltage=current?.voltage??5;
  if(resistance===null||capacitance===null){
    const missing=[];
    if(resistance===null)missing.push('resistance in Ω or kΩ');
    if(capacitance===null)missing.push('capacitance in F or µF');
    return {status:'clarify',missing,message:`I need ${missing.join(' and ')} before drawing a normalized voltage trace.`,keepScene:true};
  }
  // Reject an obviously wrong unit (e.g. a current offered as capacitance).
  try{validateModelParams('rc',{resistance,capacitance,voltage});}
  catch(error){return {status:'clarify',message:error.message,keepScene:true};}
  const plan=planBase('compose-rc-voltage','Capacitor normalized voltage trace',
    [{id:'capacitor',type:'model',model:'rc',params:{resistance,capacitance,voltage}}],
    [{id:'normalized_voltage',node:'capacitor',key:'normalizedVoltage'}],
    [{id:'rc-diagram',type:'diagram',node:'capacitor'},
     {id:'voltage-trace',type:'plot',node:'capacitor',output:'normalized_voltage',axis:{kind:'time',unit:'s',label:'Physical time t'},
      at:rcCoordinate(question,resistance,capacitance),samples:90},
     {id:'rc-equation',type:'equation',node:'capacitor'}]);
  return validatePlan(plan);
}

function rcCoordinate(question,resistanceKOhm,capacitanceUf){
  const tauSeconds=(resistanceKOhm*capacitanceUf)/1000;
  if(/one time constant|1\s*(?:×|x|\*)?\s*tau|\btau\b|\bτ\b/i.test(question))return tauSeconds;
  const at=question.match(/at\s*(\d+(?:\.\d+)?)\s*(ms|s)\b/i);
  if(at){
    const seconds=Number(at[1])/(/^m/i.test(at[2])?1000:1);
    return Math.min(5*tauSeconds,Math.max(0,seconds));
  }
  return tauSeconds;
}

function fourbarLengths(question){
  const out={};
  for(const key of ['ground','crank','coupler','rocker']){
    const re=new RegExp('\\b'+key+'(?:\\s+length)?\\s*(?:to|=|:|of)?\\s*(\\d+(?:\\.\\d+)?)\\s*mm\\b','gi');
    const matches=[...question.matchAll(re)];
    if(matches.length)out[key]=Number(matches[matches.length-1][1]);
  }
  return out;
}

function fourbarRequest(question,{lessonId,state}){
  if(!/\b(?:four[- ]bar|linkage)\b/i.test(question))return null;
  if(/\b(?:three[- ]body|orbit|fluid|drag|friction)\b/i.test(question)&&!/\b(?:four[- ]bar|linkage)\b/i.test(question))
    return {status:'unsupported',message:'That mechanism model is unavailable; the current scene was left unchanged.',keepScene:true};
  const current=lessonId==='fourbar'&&state?{
    ground:state.ground,crank:state.crank,coupler:state.coupler,rocker:state.rocker
  }:null;
  const parsed=fourbarLengths(question);
  const params={...(current??{}),...parsed};
  const missing=['ground','crank','coupler','rocker'].filter(k=>params[k]===undefined);
  if(missing.length)
    return {status:'clarify',missing,
      message:`I need the missing linkage lengths in mm: ${missing.join(', ')}.`,keepScene:true};
  try{validateModelParams('fourbar',params);}
  catch(error){return {status:'clarify',message:error.message,keepScene:true};}
  const wantsRate=/\b(?:rocker(?:\s+angular)?\s+(?:rate|velocity)|angular velocity|rocker rate|θ|plot)\b/i.test(question);
  const outputs=wantsRate?[{id:'rocker_rate',node:'linkage',key:'rockerRate'}]:[];
  const views=[{id:'linkage-diagram',type:'diagram',node:'linkage'}];
  if(wantsRate){
    const lim=MODEL_REGISTRY.fourbar.outputs.rockerRate.domain(params);
    views.push({id:'rocker-rate-plot',type:'plot',node:'linkage',output:'rocker_rate',
      axis:{kind:'angle',unit:'deg',label:'Crank angle θ'},at:Math.min(30,lim.max),samples:120});
  }
  views.push({id:'linkage-equation',type:'equation',node:'linkage'});
  const plan=planBase('compose-fourbar',wantsRate?'Four-bar linkage and rocker rate':'Four-bar linkage',
    [{id:'linkage',type:'model',model:'fourbar',params}],outputs,views);
  return validatePlan(plan);
}

function validatePlan(plan){
  try{
    const validated=validateScenePlan(plan);
    return {status:'plan',plan:validated};
  }catch(error){
    return {status:'unsupported',message:error.message,keepScene:true};
  }
}

export function planCompositionRequest(question,context={}){
  const text=String(question??'');
  if(context.revision!==undefined&&context.requestRevision!==undefined&&context.requestRevision!==context.revision)
    return {status:'stale',message:'The lesson moved on; the request was not applied.',keepScene:true};
  if(!looksLikeComposition(text))return null;
  if(/\b(?:three[- ]body|orbit|fluid dynamics|drag force)\b/i.test(text)&&!/\b(?:four[- ]bar|linkage)\b/i.test(text))
    return {status:'unsupported',message:'That diagram model is unavailable; the current scene was left unchanged.',keepScene:true};
  const circle=circleRequest(text);
  if(circle)return circle;
  const rc=rcRequest(text,context);
  if(rc)return rc;
  const fourbar=fourbarRequest(text,context);
  if(fourbar)return fourbar;
  // A trace/plot request for a model we do not have.
  if(/\b(?:trace|plot|compose|diagram)\b/i.test(text))
    return {status:'unsupported',message:'No reviewed model supports that requested view; the current scene was left unchanged.',keepScene:true};
  return null;
}

export function supportedPlanningSchema(){
  return {
    version:1,
    models:Object.fromEntries(Object.entries(MODEL_REGISTRY).map(([id,m])=>[id,{
      params:m.params,outputs:m.outputs
    }])),
    viewTypes:['diagram','plot','equation'],
    axisKinds:['angle','time','x','progress','frequency']
  };
}
