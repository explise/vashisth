// Uttterance lifecycle: any interruption logically silences immediately and
// rejects late chunks from invalidated provider utterances.
export function createUtteranceQueue({provider=null,now=()=>Date.now(),onPlay=()=>{},onAnnounce=()=>{},onSilence=()=>{}}={}){
  let token=0;
  let active=null;
  let stoppedAnnounced=false;
  let rejectedLate=0;
  let lastSilencedAt=null;
  let lastStopReason=null;
  const announceOnce=text=>{if(!stoppedAnnounced){stoppedAnnounced=true;onAnnounce(text);}};
  function silence(reason='stop'){
    const had=!!active;
    token++;
    const previous=active;
    active=null;
    lastSilencedAt=now();
    lastStopReason=reason;
    try{previous?.cancel?.();}catch{}
    try{provider?.cancel?.(previous?.utteranceId);}catch{}
    onSilence({reason,hadActive:had,at:lastSilencedAt});
    if(had||reason==='keyboard-stop')announceOnce('Narration stopped');
    return {silenced:true,reason,hadActive:had};
  }
  return {
    speak({lessonId,revision,progress,text,utteranceId}={}){
      if(!provider)return {unavailable:true,reason:'Narration provider is unavailable; captions remain on screen.'};
      token++;
      const currentToken=token;
      const id=utteranceId??('utt-'+currentToken);
      stoppedAnnounced=false;
      const current={token:currentToken,utteranceId:id,lessonId,revision,progress,text,cancelled:false};
      active=current;
      const event={lessonId,revision,progress,text,utteranceId:id};
      let cancelled=false;
      const cancel=()=>{cancelled=true;current.cancelled=true;};
      current.cancel=cancel;
      provider.speak({...event,onChunk:chunk=>{
        // Late chunks from any invalidated utterance are rejected even if the
        // provider cannot cancel the underlying request.
        if(cancelled||active!==current||currentToken!==token||current.cancelled){rejectedLate++;return {accepted:false,late:true};}
        if(chunk?.utteranceId&&chunk.utteranceId!==id){rejectedLate++;return {accepted:false,late:true};}
        onPlay(chunk,event);
        return {accepted:true};
      }});
      return {started:true,utteranceId:id,token:currentToken};
    },
    interrupt(reason='stop'){return silence(reason);},
    stop(){return silence('stop');},
    pause(){return silence('pause');},
    scrub(){return silence('scrub');},
    typing(){return silence('typing');},
    recording(){return silence('recording');},
    undo(){return silence('undo');},
    navigate(lessonId){return {...silence('navigation'),lessonId};},
    stopFromKeyboard(){
      const result=silence('keyboard-stop');
      if(!stoppedAnnounced)announceOnce('Narration stopped');
      return result;
    },
    replay(){return {requiresExplicitRequest:true};},
    state(){return {active:active?{...active}:null,rejectedLate,lastSilencedAt,lastStopReason,
      silencedWithinMs:lastSilencedAt===null?null:Math.max(0,now()-lastSilencedAt)};},
    stats(){return {rejectedLate,lastSilencedAt,lastStopReason};}
  };
}
