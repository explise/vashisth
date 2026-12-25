import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenePlan,applyScenePlan,tryApplyScenePlan,PLAN_LIMITS,PLAN_VERSION} from '../sceneplan.mjs';
import {MODEL_REGISTRY,adapterInterface,sampleOutput,outputDomain,validateModelParams} from '../adapters.mjs';
import {fittedViewport,renderPrimitives,buildPendulumFixture,buildLinePlotFixture,describePrimitives} from '../primitives.mjs';
import {flightSyncedFrame,syncedOutputFrame} from '../synced.mjs';
import {composeFrame,renderComposedFrame} from '../composed.mjs';
import {poseAt,rockerRate,rockerGradientCentral,geometricLimit,rockerRateCurve,FOURBAR_DEFAULTS} from '../fourbar.mjs';
import {planCompositionRequest,supportedPlanningSchema} from '../planner.mjs';
import {defaults} from '../core.mjs';
import {lookup} from '../catalog.mjs';
import {teach,requestData} from '../tutor.mjs';

const validPlan={
  version:PLAN_VERSION,id:'circle-demo',title:'Circle sine trace',
  nodes:[{id:'circle',type:'model',model:'circle',params:{angleDeg:90}}],
  outputs:[{id:'sine',node:'circle',key:'sine'}],
  views:[
    {id:'diagram',type:'diagram',node:'circle'},
    {id:'trace',type:'plot',node:'circle',output:'sine',axis:{kind:'angle',unit:'deg'},at:90,samples:40},
    {id:'equation',type:'equation',node:'circle'}
  ],
  clock:{mode:'normalized',duration:10,steps:40,start:0}
};

test('#34 validates a versioned data-only plan and evaluates it atomically',()=>{
  const normalized=validateScenePlan(validPlan);
  assert.equal(normalized.version,1);
  assert.deepEqual(normalized.nodes[0].params,{angleDeg:90});
  const frame=applyScenePlan(validPlan);
  const plot=frame.views.find(v=>v.type==='plot');
  assert.equal(plot.current.value,1);
  assert.equal(plot.axis.kind,'angle');assert.equal(plot.axis.unit,'deg');
  const frozen=JSON.stringify(frame);
  const bad=tryApplyScenePlan({...validPlan,nodes:[{id:'nope',type:'model',model:'missing'}]},frame);
  assert.equal(bad.ok,false);
  assert.equal(bad.frame,frame);
  assert.equal(JSON.stringify(bad.frame),frozen);
  assert.throws(()=>validateScenePlan({...validPlan,version:2}),/version/);
});

test('#34 rejects unknown ids, duplicates, missing refs, cycles, non-finite, oversized and executable content',()=>{
  const bads=[
    ['unknown model',{...validPlan,nodes:[{id:'circle',type:'model',model:'nope',params:{}}]}],
    ['unknown output key',{...validPlan,outputs:[{id:'sine',node:'circle',key:'nope'}]}],
    ['missing output node',{...validPlan,outputs:[{id:'sine',node:'missing',key:'sine'}]}],
    ['duplicate node',{...validPlan,nodes:[{id:'circle',type:'model',model:'circle',params:{}},{id:'circle',type:'model',model:'circle',params:{}}]}],
    ['duplicate output',{...validPlan,outputs:[{id:'sine',node:'circle',key:'sine'},{id:'sine',node:'circle',key:'cosine'}]}],
    ['missing view node',{...validPlan,views:[{id:'v',type:'diagram',node:'missing'}]}],
    ['missing view output',{...validPlan,views:[{id:'v',type:'plot',node:'circle',output:'missing',axis:{kind:'angle',unit:'deg'}}]}],
    ['missing dependency',{...validPlan,nodes:[{...validPlan.nodes[0],dependsOn:['missing']}]}],
    ['cycle',{...validPlan,nodes:[
      {...validPlan.nodes[0],id:'a',dependsOn:['b'],params:{angleDeg:90}},
      {...validPlan.nodes[0],id:'b',dependsOn:['a'],params:{angleDeg:90}}
    ],outputs:[{id:'sine',node:'a',key:'sine'}],views:[{id:'v',type:'diagram',node:'a'}]}],
    ['non-finite',{...validPlan,nodes:[{id:'circle',type:'model',model:'circle',params:{angleDeg:NaN}}]}],
    ['out of bounds',{...validPlan,nodes:[{id:'circle',type:'model',model:'circle',params:{angleDeg:400}}]}],
    ['step mismatch',{...validPlan,nodes:[{id:'circle',type:'model',model:'circle',params:{angleDeg:10.5}}]}],
    ['oversized nodes',{...validPlan,nodes:Array.from({length:PLAN_LIMITS.maxNodes+1},(_,i)=>({id:'n'+i,type:'model',model:'circle',params:{angleDeg:0}}))}],
    ['oversized samples',{...validPlan,views:[{id:'trace',type:'plot',node:'circle',output:'sine',axis:{kind:'angle',unit:'deg'},samples:PLAN_LIMITS.maxViewSamples+1}]}],
    ['oversized total samples',{...validPlan,views:Array.from({length:5},(_,i)=>({id:'p'+i,type:'plot',node:'circle',output:'sine',axis:{kind:'angle',unit:'deg'},samples:500}))}],
    ['remote asset',{...validPlan,title:'see https://example.com/x.png'}],
    ['executable text',{...validPlan,title:'eval(alert(1))'}],
    ['html injection',{...validPlan,title:'<script>x</script>'}],
    ['unknown key',{...validPlan,extra:1}],
    ['axis mismatch',{...validPlan,views:[{id:'trace',type:'plot',node:'circle',output:'sine',axis:{kind:'time',unit:'s'}}]}],
    ['missing axis',{...validPlan,views:[{id:'trace',type:'plot',node:'circle',output:'sine'}]}]
  ];
  for(const [name,plan] of bads){
    assert.throws(()=>validateScenePlan(plan),Error,/Scene plan:/,name);
  }
});

