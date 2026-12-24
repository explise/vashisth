// Each cursor addresses a reproducible physical state or a fixed sample prefix.
const clamp = x => Math.min(1, Math.max(0, x))
const fixed = (n,d=1) => String(+n.toFixed(d))
const pct = n => fixed(n*100,2)+'%'
const cursor = (g,x,y) => {
  g.dot(x,y,9,g.bg)
  g.dot(x,y,6,g.gold)
}
const xAt = (g,t) => 48+(g.w-76)*t
const drag = (g,s,t,x) => ({t:clamp((x-48)/(g.w-76))})
function axes(g,top,bottom,xt,yt) {
  for (const [f,str] of yt) {
    const y=bottom-f*(bottom-top)
    g.line(48,y,g.w-28,y,g.grid)
    g.text(str,40,y,g.dim,str.length>6?10:12,'right')
  }
  for(const [f,str] of xt){
    const x=xAt(g,f)
    g.line(x,top,x,bottom,g.grid)
    g.text(str,x,bottom+16,g.dim,12)
  }
}
function graph(g,pts,n,col) {
  g.path(pts,col+'66',2,[5,5])
  if(n>0) g.path(pts.slice(0,n+1),col,3)
}

const latent=334, cp=4.18, maxHeat=417.6
function meltAt({mass},t){
  const q=maxHeat*clamp(t)
  const liquid=Math.min(1,q/latent)
  return {heat:q*mass,liquid,temperature:Math.max(0,q-latent)/cp,iceKg:mass*(1-liquid)}
}
const melt={
  id:'melt',group:'Chemistry',title:'Melting ice',
  formula:'Q = mL + mcΔT  (after melting)',
  intro:'Heat pure ice from 0 °C at 1 atm, with no heat loss. Drag across the graph to change the energy supplied.',
  questions:['Why is the temperature flat?','What changes if I double the mass?'],
  params:{mass:['Ice mass',0.5,3,0.5,1,'kg']},
  start:.44,steps:100,duration:12,progress:'Heat supplied',derive:meltAt,drag,
  metrics(s,t){
    const a=meltAt(s,t)
    return {'Heat':fixed(a.heat,2)+' kJ','Liquid':pct(a.liquid),'Temperature':fixed(a.temperature,2)+' °C'}
  },
  draw(g,s,t){
    const {w,h,ink,dim,mint,gold,blue,line,text,rect}=g
    const {liquid,temperature}=meltAt(s,t)
    const width=w-76, barH=Math.min(52,h*.12), top=h*.41, base=h-52
    const end=latent/maxHeat
    text('Ice  '+pct(1-liquid),48,20,blue,13,'left')
    text('Water  '+pct(liquid),w-28,20,mint,13,'right')
    rect(48,38,width,barH,blue+'44')
    rect(48,38,width*liquid,barH,mint+'88')
    // Texture density encodes phase without relying on color.
    for(let x=48+width*liquid+barH*.32;x<w-31;x+=10) line(x,38,x-barH*.32,38+barH,blue,1)
    for(let x=55;x<48+width*liquid-5;x+=11) g.dot(x,38+barH/2,1.8,mint)
    line(48+width*liquid,34,48+width*liquid,42+barH,ink,2)
    text('Temperature (°C)',48,top-18,dim,12,'left')
    axes(g,top,base,[0,.25,.5,.75,1].map(f=>[f,fixed(f*maxHeat*s.mass)]),[0,10,20].map(y=>[y/20,String(y)]))
    const corner=xAt(g,end), x=xAt(g,t), y=base-(base-top)*temperature/20
    line(corner,top,corner,base,blue,1,[4,5])
    text('All ice melted',corner-8,top+11,blue,12,'right')
    g.path([[48,base],[corner,base],[w-28,top]],mint+'77',2,[5,5])
    g.path([[48,base],[Math.min(corner,x),base],[x,y]],mint,3)
    line(x,y,x,base,gold,1.5,[4,4])
    cursor(g,x,y)
    text('Heat supplied (kJ)',w/2,h-11,dim,12)
  }
}

