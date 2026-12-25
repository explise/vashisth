// One reviewed adapter interface for model outputs, units and plot domains.
// Domain coordinates are physical units (degrees, seconds, x units); normalized
// playback progress is never silently treated as a physical coordinate.
import {poseAt,rockerRate,geometricLimit,FOURBAR_DEFAULTS} from './fourbar.mjs';

const DEG=Math.PI/180;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

function numericParam(label,min,max,step,value,unit=''){
  return {kind:'number',label,min,max,step,default:value,unit};
}

function makeDomain({kind,unit,min,max,label}){
  return {kind,unit,min,max,label};
}

export const MODEL_REGISTRY={
  circle:{
    id:'circle',title:'Unit circle',
    params:{angleDeg:numericParam('Angle',0,360,1,0,'°')},
    outputs:{
      sine:{label:'sin θ',unit:'',formula:'sin(θ)',
        domain:()=>makeDomain({kind:'angle',unit:'deg',min:0,max:360,label:'Angle θ'}),
        sample:(params,x)=>Math.sin(x*DEG)},
      cosine:{label:'cos θ',unit:'',formula:'cos(θ)',
        domain:()=>makeDomain({kind:'angle',unit:'deg',min:0,max:360,label:'Angle θ'}),
        sample:(params,x)=>Math.cos(x*DEG)}
    },
    diagram(params){
      const angle=params.angleDeg??0;
      const r=1;
      return [
        {id:'circle-ring',kind:'path',points:Array.from({length:65},(_,i)=>{const a=i/64*2*Math.PI;return [r*Math.cos(a),r*Math.sin(a)]}),color:'#a0afbe',width:1.5,unit:''},
        {id:'circle-radius',kind:'segment',from:[0,0],to:[r*Math.cos(angle*DEG),r*Math.sin(angle*DEG)],color:'#ffc477',width:2.2,unit:''},
        {id:'circle-point',kind:'joint',at:[r*Math.cos(angle*DEG),r*Math.sin(angle*DEG)],r:5,color:'#ffc477',label:angle+'°',unit:''}
      ];
    },
    equation:params=>`(cos θ, sin θ), θ = ${params.angleDeg??0}°`
  },
  rc:{
    id:'rc',title:'Charging capacitor',
    params:{
      resistance:numericParam('Resistance',1,10,.5,2,'kΩ'),
      capacitance:numericParam('Capacitance',20,200,10,100,'µF'),
      voltage:numericParam('Source',1,12,1,5,'V')
    },
    outputs:{
      normalizedVoltage:{label:'Normalized voltage V/Vs',unit:'V/V',formula:'1 − exp(−t/RC)',
        domain:params=>{
          const tau=(params.resistance*params.capacitance)/1000;
          return makeDomain({kind:'time',unit:'s',min:0,max:round(5*tau,6),label:'Physical time t'});
        },
        sample:(params,seconds)=>{
          const tau=(params.resistance*params.capacitance)/1000;
          if(!(seconds>=0))return null;
          return Number((-Math.expm1(-seconds/tau)).toPrecision(12));
        }},
      currentMilliAmps:{label:'Charging current',unit:'mA',formula:'(Vs/R) exp(−t/RC)',
        domain:params=>{
          const tau=(params.resistance*params.capacitance)/1000;
          return makeDomain({kind:'time',unit:'s',min:0,max:round(5*tau,6),label:'Physical time t'});
        },
        sample:(params,seconds)=>{
          const tau=(params.resistance*params.capacitance)/1000;
          if(!(seconds>=0))return null;
          return Number(((params.voltage/params.resistance)*Math.exp(-seconds/tau)).toPrecision(12));
        }}
    },
    diagram(params){
      const tau=(params.resistance*params.capacitance)/1000;
      return [
        {id:'rc-plate-a',kind:'segment',from:[-.5,.3],to:[.5,.3],color:'#86efd1',width:3,unit:'V/V'},
        {id:'rc-plate-b',kind:'segment',from:[-.5,-.3],to:[.5,-.3],color:'#86efd1',width:3,unit:'V/V'},
        {id:'rc-gap',kind:'label',at:[0,0],text:'τ = '+tau.toFixed(4)+' s',color:'#a0afbe',size:12,unit:'s'}
      ];
    },
    equation:params=>{
      const tau=(params.resistance*params.capacitance)/1000;
      return `Vc/Vs = 1 − exp(−t/RC), RC = ${tau} s`;
    }
  },
  flight:{
    id:'flight',title:'Projectile motion',
    params:{
      angle:numericParam('Launch angle',15,75,1,30,'°'),
      speed:numericParam('Launch speed',5,60,1,20,'m/s')
    },
    outputs:{
      verticalVelocity:{label:'Vertical velocity',unit:'m/s',formula:'vᵧ = v₀ sin θ − g t',
        domain:params=>{
          const duration=2*params.speed*Math.sin(params.angle*DEG)/9.81;
          return makeDomain({kind:'time',unit:'s',min:0,max:duration,label:'Physical time t'});
        },
        sample:(params,seconds)=>{
          const u=params.speed*Math.sin(params.angle*DEG);
          const duration=2*u/9.81;
          if(!(seconds>=0)||seconds>duration+1e-9)return null;
          const value=u-9.81*seconds;
          return Math.abs(value)<1e-10?0:Number(value.toPrecision(12));
        }},
      horizontalVelocity:{label:'Horizontal velocity',unit:'m/s',formula:'vₓ = v₀ cos θ',
        domain:params=>{
          const duration=2*params.speed*Math.sin(params.angle*DEG)/9.81;
          return makeDomain({kind:'time',unit:'s',min:0,max:duration,label:'Physical time t'});
        },
        sample:(params,seconds)=>{
          const duration=2*params.speed*Math.sin(params.angle*DEG)/9.81;
          if(!(seconds>=0)||seconds>duration+1e-9)return null;
          return Number((params.speed*Math.cos(params.angle*DEG)).toPrecision(12));
        }}
    },
    diagram(params){
      const angle=params.angle*DEG,u=params.speed*Math.sin(angle),g=9.81,duration=2*u/g,vx=params.speed*Math.cos(angle);
      const range=vx*duration,peak=u*u/(2*g);
      const points=Array.from({length:41},(_,i)=>{const t=duration*i/40;return [vx*t,u*t-.5*g*t*t];});
      return [
        {id:'flight-path',kind:'path',points,color:'#86efd1',width:2.5,unit:'m'},
        {id:'flight-ground',kind:'segment',from:[0,0],to:[range,0],color:'#a0afbe',width:1.2,unit:'m'},
        {id:'flight-apex',kind:'joint',at:[range/2,peak],r:4,color:'#ffc477',label:'apex '+peak.toFixed(2)+' m',unit:'m'}
      ];
    },
    equation:params=>`R = v₀² sin(2θ)/g, v₀ = ${params.speed} m/s, θ = ${params.angle}°`
  },
  fourbar:{
    id:'fourbar',title:'Four-bar linkage',
    params:{
      ground:numericParam('Ground',60,100,5,80,'mm'),
      crank:numericParam('Crank',10,60,1,10,'mm'),
      coupler:numericParam('Coupler',35,70,5,55,'mm'),
      rocker:numericParam('Rocker',35,60,5,45,'mm')
    },
    outputs:{
      rockerRate:{label:'Rocker angular velocity',unit:'rad/s',formula:'dφ/dt = crank rate × dφ/dθ',
        domain:params=>{
          const lim=geometricLimit(params);
          return makeDomain({kind:'angle',unit:'deg',min:0,max:lim.fullTurn?360:lim.limitAngleDeg,label:'Crank angle θ'});
        },
        sample:(params,deg)=>{
          const lim=geometricLimit(params);
          if(!lim.fullTurn&&deg>lim.limitAngleDeg+1e-9)return null;
          const rate=rockerRate(params,deg,FOURBAR_DEFAULTS.crankRateRadPerSec);
          return rate===null?null:Number(rate.toPrecision(12));
        }}
    },
    diagram(params){
      const pose=poseAt(params,params.crankAngleDeg??0);
      if(!pose.feasible)return [];
      const O2=[0,0],O4=[params.ground,0];
      return [
        {id:'ground-link',kind:'segment',from:O2,to:O4,color:'#7b8da0',width:2,dash:[5,4],unit:'mm'},
        {id:'ground-pivot-2',kind:'joint',at:O2,r:4,color:'#a0afbe',label:'O₂',unit:'mm'},
        {id:'ground-pivot-4',kind:'joint',at:O4,r:4,color:'#a0afbe',label:'O₄',unit:'mm'},
        {id:'crank',kind:'segment',from:O2,to:pose.crankTip,color:'#ffc477',width:3,unit:'mm'},
        {id:'coupler',kind:'segment',from:pose.crankTip,to:pose.rockerJoint,color:'#86efd1',width:3,unit:'mm'},
        {id:'rocker',kind:'segment',from:O4,to:pose.rockerJoint,color:'#b6a2ff',width:3,unit:'mm'},
        {id:'crank-joint',kind:'joint',at:pose.crankTip,r:5,color:'#ffc477',unit:'mm'},
        {id:'rocker-joint',kind:'joint',at:pose.rockerJoint,r:5,color:'#86efd1',unit:'mm'}
      ];
    },
    equation:params=>`closed quadrilateral · physical crank rate ${FOURBAR_DEFAULTS.crankRateRadPerSec} rad/s`
  },
  derivative:{
    id:'derivative',title:'Derivative graph',
    params:{
      curve:{kind:'choice',label:'Curve',choices:['square','abs'],default:'square'},
      x:numericParam('Point x',-2,2,.01,.5,'')
    },
    outputs:{
      tangent:{label:'Tangent slope',unit:'',formula:'f′(x)',
        domain:()=>makeDomain({kind:'x',unit:'',min:-2,max:2,label:'Input x'}),
        sample:(params,x)=>{
          if(params.curve==='square')return Number((2*x).toPrecision(12));
          if(params.curve==='abs')return Math.abs(x)<1e-12?null:Math.sign(x);
          return null;
        }}
    },
    equation:params=>params.curve==='abs'?'|x|: slope −1 left of 0, +1 right of 0, undefined at 0':'x²: slope 2x'
  }
};

