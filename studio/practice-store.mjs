// Device-only revision storage. Default is tab-only; local persistence needs
// explicit opt-in and stores only whitelisted fields.
export const DEVICE_KEY='vashisth.practice.v2';
export const CONSENT_KEY='vashisth.revision.consent.v1';
const TAB_KEY='vashisth.practice.v2.tab';
const LEGACY_PREFIXES=['vashisth.practice.v1.','astra.practice.v1.'];
const ALL_PREFIXES=['vashisth.practice.','astra.practice.','vashisth.revision.consent.'];
const ALLOWED_OUTCOMES=new Set([
  'independent','assisted','missed','hint','invalid',
  'delayed-unaided','delayed-assisted','delayed-missed','unattempted'
]);
const disclosure='Practice stays in this tab by default. Keeping it on this device lets the next visit on this browser read concept IDs, item IDs, outcome categories and review days on a shared device. Chat, raw answers, identity and study codes are never stored.';

function wrap(storage){
  if(!storage)return {available:false,get:()=>null,set:()=>false,remove:()=>false,keys:()=>[]};
  let broken=false;
  const get=key=>{try{return storage.getItem(key)}catch{broken=true;return null}};
  const set=(key,value)=>{try{storage.setItem(key,value);return true}catch{broken=true;return false}};
  const remove=key=>{try{storage.removeItem(key);return true}catch{broken=true;return false}};
  const keys=()=>{
    try{
      if(typeof storage.length==='number'&&typeof storage.key==='function'){
        const out=[];
        for(let i=0;i<storage.length;i++){const k=storage.key(i);if(typeof k==='string')out.push(k);}
        return out;
      }
      if(typeof storage.keys==='function')return [...storage.keys()];
      return Object.keys(storage);
    }catch{broken=true;return [];}
  };
  return {available:true,get,set,remove,keys,isBroken:()=>broken};
}

function sanitizeRecord(input){
  if(!input||typeof input!=='object')return null;
  const {conceptId,itemId,outcome,day}=input;
  if(typeof conceptId!=='string'||!conceptId||conceptId.length>80)return null;
  if(typeof itemId!=='string'||!itemId||itemId.length>80)return null;
  if(!ALLOWED_OUTCOMES.has(outcome))return null;
  const reviewDay=Number.isInteger(day)&&day>=0&&day<=100000?day:0;
  // Deliberately construct a fresh object with only whitelisted fields.
  return {conceptId,itemId,outcome,day:reviewDay};
}

function parseList(raw){
  try{
    const data=JSON.parse(raw??'null');
    if(!Array.isArray(data))return [];
    return data.map(sanitizeRecord).filter(Boolean);
  }catch{return [];}
}
function serialize(list){
  return JSON.stringify(list.map(r=>sanitizeRecord(r)).filter(Boolean));
}

