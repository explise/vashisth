// The browser, not the requested play flag, determines the actual playback state.
// Canonicalize only sentences that assert playback or flight facts. This also
// handles ambiguous negations such as "not yet at the apex" at exactly t=0.5.
const status=/\b(?:playing|paused|running(?! total)|stopped|resumed|ruka|ruki|pause hai|play ho|chal rah\w*|ruk gaya|playback (?:is|at|speed|rate)|(?:half|double|normal|quarter)[ -]speed)\b|चल रह|रुका|रुकी|पॉज़|पॉज|रोक दिया|आधी गति|प्लेबैक/iu;
const rate=/(?:^|\s)(?:[0०]?\.[0-9०-९]+|[1-9१-९])\s*×(?!\s*\d)|\d(?:\.\d+)?x\s*(?:speed|playback|rate|par|पे)|(?:speed|playing|playback|rate|paused|animation|गति)\D{0,12}\d(?:\.\d+)?x\b/iu;
const phaseWords=/\b(?:apex|peak|highest point|maximum height|top of (?:the |its )?(?:trajectory|arc|path)|rising|falling|ascending|descending|halfway|upar|neeche|niche)\b|शीर्ष|शिखर|चरम|अधिकतम ऊँचाई|ऊपर|नीचे|उठ रह|गिर रह/iu;
const distance=/\b(?:range|horizontal distance|farther|further|shorter|longer distance|doori)\b|दूरी|रेंज|परास/iu;
const comparison=/\b(?:more|less|greater|smaller|shorter|longer|farther|further|different|unequal|larger|zyada|jyada|kam|nahi|not)\b|कम|ज्यादा|ज़्यादा|अलग|नहीं|≠/iu;

const phases={
  launch:['Launching','प्रक्षेपण','Launch ho raha hai'],
  ascending:['Rising toward the apex','शीर्ष की ओर बढ़ रहा है','Apex ki taraf badh raha hai'],
  'at apex':['At the apex','शीर्ष पर है','Apex par hai'],
  descending:['Descending after the apex','शीर्ष पार करके नीचे आ रहा है','Apex ke baad neeche aa raha hai'],
  landing:['Landed','ज़मीन पर पहुँच गया','Zameen par pahunch gaya']
};

export function groundedReply(reply,{lesson,playback,question,language}){
  if(!lesson||!playback)return reply;
  const {phase,velocityMetresPerSecond,otherAngleDegrees}=lesson.derived;
  const t=lesson.progressFraction;
  const lang=language==='hi-IN'?1:language?0:/[\u0900-\u097f]/.test(question)?1:
    /\b(?:hai|hain|kya|abhi|ka|ki|ko|par|karo|dikhao|batao|pe|aur|nahi|kitni)\b/i.test(question)?2:0;
  const keep=[];
  const pairedAngles=phase&&(
    new RegExp('\\b'+otherAngleDegrees+'\\s*(?:°|degrees?|डिग्री)','iu').test(reply)||
    /complementary|पूरक|other (?:arc|angle|launch)/i.test(reply)
  );
  let correctStatus=false,correctPhase=false,correctRange=false;
  for(const sentence of reply.split(/(?<=[.!?।])\s+|\n+/u)){
    const transport=status.test(sentence)||rate.test(sentence);
    // Keep a general explanation that applies at every frame.
    const principle=/^at the apex,? (?:the )?(?:vertical velocity (?:is zero|vanishes)|horizontal velocity (?:is unchanged|remains constant))\b/i.test(sentence);
    const landmark=phase&&!principle&&phaseWords.test(sentence);
    const range=pairedAngles&&distance.test(sentence)&&comparison.test(sentence);
    if(!transport&&!landmark&&!range)keep.push(sentence);
    correctStatus||=transport;
    correctPhase||=landmark;
    correctRange||=range;
  }
  if(!correctStatus&&!correctPhase&&!correctRange)return reply;

  const label=playback.playing?['Playing','चल रहा है','Chal raha hai']:
    t===1?['Ended','पूरा हुआ','Poora hua']:['Paused','रुका हुआ है','Ruka hua hai'];
  const progress=t===1?100:Math.min(99.99,Number((100*t).toFixed(2)));
  const facts=[label[lang]+' · '+playback.speed+'× · '+progress+'%'];
  if(phase){
    const vy=Number(velocityMetresPerSecond[1].toPrecision(4));
    facts.push(lesson.values.Angle+' · '+phases[phase][lang]+' (vᵧ = '+vy+' m/s).');
    if(correctPhase)facts.push([
      'Gravity reduces the upward velocity to zero at the apex, then accelerates the projectile downward.',
      'गुरुत्व के कारण शीर्ष पर ऊर्ध्वाधर वेग शून्य होता है और फिर वस्तु नीचे आती है।',
      'Gravity ki wajah se apex par vertical velocity zero hoti hai, phir projectile neeche aata hai.'
    ][lang]);
    if(correctRange)facts.push([
      'Both angles give the same range because sin(2θ) is unchanged for complementary angles.',
      'दोनों पूरक कोणों के लिए sin(2θ) समान है, इसलिए क्षैतिज दूरी बराबर है।',
      'Dono complementary angles ka sin(2θ) same hai, isliye range barabar hai.'
    ][lang]+' '+lesson.values.Angle+' / '+otherAngleDegrees+'° → '+lesson.metrics.Range+'.');
  }
  return [...facts,...keep].join('\n');
}
