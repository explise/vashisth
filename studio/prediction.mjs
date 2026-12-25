// Prediction pilot and separate range-comparison assessment.
// Local deterministic model: R = v² sin(2θ) / g, g = 9.81 m/s², v = 20 m/s.
export const G=9.81;
export const STUDY_SPEED=20;
export const RANGE_TOLERANCE_M=0.01;
export const TOLERANCE_NOTE='Ranges are compared against unrounded R = v² sin(2θ)/g with a 0.01 m tie tolerance.';
export const LANGUAGES=['en','hi','hinglish'];

export function rangeAt(angleDeg,speed=STUDY_SPEED){
  return speed*speed*Math.sin(2*angleDeg*Math.PI/180)/G;
}
export function comparePair(aDeg,bDeg,speed=STUDY_SPEED,tolerance=RANGE_TOLERANCE_M){
  const rA=rangeAt(aDeg,speed),rB=rangeAt(bDeg,speed);
  const diff=rA-rB;
  const winner=Math.abs(diff)<=tolerance?'equal':diff>0?'a':'b';
  return {aDeg,bDeg,rA,rB,difference:diff,winner,tolerance};
}

// Set A: 25/65 tie at 31.24 m, then 25/55 -> 55° wins at 38.32 m.
// Set B: 20/70 tie at 26.21 m, then 20/40 -> 40° wins at 40.16 m.
export const PAIR_SETS={
  A:[
    {id:'A1',angles:[25,65]},
    {id:'A2',angles:[25,55]}
  ],
  B:[
    {id:'B1',angles:[20,70]},
    {id:'B2',angles:[20,40]}
  ]
};