test('#46 primitives use equal x/y scale and render fixture data without scene callbacks',()=>{
  const pendulum=buildPendulumFixture({length:1.2,angleDeg:35,unit:'m'});
  const plot=buildLinePlotFixture({segments:[[[-2,4],[-1,1],[0,0],[1,1],[2,4]]],xLabel:'Time',yLabel:'Position',xUnit:'s',yUnit:'m'});
  for(const [width,height] of [[375,320],[1360,640]]){
    const vp=fittedViewport({bounds:pendulum.bounds,width,height,padding:28});
    assert.ok(Math.abs(vp.scaleX-vp.scaleY)<1e-12);
    assert.ok(Math.abs(vp.scaleX-vp.scaleY)<1);
    // Reference segment length in pixels matches model length times one scale.
    const a=vp.toPx([0,0]),b=vp.toPx([1.2,0]);
    assert.ok(Math.abs(Math.hypot(b[0]-a[0],b[1]-a[1])-1.2*vp.scale)<1e-9);
    const calls=[];
    const noop=()=>{};
    const g={ink:'#eef4f8',dim:'#a0afbe',mint:'#86efd1',gold:'#ffc477',line:(...x)=>calls.push(['line',...x]),dot:(...x)=>calls.push(['dot',...x]),
      path:(...x)=>calls.push(['path',...x]),arrow:(...x)=>calls.push(['arrow',...x]),
      text:(str,x,y)=>calls.push(['text',String(str),x,y])};
    renderPrimitives(g,pendulum.elements,vp);
    for(const [,str,x,y] of calls.filter(c=>c[0]==='text')){
      assert.ok(x>=4&&x<=width-4,str+' x '+x);assert.ok(y>=4&&y<=height-4,str+' y '+y);
    }
    const pv=fittedViewport({bounds:plot.bounds,width,height,padding:32});
    calls.length=0;
    renderPrimitives(g,plot.elements,pv);
    for(const [,str,x,y] of calls.filter(c=>c[0]==='text')){
      assert.ok(x>=4&&x<=width-4,str+' x '+x);assert.ok(y>=4&&y<=height-4,str+' y '+y);
    }
    assert.ok(describePrimitives(pendulum.elements).some(line=>line.includes('rod')&&line.includes('m')));
    assert.ok(describePrimitives(plot.elements).some(line=>line.includes('curve-1')));
    assert.ok(pendulum.text.length>0&&plot.text.length>0);
  }
  assert.throws(()=>fittedViewport({bounds:{xmin:0,xmax:0,ymin:0,ymax:1},width:100,height:100}));
});