function round(v,digits=6){return Number(v.toPrecision(digits));}

export const MODEL_IDS=Object.keys(MODEL_REGISTRY);

export function modelParams(modelId){
  const model=MODEL_REGISTRY[modelId];
  if(!model)throw Error('Unknown model '+modelId);
  return Object.fromEntries(Object.entries(model.params).map(([key,spec])=>[key,spec.default]));
}

export function validateModelParams(modelId,params={}){
  const model=MODEL_REGISTRY[modelId];
  if(!model)throw Error('Unknown model '+modelId);
  if(!params||typeof params!=='object'||Array.isArray(params))throw Error('Params must be an object');
  for(const key of Object.keys(params))if(!Object.hasOwn(model.params,key))throw Error('Unknown parameter '+key+' for '+modelId);
  const normalized=modelParams(modelId);
  for(const [key,value] of Object.entries(params)){
    const spec=model.params[key];
    if(spec.kind==='choice'){
      if(!spec.choices.includes(value))throw Error('Invalid choice for '+key);
      normalized[key]=value;
    }else{
      if(typeof value!=='number'||!Number.isFinite(value))throw Error('Non-finite parameter '+key);
      if(value<spec.min-1e-12||value>spec.max+1e-12)throw Error('Parameter '+key+' outside bounds');
      const steps=(value-spec.min)/spec.step;
      if(Math.abs(steps-Math.round(steps))>1e-7)throw Error('Parameter '+key+' must use step '+spec.step);
      normalized[key]=Number(value.toFixed(8));
    }
  }
  return normalized;
}

