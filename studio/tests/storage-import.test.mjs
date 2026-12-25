import test from 'node:test';
import assert from 'node:assert/strict';
import {lookup} from '../catalog.mjs';
import {defaults,read} from '../core.mjs';
import {serializeCheckpoint,parseCheckpoint,createCheckpointStore,restoreCheckpoint,CHECKPOINT_KEY} from '../checkpoint.mjs';
import {createImportReview} from '../import-review.mjs';
import {extractPdfPages,createPdfPicker,PDF_LIMITS} from '../pdf-select.mjs';
import {serializeSceneFile,sceneFileText,previewSceneFile,acceptSceneImport,SCENE_FILE_FORMAT} from '../scene-file.mjs';
import {buildStudySheet,createStudySheetPreview} from '../study-sheet.mjs';
import {createLocalHandwritingTrial,runSyntheticHandwritingBenchmark,syntheticHandwritingFixtures,HANDWRITING_MAX_BYTES} from '../handwriting.mjs';

function memoryStorage(){
  const map=new Map();
  return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),_map:map};
}

test('#40 checkpoint saves one whitelisted paused lesson and restores after reload or malformed storage',()=>{
  const flight={isset:true,lessonId:'flight'};
  const store=createCheckpointStore({storage:memoryStorage()});
  const state={...defaults(lookup('flight')),angle:55,speed:20,t:.5};
  const saved=store.save({lessonId:'flight',state,speed:.5});
  assert.equal(saved.ok,true);assert.equal(saved.persisted,true);
  assert.deepEqual(Object.keys(saved.checkpoint).sort(),['formatVersion','lessonId','params','rate','sceneVersion','t']);
  assert.equal('chat' in saved.checkpoint,false);
  const stored=JSON.parse(store.read().checkpoint ? JSON.stringify(serializeCheckpoint({lessonId:'flight',state,speed:.5})) : '{}');
  assert.equal(JSON.stringify(stored).includes('chat'),false);
  const store2=createCheckpointStore({storage:store.read && memoryStorage()});
  const sameStorage=createCheckpointStore({storage:store.read._noop??null});
  // Fresh store on the same storage fixture:
  const shared=memoryStorage();
  const s1=createCheckpointStore({storage:shared});
  assert.equal(s1.save({lessonId:'flight',state,speed:.5}).persisted,true);
  const raw=shared.getItem(CHECKPOINT_KEY);
  assert.equal(/chat|draft|source|practice|session/i.test(raw),false);
  const s2=createCheckpointStore({storage:shared});
  const readResult=s2.read();
  assert.equal(readResult.ok,true);assert.equal(readResult.preview.lessonId,'flight');
  assert.equal(readResult.preview.params.angle,55);assert.equal(readResult.preview.t,.5);assert.equal(readResult.preview.rate,.5);
  const restored=restoreCheckpoint(readResult.preview);
  assert.equal(restored.ok,true);assert.equal(restored.state.angle,55);assert.equal(restored.state.t,.5);
  assert.equal(restored.speed,.5);assert.equal(restored.paused,true);
  assert.deepEqual(restored.readout,read(lookup('flight'),state));
  assert.equal(restoreCheckpoint(readResult.preview,{assessment:true}).blocked,true);
  // Binary search at a completed step.
  const searchState={...defaults(lookup('search')),target:15,t:1};
  const ss=createCheckpointStore({storage:shared});
  ss.save({lessonId:'search',state:searchState,speed:1});
  const sr=restoreCheckpoint(ss.read().preview);
  assert.equal(sr.state.t,1);assert.equal(sr.state.target,15);assert.equal(sr.readout.Result,'Index 7');
  // Malformed stored checkpoint is rejected without touching a live state.
  shared.setItem(CHECKPOINT_KEY,'{"formatVersion":1,"sceneVersion":"1","lessonId":"flight","params":{"angle":999},"t":0.5,"rate":1}');
  const bad=createCheckpointStore({storage:shared}).read();
  assert.equal(bad.ok,false);assert.match(bad.error,/bounds/);
  assert.equal(parseCheckpoint('not json').ok,false);
  assert.equal(parseCheckpoint({...serializeCheckpoint({lessonId:'flight',state,speed:1}),extra:1}).ok,false);
  // Delete.
  const ds=createCheckpointStore({storage:shared});
  assert.equal(ds.delete().deleted,true);
  assert.equal(ds.read().exists,false);
  // Unavailable storage never claims success.
  const broken={getItem(){throw Error('denied')},setItem(){throw Error('denied')},removeItem(){throw Error('denied')}};
  const bs=createCheckpointStore({storage:broken});
  const failed=bs.save({lessonId:'flight',state,speed:1});
  assert.equal(failed.ok,false);assert.equal(failed.persisted,false);assert.match(failed.reason,/unavailable/i);
});