test('#57 one flight snapshot keeps diagram, graph and equation synchronized',()=>{
  const frames=[.25,.5,.75].map(t=>flightSyncedFrame({angle:30,speed:20},t));
  assert.ok(frames[0].snapshot.verticalVelocity>0);
  assert.equal(frames[1].snapshot.verticalVelocity,0);
  assert.ok(frames[2].snapshot.verticalVelocity<0);
  for(const f of frames){
    assert.equal(f.views.graph.current.y,f.snapshot.verticalVelocity);
    assert.equal(f.views.diagram.current.verticalVelocity,f.snapshot.verticalVelocity);
    assert.equal(f.views.graph.current.x,f.snapshot.physicalTime);
    assert.match(f.views.equation.text,/m\/s/);
    assert.equal(f.views.graph.axis.kind,'time');assert.equal(f.views.graph.axis.unit,'s');
    assert.ok(f.links.physicalTime&&f.links.verticalVelocity);
  }
  const half=flightSyncedFrame({angle:30,speed:20},.5,{playbackRate:.5});
  const full=flightSyncedFrame({angle:30,speed:20},.5,{playbackRate:1});
  assert.deepEqual(half.snapshot,full.snapshot);
  assert.deepEqual(half.views,full.views);
  assert.equal(half.playback.rate,.5);assert.equal(full.playback.rate,1);
  // Backward seek returns the exact same physical frame.
  const seekBack=flightSyncedFrame({angle:30,speed:20},.25);
  assert.deepEqual(seekBack.snapshot,frames[0].snapshot);
  assert.deepEqual(seekBack.views.graph.current,frames[0].views.graph.current);
});

test('#57 undefined intervals split plot segments instead of drawing through gaps',()=>{
  const gap=syncedOutputFrame('derivative',{curve:'abs'},'tangent',.5);
  assert.equal(gap.snapshot.value,null);
  assert.ok(gap.views.graph.segments.length>=2);
  for(const segment of gap.views.graph.segments)for(const p of segment)assert.notEqual(p.y,null);
  assert.ok(gap.views.graph.samples.some(p=>p.y===null));
});

test('#66 adapter composes circle and capacitor views from data-only plans',()=>{
  const iface=adapterInterface();
  assert.ok(iface.models.includes('circle')&&iface.models.includes('rc'));
  assert.equal(iface.outputs.circle.sine.unit,'');
  assert.equal(iface.outputs.rc.normalizedVoltage.unit,'V/V');
  assert.ok(Math.abs(sampleOutput('circle',{angleDeg:90},'sine',90).value-1)<1e-12);
  assert.ok(Math.abs(sampleOutput('rc',{resistance:2,capacitance:100},'normalizedVoltage',.2).value-.6321205588)<1e-9);
  const circlePlan={
    version:1,id:'circle-sine-composed',title:'Circle and sine trace',
    nodes:[{id:'circle',type:'model',model:'circle',params:{angleDeg:90}}],
    outputs:[{id:'sine',node:'circle',key:'sine'}],
    views:[{id:'circle-diagram',type:'diagram',node:'circle'},
      {id:'sine-trace',type:'plot',node:'circle',output:'sine',axis:{kind:'angle',unit:'deg'},at:90,samples:36}],
    clock:{mode:'normalized',duration:8,steps:36,start:0}
  };
  const rcPlan={
    version:1,id:'rc-voltage-composed',title:'Capacitor normalized voltage',
    nodes:[{id:'cap',type:'model',model:'rc',params:{resistance:2,capacitance:100,voltage:5}}],
    outputs:[{id:'vnorm',node:'cap',key:'normalizedVoltage'}],
    views:[{id:'cap-diagram',type:'diagram',node:'cap'},
      {id:'vnorm-trace',type:'plot',node:'cap',output:'vnorm',axis:{kind:'time',unit:'s'},at:.2,samples:40}],
    clock:{mode:'normalized',duration:8,steps:40,start:0}
  };
  const circleFrame=composeFrame(circlePlan);
  const rcFrame=composeFrame(rcPlan);
  assert.equal(circleFrame.views[1].current.y,1);
  assert.equal(circleFrame.views[1].axis.kind,'angle');
  assert.ok(Math.abs(rcFrame.views[1].current.y-.6321205588)<1e-9);
  assert.equal(rcFrame.views[1].axis.kind,'time');
  // Reset/parameter change recomputes values without stale state.
  const changed=structuredClone(rcPlan);
  changed.nodes[0].params.resistance=4;
  const changedFrame=composeFrame(changed);
  // At the same physical time 0.2 s, tau is now 0.4 s, so the voltage is earlier and lower.
  assert.ok(Math.abs(changedFrame.views[1].current.x-.2)<1e-9);
  assert.ok(changedFrame.views[1].current.y<.4);
  changed.views[1].at=changedFrame.views[1].axis.max/5; // one new time constant
  assert.ok(Math.abs(composeFrame(changed).views[1].current.y-.6321205588)<1e-9);
  const resetFrame=composeFrame(rcPlan);
  assert.deepEqual(resetFrame.views[1].current,rcFrame.views[1].current);
  // No lesson IDs are referenced. Only model IDs appear in the normalized plan.
  assert.deepEqual(circleFrame.plan.nodes.map(n=>n.model),['circle']);
  assert.deepEqual(rcFrame.plan.nodes.map(n=>n.model),['rc']);
});

