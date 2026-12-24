import {count,record} from './core.mjs';
export const rates=[.25,.5,1,2];
export function transport(scene,state,playback,op){
  if(!record(op)||!Object.hasOwn(op,'kind')||Object.keys(op).some(k=>k!=='kind'&&k!=='value')
    || Object.hasOwn(op,'value')!==['speed','seek'].includes(op.kind))throw Error('Invalid playback operation');
  let {playing,speed}=playback;
  let {t}=state;
  switch(op.kind){
    case 'pause':playing=false;break;
    case 'play':if(t>=1)t=0;playing=true;break;
    case 'restart':t=0;playing=true;break;
    case 'next':
    case 'previous':{
      const n=Math.max(1,count(scene,state)),i=scene.stepIndex?.(t)??t*n;
      t=Math.min(1,Math.max(0,(op.kind==='next'?Math.floor(i+1e-8)+1:Math.ceil(i-1e-8)-1)/n));
      playing=false;break;
    }
    case 'seek':
      if(!Number.isFinite(op.value)||op.value<0||op.value>1)throw Error('Invalid position');
      t=op.value;playing=false;break;
    case 'speed':
      if(!rates.includes(op.value))throw Error('Invalid rate');
      speed=op.value;break;
    default:throw Error('Unknown playback operation');
  }
  return {state:{...state,t},playing,speed};
}
export function shortcut(question,speed){
  const q=question.trim().toLowerCase().replace(/[.!।]+$/,'').replace(/^please +/,'');
  const terms={pause:['pause','stop','pause it','pause animation','रुको','रोक दो','pause karo'],
    play:['resume','play','continue','play it','resume animation','चलाओ','play karo'],
    restart:['restart','replay','play from start','फिर से चलाओ'],
    next:['step','next step','step forward','one step forward'],previous:['back','previous step','step back','one step back']};
  for(const [kind,words] of Object.entries(terms))if(words.includes(q))return {kind};
  const seek=q.match(/^(?:go to|seek to|pause at|jump to) (\d{1,3}(?:\.\d+)?)%$/);
  if(seek&&+seek[1]<=100)return {kind:'seek',value:+seek[1]/100};
  const rate=q.match(/^(?:set speed to |speed |speed to |play at )?(0?\.25|0?\.5|1|2)[x×]$/);
  if(rate)return {kind:'speed',value:+rate[1],start:q.startsWith('play at')};
  if(['slower','slow down','slow it down','faster','speed up','speed it up'].includes(q))
    return {kind:'speed',value:Math.min(2,Math.max(.25,speed*(/fast|speed/.test(q)?2:.5)))};
  return null;
}