export function outputDomain(modelId,outputKey,params){
  const model=MODEL_REGISTRY[modelId];
  const output=model?.outputs?.[outputKey];
  if(!output)throw Error('Unknown output '+outputKey+' for '+modelId);
  return output.domain(validateModelParams(modelId,params));
}

export function sampleOutput(modelId,params,outputKey,coordinate){
  const model=MODEL_REGISTRY[modelId];
  const output=model?.outputs?.[outputKey];
  if(!output)throw Error('Unknown output '+outputKey+' for '+modelId);
  const normalized=validateModelParams(modelId,params);
  if(typeof coordinate!=='number'||!Number.isFinite(coordinate))
    throw Error('Coordinate must be finite');
  const domain=output.domain(normalized);
  if(coordinate<domain.min-1e-9||coordinate>domain.max+1e-9)return {value:null,outOfDomain:true,unit:output.unit,label:output.label,domain,coordinate};
  const value=output.sample(normalized,coordinate);
  return {value:Number.isFinite(value)?value:null,unit:output.unit,label:output.label,domain,coordinate};
}

export function adapterInterface(){
  return {
    models:MODEL_IDS,
    outputs:Object.fromEntries(MODEL_IDS.map(id=>[id,Object.fromEntries(Object.entries(MODEL_REGISTRY[id].outputs).map(([key,out])=>[key,{label:out.label,unit:out.unit,formula:out.formula}]))]))
  };
}