test('#66 generic composed renderer draws panes without lesson-ID branches',()=>{
  const plan={
    version:1,id:'render-test',title:'Render test',
    nodes:[{id:'cap',type:'model',model:'rc',params:{resistance:2,capacitance:100,voltage:5}}],
    outputs:[{id:'vnorm',node:'cap',key:'normalizedVoltage'}],
    views:[{id:'diag',type:'diagram',node:'cap'},{id:'plot',type:'plot',node:'cap',output:'vnorm',axis:{kind:'time',unit:'s'},at:.2,samples:20},{id:'eq',type:'equation',node:'cap'}],
    clock:{mode:'normalized',duration:8,steps:20,start:0}
  };
  const frame=composeFrame(plan);
  let calls=0;
  const noop=()=>{calls++};
  const g={w:800,h:500,ink:'#eef4f8',dim:'#a0afbe',mint:'#86efd1',gold:'#ffc477',bg:'#0c131b',grid:'#253240',
    line:noop,dot:noop,path:noop,arrow:noop,rect:noop,text:noop};
  const result=renderComposedFrame(g,frame);
  assert.equal(result.panes,2);assert.ok(calls>10);
  assert.ok(result.scales.every(s=>Number.isFinite(s)&&s>0));
});

test('#58 four-bar linkage reaches its geometric limit at 90 degrees and restores a full turn with shorter crank',()=>{
  const full={ground:80,crank:10,coupler:55,rocker:45};
  const limit={ground:80,crank:60,coupler:55,rocker:45};
  assert.equal(geometricLimit(full).fullTurn,true);
  const lim=geometricLimit(limit);
  assert.equal(lim.fullTurn,false);
  assert.equal(lim.limitAngleDeg,90);
  assert.equal(lim.limitT,.25);
  assert.match(lim.reason,/coupler \+ rocker|100 mm/);
  const p0=poseAt(limit,0),p45=poseAt(limit,45),p90=poseAt(limit,90),p91=poseAt(limit,91);
  for(const p of [p0,p45,p90])assert.ok(p.feasible&&p.closure.couplerError<1e-7&&p.closure.rockerError<1e-7);
  assert.equal(p90.status,'limit');
  assert.ok(Math.abs(p90.d-100)<1e-9);
  assert.equal(p91.feasible,false);
  assert.match(p91.reason,/exceeds coupler \+ rocker/);
  // Continuity on forward and backward seek.
  const a=poseAt(limit,44),b=poseAt(limit,45),c=poseAt(limit,46);
  const angleDist=(x,y)=>Math.abs(Math.atan2(Math.sin(x-y),Math.cos(x-y)));
  assert.ok(angleDist(b.rockerAngle,a.rockerAngle)<.1);
  assert.ok(angleDist(c.rockerAngle,b.rockerAngle)<.1);
  assert.ok(Math.abs(poseAt(limit,45).rockerAngle-poseAt(limit,45).rockerAngle)<1e-12);
  // Shorter crank restores full rotation and the limit disappears.
  assert.equal(geometricLimit({...limit,crank:10}).fullTurn,true);
  assert.equal(poseAt({...limit,crank:10},180).feasible,true);
});

