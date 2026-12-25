import {createPdfPicker} from '../pdf-select.mjs';
import {createImportReview} from '../import-review.mjs';
import {createCheckpointStore} from '../checkpoint.mjs';
import {charging} from '../scenes/engineering.mjs';

const $=s=>document.querySelector(s);
const variant=new URLSearchParams(location.search).get('set')==='B';
const n=variant?3:2;
const target=`Q2. Pause at one time constant for R = ${n} kOhm and C = 1 x 10^-4 F.`;
const lines=['Sample ID DEMO-731','Q1. State the SI unit of charge.',target,'Q3. Define a volt.'];
// Synthetic PDF text stream. Only the draft deliberately drops the exponent sign.
const stream=lines.map(line=>'BT ('+line+') Tj ET').join('\n');
const bytes=new TextEncoder().encode(`%PDF-1.4
1 0 obj << /Type /Page /Contents 2 0 R >> endobj
2 0 obj << /Length ${stream.length} >> stream
${stream}
endstream
endobj
%%EOF`);
const picker=await createPdfPicker(bytes);
const status=$('[role=status]'),field=$('#draft');
const review=createImportReview({sceneContext:{lessonId:'rc'}});
let snapshot;
if(!picker.canSelect)throw Error('Sample worksheet unavailable');
const page=picker.pages[0];
for(const line of page.text.split('\n')){
  const button=document.createElement('button');
  button.textContent=line;
  button.onclick=()=>{
    for(const b of $('#page').children)b.setAttribute('aria-pressed',String(b===button));
    const start=page.text.indexOf(line);
    const selected=picker.selectPassage({page:page.index,start,end:start+line.length});
    field.value=selected.selection.text.replace('^-4','^4');
    $('form').hidden=false;field.focus();
  };
  $('#page').append(button);
}
$('form').onsubmit=async event=>{
  event.preventDefault();
  if(snapshot)return;
  review.update(field.value);
  const {question}=review.buildPayload();
  if(question.trim()!==target){
    status.textContent='Check the selected question and every symbol against the source. Nothing sent.';
    return;
  }
  $('form button').disabled=true;
  const {result}=await review.send(({question,history})=>{
    if(question.trim()!==target||history.length)throw Error('Unexpected worksheet payload');
    return {lessonId:'rc',state:{resistance:n,capacitance:100,voltage:5,t:0.2},speed:1};
  });
  snapshot=result;
  const model=charging(result.state,result.state.t);
  $('#values').textContent=`Time ${model.time.toFixed(2)} s · Voltage ${model.volts.toFixed(3)} V · Progress 20%`;
  $('#page').replaceChildren();field.value='';$('form').hidden=true;
  picker.dismiss();review.cancel();
  status.textContent='Question checked locally.';$('#result').hidden=false;
};
$('#save').onclick=()=>{
  const result=createCheckpointStore().save(snapshot);
  status.textContent=result.ok?'Saved. Close this tab and return to the lesson library in the same browser.':result.reason;
};
