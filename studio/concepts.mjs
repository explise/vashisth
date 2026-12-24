// Stable concept and prerequisite map. The cusp is a separate concept.
export const concepts={
  'secant-slope':{id:'secant-slope',title:'Secant slope',lesson:'derivative',prerequisites:[],
    description:'Average slope between two points on a graph.'},
  'limiting-slope':{id:'limiting-slope',title:'Limiting slope',lesson:'derivative',prerequisites:['secant-slope'],
    description:'The slope a secant approaches as the interval shrinks.'},
  'instantaneous-velocity':{id:'instantaneous-velocity',title:'Instantaneous velocity',lesson:'derivative',prerequisites:['limiting-slope'],
    description:'The limit of average velocity over shorter time intervals.'},
  'cusp-at-zero':{id:'cusp-at-zero',title:'Corner at |x| = 0',lesson:'derivative',prerequisites:['limiting-slope'],
    description:'One-sided slopes −1 and +1 differ, so no single tangent slope exists at zero.'}
};

// Validate a plain array or id-keyed map of concept records.
export function validateConceptGraph(input=concepts){
  const list=Array.isArray(input)?input:Object.values(input);
  const byId=new Map();
  for(const concept of list){
    if(!concept||typeof concept.id!=='string'||!concept.id)throw Error('Invalid concept id');
    if(byId.has(concept.id))throw Error('Duplicate concept '+concept.id);
    byId.set(concept.id,concept);
  }
  for(const concept of list){
    if(!Array.isArray(concept.prerequisites))throw Error('Prerequisites must be an array for '+concept.id);
    const seen=new Set();
    for(const p of concept.prerequisites){
      if(seen.has(p))throw Error('Duplicate prerequisite '+p+' on '+concept.id);
      seen.add(p);
      if(!byId.has(p))throw Error('Missing prerequisite target '+p+' for '+concept.id);
      if(p===concept.id)throw Error('Self cycle on '+concept.id);
    }
  }
  const visiting=new Set(),done=new Set();
  const visit=id=>{
    if(done.has(id))return;
    if(visiting.has(id))throw Error('Prerequisite cycle involving '+id);
    visiting.add(id);
    for(const p of byId.get(id).prerequisites)visit(p);
    visiting.delete(id);done.add(id);
  };
  for(const id of byId.keys())visit(id);
  return true;
}

// Ordered prerequisite chain ending at target (prerequisites first).
export function prerequisitePath(targetId,input=concepts){
  validateConceptGraph(input);
  const byId=Array.isArray(input)?new Map(input.map(c=>[c.id,c])):new Map(Object.entries(input));
  if(!byId.has(targetId))throw Error('Unknown concept '+targetId);
  const out=[];
  const walk=id=>{
    for(const p of byId.get(id).prerequisites)walk(p);
    if(!out.includes(id))out.push(id);
  };
  walk(targetId);
  return out;
}

export function directPrerequisite(skillId){
  const concept=concepts[skillId];
  if(!concept||!concept.prerequisites.length)return null;
  return concept.prerequisites[0];
}

export function conceptForSkill(skillId){
  return concepts[skillId]??null;
}
