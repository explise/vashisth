import test from 'node:test';
import assert from 'node:assert/strict';
import {apply, defaults} from '../core.mjs';

const scene = {id:'demo',params:{x:['Value',-2,2,.1,1,'m'],kind:['Kind',['a','b'],'a']},start:.3};
const initial = {x:1,kind:'a',t:.3};
const rejected = (patch) => {
  const before = {...initial};
  assert.throws(() => apply(scene, initial, patch));
  assert.deepEqual(initial, before);
};

test('defaults builds the flat start state', () => {
  assert.deepEqual(defaults(scene), initial);
});

test('apply merges valid values into a fresh state', () => {
  const next = apply(scene, initial, {x:-2,kind:'b',t:1});
  assert.deepEqual(next, {x:-2,kind:'b',t:1});
  assert.notEqual(next, initial);
  assert.deepEqual(initial, {x:1,kind:'a',t:.3});
  rejected({x:.25});
  assert.equal(apply(scene, initial, {t:0}).t, 0);
});

test('rejects unknown, inherited, missing, invalid and mixed patches', () => {
  for (const patch of [
    {nope:1}, {x:1,nope:1}, {toString:1}, {constructor:1},
    {x:undefined}, {x:NaN}, {x:Infinity}, {x:-2.01}, {x:2.01},
    {kind:'c'}, {kind:1}, {t:-.01}, {t:1.01}, {t:Infinity},
  ]) rejected(patch);
  assert.throws(() => apply(scene, initial));
});

test('rejects custom prototype with inherited patch properties', () => {
  const patch = Object.create({x:-2});
  patch.kind = 'b';
  rejected(patch);
});

test('rejects non-object patches without mutation', () => {
  for (const patch of [null, undefined, true, 1, 'x', [], () => {}]) rejected(patch);
});
