// Shared versioned, data-only scene plan validator and evaluator.
// Same module runs in Node tests and in the browser; no executable strings,
// remote assets, generated code or lesson-specific renderer branches.
import {MODEL_REGISTRY,validateModelParams,outputDomain,sampleOutput} from './adapters.mjs';

export const PLAN_VERSION=1;
export const PLAN_LIMITS={
  maxNodes:12,maxOutputs:24,maxViews:8,maxString:160,maxViewSamples:500,maxTotalSamples:2000,maxClockSteps:500
};

const ID_RE=/^[a-z][a-z0-9_-]{0,31}$/;
const VIEW_TYPES=new Set(['diagram','plot','equation']);
const AXIS_KINDS=new Set(['angle','time','x','progress','frequency']);
const TOP_KEYS=new Set(['version','id','title','nodes','outputs','views','clock']);
const NODE_KEYS=new Set(['id','type','model','params','dependsOn','label']);
const OUTPUT_KEYS=new Set(['id','node','key','unit','label']);
const VIEW_KEYS=new Set(['id','type','node','output','at','label','samples','axis']);
const CLOCK_KEYS=new Set(['mode','duration','steps','start']);

const isPlain=value=>value!==null&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype;
const fail=(message)=>{throw Error('Scene plan: '+message);};
const checkKeys=(obj,allowed,where)=>{
  if(!isPlain(obj))fail(where+' must be an object');
  for(const key of Object.keys(obj))if(!allowed.has(key))fail('unknown key "'+key+'" in '+where);
};
const safeString=(value,where,{required=false}={})=>{
  if(value===undefined&&!required)return undefined;
  if(typeof value!=='string')fail(where+' must be a string');
  if(value.length>PLAN_LIMITS.maxString)fail(where+' exceeds length budget');
  if(required&&!value.trim())fail(where+' cannot be empty');
  if(/(?:https?:|data:|javascript:|file:)/i.test(value)||/[<>]|\beval\s*\(|\bFunction\s*\(|\bimport\s*\(|\brequire\s*\(|=>|\u0000/.test(value))
    fail(where+' contains executable text or a remote asset');
  return value;
};

export function validateScenePlan(input){
  checkKeys(input,TOP_KEYS,'plan');
  if(input.version!==PLAN_VERSION)fail('unsupported version');
  if(typeof input.id!=='string'||!ID_RE.test(input.id))fail('invalid plan id');
  const title=safeString(input.title,'title',{required:true});
  if(!Array.isArray(input.nodes)||input.nodes.length<1)fail('nodes must be a non-empty array');
  if(input.nodes.length>PLAN_LIMITS.maxNodes)fail('too many nodes');
  if(!Array.isArray(input.outputs))fail('outputs must be an array');
  if(input.outputs.length>PLAN_LIMITS.maxOutputs)fail('too many outputs');
  if(!Array.isArray(input.views)||input.views.length<1)fail('views must be a non-empty array');
  if(input.views.length>PLAN_LIMITS.maxViews)fail('too many views');

  const nodeIds=new Set(),nodes=[];
  for(const [i,raw] of input.nodes.entries()){
    checkKeys(raw,NODE_KEYS,'nodes['+i+']');
    if(typeof raw.id!=='string'||!ID_RE.test(raw.id))fail('invalid node id');
    if(nodeIds.has(raw.id))fail('duplicate node id '+raw.id);
    if(raw.type!=='model')fail('unsupported node type');
    if(typeof raw.model!=='string'||!Object.hasOwn(MODEL_REGISTRY,raw.model))fail('unknown model id '+raw.model);
    const model=MODEL_REGISTRY[raw.model];
    if(raw.params!==undefined&&!isPlain(raw.params))fail('params must be an object');
    let params;
    try{params=validateModelParams(raw.model,raw.params??{});}catch(error){fail(error.message);}
    const dependsOn=raw.dependsOn??[];
    if(!Array.isArray(dependsOn))fail('dependsOn must be an array');
    const seenDeps=new Set();
    for(const dep of dependsOn){
      if(typeof dep!=='string')fail('dependency id must be a string');
      if(seenDeps.has(dep))fail('duplicate dependency '+dep);
      seenDeps.add(dep);
    }
    const label=safeString(raw.label,'node label');
    nodes.push({id:raw.id,type:'model',model:raw.model,params,dependsOn:dependsOn.slice(),
      ...(label!==undefined?{label}:{})});
    nodeIds.add(raw.id);
    if(!model)fail('unknown model');
  }
  // Reference existence and cycle checks across nodes.
  for(const node of nodes)for(const dep of node.dependsOn){
    if(!nodeIds.has(dep))fail('missing dependency node '+dep);
    if(dep===node.id)fail('cycle on node '+dep);
  }
  const state=new Map();
  const visit=id=>{
    const mark=state.get(id);
    if(mark==='done')return;
    if(mark==='visiting')fail('dependency cycle involving '+id);
    state.set(id,'visiting');
    const node=nodes.find(n=>n.id===id);
    for(const dep of node.dependsOn)visit(dep);
    state.set(id,'done');
  };
  for(const node of nodes)visit(node.id);

  const nodeByIndex=new Map(nodes.map(n=>[n.id,n]));
  const outputIds=new Set(),outputs=[];
  for(const [i,raw] of input.outputs.entries()){
    checkKeys(raw,OUTPUT_KEYS,'outputs['+i+']');
    if(typeof raw.id!=='string'||!ID_RE.test(raw.id))fail('invalid output id');
    if(outputIds.has(raw.id))fail('duplicate output id '+raw.id);
    if(typeof raw.node!=='string'||!nodeIds.has(raw.node))fail('output references missing node');
    const node=nodeByIndex.get(raw.node);
    const spec=MODEL_REGISTRY[node.model].outputs[raw.key];
    if(typeof raw.key!=='string'||!spec)fail('unknown output '+raw.key+' for model '+node.model);
    if(raw.unit!==undefined&&raw.unit!==spec.unit)fail('output unit mismatch for '+raw.key);
    const label=raw.label===undefined?undefined:safeString(raw.label,'output label');
    outputs.push({id:raw.id,node:raw.node,key:raw.key,unit:spec.unit,label:label??spec.label});
    outputIds.add(raw.id);
  }

  const viewIds=new Set(),views=[];let totalSamples=0;
  for(const [i,raw] of input.views.entries()){
    checkKeys(raw,VIEW_KEYS,'views['+i+']');
    if(typeof raw.id!=='string'||!ID_RE.test(raw.id))fail('invalid view id');
    if(viewIds.has(raw.id))fail('duplicate view id '+raw.id);
    if(!VIEW_TYPES.has(raw.type))fail('unknown view type '+raw.type);
    if(typeof raw.node!=='string'||!nodeIds.has(raw.node))fail('view references missing node');
    if(raw.output!==undefined&&(typeof raw.output!=='string'||!outputIds.has(raw.output)))fail('view references missing output');
    const out=raw.output!==undefined?outputs.find(o=>o.id===raw.output):null;
    if(raw.type==='plot'){
      if(!out)fail('plot view needs an output');
      if(out.node!==raw.node)fail('plot output belongs to another node');
    }
    if(raw.type==='equation'&&raw.output!==undefined&&out.node!==raw.node)fail('equation output belongs to another node');
    if(raw.at!==undefined&&(typeof raw.at!=='number'||!Number.isFinite(raw.at)))fail('view at must be finite');
    if(raw.samples!==undefined){
      if(!Number.isInteger(raw.samples)||raw.samples<2||raw.samples>PLAN_LIMITS.maxViewSamples)fail('view samples outside budget');
      totalSamples+=raw.samples;
    }else if(raw.type==='plot')totalSamples+=input.clock?.steps??20;
    let axis;
    if(raw.axis!==undefined){
      checkKeys(raw.axis,new Set(['kind','unit','label']),'view axis');
      if(!AXIS_KINDS.has(raw.axis.kind))fail('unknown axis kind');
      if(typeof raw.axis.unit!=='string'||raw.axis.unit.length>24)fail('invalid axis unit');
      const label=safeString(raw.axis.label,'axis label');
      axis={kind:raw.axis.kind,unit:raw.axis.unit,...(label!==undefined?{label}:{})};
    }
    if(raw.type==='plot'){
      if(!axis)fail('plot view must declare axis semantics');
      if(out){
        const node=nodeByIndex.get(raw.node);
        const domain=outputDomain(node.model,out.key,node.params);
        if(axis.kind!==domain.kind||axis.unit!==domain.unit)
          fail('plot axis kind/unit must match the output domain');
      }
    }
    const label=raw.label===undefined?undefined:safeString(raw.label,'view label');
    views.push({id:raw.id,type:raw.type,node:raw.node,
      ...(raw.output!==undefined?{output:raw.output}:{}),
      ...(raw.at!==undefined?{at:raw.at}:{}),
      ...(raw.samples!==undefined?{samples:raw.samples}:{}),
      ...(axis?{axis}:{}),...(label!==undefined?{label}:{})});
    viewIds.add(raw.id);
  }
  if(totalSamples>PLAN_LIMITS.maxTotalSamples)fail('sample budget exceeded');

  checkKeys(input.clock,CLOCK_KEYS,'clock');
  const clock=input.clock;
  if(!['normalized','physical'].includes(clock.mode))fail('unknown clock mode');
  if(typeof clock.duration!=='number'||!Number.isFinite(clock.duration)||clock.duration<=0||clock.duration>120)fail('invalid clock duration');
  if(!Number.isInteger(clock.steps)||clock.steps<1||clock.steps>PLAN_LIMITS.maxClockSteps)fail('clock steps outside budget');
  if(typeof clock.start!=='number'||!Number.isFinite(clock.start)||clock.start<0||clock.start>1)fail('invalid clock start');
  return {version:PLAN_VERSION,id:input.id,title,nodes,outputs,views,
    clock:{mode:clock.mode,duration:clock.duration,steps:clock.steps,start:clock.start}};
}

// Evaluate views from the normalized plan. Pure and deterministic.
export function applyScenePlan(input){
  const plan=validateScenePlan(input);
  const nodes={};
  for(const node of plan.nodes){
    const model=MODEL_REGISTRY[node.model];
    const params={...node.params};
    nodes[node.id]={id:node.id,model:node.model,params,title:model.title,
      outputs:Object.fromEntries(Object.entries(model.outputs).map(([key,out])=>[key,{
        label:out.label,unit:out.unit,formula:out.formula,domain:outputDomain(node.model,key,params)
      }]))};
  }
  const outputs=plan.outputs.map(out=>({...out}));
  const views=plan.views.map(view=>{
    const node=nodes[view.node];
    if(view.type==='diagram'){
      const elements=MODEL_REGISTRY[node.model].diagram?.(node.params)??[];
      return {...view,elements};
    }
    if(view.type==='equation'){
      return {...view,text:MODEL_REGISTRY[node.model].equation?.(node.params)??''};
    }
    const output=outputs.find(o=>o.id===view.output);
    const spec=output?output:null;
    if(!spec)fail('missing output for plot');
    const nodeModel=MODEL_REGISTRY[node.model];
    const outSpec=nodeModel.outputs[spec.key];
    const domain=outSpec.domain(node.params);
    const axis={...view.axis,min:domain.min,max:domain.max,label:view.axis.label??domain.label};
    if(view.at!==undefined&&(view.at<domain.min-1e-9||view.at>domain.max+1e-9))
      fail('view at is outside the output domain');
    const count=view.samples??Math.min(plan.clock.steps,PLAN_LIMITS.maxViewSamples);
    const samples=[],segments=[];let current=[];
    for(let i=0;i<=count;i++){
      const coordinate=domain.min+(domain.max-domain.min)*i/count;
      const sampled=sampleOutput(node.model,node.params,spec.key,coordinate);
      const point={x:coordinate,y:sampled.value};
      samples.push(point);
      if(sampled.value===null){
        if(current.length>=2)segments.push(current);
        current=[];
      }else current.push(point);
    }
    if(current.length>=2)segments.push(current);
    const at=view.at??domain.min;
    const currentSample=sampleOutput(node.model,node.params,spec.key,at);
    return {...view,output:spec,axis,samples,segments,
      current:{x:at,y:currentSample.value,value:currentSample.value,unit:spec.unit,label:spec.label}};
  });
  return {version:plan.version,id:plan.id,title:plan.title,plan,nodes,outputs,views,clock:plan.clock};
}

// Failure leaves the caller's previous frame untouched.
export function tryApplyScenePlan(input,previousFrame=null){
  try{
    return {ok:true,frame:applyScenePlan(input),previousFrame};
  }catch(error){
    return {ok:false,error:error.message,frame:previousFrame};
  }
}
