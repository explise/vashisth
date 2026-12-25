// Server-side provider adapter for the validated tutor interface.
// Credentials stay in the server process; unknown providers never silently fall back.
const DEFAULT_URLS={
  deepseek:'https://opencode.ai/zen/go/v1/chat/completions',
  sarvam:'https://api.sarvam.ai/v1/chat/completions'
};
const DEFAULT_MODELS={deepseek:'deepseek-v4.1-flash',sarvam:'sarvam-105b'};

export class ProviderError extends Error {
  constructor(message,code,extra={}){
    super(message);this.name='ProviderError';this.code=code;Object.assign(this,extra);
  }
}

export function providerConfig(provider,env=process.env){
  if(provider==='compatible'){
    const model=env.COMPATIBLE_MODEL?.trim();
    let base;
    try{base=new URL(env.COMPATIBLE_BASE_URL)}catch{}
    if(!model||!base||base.username||base.password||base.search||base.hash||
       !(base.protocol==='https:'||(base.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(base.hostname))))
      throw new ProviderError('Set a compatible model and safe base URL','invalid-provider');
    return {provider,key:env.COMPATIBLE_API_KEY,model,url:base.href.replace(/\/+$/,'')+'/chat/completions'};
  }
  if(!['deepseek','sarvam'].includes(provider))
    throw new ProviderError('Unsupported tutor provider '+provider,'invalid-provider');
  const key=provider==='deepseek'?env.OPENCODE_API_KEY:env.SARVAM_API_KEY;
  const model=provider==='deepseek'
    ?(env.OPENCODE_MODEL||DEFAULT_MODELS.deepseek)
    :(env.SARVAM_CHAT_MODEL||DEFAULT_MODELS.sarvam);
  const url=provider==='deepseek'
    ?(env.OPENCODE_API_URL||DEFAULT_URLS.deepseek)
    :(env.SARVAM_CHAT_URL||DEFAULT_URLS.sarvam);
  return {provider,key,model,url};
}

export function capabilityStates(env=process.env,selected=env.TUTOR_PROVIDER||'deepseek',failure=null){
  const textConfigured=!!providerConfig(selected,env).key;
  const speechConfigured=!!env.SARVAM_API_KEY;
  const text=!textConfigured?'unavailable':failure?'failed':'configured';
  return {
    provider:selected,
    capabilities:{
      text,
      transcription:speechConfigured?'configured':'unavailable',
      narration:speechConfigured?'configured':'unavailable'
    },
    states:{
      text:{state:text,reason:failure?.code?failure.code:(textConfigured?undefined:'missing-key')},
      transcription:{state:speechConfigured?'configured':'unavailable',reason:speechConfigured?undefined:'missing-key'},
      narration:{state:speechConfigured?'configured':'unavailable',reason:speechConfigured?undefined:'missing-key'}
    }
  };
}

function buildRequest(config,system,input,maxTokens,session){
  const messages=[{role:'system',content:system},{role:'user',content:JSON.stringify(input)}];
  if(config.provider==='compatible'){
    return {url:config.url,headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json'},
      body:{model:config.model,messages,max_tokens:maxTokens}};
  }
  if(config.provider==='deepseek'){
    return {url:config.url,headers:{Authorization:'Bearer '+config.key,'x-opencode-session':session,
      'Content-Type':'application/json','User-Agent':'VashisthLocal/2.0'},
      body:{model:config.model,messages,thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:maxTokens}};
  }
  // Sarvam chat completions expose an OpenAI-compatible message shape. The
  // subscription key is sent from the server only.
  return {url:config.url,headers:{'api-subscription-key':config.key,'Content-Type':'application/json',
    'User-Agent':'VashisthLocal/2.0'},
    body:{model:config.model,messages,...(config.model==='sarvam-105b'?{reasoning_effort:null,temperature:0.1}:{}),max_tokens:Math.max(512,maxTokens),response_format:{type:'json_object'}}};
}

function parseContent(raw){
  if(typeof raw!=='string')throw new ProviderError('Provider returned no text','invalid-json');
  try{
    const value=JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g,''));
    if(!value||typeof value!=='object'||Array.isArray(value))
      throw new ProviderError('Provider returned non-object JSON','invalid-json');
    return value;
  }catch(error){
    if(error instanceof ProviderError)throw error;
    throw new ProviderError('Provider returned invalid JSON','invalid-json');
  }
}

export function createProviderClient({provider=process.env.TUTOR_PROVIDER||'deepseek',env=process.env,
  fetchImpl=globalThis.fetch,session='local',timeoutMs=35000,budget=40,now=()=>Date.now()}={}){
  const config=providerConfig(provider,env);
  let requests=0,failures=0,billedUnits=0,totalLatencyMs=0,lastError=null;
  const telemetry=()=>({provider,requests,failures,billedUnits,totalLatencyMs:Math.round(totalLatencyMs),
    lastErrorCode:lastError?.code??null,remaining:Math.max(0,budget-requests)});
  async function complete(system,input,maxTokens,{signal}={}){
    if(!config.key){lastError=new ProviderError('Provider offline','unavailable');failures++;throw lastError;}
    if(requests>=budget){lastError=new ProviderError('Session budget exhausted','budget');failures++;throw lastError;}
    const serialized=JSON.stringify(input??null);
    if(typeof system!=='string'||!system||serialized.length>30000||!/^\d+$/.test(String(maxTokens)))
      {lastError=new ProviderError('Provider request rejected by bounds','invalid-request');failures++;throw lastError;}
    requests++;
    const started=now();
    const timeout=AbortSignal.timeout(timeoutMs);
    const combined=signal?AbortSignal.any([signal,timeout]):timeout;
    const req=buildRequest(config,system,input,Number(maxTokens),session);
    try{
      const response=await fetchImpl(req.url,{method:'POST',redirect:'error',signal:combined,headers:req.headers,body:JSON.stringify(req.body)});
      if(!response.ok){
        const code=response.status===401?'unauthorized':response.status===429?'rate-limited':
          response.status>=500?'provider-unavailable':'provider-rejected';
        throw new ProviderError('Provider status '+response.status,code,{status:response.status});
      }
      const json=await response.json();
      const content=json?.choices?.[0]?.message?.content;
      if(!json?.choices?.[0])throw new ProviderError('Provider response malformed','invalid-response');
      if(typeof content==='string')billedUnits+=Math.max(1,Math.ceil(content.length/4));
      if(json.usage?.total_tokens)billedUnits=Math.max(billedUnits,Number(json.usage.total_tokens)||0);
      const parsed=parseContent(content);
      lastError=null;
      return parsed;
    }catch(error){
      failures++;
      if(error instanceof ProviderError)lastError=error;
      else if(error?.name==='TimeoutError'||error?.name==='AbortError')
        lastError=new ProviderError(signal?.aborted?'Request cancelled':'Provider timed out','timeout');
      else lastError=new ProviderError('Provider request failed','network');
      throw lastError;
    }finally{
      totalLatencyMs+=Math.max(0,now()-started);
    }
  }
  return {
    provider,name:provider,config,
    complete,
    completion(signal){return (system,input,maxTokens)=>complete(system,input,maxTokens,{signal});},
    status(){return capabilityStates(env,provider,lastError?lastError:null).states.text;},
    overallStatus(){return capabilityStates(env,provider,lastError?lastError:null);},
    telemetry,
    cancellation:()=>new AbortController()
  };
}
