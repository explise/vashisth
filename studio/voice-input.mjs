// Push-to-talk review state machine. Audio is never stored by the app; a
// transcript stays editable until explicit submission.
export function createVoiceInput({transcribe=null,language='en',assessment=false,onState=()=>{}}={}){
  const disclosure='Microphone audio is sent only after you press Start and hold to talk. The transcript is editable before sending, and no audio or transcript is stored after this panel closes.';
  let state='idle';
  let session=0;
  let typedDraft='';
  let transcript='';
  let draft='';
  let stream=null;
  let sent=false;
  let error=null;
  const emit=()=>onState({state,transcript,draft,typedDraft,error,assessment});
  const stopTracks=()=>{
    try{stream?.getTracks?.().forEach(t=>t.stop?.());}catch{}
    stream=null;
  };
  return {
    disclosure,language,assessment,
    get state(){return state;},
    async start({typed='',canListen=true}={}){
      if(assessment)return {blocked:true,reason:'Voice is disabled during unaided assessments.',state};
      if(!transcribe)return {unavailable:true,reason:'Speech transcription is unavailable; your typed draft is preserved.',state};
      if(!canListen)return {denied:true,reason:'Microphone permission was not granted; type instead.',state};
      session++;
      typedDraft=typed;transcript='';draft='';sent=false;error=null;
      state='recording';emit();
      return {ok:true,state,disclosure,
        stopHint:'Release or press Stop to stop recording. Cancel discards this recording.'};
    },
    attachStream(mediaStream){
      if(state!=='recording'){try{mediaStream?.getTracks?.().forEach(t=>t.stop?.())}catch{}return {ignored:true};}
      stream=mediaStream;
      return {attached:true};
    },
    release(){
      stopTracks();
      if(state==='recording')return this.stop();
      return {state};
    },
    async stop(){
      if(state!=='recording')return {state};
      stopTracks();
      state='transcribing';emit();
      const token=session;
      try{
        const result=await transcribe({language,mode:'saaras',outputMode:'transcript'});
        if(token!==session||state!=='transcribing')return {discarded:true,reason:'Stale transcript discarded.'};
        transcript=typeof result==='string'?result:(result?.transcript??'');
        // Preserve the learner's typed draft; the editable transcript is offered separately.
        draft=typedDraft?typedDraft:transcript;
        state='review';emit();
        return {ok:true,state,transcript,draft,typedDraft};
      }catch(e){
        if(token!==session)return {discarded:true};
        error=e?.name==='NotAllowedError'?'Microphone permission denied.':'Transcription failed; type instead.';
        state='denied';emit();
        return {denied:true,reason:error,typedDraft};
      }
    },
    edit(value){
      if(state!=='review')return {ignored:true,state};
      transcript=String(value??'').slice(0,1500);
      draft=transcript;
      emit();
      return {ok:true,draft};
    },
    async submit(sender){
      if(sent)return {duplicate:true};
      if(state!=='review')return {error:'Review a transcript before sending.'};
      const text=draft.trim();
      if(!text)return {error:'Empty transcript; edit it or cancel.'};
      sent=true;state='submitted';emit();
      const result=await sender(text);
      return {sent:true,text,result};
    },
    cancel(){
      session++;
      stopTracks();
      const restore=typedDraft;
      state='idle';transcript='';draft='';error=null;emit();
      return {cancelled:true,typedDraft:restore,applied:false};
    },
    navigate(nextLessonId){
      // Any late transcript from an earlier lesson is discarded.
      session++;stopTracks();
      if(state!=='idle'){state='idle';transcript='';draft='';emit();}
      return {discarded:true,lessonId:nextLessonId};
    },
    getDraft(){return {typedDraft,transcript,draft,state};}
  };
}
