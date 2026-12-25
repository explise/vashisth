// One local checkpoint for the current paused lesson. Stores only versioned
// scene fields; chat, drafts, source files, practice results and ids are excluded.
import {lookup} from './catalog.mjs';
import {defaults,apply,read} from './core.mjs';
import {rates} from './playback.mjs';

export const CHECKPOINT_KEY='vashisth.checkpoint.v1';
export const FORMAT_VERSION=1;
export const SCENE_VERSION='1';

function storageApi(storage){
  if(!storage)return {ok:false,get:()=>null,set:()=>false,remove:()=>false};
  let unavailable=false;
  return {
    get ok(){return !unavailable;},
    get(key){try{return storage.getItem(key)}catch{unavailable=true;return null}},
    set(key,value){try{storage.setItem(key,value);return true}catch{unavailable=true;return false}},
    remove(key){try{storage.removeItem(key);return true}catch{unavailable=true;return false}}
  };
}

export function serializeCheckpoint({lessonId,state,speed}={}){
  const scene=lookup(lessonId);
  if(!scene)throw Error('Unknown lesson');
  if(!rates.includes(speed))throw Error('Unsupported playback rate');
  const params={};
  for(const key of Object.keys(scene.params))params[key]=state[key];
  return {formatVersion:FORMAT_VERSION,sceneVersion:SCENE_VERSION,lessonId,
    params,t:state.t,rate:speed};
}

export function parseCheckpoint(input){
  let obj=input;
  if(typeof input==='string'){
    try{obj=JSON.parse(input)}catch{return {ok:false,error:'Malformed checkpoint JSON.'};}
  }
  if(!obj||typeof obj!=='object'||Array.isArray(obj))return {ok:false,error:'Malformed checkpoint.'};
  const allowed=['formatVersion','sceneVersion','lessonId','params','t','rate'];
  if(Object.keys(obj).some(k=>!allowed.includes(k)))return {ok:false,error:'Checkpoint contains unexpected fields.'};
  if(obj.formatVersion!==FORMAT_VERSION||obj.sceneVersion!==SCENE_VERSION)
    return {ok:false,error:'Unsupported checkpoint version.'};
  const scene=lookup(obj.lessonId);
  if(!scene)return {ok:false,error:'Checkpoint lesson is unavailable.'};
  if(!rates.includes(obj.rate))return {ok:false,error:'Checkpoint playback rate is unsupported.'};
  if(!obj.params||typeof obj.params!=='object'||Array.isArray(obj.params))
    return {ok:false,error:'Checkpoint parameters are missing.'};
  if(Object.keys(obj.params).some(k=>!Object.hasOwn(scene.params,k)))
    return {ok:false,error:'Checkpoint has an unknown parameter.'};
  if(!Number.isFinite(obj.t)||obj.t<0||obj.t>1)return {ok:false,error:'Checkpoint progress is invalid.'};
  let state;
  try{state=apply(scene,defaults(scene),{...obj.params,t:obj.t});}
  catch{return {ok:false,error:'Checkpoint values are outside lesson bounds.'};}
  return {ok:true,checkpoint:{formatVersion:FORMAT_VERSION,sceneVersion:SCENE_VERSION,
    lessonId:scene.id,params:{...state,t:undefined},t:state.t,rate:obj.rate},
    preview:{lessonId:scene.id,title:scene.title,params:Object.fromEntries(Object.keys(scene.params).map(k=>[k,state[k]])),
      t:state.t,rate:obj.rate,readout:read(scene,state),paused:true}};
}

export function createCheckpointStore({storage=globalThis.localStorage}={}){
  const api=storageApi(storage);
  return {
    available(){return api.ok;},
    save({lessonId,state,speed}){
      if(!api.ok)return {ok:false,persisted:false,reason:'Local storage is unavailable; nothing was saved.'};
      let payload;
      try{payload=serializeCheckpoint({lessonId,state,speed});}catch(error){return {ok:false,persisted:false,reason:error.message};}
      const ok=api.set(CHECKPOINT_KEY,JSON.stringify(payload));
      return ok?{ok:true,persisted:true,checkpoint:payload}:{ok:false,persisted:false,reason:'Local storage is unavailable; nothing was saved.'};
    },
    read(){
      if(!api.ok)return {ok:false,exists:false,error:'Local storage is unavailable.'};
      const raw=api.get(CHECKPOINT_KEY);
      if(raw===null||raw===undefined)return {ok:false,exists:false,error:'No checkpoint is saved on this device.'};
      const parsed=parseCheckpoint(raw);
      return parsed.ok?{...parsed,exists:true}:{ok:false,exists:true,error:parsed.error};
    },
    delete(){
      if(!api.ok)return {ok:false,deleted:false,reason:'Local storage is unavailable.'};
      const existed=api.get(CHECKPOINT_KEY)!==null;
      const ok=api.remove(CHECKPOINT_KEY);
      return {ok:ok&&api.ok,deleted:ok,existed};
    }
  };
}

// Explicit restore applies only validated checkpoint data, paused, and returns
// a fresh state while keeping the caller's chat untouched.
export function restoreCheckpoint(preview,{assessment=false}={}){
  if(assessment)return {ok:false,blocked:true,reason:'Checkpoint restore is disabled during assessments.'};
  if(!preview||!lookup(preview.lessonId))return {ok:false,error:'Invalid checkpoint preview.'};
  const scene=lookup(preview.lessonId);
  let state;
  try{state=apply(scene,defaults(scene),{...preview.params,t:preview.t});}
  catch{return {ok:false,error:'Checkpoint could not be validated.'};}
  return {ok:true,lessonId:scene.id,state,speed:preview.rate,paused:true,readout:read(scene,state)};
}
