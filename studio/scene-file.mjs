// Reproducible data-only scene file exchange. Only whitelisted scene fields
// are serialized; chat, notes, grades and source material never enter the file.
import {lookup} from './catalog.mjs';
import {defaults,apply,read} from './core.mjs';
import {rates} from './playback.mjs';

export const SCENE_FILE_FORMAT='vashisth-scene';
export const SCENE_FILE_VERSION=1;
const KEYS=['format','version','lessonId','params','t','rate'];

export function serializeSceneFile({lessonId,state,speed=1}={}){
  const scene=lookup(lessonId);
  if(!scene)throw Error('Unknown lesson');
  if(!rates.includes(speed))throw Error('Unsupported playback rate');
  const params={};
  for(const key of Object.keys(scene.params))params[key]=state[key];
  return {format:SCENE_FILE_FORMAT,version:SCENE_FILE_VERSION,lessonId:scene.id,params,t:state.t,rate:speed};
}

export function sceneFileText(options){return JSON.stringify(serializeSceneFile(options),null,2);}

export function previewSceneFile(input,{assessment=false}={}){
  if(assessment)return {ok:false,blocked:true,error:'Scene file import is disabled during assessments.'};
  const text=typeof input==='string'?input:JSON.stringify(input??null);
  if(text.length>4000)return {ok:false,error:'Scene file exceeds the size limit.'};
  let data;
  try{data=JSON.parse(text)}catch{return {ok:false,error:'Scene file is not valid JSON.'};}
  if(!data||typeof data!=='object'||Array.isArray(data))return {ok:false,error:'Scene file must be an object.'};
  if(Object.keys(data).some(k=>!KEYS.includes(k)))return {ok:false,error:'Scene file contains unsupported fields.'};
  if(data.format!==SCENE_FILE_FORMAT)return {ok:false,error:'Unknown scene file format.'};
  if(data.version!==SCENE_FILE_VERSION)return {ok:false,error:'Unsupported scene file version.'};
  const scene=lookup(data.lessonId);
  if(!scene)return {ok:false,error:'Scene file references an unknown lesson.'};
  if(!rates.includes(data.rate))return {ok:false,error:'Scene file playback rate is unsupported.'};
  if(!data.params||typeof data.params!=='object'||Array.isArray(data.params))
    return {ok:false,error:'Scene file parameters are missing.'};
  if(Object.keys(data.params).some(k=>!Object.hasOwn(scene.params,k)))
    return {ok:false,error:'Scene file has an unknown parameter.'};
  if(!Number.isFinite(data.t)||data.t<0||data.t>1)return {ok:false,error:'Scene file progress is invalid.'};
  let state;
  try{state=apply(scene,defaults(scene),{...data.params,t:data.t});}
  catch{return {ok:false,error:'Scene file values are outside lesson bounds.'};}
  const preview={lessonId:scene.id,title:scene.title,params:Object.fromEntries(Object.keys(scene.params).map(k=>[k,state[k]])),
    t:state.t,rate:data.rate,readout:read(scene,state),paused:true};
  return {ok:true,preview};
}

export function acceptSceneImport(preview,{assessment=false}={}){
  if(assessment)return {blocked:true,error:'Scene file import is disabled during assessments.'};
  if(!preview||!lookup(preview.lessonId))return {error:'Invalid scene preview.'};
  const scene=lookup(preview.lessonId);
  let state;
  try{state=apply(scene,defaults(scene),{...preview.params,t:preview.t});}
  catch{return {error:'Scene values did not validate.'};}
  return {ok:true,lessonId:scene.id,state,speed:preview.rate,paused:true,readout:read(scene,state)};
}