export function createPracticeStore({tabStorage=globalThis.sessionStorage,deviceStorage=globalThis.localStorage}={}){
  const tab=wrap(tabStorage), device=wrap(deviceStorage);
  const memory={tab:[],device:[]};
  let lastWrite={tab:false,device:false};

  function read(scope){
    const source=scope==='tab'?tab:device;
    const key=scope==='tab'?TAB_KEY:DEVICE_KEY;
    const raw=source.get(key);
    if(raw===null||raw===undefined)return memory[scope].slice();
    const parsed=parseList(raw);
    memory[scope]=parsed;
    return parsed.slice();
  }
  function write(scope,list){
    const source=scope==='tab'?tab:device;
    const key=scope==='tab'?TAB_KEY:DEVICE_KEY;
    memory[scope]=list.slice();
    const ok=source.set(key,serialize(list))&&!source.isBroken?.();
    lastWrite[scope]=ok;
    return ok&&source.available;
  }
  function optedIn(){
    return device.get(CONSENT_KEY)==='1'&&!device.isBroken?.();
  }
  function legacyRecords(){
    const out=[];
    for(const [scope,source] of [['tab',tab],['device',device]]){
      if(scope==='device'&&!optedIn())continue;
      for(const key of source.keys()){
        if(!LEGACY_PREFIXES.some(prefix=>key.startsWith(prefix)))continue;
        const lesson=key.slice(LEGACY_PREFIXES.find(prefix=>key.startsWith(prefix)).length);
        try{
          const arr=JSON.parse(source.get(key)??'[]');
          if(!Array.isArray(arr))continue;
          arr.forEach((outcome,i)=>{
            if(typeof outcome==='string'&&ALLOWED_OUTCOMES.has(outcome))
              out.push({conceptId:lesson,itemId:`legacy-${key.split('.').at(-1)}-${i}`,outcome,day:0,legacy:true});
          });
        }catch{}
      }
    }
    return out;
  }
  function list(){
    const merged=new Map();
    const add=(rec,legacy=false)=>{
      const clean=sanitizeRecord(rec);
      if(!clean)return;
      const key=`${clean.conceptId}|${clean.itemId}|${clean.day}`;
      if(!merged.has(key))merged.set(key,legacy?{...clean,legacy:true}:clean);
    };
    for(const rec of read('tab'))add(rec);
    if(optedIn())for(const rec of read('device'))add(rec);
    for(const rec of legacyRecords())add(rec,true);
    return [...merged.values()];
  }
  return {
    disclosure,
    defaultScope(){return 'tab';},
    optedIn,
    optIn(){
      if(!device.available||device.isBroken?.())
        return {ok:false,persisted:false,reason:'Device storage is unavailable in this browser.'};
      const ok=device.set(CONSENT_KEY,'1')&&!device.isBroken();
      if(!ok)return {ok:false,persisted:false,reason:'Device storage is unavailable in this browser.'};
      // Copy any current tab records into device storage when opting in.
      const current=read('tab');
      const stored=read('device');
      const combined=[...stored];
      for(const rec of current)if(!combined.some(r=>r.conceptId===rec.conceptId&&r.itemId===rec.itemId&&r.day===rec.day&&r.outcome===rec.outcome))combined.push(rec);
      const persisted=write('device',combined);
      return {ok:true,persisted,scope:'device'};
    },
    optOut(){
      const removed=device.remove(CONSENT_KEY)&&device.remove(DEVICE_KEY);
      memory.device=[];
      return {ok:true,persisted:removed&&device.available,scope:'tab'};
    },
    record(input){
      const clean=sanitizeRecord(input);
      if(!clean)return {ok:false,persisted:false,reason:'Record contains fields outside the practice whitelist.'};
      const tabSafe=read('tab').filter(r=>!(r.conceptId===clean.conceptId&&r.itemId===clean.itemId&&r.day===clean.day));
      tabSafe.push(clean);
      const tabPersisted=write('tab',tabSafe);
      let devicePersisted=false,deviceAvailable=true;
      if(optedIn()){
        const deviceList=read('device').filter(r=>!(r.conceptId===clean.conceptId&&r.itemId===clean.itemId&&r.day===clean.day));
        deviceList.push(clean);
        devicePersisted=write('device',deviceList);
        deviceAvailable=deviceAvailable&&devicePersisted;
      }
      const persisted=tabPersisted&&(!optedIn()||devicePersisted);
      return {ok:true,persisted,scope:optedIn()?'device':'tab',
        reason:persisted?undefined:'Storage is unavailable; the record exists only in this page memory.'};
    },
    list,
    review(){return list().slice().sort((a,b)=>a.day-b.day);},
    erase(){
      const removed=[];
      for(const [scope,source] of [['tab',tab],['device',device]]){
        for(const key of source.keys()){
          if(ALL_PREFIXES.some(prefix=>key.startsWith(prefix))){source.remove(key);removed.push(key);}
        }
        source.remove(TAB_KEY);source.remove(DEVICE_KEY);source.remove(CONSENT_KEY);
      }
      memory.tab=[];memory.device=[];
      const available=tab.available&&device.available&&!tab.isBroken?.()&&!device.isBroken?.();
      return {ok:true,persisted:available,removedKeys:removed.length,scope:'all',
        note:available?'Erased local practice records and consent.':'Storage was unavailable; only in-memory records were cleared.'};
    },
    lastWrite(){return {...lastWrite};}
  };
}