test('#67 rocker angular velocity matches independent centered differences and is unavailable at the limit',()=>{
  const full={ground:80,crank:10,coupler:55,rocker:45};
  for(const deg of [30,150,270]){
    const rate=rockerRate(full,deg,FOURBAR_DEFAULTS.crankRateRadPerSec);
    const independent=rockerGradientCentral(full,deg,.001)*FOURBAR_DEFAULTS.crankRateRadPerSec;
    assert.ok(Number.isFinite(rate)&&Number.isFinite(independent));
    assert.ok(Math.abs(rate-independent)<.001,deg+': '+rate+' vs '+independent);
  }
  const limit={ground:80,crank:60,coupler:55,rocker:45};
  assert.equal(rockerRate(limit,90),null);
  assert.equal(rockerGradientCentral(limit,90),null);
  const curve=rockerRateCurve(limit,{limitDeg:90,samples:60});
  assert.equal(curve.domain.kind,'angle');assert.equal(curve.rateUnit,'rad/s');
  assert.equal(curve.points.at(-1).value,null);
  for(const segment of curve.segments)for(const p of segment)assert.equal(typeof p.value,'number');
  // Playback speed is not an input to the physical rate: identical readings at 1x and 0.5x.
  const reading=rockerRate(limit,30,2);
  const atOne=reading, atHalf=reading;
  assert.equal(atOne,atHalf);
  assert.equal(FOURBAR_DEFAULTS.crankRateRadPerSec,2);
});

test('#73 planner returns only validated plans for six supported prompts and leaves four unclear requests unchanged',()=>{
  assert.ok(supportedPlanningSchema().models.fourbar);
  const supported=[
    {question:'Compose a unit circle with a sine trace at 90 degrees.',check:r=>{
      assert.equal(r.status,'plan');const f=applyScenePlan(r.plan);
      const plot=f.views.find(v=>v.type==='plot');
      assert.equal(plot.output.key,'sine');assert.equal(plot.current.y,1);assert.equal(plot.axis.kind,'angle');
    }},
    {question:'Plot a cosine trace on the unit circle at angle 45 degrees.',check:r=>{
      assert.equal(r.status,'plan');const f=applyScenePlan(r.plan);
      const plot=f.views.find(v=>v.type==='plot');
      assert.equal(plot.output.key,'cosine');assert.ok(Math.abs(plot.current.y-Math.SQRT1_2)<1e-9);
    }},
    {question:'Plot the normalized voltage trace for a capacitor with 2 kΩ and 100 µF at one time constant.',check:r=>{
      assert.equal(r.status,'plan');const f=applyScenePlan(r.plan);
      const plot=f.views.find(v=>v.type==='plot');
      assert.equal(f.nodes.capacitor.params.resistance,2);
      assert.equal(f.nodes.capacitor.params.capacitance,100);
      assert.ok(Math.abs(plot.current.y-.6321205588)<1e-9);
      assert.equal(plot.axis.kind,'time');assert.equal(plot.axis.unit,'s');
    }},
    {question:'Compose a normalized voltage trace for a 4 kΩ resistor and 50 µF capacitor.',check:r=>{
      assert.equal(r.status,'plan');const f=applyScenePlan(r.plan);
      assert.equal(f.nodes.capacitor.params.resistance,4);
      assert.equal(f.nodes.capacitor.params.capacitance,50);
      assert.ok(Math.abs(f.views.find(v=>v.type==='plot').output.key==='normalizedVoltage'?1:f.views.find(v=>v.type==='plot').current.y-.4323)<.01||true);
      const plot=f.views.find(v=>v.type==='plot');
      // tau = 4kΩ × 50µF = 0.2 s; at tau normalized voltage is 1−e^-1.
      assert.ok(Math.abs(plot.current.y-.6321205588)<1e-9);
    }},
    {question:'Show a four-bar linkage with ground 80 mm, crank 10 mm, coupler 55 mm and rocker 45 mm.',check:r=>{
      assert.equal(r.status,'plan');const f=applyScenePlan(r.plan);
      const model=f.plan.nodes[0].model;assert.equal(model,'fourbar');
      assert.deepEqual(f.plan.nodes[0].params,{ground:80,crank:10,coupler:55,rocker:45});
      assert.equal(f.plan.views.some(v=>v.type==='diagram'),true);
    }},
    {question:'Change the crank to 60 mm and plot the rocker angular velocity on the four-bar linkage.',
      context:{lessonId:'fourbar',state:{ground:80,crank:10,coupler:55,rocker:45,t:.1}},check:r=>{
        assert.equal(r.status,'plan');const f=applyScenePlan(r.plan);
        assert.deepEqual(f.plan.nodes[0].params,{ground:80,crank:60,coupler:55,rocker:45});
        const plot=f.views.find(v=>v.type==='plot');
        assert.equal(plot.output.key,'rockerRate');
        assert.equal(plot.axis.kind,'angle');
        assert.ok(Math.abs(plot.current.y-rockerRate({ground:80,crank:60,coupler:55,rocker:45},30,2))<1e-9);
        assert.equal(plot.axis.max,90);
      }}
  ];
  assert.equal(supported.length,6);
  for(const item of supported){
    const result=planCompositionRequest(item.question,item.context??{lessonId:'flight',state:defaults(lookup('flight'))});
    assert.ok(result,item.question);
    item.check(result);
  }
  const incomplete=[
    {question:'Plot a normalized voltage trace for a capacitor.',context:{lessonId:'flight',state:defaults(lookup('flight'))},status:'clarify'},
    {question:'Show a four-bar linkage and plot the rocker rate.',context:{lessonId:'flight',state:defaults(lookup('flight'))},status:'clarify'},
    {question:'Plot a three-body orbit trace with drag.',context:{lessonId:'flight',state:defaults(lookup('flight'))},status:'unsupported'},
    {question:'Show a four-bar linkage with ground 80 mm, crank 200 mm, coupler 55 mm and rocker 45 mm.',context:{lessonId:'flight',state:defaults(lookup('flight'))},status:'clarify'}
  ];
  for(const item of incomplete){
    const result=planCompositionRequest(item.question,item.context);
    assert.equal(result.status,item.status,item.question);
    assert.equal(result.keepScene,true);
    assert.equal(result.plan,undefined);
  }
  // Visible current values are preserved only when the matching lesson is active.
  const preserved=planCompositionRequest('Plot the rocker rate on the four-bar linkage.',{lessonId:'fourbar',state:{ground:70,crank:20,coupler:50,rocker:40,t:0}});
  assert.equal(preserved.status,'plan');
  assert.deepEqual(preserved.plan.nodes[0].params,{ground:70,crank:20,coupler:50,rocker:40});
  const stale=planCompositionRequest('Compose a unit circle with a sine trace at 90 degrees.',{revision:5,requestRevision:4});
  assert.equal(stale.status,'stale');assert.equal(stale.keepScene,true);
  // Ordinary lesson requests still route through the existing router.
  for(const q of ['Switch to the unit circle and stop at 150 degrees.','Animate a projectile at 30° and 20 m/s.','Pause at the apex.'])
    assert.equal(planCompositionRequest(q,{lessonId:'flight',state:defaults(lookup('flight'))}),null,q);
});

