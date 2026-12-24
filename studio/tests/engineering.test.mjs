import test from 'node:test'
import assert from 'node:assert/strict'
import scenes,{charging,reactions,response,feedback} from '../scenes/engineering.mjs'

const close=(actual,expected,tol=1e-9)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<tol,
  'expected '+expected+', got '+actual)
function checks(prefix,cases){
  for(const [name,evaluate] of Object.entries(cases))test(prefix+' / '+name,evaluate)
}
const charge=(t,patch={})=>charging({resistance:2,capacitance:100,voltage:5,...patch},t)
checks('rc',{
  'starts empty':()=>close(charge(0).volts,0),
  'initial milliamps':()=>close(charge(0).mA,2.5),
  'kilo and micro convert to seconds':()=>close(charge(.2).tau,.2),
  'one tau voltage':()=>close(charge(.2).volts,3.1606027941427883),
  'one tau current':()=>close(charge(.2).mA,.9196986029286058),
  '90 percent point':()=>close(charge(Math.log(10)/5).volts,4.5),
  '90 percent time':()=>close(charge(Math.log(10)/5).time,.4605170185988092),
  'five tau voltage':()=>close(charge(1).volts,4.966310265004573),
  'highest tau':()=>close(charge(1,{resistance:10,capacitance:200}).time,10),
  'lowest tau':()=>close(charge(1,{resistance:1,capacitance:20}).time,.1),
  'double source doubles current':()=>close(charge(.7,{voltage:10}).mA,2*charge(.7).mA),
  'double resistance at same normalized instant':()=>close(charge(.6,{resistance:4}).mA,charge(.6).mA/2),
  'charging remains monotone':()=>assert.ok(charge(.1).volts<charge(.9).volts),
  'loop voltage conserved':()=>{const a=charge(.43,{resistance:7});close(a.mA*7+a.volts,5)},
  'charge never fully reaches source':()=>assert.ok(charge(1,{voltage:12}).volts<12)
})
const beam=(t,patch={})=>reactions({span:6,load:12,...patch},t)
checks('beam',{
  'left support carries load':()=>close(beam(0).left,12),
  'right support unloaded':()=>close(beam(0).right,0),
  'right support carries load':()=>close(beam(1).right,12),
  'zero left support moment':()=>close(beam(0).peak,0),
  'zero right support moment':()=>close(beam(1).peak,0),
  'third span position':()=>close(beam(1/3).position,2),
  'third span left':()=>close(beam(1/3).left,8),
  'third span right':()=>close(beam(1/3).right,4),
  'third span peak':()=>close(beam(1/3).peak,16),
  'midspan maximum':()=>close(beam(.5).peak,18),
  'quarter symmetry':()=>close(beam(.25).peak,beam(.75).peak),
  'equilibrium at arbitrary position':()=>{const a=beam(.37,{load:29});close(a.left+a.right,29)},
  'moment about pin':()=>close(beam(.73).right*6,12*beam(.73).position),
  'largest configured peak':()=>close(beam(.5,{load:30,span:12}).peak,90),
  'shortest span':()=>close(beam(.5,{load:1,span:2}).peak,.5)
})
const sweep=(r,damping=.2,natural=5)=>response({damping,natural},r/2.5)
checks('vibration',{
  'static gain':()=>close(sweep(0).magnification,1),
  'travel uses one scale across damping settings':()=>{
    const vibration=scenes.find(scene=>scene.id==='vibration')
    for(const w of [320,375,1360]){
      function travel(damping,t){
        const noop=()=>{}
        const widths=[]
        vibration.draw({w,h:320,line:noop,text:noop,path:noop,dot:noop,mint:'#86efd1',
          rect:(x,y,size)=>widths.push(size)
        },{damping,natural:5},t)
        return widths[0] // shaded travel, drawn before the mass
      }
      const baseline=travel(.25,0)
      assert.ok(baseline>0)
      close(travel(.25,.4),2*baseline)
      close(travel(.30,.4),5/3*baseline)
      const peak=travel(.05,sweep(0,.05).peak/2.5)
      assert.ok(peak>10*baseline && peak<w*.9-38)
    }
  },
  'static phase':()=>close(sweep(0).phase,0),
  'at natural frequency':()=>close(sweep(1).magnification,2.5),
  'quadrature':()=>close(sweep(1).phase,90),
  'damping halves peak at r one':()=>close(sweep(1,.4).magnification,1.25),
  'high damping at natural':()=>close(sweep(1,1).magnification,.5),
  'lowest damping at natural':()=>close(sweep(1,.05).magnification,10),
  'drive ceiling':()=>close(sweep(2.5,.3,20).frequency,50),
  'lag above natural':()=>assert.ok(sweep(1.5).phase>90),
  'lag below natural':()=>assert.ok(sweep(.5).phase<90),
  'no interior peak for large damping':()=>close(sweep(1,.8).peak,0),
  'peak vanishes at threshold':()=>close(sweep(1,Math.SQRT1_2).peak,0),
  'half-damped peak location':()=>close(sweep(0,.5).peak,Math.SQRT1_2),
  'half-damped peak amplitude':()=>close(sweep(Math.SQRT1_2,.5).magnification,2/Math.sqrt(3)),
  'critical damping closed form':()=>close(sweep(2,1).magnification,.2)
})
const loop=(gain,seconds)=>feedback({gain},seconds/8)
checks('control',{
  'starts at rest':()=>close(loop(5,0).value,0),
  'unit error initially':()=>close(loop(.25,0).error,1),
  'full sweep time':()=>close(feedback({gain:16},1).time,8),
  'overdamped monotonic':()=>assert.ok(loop(.25,6).value>loop(.25,2).value),
  'overdamped pole decomposition':()=>close(loop(.75,2).error,1.5*Math.exp(-1)-.5*Math.exp(-3)),
  'overdamped no overshoot':()=>close(loop(.25,8).overshoot,0),
  'critical one second':()=>close(loop(1,1).value,1-2/Math.E),
  'critical no overshoot':()=>close(loop(1,8).overshoot,0),
  'near critical from below':()=>close(loop(.999999999,1).value,loop(1,1).value),
  'near critical from above':()=>close(loop(1.000000001,1).value,loop(1,1).value),
  'oscillatory peak':()=>close(loop(5,Math.PI/2).value,1+Math.exp(-Math.PI/2)),
  'overshoot percent':()=>close(loop(5,0).overshoot,20.787957635076193),
  'peak error negative':()=>assert.ok(loop(5,Math.PI/2).error<0),
  'output plus error equals input':()=>{const a=loop(16,.74);close(a.error+a.value,1)},
  'successive peaks decay':()=>assert.ok(loop(2,Math.PI).value>loop(2,Math.PI*2).value)
})
for(const scene of scenes){
  test(scene.id+' / finite drawings and pointer boundaries',()=>{
    const noNan=(...args)=>args.flat(Infinity).forEach(v=>assert.ok(typeof v==='string'||Number.isFinite(v)))
    const mock={line:noNan,path:noNan,rect:noNan,arrow:noNan,dot:noNan,text:noNan,
      mint:'#86efd1',gold:'#ffc477',violet:'#b6a2ff',ink:'#eef4f8',dim:'#a0afbe',grid:'#253240',bg:'#0c131b'}
    for(const [w,h] of [[320,270],[1400,680]]){
      const g={...mock,w,h}
      for(const i of [1,2,4]){
        const s=Object.fromEntries(Object.entries(scene.params).map(([id,p])=>[id,p[i]]))
        for(const t of [0,.5,1]){
          scene.draw(g,s,t)
          assert.equal(Object.keys(scene.metrics(s,t)).length,3)
        }
        assert.equal(scene.drag(g,s,0,-1,20).t,0)
        assert.equal(scene.drag(g,s,0,w+1,20).t,1)
      }
    }
  })
}
