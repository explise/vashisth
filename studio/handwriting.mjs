// Bounded local handwriting transcription trial. Image bytes stay in closure,
// uncertain symbols require review, and manual entry remains available.
export const HANDWRITING_MAX_BYTES=2_000_000;
export const HANDWRITING_GATE={minExact:18,total:20,maxMedianMs:5000};

export const syntheticHandwritingFixtures=[
  {id:'h01',text:'x^2 + 3x',kind:'powers'},{id:'h02',text:'x^3 - 2x',kind:'powers'},
  {id:'h03',text:'(x+1)^2',kind:'powers'},{id:'h04',text:'2t^3',kind:'powers'},
  {id:'h05',text:'v_0 sin(2θ)/g',kind:'fractions'},{id:'h06',text:'-4y',kind:'signs'},
  {id:'h07',text:'+1.25 m/s',kind:'units'},{id:'h08',text:'-0.75 s',kind:'signs'},
  {id:'h09',text:'5 V',kind:'units'},{id:'h10',text:'2 kΩ',kind:'units'},
  {id:'h11',text:'100 µF',kind:'units'},{id:'h12',text:'1/2',kind:'fractions'},
  {id:'h13',text:'√2',kind:'powers'},{id:'h14',text:'|x|',kind:'signs'},
  {id:'h15',text:'3/4 t',kind:'fractions'},{id:'h16',text:'-2 m/s^2',kind:'signs'},
  {id:'h17',text:'x^4',kind:'powers'},{id:'h18',text:'2πr',kind:'units'},
  {id:'h19',text:'-9.81 m/s^2',kind:'units'},{id:'h20',text:'1 - e^-1',kind:'signs'}
];

export function createLocalHandwritingTrial({recognizer=null,assessment=false,now=()=>Date.now()}={}){
  if(assessment)return {
    available:false,blocked:true,reason:'Handwriting imports are disabled during assessments.',
    begin(){return {blocked:true};},clear(){}
  };
  let imageBytes=null,metadata=null,result=null;
  return {
    available:!!recognizer,
    manualEntryAvailable:true,
    begin({bytes,width,height,name='expression.png'}={}){
      if(!bytes)return {error:'Crop an expression first.'};
      if(bytes.length>HANDWRITING_MAX_BYTES)return {error:'Crop image exceeds the local size limit; type manually.'};
      imageBytes=new Uint8Array(bytes);
      metadata={width,height,name}; // metadata stays local; thumbnail preview only
      return {ok:true,localOnly:true,previewBytes:imageBytes.length,note:'Image bytes stay on this device and are never included in requests.'};
    },
    async recognize(){
      if(!imageBytes)return {error:'Crop an expression first.'};
      if(!recognizer)return {available:false,manualEntry:true,reason:'No local handwriting model is available; type the expression manually.'};
      const started=now();
      const output=await recognizer({bytes:imageBytes,metadata});
      const uncertain=Array.isArray(output.uncertain)?output.uncertain:[];
      result={text:String(output.text??''),uncertain,ambiguous:!!output.ambiguous,latencyMs:now()-started};
      if(result.ambiguous||output.multiLine)
        return {reviewRequired:true,rejected:true,reason:'Ambiguous or multi-line handwriting cannot be converted silently; type manually.',result};
      return {reviewRequired:true,editable:true,text:result.text,uncertain,note:'Review and correct symbols before any submission.'};
    },
    edit(text){if(!result)return {error:'Run recognition first.'};result.text=String(text??'');return {ok:true,text:result.text};},
    confirm(){
      if(!result)return {error:'Run recognition first.'};
      if(!result.text.trim())return {error:'Expression is empty.'};
      if(result.uncertain.length&&!result.acknowledgedUncertain)
        return {needsUncertainAcknowledgement:true,uncertain:result.uncertain};
      return {ok:true,manualEntryFallback:true,payload:{text:result.text,source:'local-review'},
        imageIncluded:false};
    },
    acknowledgeUncertain(){if(result)result.acknowledgedUncertain=true;return {ok:true};},
    clear(){imageBytes=null;metadata=null;result=null;return {cleared:true};}
  };
}

// Dry-run harness for the proposed synthetic gate. With no real model, an
// all-uncertain recognizer fails the gate and keeps manual entry as the default.
export function runSyntheticHandwritingBenchmark({recognizer}={}){
  const rows=[];const latencies=[];
  const started=Date.now();
  for(const fixture of syntheticHandwritingFixtures){
    const t0=Date.now();
    let output;
    if(!recognizer)output={text:'',uncertain:[{token:'all',reason:'no-local-model'}],ambiguous:false};
    else output=recognizer({fixture})??{text:'',uncertain:['missing']};
    const latency=Date.now()-t0;latencies.push(latency);
    const uncertain=Array.isArray(output.uncertain)?output.uncertain:[];
    const exact=output.text===fixture.text&&!uncertain.length;
    const critical=output.text!==fixture.text&&
      (fixture.kind==='signs'||fixture.kind==='powers')&&!uncertain.some(u=>/sign|exponent|power/i.test(String(u.reason??u)));
    rows.push({id:fixture.id,expected:fixture.text,output:output.text??'',uncertain,exact,criticalUnflagged:critical});
  }
  latencies.sort((a,b)=>a-b);
  const medianMs=latencies[Math.floor(latencies.length/2)]??0;
  const exact=rows.filter(r=>r.exact).length;
  const unflaggedCriticalErrors=rows.filter(r=>r.criticalUnflagged).length;
  const gatePassed=exact>=HANDWRITING_GATE.minExact&&unflaggedCriticalErrors===0&&medianMs<HANDWRITING_GATE.maxMedianMs;
  return {total:rows.length,exact,unflaggedCriticalErrors,medianMs,rows,
    gate:gatePassed?'passed':'failed',
    decision:gatePassed?'trial-eligible':'manual-entry-only-until-gate-passes',
    elapsedMs:Date.now()-started,
    note:'Synthetic dry-run only; a real on-device model must pass the stated phone latency and accuracy gate.'};
}
