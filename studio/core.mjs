// Browser and server share this schema and the scene's calculation functions.
export const record = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
export function defaults(scene) {
  return {...Object.fromEntries(Object.entries(scene.params).map(([k,p])=>[k,Array.isArray(p[1])?p[2]:p[4]])), t:scene.start??0};
}
export function apply(scene,state,patch){
  if(!record(patch)||!record(state)) throw Error('Expected a parameter object');
  const next={...state,...patch};
  for(const [key,val] of Object.entries(next)){
    if(key!=='t'&&!Object.hasOwn(scene.params,key)) throw Error('Unknown parameter '+key);
    const [,lo,hi]=key==='t'?['',0,1]:scene.params[key];
    if(key!=="t"&&!Array.isArray(lo)&&typeof val==="number"){const ticks=(val-lo)/scene.params[key][3]; if(Math.abs(ticks-Math.round(ticks))>1e-7)throw Error("Invalid increment");}
    if(Array.isArray(lo)?!lo.includes(val):!Number.isFinite(val)||val<lo||val>hi)
      throw Error('Outside lesson bounds: '+key);
  }
  if(!Object.hasOwn(next,'t')||Object.keys(scene.params).some(k=>!Object.hasOwn(next,k))) throw Error('Incomplete state');
  return next;
}
export function controls(scene,state){
  const {t,...s}=state;
  return {s,t};
}
export function read(scene,state){
  const {s,t}=controls(scene,state);
  return scene.metrics(s,t);
}
export function count(scene,state){
  return typeof scene.steps==='function'?scene.steps(controls(scene,state).s):scene.steps||20;
}
export function schema(scene){
  const fields=Object.fromEntries(Object.entries(scene.params).map(([k,[label,min,max,step,initial,unit]])=>
      [k,Array.isArray(min)?min:[min,max,unit||label,step]]));
  return [scene.id,scene.title,fields,scene.progress];
}
export function action(lessons,current,route){
  if(!record(route)||!['answer','inspect','unsupported','clarify','simulate'].includes(route.mode))throw Error('Unknown mode');
  if(route.mode!=='simulate'){
    if(Object.keys(route).length!==1)throw Error('Unexpected action');
    return null;
  }
  if(Object.keys(route).some(k=>!['mode','scene','patch','play'].includes(k))||typeof route.play!=='boolean')throw Error('Incomplete command');
  const scene=lessons.find(l=>l.id===route.scene);
  if(!scene)throw Error('Unavailable lesson');
  const same=current.id===scene.id;
  const base=same?current.state:defaults(scene);
  const state=apply(scene,base,route.patch);
  if(route.play&&!Object.hasOwn(route.patch,'t')&&(!same||state.t===1))state.t=0;
  return {id:scene.id,state,play:route.play};
}