test('#41 question import review blocks oversized input, preserves drafts and sends only approved text/context',async()=>{
  const original='original draft with 55° and 10⁻³ m/s';
  const unrelated='Fake Name: STUDENT-SECRET-42 and unrelated chat';
  const selection='∫ x² dx from 0 to 1 — '.padEnd(1501,'x');
  const review=createImportReview({selection,sceneContext:{lessonId:'integral',title:'Signed area',progress:'Refinement',
    params:{curve:'square'},metrics:{'Signed sum':'0'},revision:2,chat:unrelated,identity:'STUDENT-SECRET-42'},
    unrelatedChat:unrelated,originalDraft:original});
  assert.equal(review.state().valid,false);
  assert.match(review.state().error,/1501|limit is 1500/);
  assert.equal(review.state().length,1501);
  assert.throws(()=>review.buildPayload());
  const smaller=selection.slice(0,1500);
  review.update(smaller);
  assert.equal(review.state().valid,true);
  const sent=[];let transmissions=0;
  const cancel=review.cancel();
  assert.equal(cancel.cancelled,true);assert.equal(cancel.originalDraft,original);assert.equal(transmissions,0);
  review.update('Evaluate ∫₀¹ x² dx with units m³ and 10⁻³; नमस्ते ५५°');
  const validText=review.state().text;
  const result=await review.send(async payload=>{transmissions++;sent.push(payload);return {ok:true};});
  assert.equal(transmissions,1);assert.equal(sent.length,1);
  assert.equal(sent[0].question,validText);
  assert.equal(sent[0].lessonId,'integral');
  assert.equal(sent[0].history.length,0);
  assert.equal(JSON.stringify(sent[0]).includes('STUDENT-SECRET-42'),false);
  assert.equal(JSON.stringify(sent[0]).includes('unrelated chat'),false);
  assert.equal(JSON.stringify(sent[0]).includes('original draft'),false);
  assert.deepEqual(Object.keys(sent[0].sceneContext).sort(),['lessonId','metrics','params','progress','revision','title']);
  assert.equal((await review.send(async()=>{transmissions++;})).duplicate,true);
  assert.equal(transmissions,1);
  assert.equal(review.update('   ').valid,false);
  const blocked=createImportReview({selection:'x^2',assessment:true});
  assert.equal((await blocked.send(async()=>{})).blocked,true);
});

function buildSyntheticPdf(){
  const line=(text,utf16=false)=>{
    if(utf16){
      const bytes=[0xFE,0xFF];
      for(const ch of text){
        const cp=ch.codePointAt(0);
        if(cp>0xffff){
          const v=cp-0x10000;
          const hi=0xD800+(v>>10),lo=0xDC00+(v&0x3ff);
          bytes.push(hi>>8,hi&0xff,lo>>8,lo&0xff);
        }else bytes.push(cp>>8,cp&0xff);
      }
      const hex=bytes.map(b=>b.toString(16).padStart(2,'0')).join('');
      return `BT <${hex}> Tj ET\n`;
    }
    return `BT (${text.replace(/([()\\])/g,'\\$1')}) Tj ET\n`;
  };
  const p1=line('Fake Name: STUDENT-123')+line('Exercise 1: Compute 2 + 2.')+line('Priya Sharma ID SECRET-99');
  const p2=line('नमस्ते अभ्यास',true)+line('Exercise 2: Find the derivative of x^2 + 3x at x = 2.')+line('Exercise 3: Unselected neighboring exercise.');
  const objs=[
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /Contents 5 0 R >> endobj\n',
    '4 0 obj << /Type /Page /Parent 2 0 R /Contents 6 0 R >> endobj\n',
    `5 0 obj << /Length ${p1.length} >> stream\n${p1}endstream\nendobj\n`,
    `6 0 obj << /Length ${p2.length} >> stream\n${p2}endstream\nendobj\n`
  ];
  return new TextEncoder().encode('%PDF-1.4\n'+objs.join('')+'%%EOF\n');
}

