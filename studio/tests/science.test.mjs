import {test} from 'node:test'
import assert from 'node:assert/strict'
import scenes from '../scenes/science.mjs'
import {transport} from '../playback.mjs'

const byId=id=>scenes.find(item=>item.id===id)
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' differs from '+b)
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const check=(id,name,fn)=>test(id+' / '+name,fn)

for(const [id,t,index,params] of [
  ['bayes',.25,13,{sensitivity:90,falseAlarm:5}],
  ['distribution',.2508,201,{dice:5,seed:17}]
])check(id,'step from the visible result after an off-grid seek',()=>{
  const scene=byId(id)
  const displayed=t=>{
    const result=scene.derive(params,t)
    return result.completed??result.defects/100
  }
  const step=(t,kind)=>transport(scene,{...params,t},{playing:true,speed:1},{kind}).state.t
  assert.equal(displayed(t),index)
  assert.equal(displayed(step(t,'next')),index+1)
  assert.equal(displayed(step(t,'previous')),index-1)
  assert.equal(displayed(step(step(t,'next'),'previous')),index)
  assert.equal(displayed(step(0,'previous')),0)
  assert.equal(displayed(step(1,'next')),scene.steps)
  assert.equal(displayed(step(1,'previous')),scene.steps-1)
})

check('logistic','growth tick matches initial negative rate to one decimal',()=>{
  const scene=byId('logistic'),s={capacity:200,initial:220,rate:.1}
  const labels=[]
  scene.draw({w:340,h:350,text:label=>labels.push(label),line(){},path(){},dot(){}},s,0)
  assert.equal(scene.metrics(s,0).Growth,'-2.2/yr')
  assert.ok(labels.includes('-2.2'))
})

for(const [label,heat,mass,fraction,temp] of [
  ['initial ice',0,1,0,0],['quarter melted',83.5,1,.25,0],
  ['half melted',167,1,.5,0],['three quarters melted',250.5,.5,.75,0],
  ['last ice',333.99,1,333.99/334,0],['fusion boundary',334,2,1,0],
  ['first degree',338.18,1,1,1],['liquid 5 °C',354.9,1,1,5],
  ['liquid 10 °C',375.8,2,1,10],['final temperature',417.6,3,1,20],
  ['half kilogram',167,.5,.5,0],['three kilograms',167,3,.5,0],
  ['tiny input',.01,1,.01/334,0],['one quarter degree',335.045,1,1,.25],
  ['last degree',413.42,1.5,1,19]
]){
  check('melt',label,()=>{
    const m=byId('melt').derive({mass},heat/417.6)
    close(m.temperature,temp)
    close(m.liquid,fraction)
    close(m.iceKg,mass*(1-fraction))
    close(m.heat,mass*heat)
  })
}

const grow=(initial,capacity,rate,years)=>byId('logistic').derive({capacity,initial,rate},years/20)
for (const [label,n,k,r,slope] of [
  ['small population',20,200,.1,1.8],['quarter capacity',200,800,.4,60],
  ['peak at half capacity',400,800,.4,80],['symmetric slope',600,800,.4,60],
  ['fixed point',800,800,.4,0],['above capacity',1000,800,.4,-100],
  ['rapid decline',1000,200,1,-4000],['low rate',600,1200,.1,30],
  ['maximum rate',600,1200,1,300],['one fifth capacity',100,500,.5,40]
])check('logistic',label,()=>{
  const a=grow(n,k,r,0)
  close(a.population,n)
  close(a.growth,slope)
})
check('logistic','exact midpoint',()=>close(grow(80,800,.4,Math.log(9)/.4).population,400))
check('logistic','equilibrium persists',()=>close(grow(800,800,.4,20).population,800))
check('logistic','no overshoot from above',()=>assert.ok(grow(1000,200,.1,20).population>200))
check('logistic','no overshoot from below',()=>assert.ok(grow(20,800,.1,20).population<800))
check('logistic','finite difference matches derivative',()=>{
  const f=t=>grow(80,800,.4,t)
  assert.ok(Math.abs(f(4).growth-(f(4.001).population-f(3.999).population)/.002)<1e-5)
})

for (const [name,prevalence,sensitivity,falseAlarm,tp,fp] of [
  ['no defects',0,90,5,0,500],['rare defects',1,90,5,90,495],
  ['more rare than false flags',2,90,5,180,490],['balanced batch',50,90,5,4500,250],
  ['perfect classifier',8,100,0,800,0],['all flagged',12,100,100,1200,8800],
  ['none flagged',12,0,0,0,0],['perfect on empty defect set',0,100,0,0,0],
  ['misses every defect',25,0,10,0,750],['only false alarms',50,0,100,0,5000],
  ['equal rates',14,20,20,280,1720],['same number of flags',10,90,10,900,900],
  ['one percent detection',1,1,1,1,99],['high detection',33,99,2,3267,134],
  ['near balanced',49,50,50,2450,2550]
])check('bayes',name,()=>{
  const s={sensitivity,falseAlarm}, t=prevalence/50
  const a=byId('bayes').derive(s,t)
  assert.equal(a.tp,tp)
  assert.equal(a.fp,fp)
  assert.equal(a.defects+a.good,10000)
  if(tp+fp) close(a.posterior,tp/(tp+fp))
  else {
    assert.equal(a.posterior,null)
    assert.equal(byId('bayes').metrics(s,t)['Defect given flag'],'Undefined')
  }
})

const rolls=(dice,n,seed=7)=>byId('distribution').derive({dice,seed},n/800)
for(const dice of [1,2,3,4,5,6,8,10,12]){
  check('distribution','exact mean and variance with n='+dice,()=>{
    const {law,counts,standardError}=rolls(dice,800)
    assert.equal(law.length,5*dice+1)
    close(sum(law),1)
    close(sum(law.map((p,i)=>p*(1+i/dice))),3.5)
    close(sum(law.map((p,i)=>p*(i/dice-2.5)**2)),35/(12*dice))
    close(standardError**2,35/(12*dice))
    assert.equal(sum(counts),800)
  })
}
check('distribution','empty run has no latest bin',()=>assert.equal(rolls(2,0).last,-1))
check('distribution','two dice triangular law',()=>close(rolls(2,1).law[5],1/6))
check('distribution','one trial lands in latest bin',()=>{
  const a=rolls(5,1)
  assert.equal(a.counts[a.last],1)
})
check('distribution','replay exact histogram',()=>assert.deepEqual(rolls(11,712),rolls(11,712)))
check('distribution','independent seeds change sample',()=>assert.notDeepEqual(rolls(3,50,5).counts,rolls(3,50,6).counts))
check('distribution','one step adds only the newest mean',()=>{
  const a=rolls(5,500), b=rolls(5,501)
  a.counts[b.last]++
  assert.deepEqual(a.counts,b.counts)
})