export const STRINGS={
  en:{
    languageLabel:'Study language',languageName:'English',
    pilotTitle:'Predict before you play',
    conditions:'Level ground · launch speed 20 m/s · no air drag · g = 9.81 m/s²',
    pilotQuestion:'Which launch travels farther horizontally: 30°, 60°, or equal?',
    c30:'30°',c60:'60°',equal:'Equal horizontal distance',
    submit:'Submit prediction',exit:'Exit to lesson',continue:'Continue to lesson',
    selected:'Selected choice',locked:'Prediction locked',
    revealTitle:'Reveal',
    revealBody:'Both 30° and 60° travel 35.31 m. The 60° launch stays in the air longer, but its horizontal speed is lower, so the two ranges match.',
    correct:'That matches the model.',different:'Compare the longer flight with the lower horizontal speed.',
    rangeCheck:'Range comparison check',
    assessmentTitle:'Equal or unequal ranges?',
    assessmentConditions:'Both launches leave level ground at 20 m/s without drag. Answer both comparisons before any feedback.',
    setA:'Set A',setB:'Set B',startCheck:'Start check',
    itemPrompt:(a,b)=>`Which travels farther: ${a}° or ${b}°?`,
    optionA:a=>`${a}°`,optionB:b=>`${b}°`,optionEqual:'Equal',
    itemLocked:i=>`Item ${i} locked`,
    bothLocked:'Both answers locked. Reveal feedback when ready.',
    revealBoth:'Reveal both answers',item1:'Item 1',item2:'Item 2',
    yourChoice:'Your choice',correctAnswer:'Correct comparison',youWereRight:'Correct',youWereWrong:'Not this time',
    tieFeedback:(a,b,r)=>`${a}° and ${b}° are equal at ${r.toFixed(2)} m.`,
    unequalFeedback:(a,b,winner,r)=>`${winner}° travels farther: ${r.toFixed(2)} m versus ${(winner===a?rangeAt(b):rangeAt(a)).toFixed(2)} m.`,
    resultScore:(n)=>`${n} of 2 correct on this set. Study scoring stays separate from regular practice.`,
    followUp:'Follow-up with the unused set',returnLesson:'Return to lesson',
    setUsed:'Assigned set recorded'
  },
  hi:{
    languageLabel:'अध्ययन भाषा',languageName:'हिंदी',
    pilotTitle:'खेलने से पहले अनुमान लगाएँ',
    conditions:'समतल ज़मीन · प्रक्षेपण गति 20 m/s · वायु प्रतिरोध नहीं · g = 9.81 m/s²',
    pilotQuestion:'कौन सा प्रक्षेपण क्षैतिज रूप से अधिक दूर जाएगा: 30°, 60°, या दोनों बराबर?',
    c30:'30°',c60:'60°',equal:'दोनों समान क्षैतिज दूरी',
    submit:'अनुमान भेजें',exit:'पाठ में जाएँ',continue:'पाठ पर जारी रखें',
    selected:'चुना गया विकल्प',locked:'अनुमान लॉक हो गया',
    revealTitle:'उत्तर दिखाएँ',
    revealBody:'30° और 60° दोनों 35.31 m तय करते हैं। 60° अधिक देर हवा में रहता है, पर उसकी क्षैतिज गति कम है, इसलिए दूरी बराबर है।',
    correct:'यह मॉडल से मेल खाता है।',different:'लंबे समय और कम क्षैतिज गति की तुलना करें।',
    rangeCheck:'समान या असमान दूरी जाँच',
    assessmentTitle:'दूरी बराबर है या अलग?',
    assessmentConditions:'दोनों प्रक्षेपण समतल ज़मीन से 20 m/s पर बिना प्रतिरोध के चलते हैं। कोई प्रतिक्रिया से पहले दोनों तुलना लॉक करें।',
    setA:'सेट A',setB:'सेट B',startCheck:'जाँच शुरू करें',
    itemPrompt:(a,b)=>`कौन अधिक दूर जाएगा: ${a}° या ${b}°?`,
    optionA:a=>`${a}°`,optionB:b=>`${b}°`,optionEqual:'बराबर',
    itemLocked:i=>`आइटम ${i} लॉक`,
    bothLocked:'दोनों उत्तर लॉक हैं। तैयार होने पर प्रतिक्रिया दिखाएँ।',
    revealBoth:'दोनों उत्तर दिखाएँ',item1:'आइटम 1',item2:'आइटम 2',
    yourChoice:'आपका विकल्प',correctAnswer:'सही तुलना',youWereRight:'सही',youWereWrong:'इस बार सही नहीं',
    tieFeedback:(a,b,r)=>`${a}° और ${b}° बराबर हैं: ${r.toFixed(2)} m।`,
    unequalFeedback:(a,b,winner,r)=>`${winner}° अधिक दूर जाता है: ${r.toFixed(2)} m बनाम ${(winner===a?rangeAt(b):rangeAt(a)).toFixed(2)} m।`,
    resultScore:(n)=>`इस सेट में 2 में से ${n} सही। अध्ययन स्कोर सामान्य अभ्यास से अलग रहता है।`,
    followUp:'बचे हुए सेट के साथ अगली जाँच',returnLesson:'पाठ पर वापस जाएँ',
    setUsed:'निर्धारित सेट दर्ज हुआ'
  },
  hinglish:{
    languageLabel:'Study language',languageName:'Hinglish',
    pilotTitle:'Khelne se pehle predict karo',
    conditions:'Level ground · launch speed 20 m/s · air drag nahi · g = 9.81 m/s²',
    pilotQuestion:'Kaun sa launch horizontally zyada door jayega: 30°, 60°, ya dono equal?',
    c30:'30°',c60:'60°',equal:'Dono same horizontal distance',
    submit:'Prediction submit karo',exit:'Lesson par jao',continue:'Lesson par continue karo',
    selected:'Chuna gaya option',locked:'Prediction lock ho gaya',
    revealTitle:'Reveal',
    revealBody:'30° aur 60° dono 35.31 m travel karte hain. 60° zyada der hawa mein rehta hai, par uski horizontal speed kam hai, isliye range barabar hai.',
    correct:'Ye model se match karta hai.',different:'Zyada flight time aur kam horizontal speed compare karo.',
    rangeCheck:'Equal ya unequal range check',
    assessmentTitle:'Ranges equal hain ya alag?',
    assessmentConditions:'Dono launches level ground se 20 m/s par bina drag ke chalte hain. Feedback se pehle dono comparisons lock karo.',
    setA:'Set A',setB:'Set B',startCheck:'Check start karo',
    itemPrompt:(a,b)=>`Kaun zyada door jayega: ${a}° ya ${b}°?`,
    optionA:a=>`${a}°`,optionB:b=>`${b}°`,optionEqual:'Equal',
    itemLocked:i=>`Item ${i} lock`,
    bothLocked:'Dono answers lock hain. Ready ho to feedback reveal karo.',
    revealBoth:'Dono answers reveal karo',item1:'Item 1',item2:'Item 2',
    yourChoice:'Aapka choice',correctAnswer:'Sahi comparison',youWereRight:'Sahi',youWereWrong:'Is baar sahi nahi',
    tieFeedback:(a,b,r)=>`${a}° aur ${b}° barabar hain: ${r.toFixed(2)} m.`,
    unequalFeedback:(a,b,winner,r)=>`${winner}° zyada door jata hai: ${r.toFixed(2)} m versus ${(winner===a?rangeAt(b):rangeAt(a)).toFixed(2)} m.`,
    resultScore:(n)=>`Is set mein 2 mein se ${n} sahi. Study score normal practice se alag rehta hai.`,
    followUp:'Baaki set ke saath follow-up',returnLesson:'Lesson par wapas jao',
    setUsed:'Assigned set record hua'
  }
};
export function stringsFor(language){return STRINGS[language]??STRINGS.en;}

