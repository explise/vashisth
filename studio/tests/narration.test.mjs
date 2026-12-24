import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teach} from '../tutor.mjs';
import {lookup} from '../catalog.mjs';
import {observe} from '../observations.mjs';
import {groundedReply} from '../narration.mjs';

const current={id:'flight',revision:2,state:{angle:30,speed:20,t:0},history:[],playback:{speed:1,playing:false}};
const cases=[
  ['English','Pause here at half speed','It is playing at 2×.',['Rising toward the apex','At the apex','Descending after the apex']],
  ['Hindi','आधी गति पर रोक दो','यह शीर्ष पर नहीं है।',['शीर्ष की ओर','शीर्ष पर है','शीर्ष पार करके']],
  ['Hinglish','Half speed par pause karo','Apex par nahi hai.',['Apex ki taraf','Apex par hai','Apex ke baad']]
];
for(const [language,question,draft,expected] of cases){
  for(const [i,t] of [.25,.5,.75].entries()){
    test(language+' · check narration independently of flight routing at '+t*100+'%',async()=>{
      const data={...current,question};
      const plan={mode:'simulate',scene:'flight',patch:{angle:55,t},speed:.5,play:false};
      const result=await teach(data,async(_,input)=>input.task?{reply:draft}:plan,
        async command=>({...command,playing:false}));
      assert.equal(result.command.id,'flight');
      assert.equal(result.command.state.t,t);
      assert.ok(result.reply.includes(expected[i]));
      assert.ok(result.reply.includes('0.5× · '+t*100+'%'));
      assert.ok(result.reply.includes('55'));
      assert.ok(!result.reply.includes(draft));
      assert.equal(result.reply.includes('vᵧ = 0 m/s'),t===.5);
    });
  }
}
test('an unrelated explanation survives the correction, including mathematical coefficients',async()=>{
  const data={...current,question:'Explain this'};
  const explanation='The derivative of x² is 2x.';
  const result=await teach(data,async(_,input)=>input.task?{reply:'It is playing at 2×. '+explanation}:
    {mode:'simulate',scene:'derivative',patch:{curve:'square'},play:true},async command=>({...command,playing:false,speed:1}));
  assert.match(result.reply,/Paused · 1×/);
  assert.ok(result.reply.includes(explanation));
  assert.ok(!result.reply.includes('playing'));
});

const lesson=observe(lookup('flight'),{angle:55,speed:20,t:.5});
const frame={lesson,playback:{playing:false,speed:.5},question:'Why?'};
test('replace an incorrect complementary-angle comparison, preserve unrelated sentences',()=>{
  const draft='Compared to a 35° launch, it covers less horizontal distance. The 35° launch is complementary and gives the same range with a lower apex.';
  const reply=groundedReply(draft+' Air drag is neglected.',frame);
  assert.doesNotMatch(reply,/less horizontal distance/);
  assert.match(reply,/same range/);
  assert.match(reply,/38\.32 m/);
  assert.match(reply,/Air drag is neglected/);
});
test('ground incorrect phase and playback together, including a denied apex',()=>{
  const reply=groundedReply('At half speed you are not yet at the highest point. It is playing at 2x.',frame);
  assert.match(reply,/Paused · 0\.5× · 50%/);
  assert.match(reply,/At the apex/);
  assert.doesNotMatch(reply,/not yet|2x/);
});
test('pass through general answers and arithmetic',()=>{
  const reply='The horizontal velocity remains constant. Use 2 × 10 to double the speed.';
  assert.equal(groundedReply(reply,frame),reply);
  assert.equal(groundedReply('At the apex.',{}),'At the apex.');
});
test('keep a general principle distinct from a claim about the current frame',()=>{
  const principle='At the apex, horizontal velocity remains constant because gravity acts vertically.';
  assert.equal(groundedReply(principle,frame),principle);
});
test('compound flight edits use the requested angle, rate and progress across languages',async()=>{
  for(const question of [
    'प्रक्षेपण कोण ५५ डिग्री और प्लेबैक गति ०.५× करो, उड़ान के ७५% पर रोक दो और बताओ क्या अभी शीर्ष पर हैं?',
    'Launch angle 55 degrees aur playback speed 0.5× karo, flight ke 75% par pause karo aur batao kya abhi apex par hai?',
    'Set the launch angle to 55 degrees, playback speed to 0.5×, pause at 75% of flight and explain whether we are at the apex.'
  ]){
    const result=await teach({...current,question},async(_,input)=>{
      assert.ok(input.task);
      return {reply:'At the apex.'};
    });
    assert.deepEqual(result.command,{id:'flight',state:{angle:55,speed:20,t:.75},speed:.5,play:false});
    assert.match(result.reply,/vᵧ = -/);
  }
});
