// Dedicated, opt-in study server only. Never log audio, transcripts or credentials.
export async function transcribe(audio,mode,key,request=fetch){
  if(!key||!['transcribe','codemix'].includes(mode)||!audio.length||audio.length>1000000)
    throw Error('Invalid transcription input');
  const form=new FormData();
  form.set('file',new Blob([audio],{type:'audio/webm'}),'sample.webm');
  form.set('model','saaras:v4');
  form.set('mode',mode);
  const response=await request('https://api.sarvam.ai/speech-to-text',{
    method:'POST',headers:{'api-subscription-key':key},body:form,
    redirect:'error',signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw Error('Transcription unavailable');
  const {transcript}=await response.json();
  if(typeof transcript!=='string'||!transcript.trim()||transcript.length>300)
    throw Error('Check transcription length');
  return transcript;
}