function readState(storage,key){
  if(!storage)return null;
  try{const raw=storage.getItem(key);return raw?JSON.parse(raw):null;}catch{return null;}
}
function writeState(storage,key,value){
  if(!storage)return;
  try{storage.setItem(key,JSON.stringify(value));}catch{}
}

export const PILOT_STORAGE_KEY='vashisth.prediction.pilot.v1';
export const ASSESSMENT_STORAGE_KEY='vashisth.prediction.assessment.v1';

export function createPilotPrediction({language='en',storage=null}={}){
  const saved=readState(storage,PILOT_STORAGE_KEY)??{};
  let state={selected:null,lockedChoice:null,revealed:false,completed:false,exited:false,
    language:saved.language??language};
  if(saved.lockedChoice){state.lockedChoice=saved.lockedChoice;state.revealed=!!saved.revealed;}
  if(saved.completed)state.completed=true;
  if(saved.exited)state.exited=true;
  const persist=()=>writeState(storage,PILOT_STORAGE_KEY,state);
  const choices=()=>(['30','60','equal'].map(id=>({id,label:id==='30'?stringsFor(state.language).c30:
    id==='60'?stringsFor(state.language).c60:stringsFor(state.language).equal})));
  return {
    strings(){return stringsFor(state.language);},
    choices,
    rangeValues(){return {thirty:Number(rangeAt(30).toFixed(2)),sixty:Number(rangeAt(60).toFixed(2))};},
    shouldShow(){return !state.completed&&!state.exited;},
    getState(){return {...state};},
    setLanguage(lang){if(LANGUAGES.includes(lang)){state.language=lang;persist();}return this.getState();},
    select(choice){
      if(state.lockedChoice||state.exited||state.completed)return {locked:!!state.lockedChoice,ignored:true};
      if(!['30','60','equal'].includes(choice))return {error:'Unknown choice'};
      state.selected=choice;return {selected:choice};
    },
    submit(){
      if(state.lockedChoice)return {locked:true,duplicate:true,state:this.getState()};
      if(!state.selected)return {error:'Choose one option before submitting.'};
      state.lockedChoice=state.selected;
      state.revealed=true;persist();
      return {locked:true,choice:state.lockedChoice,correct:state.lockedChoice==='equal',
        reveal:{thirty:35.31,sixty:35.31,text:stringsFor(state.language).revealBody},
        rangeValues:this.rangeValues(),state:this.getState()};
    },
    // Reset/late tutor events cannot overwrite a recorded first choice or reveal early.
    externalEvent(event){
      if(event==='reset'){
        if(!state.exited&&!state.completed){persist();return {...this.getState(),resetIgnored:true};}
      }
      return this.getState();
    },
    exit(){state.exited=true;persist();return {exited:true,scored:false};},
    complete(){if(!state.lockedChoice)return {error:'Submit the prediction first.'};state.completed=true;persist();return {completed:true};}
  };
}