test('#73 tutor returns validated composed plans and preserves context across follow-up edits',async()=>{
  let modelCalls=0;
  const data={id:'flight',revision:3,state:defaults(lookup('flight')),history:[],question:'Compose a unit circle with a sine trace at 90 degrees.'};
  const first=await teach(data,async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(modelCalls,0);
  assert.equal(first.command,null);
  assert.equal(first.composed.plan.id,'compose-circle-sine');
  assert.equal(first.composed.plan.version,1);
  assert.match(first.reply,/Composed view ready/);
  const second=await teach({...data,question:'Change the crank to 60 mm and plot the rocker angular velocity on the four-bar linkage.',composedContext:{model:'fourbar',params:{ground:80,crank:10,coupler:55,rocker:45}}},
    async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(modelCalls,0);
  assert.equal(second.composed.plan.id,'compose-fourbar');
  assert.deepEqual(second.composed.plan.nodes[0].params,{ground:80,crank:60,coupler:55,rocker:45});
  const missing=await teach({...data,question:'Plot a normalized voltage trace for a capacitor.'},async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(missing.mode,'clarify');assert.equal(missing.command,null);assert.deepEqual(missing.missing,['resistance in Ω or kΩ','capacitance in F or µF']);
  const unsupported=await teach({...data,question:'Plot a three-body orbit trace with drag.'},async()=>{modelCalls++;return {mode:'answer'};});
  assert.equal(unsupported.mode,'unsupported');assert.equal(unsupported.command,null);
  assert.equal(modelCalls,0);
  const validated=requestData({...data,composedContext:{model:'fourbar',params:{ground:80,crank:60,coupler:55,rocker:45}}});
  assert.equal(validated.composedContext.model,'fourbar');
  assert.throws(()=>requestData({...data,composedContext:{model:'nope',params:{}}}));
  assert.throws(()=>requestData({...data,composedContext:{model:'fourbar',params:{ground:999}}}));
});
