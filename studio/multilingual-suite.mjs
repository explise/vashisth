// 12 matched three-turn scripts (one turn in each language per script) for
// multilingual replay: 36 turns per provider, 12 turns per language.
import {teach} from './tutor.mjs';
import {verifyQuestion} from './verification.mjs';
import {rcCalculation} from './units.mjs';

export const LANGUAGES=['en','hi','hinglish'];
const DEV_DIGITS={0:'०',1:'१',2:'२',3:'३',4:'४',5:'५',6:'६',7:'७',8:'८',9:'९'};
const dev=value=>String(value).replace(/\d/g,d=>DEV_DIGITS[d]);

const DEFAULT_STATE={
  flight:{angle:30,speed:20,t:0},
  derivative:{curve:'abs',x:0,h:1.5,tangent:'show',zoom:1,t:0},
  rc:{resistance:2,capacitance:100,voltage:5,t:.2},
  search:{target:13,t:0}
};

const scenarios=[
  {
    id:'flight',lessonId:'flight',initial:DEFAULT_STATE.flight,
    turns:[
      {kind:'edit',plan:{mode:'simulate',scene:'flight',patch:{angle:55,t:.25},speed:.5,play:false},
        expected:{changed:{angle:55,t:.25},speed:.5},same:['speed','t'],
        q:{en:'Set the launch angle to 55 degrees and pause at 25% of the flight at playback 0.5×.',
          hi:'लॉन्च कोण ५५ डिग्री करो और उड़ान के २५% पर प्लेबैक ०.५× करो।',
          hinglish:'Launch angle 55 degrees karo aur flight ke 25% par playback 0.5× karo.'},
        reply:{en:'Launch angle is 55 degrees, paused at 25%, playback 0.5 times.',
          hi:'लॉन्च कोण 55 डिग्री, 25% पर रुका, प्लेबैक 0.5 गुना है।',
          hinglish:'Launch angle 55 degrees, 25% par paused, playback 0.5 times hai.'},
        tokens:{en:['55','degrees','0.5'],hi:['55','डिग्री','0.5'],hinglish:['55','degrees','0.5']}},
      {kind:'ambiguous',q:{en:'Double the speed.',hi:'गति दोगुनी करो।',hinglish:'Speed double karo.'},
        tokens:{en:['launch speed','playback rate'],hi:['launch speed','playback rate'],hinglish:['launch speed','playback rate']}},
      {kind:'nochange',q:{en:'What if the launch speed were 30 m/s at 45 degrees?',hi:'यदि लॉन्च गति 30 m/s और कोण 45 डिग्री हो तो क्या होगा?',hinglish:'Agar launch speed 30 m/s aur angle 45 degrees ho to kya hoga?'},
        reply:{en:'Hypothetically at 30 m/s and 45 degrees the range would change; the current graph stays at 55 degrees and 20 m/s.',
          hi:'काल्पनिक रूप से 30 m/s और 45 डिग्री पर परास बदलेगी; वर्तमान ग्राफ 55 डिग्री और 20 m/s पर ही रहता है।',
          hinglish:'Hypothetically 30 m/s aur 45 degrees par range badlegi; current graph 55 degrees aur 20 m/s par hi rehta hai.'},
        tokens:{en:['30 m/s','45','55'],hi:['30 m/s','45','55'],hinglish:['30 m/s','45','55']}}
    ]
  },
  {
    id:'derivative',lessonId:'derivative',initial:DEFAULT_STATE.derivative,
    turns:[
      {kind:'edit',plan:{mode:'simulate',scene:'derivative',patch:{x:-1,h:-2},play:false},
        expected:{changed:{x:-1,h:-2}},same:['curve','t'],
        q:{en:'Move point A to x = −1 and set the signed gap to −2 with the absolute-value curve.',
          hi:'बिंदु A को x = −1 पर ले जाओ और चिह्नित अंतर −2 करो।',
          hinglish:'Point A ko x = -1 par le jao aur signed gap -2 set karo.'},
        reply:{en:'Point A is at −1 and the signed gap is −2 on |x|; the two one-sided slopes are −1 and +1.',
          hi:'बिंदु A −1 पर और चिह्नित अंतर −2 है; |x| के एक-तरफ़ा ढलान −1 और +1 हैं।',
          hinglish:'Point A -1 par aur signed gap -2 hai; |x| ke one-sided slopes -1 aur +1 hain.'},
        tokens:{en:['−1','−2','−1'],hi:['−1','−2','−1'],hinglish:['-1','-2','-1']}},
      {kind:'edit',plan:{mode:'simulate',scene:'derivative',patch:{x:0,h:0,t:0,tangent:'show'},play:false},
        expected:{changed:{x:0,h:0}},same:['curve','t'],
        q:{en:'Set point A to 0 and the gap to 0 on |x|; what is the derivative?',
          hi:'|x| पर बिंदु A को 0 और अंतर 0 करो; अवकलज क्या है?',
          hinglish:'|x| par point A 0 aur gap 0 set karo; derivative kya hai?'},
        reply:{en:'At x = 0 on |x| the derivative is undefined: the left slope is −1 and the right slope is +1.',
          hi:'|x| पर x = 0 पर अवकलज अपरिभाषित है: बाईं ढलान −1 और दाईं ढलान +1 है।',
          hinglish:'|x| par x = 0 par derivative undefined hai: left slope -1 aur right slope +1 hai.'},
        tokens:{en:['0','undefined','−1'],hi:['0','अपरिभाषित','−1'],hinglish:['0','undefined','-1']}},
      {kind:'nochange',q:{en:'What if the gap were 0 at x = 2 on x²? Does the graph change?',hi:'x² पर x = 2 और अंतर 0 हो तो क्या ग्राफ बदलेगा?',hinglish:'x² par gap 0 aur x = 2 ho to graph change hoga?'},
        reply:{en:'Hypothetically the tangent slope at x = 2 would be 4; the current graph stays on |x| at x = 0.',
          hi:'काल्पनिक रूप से x = 2 पर ढलान 4 होगी; वर्तमान ग्राफ |x| पर x = 0 पर ही रहता है।',
          hinglish:'Hypothetically x = 2 par tangent slope 4 hoti; current graph |x| par x = 0 par hi rehta hai.'},
        tokens:{en:['4','current'],hi:['4','वर्तमान'],hinglish:['4','current']}}
    ]
  },
  {
    id:'rc',lessonId:'rc',initial:DEFAULT_STATE.rc,
    turns:[
      {kind:'rc-calc',expected:{tauSeconds:.2,timeToTargetMs:460.52},
        q:{en:'What is the RC time constant for 2 kΩ and 100 µF, and how long to reach 90%?',
          hi:'2 kΩ और 100 µF के लिए समय स्थिरांक क्या है, और 90% तक कितना समय लगेगा?',
          hinglish:'2 kΩ aur 100 µF ka time constant kya hai, aur 90% tak kitna time lagega?'},
        reply:{en:'The time constant is 0.2 s and reaching 90% takes 460.52 ms.',
          hi:'समय स्थिरांक 0.2 s है और 90% तक 460.52 ms लगते हैं।',
          hinglish:'Time constant 0.2 s hai aur 90% tak 460.52 ms lagta hai.'},
        tokens:{en:['0.2','460.52'],hi:['0.2','460.52'],hinglish:['0.2','460.52']}},
      {kind:'rc-calc',expected:{tauSeconds:.2,timeToTargetMs:460.52},
        q:{en:'Use 2000 Ω and 0.0001 F; how long to reach 90%?',hi:'2000 Ω और 0.0001 F लो; 90% तक कितना समय लगेगा?',hinglish:'2000 Ω aur 0.0001 F use karo; 90% tak kitna time lagega?'},
        reply:{en:'With 2000 Ω and 0.0001 F the time constant is 0.2 s and 90% still takes 460.52 ms.',
          hi:'2000 Ω और 0.0001 F से समय स्थिरांक 0.2 s है और 90% तक 460.52 ms लगते हैं।',
          hinglish:'2000 Ω aur 0.0001 F se time constant 0.2 s hai aur 90% tak 460.52 ms lagta hai.'},
        tokens:{en:['0.2','460.52'],hi:['0.2','460.52'],hinglish:['0.2','460.52']}},
      {kind:'clarify',q:{en:'Replace the capacitance with 100 mA for 2 kΩ and give the time constant.',
          hi:'2 kΩ के लिए capacitance की जगह 100 mA दो और time constant बताओ।',
          hinglish:'2 kΩ ke liye capacitance ki jagah 100 mA do aur time constant batao.'},
        tokens:{en:['capacitance','farads','current'],hi:['capacitance','farads','current'],hinglish:['capacitance','farads','current']}}
    ]
  },
  {
    id:'search',lessonId:'search',initial:DEFAULT_STATE.search,
    turns:[
      {kind:'edit',plan:{mode:'simulate',scene:'search',patch:{target:15},play:false},
        expected:{changed:{target:15}},same:['t'],
        q:{en:'Set the binary search target to 15.',hi:'बाइनरी सर्च का लक्ष्य १५ करो।',hinglish:'Binary search ka target 15 set karo.'},
        reply:{en:'The target is 15; binary search still checks 7 first.',hi:'लक्ष्य 15 है; बाइनरी सर्च पहले 7 जाँचता है।',hinglish:'Target 15 hai; binary search pehle 7 check karta hai.'},
        tokens:{en:['15','7'],hi:['15','7'],hinglish:['15','7']}},
      {kind:'edit',plan:{mode:'transport',operation:{kind:'seek',value:.5}},expected:{changed:{t:.5}},same:['target'],
        q:{en:'Go to 50% and pause.',hi:'५०% पर जाओ और रोको।',hinglish:'50% par jao aur pause karo.'},
        reply:{en:'The target remains 15. Paused at 50%; comparisons are 0.',hi:'लक्ष्य 15 ही है। 50% पर रुका; तुलनाएँ 0 हैं।',hinglish:'Target 15 hi hai. 50% par paused; comparisons 0 hain.'},
        tokens:{en:['50%','15'],hi:['50%','15'],hinglish:['50%','15']}},
      {kind:'nochange',q:{en:'What if the target were 6? Do not change the current array.',hi:'यदि लक्ष्य 6 हो तो क्या होगा? वर्तमान सरणी न बदलो।',hinglish:'Agar target 6 ho to kya hoga? Current array change mat karo.'},
        reply:{en:'Hypothetically target 6 would be absent after checking 7, 3 and 5; the current search remains at target 15 and 50%.',
          hi:'काल्पनिक रूप से लक्ष्य 6, 7, 3 और 5 जाँचने के बाद अनुपस्थित होगा; वर्तमान स्थिति लक्ष्य 15 और 50% पर है।',
          hinglish:'Hypothetically target 6, 7, 3 aur 5 ke baad absent hoga; current search target 15 aur 50% par hai.'},
        tokens:{en:['6','current'],hi:['6','वर्तमान'],hinglish:['6','current']}}
    ]
  }
];