export function createPairAssessment({version='A',language='en',seed=0,storage=null}={}){
  if(!['A','B'].includes(version))throw Error('Unknown set');
  const base=PAIR_SETS[version].map((item,index)=>({...item,angles:[...item.angles],index}));
  const itemOrder=seed%2===1?[base[1],base[0]]:base;
  const optionOrders={};
  itemOrder.forEach((item,idx)=>{
    const options=['a','b','equal'];
    const shift=(seed+idx)%3;
    optionOrders[item.id]=[...options.slice(shift),...options.slice(0,shift)];
  });
  const responses={};let revealed=false;let result=null;
  const record={assignedVersion:version,itemOrder:itemOrder.map(i=>i.id),optionOrder:optionOrders,responses};
  const persist=()=>writeState(storage,ASSESSMENT_STORAGE_KEY,{...record,revealed,result});
  const persist_safe=persist;
  const items=()=>{
    const s=stringsFor(language);
    return itemOrder.map(item=>({...item,prompt:s.itemPrompt(item.angles[0],item.angles[1]),
      choices:optionOrders[item.id].map(id=>({id,label:id==='a'?s.optionA(item.angles[0]):
        id==='b'?s.optionB(item.angles[1]):s.optionEqual})),response:responses[item.id]??null,locked:!!responses[item.id]}));
  };
  return {
    assignedVersion:version,
    itemOrder:itemOrder.map(i=>i.id),
    optionOrder:optionOrders,
    strings(){return stringsFor(language);},
    items,
    lockedCount(){return Object.keys(responses).length;},
    bothLocked(){return itemOrder.every(i=>responses[i.id]);},
    choose(itemId,choice){
      if(revealed)return {ignored:true,reason:'already-revealed'};
      const item=itemOrder.find(i=>i.id===itemId);
      if(!item)return {error:'Unknown item'};
      if(!['a','b','equal'].includes(choice))return {error:'Unknown choice'};
      if(responses[itemId])return {locked:true,ignored:true,firstResponse:responses[itemId]};
      responses[itemId]=choice;persist_safe();
      return {locked:true,itemId,choice,lockedCount:this.lockedCount(),bothLocked:this.bothLocked()};
    },
    reveal(){
      if(revealed)return {duplicate:true,revealed:true,result};
      if(!this.bothLocked())return {error:'Lock both first responses before feedback.',feedbackVisible:false};
      revealed=true;
      const rows=itemOrder.map(item=>{
        const pair=comparePair(item.angles[0],item.angles[1]);
        const response=responses[item.id];
        return {id:item.id,itemLabel:''+item.id,angles:item.angles,response,
          responseLabel:response==='a'?item.angles[0]+'°':response==='b'?item.angles[1]+'°':'Equal',
          correct:response===pair.winner,winner:pair.winner,rA:pair.rA,rB:pair.rB};
      });
      result={items:rows,correctCount:rows.filter(r=>r.correct).length,
        separateFromPractice:true,toleranceM:RANGE_TOLERANCE_M,toleranceNote:TOLERANCE_NOTE};
      persist_safe();
      return {revealed:true,result,feedbackVisible:true};
    },
    followUpVersion(){return version==='A'?'B':'A';},
    record(){return {...record,responses:{...responses},revealed,result};},
    resetForNewQuestion(){/* responses stay locked during this assessment */ return {ignored:true};}
  };
}

export function nextAssignedVersion(storage=null){
  const saved=readState(storage,ASSESSMENT_STORAGE_KEY);
  if(saved?.revealed&&saved.assignedVersion)return saved.assignedVersion==='A'?'B':'A';
  return 'A';
}
export function recordedAssignment(storage=null){
  return readState(storage,ASSESSMENT_STORAGE_KEY);
}