test('#52 text PDF extraction is local, flags incomplete/scanned/locked files and sends only reviewed passage',async()=>{
  const pdf=buildSyntheticPdf();
  const extracted=await extractPdfPages(pdf);
  assert.equal(extracted.status,'ok',JSON.stringify(extracted));
  assert.equal(extracted.pages.length,2);
  assert.match(extracted.pages[0].text,/STUDENT-123/);
  assert.match(extracted.pages[1].text,/नमस्ते अभ्यास/);
  assert.match(extracted.pages[1].text,/Exercise 2/);
  const picker=await createPdfPicker(pdf,{filename:'worksheet.pdf'});
  assert.equal(picker.status,'ok');assert.equal(picker.canSelect,true);
  const page=head=>head;
  const selected=await (async()=>{
    const text=picker.selectPage(1).text;
    const start=text.indexOf('Exercise 2');
    const end=text.indexOf('Exercise 3');
    assert.ok(start>=0&&end>start);
    return picker.selectPassage({page:1,start,end});
  })();
  assert.equal(selected.ok,true);
  const reviewed=selected.selection.text;
  assert.match(reviewed,/Exercise 2/);
  assert.doesNotMatch(reviewed,/Exercise 3|STUDENT-123|Priya/);
  const payload=picker.payload(reviewed);
  assert.equal(payload.question,reviewed);
  assert.equal(payload.source.page,2);
  assert.equal(JSON.stringify(payload).includes('worksheet.pdf'),false);
  assert.equal(picker.payload('altered text').error,'selection-must-be-reviewed');
  assert.equal(picker.selectPassage({page:1,start:0,end:0}).error,'empty-selection');
  assert.equal(picker.selectPage(99),null);
  picker.dismiss();
  assert.equal(picker.selectPassage({page:1,start:0,end:10}).error,'dismissed');
  // Locked, scanned, oversized and unreadable PDFs offer manual entry.
  const locked=new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Catalog /Encrypt 9 0 R >> endobj\n%%EOF');
  assert.equal((await extractPdfPages(locked)).status,'locked');
  const scanned=new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Page /Contents 2 0 R >> endobj\n2 0 obj << >> stream\nBT ET endstream endobj\n%%EOF');
  assert.equal((await extractPdfPages(scanned)).status,'scanned');
  assert.equal((await extractPdfPages(new Uint8Array(PDF_LIMITS.maxBytes+1))).status,'oversized');
  assert.equal((await extractPdfPages(new TextEncoder().encode('not pdf'))).status,'unreadable');
  const pickerLocked=await createPdfPicker(locked);
  assert.equal(pickerLocked.manualEntry,true);
  assert.equal(pickerLocked.selectPassage({page:0,start:0,end:2}).error,'manual-entry-required');
  assert.deepEqual(pickerLocked.dismiss(),{dismissed:true,cleared:true});
});

test('#53 scene files round-trip flight, derivative and search and reject altered versions/fields/values',()=>{
  for(const [lessonId,patch] of [
    ['flight',{angle:55,speed:20,t:.5}],
    ['derivative',{curve:'abs',x:-1,h:-2,t:0}],
    ['search',{target:15,t:1}]
  ]){
    const scene=lookup(lessonId);
    const state={...defaults(scene),...patch};
    const file=serializeSceneFile({lessonId,state,speed:.5});
    assert.deepEqual(Object.keys(file).sort(),['format','lessonId','params','rate','t','version']);
    assert.equal(file.format,SCENE_FILE_FORMAT);
    assert.equal(JSON.stringify(file).includes('chat'),false);
    const text=sceneFileText({lessonId,state,speed:.5});
    const preview=previewSceneFile(text);
    assert.equal(preview.ok,true,lessonId);
    assert.deepEqual(preview.preview.params,read(scene,state)&&Object.fromEntries(Object.keys(scene.params).map(k=>[k,state[k]])));
    assert.equal(preview.preview.t,state.t);
    assert.deepEqual(preview.preview.readout,read(scene,state));
    const accepted=acceptSceneImport(preview.preview);
    assert.equal(accepted.ok,true);assert.equal(accepted.paused,true);assert.equal(accepted.speed,.5);
    assert.deepEqual(accepted.state,state);
    assert.equal(acceptSceneImport(preview.preview,{assessment:true}).blocked,true);
  }
  const valid={lessonId:'flight',state:{...defaults(lookup('flight')),angle:55,t:.5},speed:1};
  const text=sceneFileText(valid);
  for(const [name,bad] of [
    ['version',JSON.stringify({...JSON.parse(text),version:2})],
    ['extra field',JSON.stringify({...JSON.parse(text),chat:[{question:'private'}]})],
    ['unknown lesson',JSON.stringify({...JSON.parse(text),lessonId:'missing'})],
    ['unknown param',JSON.stringify({...JSON.parse(text),params:{...JSON.parse(text).params,hacked:1}})],
    ['bounds',JSON.stringify({...JSON.parse(text),params:{...JSON.parse(text).params,angle:999}})],
    ['rate',JSON.stringify({...JSON.parse(text),rate:3})],
    ['malformed','{not json']
  ]){
    const preview=previewSceneFile(bad);
    assert.equal(preview.ok,false,name);assert.ok(preview.error,name);
    assert.equal(preview.preview,undefined,name);
  }
  assert.equal(previewSceneFile(text,{assessment:true}).blocked,true);
});

