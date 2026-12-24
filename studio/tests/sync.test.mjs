import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {context,receive} from '../harness.mjs';

function edit(){
  const state={angle:55,speed:20,t:0};
  const applied={id:'flight',session:randomUUID(),revision:2,seq:4,event:'applied',ack:randomUUID(),
    speed:.5,playing:true,state};
  const confirmations=[];
  const waiting=new Map([[applied.ack,{session:applied.session,revision:2,seq:2,speed:.5,
    command:{id:'flight',state,play:true},finish:f=>confirmations.push(f)}]]);
  return {applied,waiting,confirmations};
}
for(const event of ['tick','ended']){
  test('a later '+event+' preserves a matching one-time confirmation and the newer frame',()=>{
    const {applied,waiting,confirmations}=edit();
    const later={...applied,seq:6,event,playing:event==='tick',state:{...applied.state,t:event==='tick'?.1:1}};
    assert.ok(receive(later).accepted);
    assert.ok(receive(applied,waiting).accepted);
    assert.equal(receive({...later,seq:5}).accepted,false);
    assert.equal(receive({...applied,seq:7},waiting).accepted,false);
    assert.equal(confirmations.length,1);
    assert.deepEqual(confirmations[0].state,applied.state);
    const ask={...later,event:'ask',seq:8};
    assert.deepEqual(context(ask,ask).recent.map(e=>e.event),event==='tick'?['applied']:['applied','ended']);
  });
}
test('the pending edit must match the tab, revision, command, speed and request order',()=>{
  const {applied,waiting,confirmations}=edit();
  for(const bad of [{session:randomUUID()},{revision:1},{seq:2},{ack:randomUUID()},{speed:2},
    {state:{...applied.state,angle:40}}])assert.equal(receive({...applied,...bad},waiting).accepted,false);
  assert.equal(confirmations.length,0);
  assert.ok(receive(applied,waiting).accepted);
  assert.equal(confirmations.length,1);
});
test('neither a manual pause nor a newer revision can be overwritten',()=>{
  for(const event of ['pause','tick']){
    const {applied,waiting,confirmations}=edit();
    receive({...applied,seq:5,event,revision:event==='pause'?2:3});
    assert.equal(receive(applied,waiting).accepted,false);
    assert.equal(confirmations.length,0);
  }
});