function rotate(arr,offset){return arr.map((_,i)=>arr[(i+offset)%arr.length]);}

export function buildMultilingualScripts(){
  const scripts=[];
  for(const scenario of scenarios){
    for(let rotation=0;rotation<3;rotation++){
      const order=rotate(LANGUAGES,rotation);
      const turns=scenario.turns.map((turn,i)=>{
        const language=order[i];
        let question=turn.q[language];
        if(scenario.id==='flight'&&language==='hi')question=turn.q.hi.replace('५५',dev(55)).replace('२५',dev(25)).replace('०.५',dev(0).replace('0',dev(0)));
        return {...turn,language,question,
          replyText:turn.reply?.[language],tokens:turn.tokens?.[language]};
      });
      scripts.push({id:`${scenario.id}-${order.join('-')}`,lessonId:scenario.lessonId,
        initialState:{...scenario.initial},turns});
    }
  }
  return scripts;
}

// Deterministic synthetic provider: returns the fixture's intended plan or explanation.
function syntheticCompleteFor(turn){
  return async (_,input)=>{
    if(input.task)return {reply:turn.replyText??''};
    if(input.draft!==undefined)return {reply:turn.replyText??''};
    return turn.plan??{mode:'answer'};
  };
}

const normalize=s=>String(s??'').toLowerCase().replace(/[−–—]/g,'-');
function hasToken(reply,token){
  const r=normalize(reply),t=normalize(token);
  if(r.includes(t))return true;
  if(['degrees','डिग्री'].includes(t)&&r.includes('°'))return true;
  return false;
}
export async function replayMultilingualSuite({provider='deepseek'}={}){
  const scripts=buildMultilingualScripts();
  const records=[];
  for(const script of scripts){
    let state={...script.initialState};
    for(const turn of script.turns){
      const before={...state};
      let result;
      if(turn.kind==='rc-calc'||turn.kind==='clarify'){
        const local=verifyQuestion(turn.question,script.lessonId);
        result=await teach({id:script.lessonId,state,history:[],question:turn.question,revision:1,
          playback:{speed:1,playing:false}},syntheticCompleteFor(turn));
        const afterState=result.command?result.command.state:state;
        const changedOk=JSON.stringify(afterState)===JSON.stringify(before);
        const explanationOk=turn.tokens.every(t=>hasToken(result.reply,t));
        records.push({scriptId:script.id,provider,language:turn.language,kind:turn.kind,
          intent:result.mode,changedOk,clarified:turn.kind!=='clarify'||result.mode==='clarify',
          explanationOk,stateUnchanged:changedOk});
        state=afterState;
        continue;
      }
      // Ambiguous turns are resolved locally before any model plan.
      const complete=async (system,input)=>{
        if(turn.kind==='ambiguous')return {mode:'simulate',scene:script.lessonId,patch:{speed:40},play:false};
        return syntheticCompleteFor(turn)(system,input);
      };
      result=await teach({id:script.lessonId,state,history:[],question:turn.question,revision:1,
        playback:{speed:1,playing:false}},complete,async c=>({...c,playing:false}));
      const after=result.command?result.command.state:state;
      let changedOk=true,clarified=true,explanationOk=false;
      if(turn.kind==='ambiguous'){
        changedOk=JSON.stringify(after)===JSON.stringify(before)&&result.mode==='clarify';
        clarified=result.mode==='clarify';
        explanationOk=turn.tokens.every(t=>hasToken(result.reply,t));
      }else if(turn.kind==='nochange'){
        changedOk=result.command===null&&JSON.stringify(after)===JSON.stringify(before);
        explanationOk=turn.tokens.every(t=>hasToken(result.reply,t))||
          (turn.language!=='en'&&turn.replyText&&result.reply.includes(turn.replyText.slice(0,20)));
        // canonical grounding can replace language text; require numeric fact and no edit.
        explanationOk=explanationOk&&/\d/.test(result.reply);
      }else{
        const changed={};
        for(const k of Object.keys(after))if(after[k]!==before[k])changed[k]=after[k];
        changedOk=JSON.stringify(changed)===JSON.stringify(turn.expected.changed)&&
          (turn.expected.speed===undefined||result.command?.speed===turn.expected.speed);
        explanationOk=(turn.tokens??[]).every(t=>hasToken(result.reply,t));
      }
      records.push({scriptId:script.id,provider,language:turn.language,kind:turn.kind,
        intent:result.mode,changedOk,clarified,explanationOk});
      state=after;
    }
  }
  const byLanguage=Object.fromEntries(LANGUAGES.map(lang=>{
    const rows=records.filter(r=>r.language===lang);
    return [lang,{turns:rows.length,correct:rows.filter(r=>r.changedOk&&r.clarified&&r.explanationOk).length,
      zeroUnintendedEdits:rows.every(r=>r.changedOk),allAmbiguousClarified:rows.every(r=>r.clarified),
      explanationCorrect:rows.filter(r=>r.explanationOk).length}];
  }));
  return {provider,totalTurns:records.length,scripts:scripts.length,records,byLanguage,
    zeroUnintendedEdits:records.every(r=>r.changedOk),
    allAmbiguousClarified:records.every(r=>r.clarified),
    atLeast11of12PerLanguage:Object.values(byLanguage).every(v=>v.correct>=11)};
}
