import assert from 'node:assert/strict';
import { test } from 'node:test';

import { transport } from '../playback.mjs';

const scene = { steps: 4 };
const state = { x: 2, t: 0.5 };
const playback = { speed: 1, playing: false };

const playbackAt = (speed, playing) => ({ speed, playing });

test('returns the next state without mutating inputs', () => {
  const before = structuredClone({ scene, state, playback });
  const result = transport(scene, state, playback, { kind: 'next' });

  assert.deepEqual(result, {
    state: { x: 2, t: 0.75 },
    speed: 1,
    playing: false,
  });
  assert.deepEqual({ scene, state, playback }, before);
});

test('pause and play update playback without touching state', () => {
  assert.deepEqual(
    transport(scene, state, playbackAt(1, true), { kind: 'pause' }),
    { state: { x: 2, t: 0.5 }, speed: 1, playing: false },
  );
  assert.deepEqual(
    transport(scene, state, playback, { kind: 'play' }),
    { state: { x: 2, t: 0.5 }, speed: 1, playing: true },
  );
  assert.deepEqual(
    transport(scene, { x: 2, t: 1 }, playback, { kind: 'play' }),
    { state: { x: 2, t: 0 }, speed: 1, playing: true },
  );
});

test('restart plays from the beginning and keeps x and speed', () => {
  assert.deepEqual(
    transport(scene, state, playbackAt(2, false), { kind: 'restart' }),
    { state: { x: 2, t: 0 }, speed: 2, playing: true },
  );
});

test('next and previous step, pause, and clamp at the ends', () => {
  assert.deepEqual(
    transport(scene, state, playbackAt(1, true), { kind: 'next' }),
    { state: { x: 2, t: 0.75 }, speed: 1, playing: false },
  );
  assert.deepEqual(
    transport(scene, state, playbackAt(1, true), { kind: 'previous' }),
    { state: { x: 2, t: 0.25 }, speed: 1, playing: false },
  );
  assert.deepEqual(
    transport(scene, { x: 2, t: 1 }, playbackAt(1, true), { kind: 'next' }),
    { state: { x: 2, t: 1 }, speed: 1, playing: false },
  );
  assert.deepEqual(
    transport(scene, { x: 2, t: 0 }, playbackAt(1, true), {
      kind: 'previous',
    }),
    { state: { x: 2, t: 0 }, speed: 1, playing: false },
  );
});

test('seek validates [0, 1] and pauses playback', () => {
  for (const value of [0, 0.25, 1]) {
    assert.deepEqual(
      transport(scene, state, playbackAt(0.5, true), { kind: 'seek', value }),
      { state: { x: 2, t: value }, speed: 0.5, playing: false },
    );
  }
  for (const value of [-0.01, 1.01, Number.NaN]) {
    assert.throws(() =>
      transport(scene, state, playback, { kind: 'seek', value }),
    );
  }
});

test('speed accepts only 0.25, 0.5, 1, and 2', () => {
  for (const value of [0.25, 0.5, 1, 2]) {
    assert.deepEqual(
      transport(scene, state, playbackAt(1, true), { kind: 'speed', value }),
      { state: { x: 2, t: 0.5 }, speed: value, playing: true },
    );
  }
  for (const value of [0, 0.75, 3, Number.NaN]) {
    assert.throws(() =>
      transport(scene, state, playback, { kind: 'speed', value }),
    );
  }
});

test('rejects extra operation keys',()=>{
  assert.throws(()=>transport(scene,state,playback,{kind:'pause',extra:true}));
});

import {shortcut} from '../playback.mjs';
import {receive,context} from '../harness.mjs';
import {teach} from '../tutor.mjs';
import {randomUUID} from 'node:crypto';
const sample={id:'flight',revision:4,seq:1,session:randomUUID(),speed:.5,playing:true,event:'play',state:{t:.1,angle:30,speed:20}};
test('local shortcuts match whole commands only',()=>{
  assert.equal(shortcut('pause',1).kind,'pause');
  assert.equal(shortcut('Pause at the apex',1),null);
  assert.equal(shortcut('play at 0.5x',1).value,.5);
  assert.equal(shortcut('pause at 45%',1).value,.45);
  assert.equal(shortcut('रोक दो',1).kind,'pause');
});
test('the harness ignores older frames and separates tabs',()=>{
  const paused={...sample,seq:3,event:'pause',playing:false,state:{...sample.state,t:.3}};
  receive(sample);receive(paused);
  assert.equal(receive({...sample,seq:2}).accepted,false);
  const item={...paused,seq:4,event:'ask'};
  assert.equal(context(item,item).lastAction,'pause');
  assert.equal(context({...item,session:randomUUID()},item).recent.length,0);
  assert.throws(()=>context(item,sample));
  assert.throws(()=>receive({...sample,speed:0}));
  assert.throws(()=>receive({...sample,event:'fake'}));
});
test('acknowledged edit reaches tutor before explanation with actual playback',async()=>{
  let acknowledged=false;
  const data={...sample,question:'Switch to cosine with A at -2 at half speed',history:[],playback:{speed:1,playing:false}};
  const complete=async(_,input)=>{
    if(!input.task)return {mode:'simulate',scene:'derivative',patch:{curve:'cos',x:-2},speed:.5,play:true};
    assert.ok(acknowledged);
    assert.equal(input.lesson.derived.xA,-2);
    assert.equal(input.playback.speed,.5);
    assert.equal(input.playback.playing,false);
    return {reply:'Ready'};
  };
  await teach(data,complete,async command=>{
    acknowledged=true;
    return {...command,playing:false};
  });
});
test('invalid playback rate rejects entire parameter change',async()=>{
 const result=await teach({...sample,history:[],question:'demo'},async(_,input)=>input.task?{reply:'unsupported'}:
 {mode:'simulate',scene:'flight',patch:{angle:50},speed:4,play:true});
 assert.equal(result.command,null);
});
test('half-speed and half-progress are independent',async()=>{
 const state={angle:55,speed:20,t:.5};
 await teach({...sample,state,history:[],question:'Why is it here?',playback:{speed:.5,playing:false}},async(_,input)=>{
  if(!input.task)return {mode:'inspect'};
  assert.equal(input.lesson.derived.phase,'at apex');
  assert.equal(input.lesson.derived.elapsedSeconds,input.lesson.derived.apexSeconds);
  assert.equal(input.lesson.derived.velocityMetresPerSecond[1],0);
  return {reply:'At the apex.'};
 });
});
