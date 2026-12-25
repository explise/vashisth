// Anonymous next-day matching rehearsal. Stores only coded arm/set/window
// assignments and aggregate counts; no identities or participant records.
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeStudyCode(random=Math.random){
  let code='V';
  for(let i=0;i<6;i++)code+=ALPHABET[Math.floor(random()*ALPHABET.length)];
  return code;
}

export function createMatchingLedger(){
  const byCode=new Map();
  return {
    reserve(code,{arm,set,windowHours=[20,28]}={}){
      if(!/^V[A-Z0-9]{6}$/.test(code))return {ok:false,error:'Invalid code format'};
      if(byCode.has(code))return {ok:false,error:'Duplicate code rejected',code};
      if(!['interactive','static'].includes(arm))return {ok:false,error:'Unknown arm'};
      if(!['A','B'].includes(set))return {ok:false,error:'Unknown unused set'};
      byCode.set(code,{code,arm,set,windowHours,used:false,returnedAtHours:null});
      return {ok:true};
    },
    matchReturn(code,hours){
      if(!byCode.has(code))return {matched:false,error:'Unknown code rejected without guessing'};
      const record=byCode.get(code);
      if(record.used)return {matched:false,error:'Duplicate return rejected',code};
      if(!Number.isFinite(hours)||hours<record.windowHours[0]||hours>record.windowHours[1])
        return {matched:false,error:'Outside follow-up window; mark expired',code,hours};
      record.used=true;record.returnedAtHours=hours;
      return {matched:true,code,arm:record.arm,set:record.set,hours};
    },
    aggregate(){
      const rows=[...byCode.values()];
      return {
        reserved:rows.length,returned:rows.filter(r=>r.used).length,
        byArm:Object.fromEntries(['interactive','static'].map(arm=>[arm,rows.filter(r=>r.arm===arm&&r.used).length])),
        bySet:Object.fromEntries(['A','B'].map(set=>[set,rows.filter(r=>r.set===set&&r.used).length]))
      };
    },
    clear(){byCode.clear();return {cleared:true};}
  };
}

// Rehearse six dummy codes with shuffled returns and deliberate invalid probes.
export function rehearseAnonymousMatching(){
  const ledger=createMatchingLedger();
  const assignments=[
    {code:'VAAAAAA',arm:'interactive',set:'A'},{code:'VBBBBBB',arm:'static',set:'B'},
    {code:'VCCCCCC',arm:'interactive',set:'B'},{code:'VDDDDDD',arm:'static',set:'A'},
    {code:'VEEEEEE',arm:'interactive',set:'A'},{code:'VFFFFFF',arm:'static',set:'B'}
  ];
  for(const a of assignments){const r=ledger.reserve(a.code,{arm:a.arm,set:a.set});if(!r.ok)throw Error(r.error);}
  const shuffled=[
    ['VFFFFFF',23],['VAAAAAA',21],['VCCCCCC',27],['VEEEEEE',20],['VBBBBBB',22],['VDDDDDD',28]
  ];
  let matched=0;
  for(const [code,hours] of shuffled){
    const r=ledger.matchReturn(code,hours);
    if(!r.matched)throw Error('Failed match: '+code+' '+r.error);
    if(!assignments.find(a=>a.code===code&&a.set===r.set))throw Error('Wrong unused set');
    matched++;
  }
  const duplicate=ledger.matchReturn('VAAAAAA',25);
  const unknown=ledger.matchReturn('VZZZZZZ',25);
  const expired=ledger.reserve('VGGGGGG',{arm:'static',set:'A'});
  const expiredMatch=ledger.matchReturn('VGGGGGG',30);
  const missing=ledger.matchReturn('VHHHHHH',24);
  return {matched,total:6,pass:matched===6&&duplicate.error==='Duplicate return rejected'&&
    unknown.matched===false&&expired.ok&&expiredMatch.matched===false&&missing.matched===false,
    rejected:{duplicate:duplicate.error,unknown:unknown.error,expired:expiredMatch.error,missing:missing.error},
    aggregate:ledger.aggregate()};
}
