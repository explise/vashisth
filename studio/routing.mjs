import {createProviderClient} from './providers.mjs';
import {locales} from './locales.mjs';

// A plan and a spoken explanation can have different providers. No failover.
export function routing(env,session,fetchImpl){
 const split=Boolean(!env.TUTOR_PROVIDER&&env.SARVAM_API_KEY&&env.OPENCODE_API_KEY);
 const teacher=env.TUTOR_PROVIDER||(env.SARVAM_API_KEY?'sarvam':'deepseek');
 const planner=env.ANIMATION_PROVIDER||(split?'deepseek':teacher);
 const client=provider=>createProviderClient({provider,env,session,fetchImpl,
   timeoutMs:Number(env.TUTOR_TIMEOUT_MS)||35000,budget:Number(env.TUTOR_SESSION_BUDGET)||40});
 const tutor=client(teacher);
 const animation=planner===teacher?tutor:client(planner);
 const connected=!!(tutor.config.key&&animation.config.key);
 function forTurn(signal,language){
   const complete=tutor.completion(signal);
   const explain=(system,input,limit)=>complete(language&&system.startsWith('You are Vashisth')?
     system+' Write the reply in '+locales[language][1]+' using its native script. Keep numerical values, formulas and SI unit symbols unchanged.':system,input,limit);
   return {explain,plan:animation.completion(signal)};
 }
 function status(){
   return {...tutor.overallStatus(),connected,telemetry:tutor.telemetry(),animation:{
     provider:planner,state:animation.status().state,telemetry:animation.telemetry()}};
 }
 return {connected,forTurn,status};
}
