import {lookup} from './catalog.mjs';
import {apply,record} from './core.mjs';
import {rates} from './playback.mjs';
import {observe} from './observations.mjs';

const events=new Set(['open','play','pause','speed','seek','previous','next','edit','drag','typing','ask','reset','ended','hidden','tick','applied','stop','practice','library','restart','undo','select','clear-selection','pin','unpin','mark','restore-mark','remove-mark','return-mark','cancel-restore','restore-checkpoint','import-scene-file']);
const clients=new Map();
export function frame(input){
  const scene=lookup(input?.id);
  if(!scene||!record(input)||typeof input.session!=='string'||!/^[a-f0-9-]{36}$/.test(input.session)||
    !events.has(input.event)||!rates.includes(input.speed)||typeof input.playing!=='boolean'||
    !Number.isSafeInteger(input.seq)||input.seq<0||!Number.isSafeInteger(input.revision)||input.revision<0)throw Error('Invalid frame');
  const {id,session,seq,revision,playing,speed,event}=input;
  return {id,session,seq,revision,playing,speed,event,state:apply(scene,{},input.state)};
}
export function receive(input,waiting){
  const next=frame(input);
  const prior=clients.get(next.session);
  const latest=prior?.latest;
  const late=latest?.seq>=next.seq;
  const pending=next.event==='applied'?waiting?.get(input.ack):null;
  if(next.event==='applied'){
    if(!pending||pending.session!==next.session||pending.revision!==next.revision||
       next.seq<=pending.seq||pending.command.id!==next.id||pending.speed!==next.speed||
       (next.playing&&!pending.command.play)||
       Object.keys(pending.command.state).some(k=>pending.command.state[k]!==next.state[k]))return {accepted:false};
  }
  // Only automatic playback can overtake a pending confirmation. Never rewind the live frame.
  if(latest?.revision>next.revision||late&&(!pending||latest.seq===next.seq||
     latest.revision!==next.revision||latest.id!==next.id||!next.playing||
     !['tick','ended'].includes(latest.event)||latest.speed!==next.speed||
     Object.keys(next.state).some(k=>k==='t'?latest.state.t<next.state.t:latest.state[k]!==next.state[k])))
    return {accepted:false};
  let history=prior?.history||[];
  if(next.event==='open'||next.event==='reset')history=[];
  if(next.event!=='tick'){
    if(next.event===history.at(-1)?.event&&['edit','drag','seek'].includes(next.event))history=history.slice(0,-1);
    history=[...history,next].sort((a,b)=>a.seq-b.seq).slice(-8);
  }
  clients.delete(next.session);
  clients.set(next.session,{latest:late?latest:next,history,at:Date.now()});
  if(pending){
    waiting.delete(input.ack);
    pending.finish(next);
  }
  if(clients.size>64)clients.delete(clients.keys().next().value);
  return {accepted:true,seq:next.seq};
}
setInterval(()=>{for(const [key,client] of clients)if(Date.now()-client.at>900000)clients.delete(key)},60000).unref();
export function context(input,data){
  if(!input)return undefined;
  const current=frame(input);
  if(current.id!==data.id||current.revision!==data.revision||
    Object.keys(data.state).some(k=>data.state[k]!==current.state[k]))throw Error('Snapshot mismatch');
  const previous=clients.get(current.session);
  const recent=(previous?.history||[]).filter(e=>e.seq<current.seq).slice(-6);
  const last=recent.filter(e=>e.id===current.id&&e.event!=='ask').at(-1);
  const before=recent.filter(e=>e.id===current.id&&Object.keys(current.state).some(k=>e.state[k]!==current.state[k])).at(-1);
  return {speed:current.speed,playing:current.playing,interrupted:!!input.interrupted,
    lastAction:last?.event,recent:recent.map(e=>({lesson:e.id,event:e.event,progress:e.state.t,speed:e.speed,playing:e.playing})),
    previous:before?observe(lookup(before.id),before.state):undefined};
}