test('#42 private study sheet captures apex, cusp and missing-target states with readable units only',()=>{
  const flight=lookup('flight');
  const apexState={...defaults(flight),angle:30,speed:20,t:.5};
  const sheet=buildStudySheet(flight,apexState,{extra:{chat:'SECRET CHAT',student:'SECRET STUDENT'}});
  assert.match(sheet.text,/Projectile motion/);
  assert.match(sheet.text,/Angle: 30°/);
  assert.match(sheet.text,/Speed: 20 m\/s/);
  assert.match(sheet.text,/Frame position: 50%/);
  assert.match(sheet.text,/Height: 5\.1 m/);
  assert.match(sheet.text,/Assumptions: Compare complementary angles/);
  assert.equal(sheet.text.includes('SECRET'),false);
  assert.equal(JSON.stringify(sheet).includes('SECRET'),false);
  assert.equal(sheet.localOnly,true);assert.equal(sheet.grayscaleSafe,true);
  const derivative=lookup('derivative');
  const cusp=buildStudySheet(derivative,{...defaults(derivative),curve:'abs',x:0,h:0,t:0,tangent:'show'});
  assert.match(cusp.text,/Exceptional state: Secant — Undefined; Tangent — No derivative/);
  assert.match(cusp.text,/Tangent — No derivative/);
  assert.match(cusp.text,/Curve: abs/);
  const search=lookup('search');
  const missing=buildStudySheet(search,{...defaults(search),target:16,t:1});
  assert.match(missing.text,/Result: Absent/);
  assert.match(missing.text,/Exceptional state: .*Absent/);
  let printed=0;
  const preview=createStudySheetPreview(flight,apexState,{print:s=>{printed++;assert.match(s.text,/Projectile motion/);}});
  const before=preview.preview();assert.equal(before.preview,true);assert.equal(printed,0);
  const out=preview.print();assert.equal(out.printed,true);assert.equal(printed,1);
  assert.equal(preview.cancel().statePreserved,true);
  assert.equal(createStudySheetPreview(flight,apexState,{assessment:true}).preview().blocked,true);
});

test('#54 local handwriting trial requires review, never sends image bytes and keeps manual entry when gate fails',async()=>{
  assert.equal(syntheticHandwritingFixtures.length,20);
  const trial=createLocalHandwritingTrial({recognizer:null});
  assert.equal(trial.available,false);assert.equal(trial.manualEntryAvailable,true);
  const begun=trial.begin({bytes:new Uint8Array([1,2,3]),width:100,height:50});
  assert.equal(begun.ok,true);assert.equal(begun.localOnly,true);
  const none=await trial.recognize();
  assert.equal(none.manualEntry,true);assert.equal(none.available,false);
  assert.equal((await createLocalHandwritingTrial({recognizer:()=>({text:'x'}),assessment:true}).begin({bytes:new Uint8Array(1)})).blocked,true);
  // Uncertain sign must be flagged and requires review acknowledgement.
  let observedBytes=null;
  const mock=createLocalHandwritingTrial({recognizer:async({bytes})=>{observedBytes=bytes;return {text:'-4y',uncertain:[{token:'-',reason:'sign'}]};}});
  mock.begin({bytes:new Uint8Array([9,8,7])});
  const rec=await mock.recognize();
  assert.equal(rec.reviewRequired,true);assert.equal(observedBytes.length,3);
  assert.equal(mock.confirm().needsUncertainAcknowledgement,true);
  mock.acknowledgeUncertain();
  const confirmed=mock.confirm();
  assert.equal(confirmed.ok,true);assert.equal(confirmed.imageIncluded,false);
  assert.equal(JSON.stringify(confirmed.payload).includes('987'),false);
  assert.deepEqual(Object.keys(confirmed.payload).sort(),['source','text']);
  assert.equal(mock.edit('x^2').text,'x^2');
  const ambiguous=createLocalHandwritingTrial({recognizer:()=>({text:'12',ambiguous:true})});
  ambiguous.begin({bytes:new Uint8Array(2)});
  assert.equal((await ambiguous.recognize()).rejected,true);
  assert.equal((await createLocalHandwritingTrial({recognizer:()=>({text:'x'})}).begin({bytes:new Uint8Array(HANDWRITING_MAX_BYTES+1)})).error.includes('size limit'),true);
  // Dry-run gate without a real local model fails and keeps manual entry.
  const report=runSyntheticHandwritingBenchmark();
  assert.equal(report.total,20);assert.equal(report.exact,0);
  assert.equal(report.gate,'failed');
  assert.equal(report.decision,'manual-entry-only-until-gate-passes');
  assert.ok(report.medianMs<5000);
});
