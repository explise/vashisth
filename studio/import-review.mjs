// Review a selected question locally before any tutor request. Text is never
// silently truncated, and unrelated chat/context is excluded from the payload.
const MAX_CHARS=1500;

export function createImportReview({selection='',sceneContext={},unrelatedChat='',originalDraft='',assessment=false}={}){
  let text=String(selection??'');
  let sent=false,cancelled=false;
  const disclosures=[
    'Your reviewed question is sent to the configured tutor provider only when you press Send.',
    'The payload includes the approved question text and the current lesson/scene context disclosed below.',
    'The original selection, unrelated chat, drafts and identifiers that you do not include in the approved text are not sent.'
  ];
  const contextKeys=['lessonId','title','progress','params','metrics','revision'];
  function snapshot(){
    const trimmed=text;
    const length=trimmed.length;
    const empty=trimmed.trim().length===0;
    const valid=!empty&&length<=MAX_CHARS;
    const error=empty?'Enter or select a question before sending.':
      length>MAX_CHARS?`This question is ${length} characters; the limit is ${MAX_CHARS}. Trim it before sending.`:null;
    return {text:trimmed,length,max:MAX_CHARS,valid,error,disclosures,
      sceneContext:Object.fromEntries(contextKeys.filter(k=>sceneContext[k]!==undefined).map(k=>[k,sceneContext[k]])),
      assessment,sent,cancelled,originalDraft};
  }
  return {
    maxLength:MAX_CHARS,
    state:snapshot,
    update(next){text=String(next??'');sent=false;cancelled=false;return snapshot();},
    cancel(){const keep=originalDraft;cancelled=true;text=String(originalDraft??'');return {cancelled:true,originalDraft:keep,sent:false};},
    // Build the payload only after review; explicit send is required to transmit.
    buildPayload(approvedText=text){
      const state=snapshot();
      if(!state.valid)throw Error(state.error);
      if(String(approvedText)!==text)throw Error('Payload must match the reviewed text exactly.');
      return {question:text,lessonId:sceneContext.lessonId,sceneContext:state.sceneContext,
        history:[],contextNote:'Imported question reviewed locally; other conversation excluded.'};
    },
    async send(transmit,{approvedText=text}={}){
      if(assessment)return {blocked:true,reason:'Imports are disabled during assessments.'};
      if(sent)return {duplicate:true};
      const payload=this.buildPayload(approvedText);
      sent=true;
      const result=await transmit(payload);
      return {sent:true,payload,result};
    }
  };
}