function growthAt({capacity,initial,rate},t){
  const years=20*clamp(t)
  const population=capacity/(1+(capacity/initial-1)*Math.exp(-rate*years))
  return {years,population,growth:rate*population*(1-population/capacity)}
}
const logistic={
  id:'logistic',group:'Ecology',title:'Logistic growth',
  formula:'dN/dt = rN(1 − N/K)',
  intro:'Explore a population with fixed carrying capacity K and no migration. Scrub through 20 years to compare population size and annual growth.',
  questions:['When is growth fastest?','What if we start above capacity?'],
  params:{capacity:['Capacity K',200,1200,100,800,''],initial:['Initial size',20,1000,20,80,''],rate:['Growth rate',.1,1,.05,.4,'/yr']},
  start:.28,steps:100,duration:14,progress:'Years elapsed',derive:growthAt,drag,
  metrics(s,t){
    const {years,population,growth}=growthAt(s,t)
    return {Time:fixed(years,2)+' yr',Population:fixed(population),Growth:fixed(growth)+'/yr'}
  },
  draw(g,s,t){
    const {w,h,mint,violet,gold,dim,line,text}=g
    const K=s.capacity,peak=s.rate*K/4, maxN=Math.max(s.initial,K)
    const top=38, bottom=h*.49, low=h-38, high=h*.49+46
    const N=n=>bottom-(bottom-top)*n/maxN
    const inc=s.initial<=K, scale=inc?peak:Math.abs(growthAt(s,0).growth)
    const delta=v=>inc?low-(low-high)*v/scale:high-(low-high)*v/scale
    text('Population',48,16,mint,13,'left')
    text('K = '+K,w-28,16,violet,13,'right')
    text('Change per year',48,bottom+22,gold,13,'left')
    axes(g,top,bottom,[],[[0,'0'],[K/maxN,String(K)]])
    axes(g,high,low,[0,5,10,15,20].map(y=>[y/20,y+' yr']),inc?[[0,'0'],[1,fixed(peak)]]:[[0,fixed(-scale)],[1,'0']])
    for(let i=0;i<=4;i++)line(xAt(g,i/4),top,xAt(g,i/4),bottom,g.grid)
    line(48,N(K),w-28,N(K),violet,1.5,[5,4])
    const size=[],change=[]
    for(let i=0;i<=200;i++){
      const a=growthAt(s,i/200),x=xAt(g,i/200)
      size.push([x,N(a.population)])
      change.push([x,delta(a.growth)])
    }
    graph(g,size,Math.floor(200*t),mint)
    graph(g,change,Math.floor(200*t),gold)
    const x=xAt(g,t), now=growthAt(s,t)
    line(x,top,x,bottom,dim,1,[3,4])
    line(x,high,x,low,dim,1,[3,4])
    cursor(g,x,N(now.population))
    cursor(g,x,delta(now.growth))
  }
}

const defectStep=t=>Math.round(clamp(t)*50)
function partsAt({sensitivity,falseAlarm},t){
  // The batch size and slider increments give integer counts at every step.
  const defects=defectStep(t)*100, good=10000-defects
  const tp=defects*sensitivity/100, fp=good*falseAlarm/100
  return {defects,good,tp,fp,posterior:tp+fp?tp/(tp+fp):null}
}
const bayes={
  id:'bayes',group:'Probability',title:'Bayes and base rates',
  formula:'P(defect | flag) = true flags / all flags',
  intro:'A factory screens 10,000 parts at fixed detection and false alarm rates. Drag right to increase the share of defective parts from 0% to 50%.',
  questions:['Why are so many flags false?','What if no parts are flagged?'],
  params:{sensitivity:['Detection',0,100,1,90,'%'],falseAlarm:['False alarms',0,100,1,5,'%']},
  start:.02,steps:50,stepIndex:defectStep,duration:16,progress:'Defect mix',derive:partsAt,
  drag(g,s,t,x){return {t:defectStep((x-24)/(g.w-48))/50}},
  metrics(s,t){
    const a=partsAt(s,t)
    return {'Defect rate':pct(a.defects/10000),Flags:String(a.tp+a.fp),'Defect given flag':a.posterior===null?'Undefined':pct(a.posterior)}
  },
  draw(g,s,t){
    const {w,h,mint,violet,ink,dim,line,text,rect}=g
    const {defects,good,tp,fp,posterior}=partsAt(s,t)
    const split=h*.23,join=h*.62,bar=h*.79
    text('10,000 parts',w/2,17,ink,15,'center',600)
    for(const [u,count,flag,rate,name,color] of [[.25,defects,tp,s.sensitivity,'Defective',mint],[.75,good,fp,s.falseAlarm,'Good',violet]]){
      const x=w*u
      g.path([[w/2,32],[w/2,split-20],[x,split-20],[x,split-9]],color,1.6)
      text(name+'  '+count,x,split+6,color,14,'center',600)
      line(x,split+22,x,(split+join)/2-10,color,1.5,[3,2])
      text(rate+'% flagged',x,(split+join)/2+2,dim,12)
      g.arrow(x,(split+join)/2+15,x,join-15,color,1.6)
      text((u<.5?'True':'False')+' flags  '+flag,x,join+2,color,13,'center',600)
    }
    text('Share of all flags',w/2,bar-14,ink,12)
    const b=Math.min(32,h*.07)
    rect(24,bar,w-48,b,g.grid)
    if(posterior!==null){
      const left=(w-48)*posterior
      rect(24,bar,left,b,mint)
      rect(24+left,bar,w-48-left,b,violet)
      text(pct(posterior)+' true',24,bar+b+17,mint,13,'left')
      text(pct(1-posterior)+' false',w-24,bar+b+17,violet,13,'right')
    }else text('No flags',w/2,bar+b+17,dim,13)
  }
}

