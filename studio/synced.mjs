// Synchronized diagram, graph and equation produced from one model snapshot.
import {outputDomain,sampleOutput,MODEL_REGISTRY} from './adapters.mjs';
import {flightAt} from './scenes/physics.mjs';

function sampledSegments(modelId,params,key,domain,count=120){
  const samples=[],segments=[];let current=[];
  for(let i=0;i<=count;i++){
    const x=domain.min+(domain.max-domain.min)*i/count;
    const value=sampleOutput(modelId,params,key,x).value;
    samples.push({x,y:value});
    if(value===null){
      if(current.length>=2)segments.push(current);
      current=[];
    }else current.push({x,y:value});
  }
  if(current.length>=2)segments.push(current);
  return {samples,segments};
}

export function flightSyncedPlan(params,progress){
  const angle=params.angle??30,speed=params.speed??20;
  const domain=outputDomain('flight','verticalVelocity',{angle,speed});
  const t=Math.max(0,Math.min(1,progress));
  return {
    version:1,id:'flight-synced',title:'Projectile synchronized views',
    nodes:[{id:'flight',type:'model',model:'flight',params:{angle,speed}}],
    outputs:[{id:'vertical_velocity',node:'flight',key:'verticalVelocity'}],
    views:[
      {id:'flight-diagram',type:'diagram',node:'flight'},
      {id:'velocity-graph',type:'plot',node:'flight',output:'vertical_velocity',axis:{kind:'time',unit:'s',label:'Physical time t'},at:t*domain.max,samples:60},
      {id:'velocity-equation',type:'equation',node:'flight'}
    ],
    clock:{mode:'normalized',duration:9,steps:60,start:0}
  };
}

// One snapshot drives diagram marker, vertical-velocity curve and equation.
export function flightSyncedFrame(params,progress,{playbackRate=1}={}){
  const angle=params.angle??30,speed=params.speed??20;
  const domain=outputDomain('flight','verticalVelocity',{angle,speed});
  const t=Math.max(0,Math.min(1,progress));
  const physicalTime=t*domain.max;
  const vySample=sampleOutput('flight',{angle,speed},'verticalVelocity',physicalTime);
  const snapshot={angle,speed,progress:t,physicalTime,verticalVelocity:vySample.value,unit:'m/s'};
  const {vx,vy,time,range,peak,y,x}=flightAt({angle,speed},t);
  const diagramElements=[
    ...MODEL_REGISTRY.flight.diagram({angle,speed}),
    {id:'flight-marker',kind:'joint',at:[x,y],r:6,color:'#ffc477',label:'t = '+physicalTime.toFixed(2)+' s',labelDx:10,labelDy:-12,unit:'m'},
    {id:'flight-velocity',kind:'arrow',from:[x,y],to:[x+vx*.05,y+vy*.05],color:'#ffc477',width:2,unit:'m/s'}
  ];
  const graph=sampledSegments('flight',{angle,speed},'verticalVelocity',domain,120);
  const current={x:physicalTime,y:vySample.value,unit:'m/s'};
  const equation={text:`vᵧ = v₀ sin θ − g t = ${Number(vySample.value.toFixed(3))} m/s at t = ${physicalTime.toFixed(3)} s`};
  return {
    playback:{progress:t,rate:playbackRate},
    snapshot,
    views:{
      diagram:{elements:diagramElements,current:{x,y,progress:t,physicalTime,verticalVelocity:vySample.value}},
      graph:{axis:{...domain,label:'Physical time t'},output:{label:'Vertical velocity',unit:'m/s'},
        samples:graph.samples,segments:graph.segments,current},
      equation
    },
    // Direct links so a viewer can confirm all three views share one snapshot.
    links:{physicalTime:physicalTime===time,verticalVelocity:vySample.value===snapshot.verticalVelocity}
  };
}

// Generic synced output frame (used to verify gaps survive into plot segments).
export function syncedOutputFrame(modelId,params,outputKey,progress,{playbackRate=1}={}){
  const domain=outputDomain(modelId,outputKey,params);
  const t=Math.max(0,Math.min(1,progress));
  const coordinate=domain.min+(domain.max-domain.min)*t;
  const currentSample=sampleOutput(modelId,params,outputKey,coordinate);
  const graph=sampledSegments(modelId,params,outputKey,domain,120);
  return {
    playback:{progress:t,rate:playbackRate},
    snapshot:{modelId,params:{...params},outputKey,coordinate,value:currentSample.value,unit:currentSample.unit},
    views:{
      diagram:MODEL_REGISTRY[modelId].diagram?{elements:MODEL_REGISTRY[modelId].diagram(params)}:null,
      graph:{axis:{...domain,label:domain.label},output:{label:currentSample.label,unit:currentSample.unit},
        samples:graph.samples,segments:graph.segments,current:{x:coordinate,y:currentSample.value,unit:currentSample.unit}},
      equation:{text:MODEL_REGISTRY[modelId].equation?.(params)??''}
    }
  };
}
