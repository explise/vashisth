// Private study sheet for one captured frame. Only scene data and current
// lesson state enter the sheet; chat, imports, identity and practice are absent.
import {read} from './core.mjs';

export function buildStudySheet(scene,state,{assessment=false,extra={}}={}){
  if(assessment)return {blocked:true,reason:'Study sheets are disabled during assessments.'};
  const values={};
  const params=[];
  for(const [key,[label,,,,,unit]] of Object.entries(scene.params)){
    const value=state[key];
    params.push({key,label,value,unit:unit||''});
    const noSpace=unit==='°'||unit==='%'||unit==='×';
    values[key]=`${value}${unit?(noSpace?'':' ')+unit:''}`;
  }
  const metrics=read(scene,state);
  const percent=state.t===1?100:Math.min(99,Math.round(state.t*100));
  const exceptional=[];
  for(const [label,value] of Object.entries(metrics)){
    if(/undefined|no derivative|absent|missing|unavailable/i.test(String(value)))
      exceptional.push({label,value:String(value)});
  }
  const lines=[
    scene.title,
    `Formula: ${scene.formula}`,
    `Assumptions: ${scene.intro}`,
    '',
    'Captured parameters:',
    ...params.map(p=>`- ${p.label}: ${p.value}${p.unit?((p.unit==='°'||p.unit==='%'||p.unit==='×')?'':' ')+p.unit:''}`),
    '',
    `Frame position: ${percent}% (progress ${Number(state.t.toFixed(4))})`,
    `Verdict/readout:`,
    ...Object.entries(metrics).map(([k,v])=>`- ${k}: ${v}`),
    '',
    exceptional.length?`Exceptional state: ${exceptional.map(e=>`${e.label} — ${e.value}`).join('; ')}`:'Exceptional state: none',
    'Captured as one consistent frame. Private from chat, imports, identity and practice results.'
  ];
  const text=lines.join('\n');
  // Whitelist output; extra caller data is deliberately ignored.
  return {blocked:false,lessonId:scene.id,title:scene.title,formula:scene.formula,assumptions:scene.intro,
    params,metrics,progress:state.t,percent,exceptional,text,lines,
    grayscaleSafe:true,localOnly:true};
}

export function createStudySheetPreview(scene,state,{assessment=false,print=null}={}){
  let sheet=null,cancelled=false,printed=false;
  return {
    preview(){
      if(assessment)return {blocked:true,reason:'Study sheets are disabled during assessments.'};
      sheet=buildStudySheet(scene,state,{assessment});
      return {...sheet,preview:true};
    },
    print(){
      if(assessment)return {blocked:true};
      if(!sheet)sheet=buildStudySheet(scene,state);
      const output={sheet};
      if(typeof print==='function')print(sheet);
      printed=true;
      return {printed:true,text:sheet.text,output};
    },
    cancel(){cancelled=true;return {cancelled:true,statePreserved:true};},
    state(){return {hasPreview:!!sheet,cancelled,printed};}
  };
}