// A finite convolution gives the exact mean law even for a single die.
// The histogram is an independent, reproducible sequence of simulated rolls.
const trials=800
const trialStep=t=>Math.round(trials*clamp(t))
function samplesAt({dice,seed},t){
  let law=[1], state=seed
  for(let k=0;k<dice;k++){
    const next=Array(law.length+5).fill(0)
    for(let j=0;j<law.length;j++)for(let v=0;v<6;v++)next[j+v]+=law[j]/6
    law=next
  }
  const counts=law.map(()=>0), completed=trialStep(t)
  let last=-1
  for(let i=0;i<completed;i++){
    let bucket=0
    for(let k=0;k<dice;k++){
      state=(Math.imul(1664525,state)+1013904223)>>>0
      bucket+=Math.floor(6*state/4294967296)
    }
    last=bucket
    counts[bucket]++
  }
  return {counts,law,completed,last,standardError:Math.sqrt(35/(12*dice))}
}
const distribution={
  id:'distribution',group:'Statistics',title:'Sampling distribution',
  formula:'SE(X̄) = √(35 / 12n)',
  intro:'Roll n fair dice and plot their mean, then repeat. Increase n to see the exact distribution approach a bell shape.',
  questions:['Why is the center 3.5?','Do more trials reduce standard error?'],
  params:{dice:['Dice per roll',1,12,1,5,''],seed:['Replay seed',1,100,1,17,'']},
  start:.34,steps:trials,stepIndex:trialStep,duration:16,progress:'Repeated rolls',derive:samplesAt,drag,
  metrics(s,t){
    const a=samplesAt(s,t)
    return {Trials:String(a.completed),'Last mean':a.last<0?'—':fixed(1+a.last/s.dice,3),'Standard error':fixed(a.standardError,3)}
  },
  draw(g,s,t){
    const {w,h,text,rect,mint,violet,gold,dim}=g
    const {counts,law,completed,last}=samplesAt(s,t)
    const base=h-50,top=58,width=w-76
    const peak=Math.max(...law)
    const maxCount=Math.max(1,Math.ceil(Math.max(...counts,peak*completed)*1.12))
    const y=v=>base-(base-top)*v/maxCount
    const step=width/counts.length
    rect(48,13,10,10,mint)
    text('Observed',65,18,mint,12,'left')
    g.line(w-126,18,w-106,18,violet,2)
    text('Expected',w-100,18,violet,12,'left')
    text('Roll count',48,40,dim,12,'left')
    text('Latest bin',w-28,40,gold,12,'right')
    axes(g,top,base,[],[[0,'0'],[1,String(maxCount)]])
    const outline=[]
    for(let i=0;i<law.length;i++){
      const x=48+i*step, yp=y(law[i]*completed)
      const gap=Math.min(step*.15,2)
      rect(x+gap/2,y(counts[i]),step-gap,base-y(counts[i]),i===last?gold:mint+'b8')
      outline.push([x,yp],[x+step,yp])
      if(i%s.dice===0)text(String(1+i/s.dice),x+step/2,base+14,dim,12)
    }
    if(completed)g.path(outline,violet,2)
    else text('Press Play for the first roll',w/2,(base+top)/2,dim,13)
    text('Mean of '+s.dice+(s.dice===1?' die':' dice'),w/2,h-12,dim,13)
  }
}

export default [melt, logistic, bayes, distribution]
