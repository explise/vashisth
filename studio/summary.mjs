import {read} from './core.mjs';

// Expand abbreviated units that speech engines may skip or pronounce as letters.
const units={
  m:'meters',s:'seconds','m/s':'meters per second',cm:'centimeters',
  AU:'astronomical units','AU/yr':'astronomical units per year',yr:'years','/yr':'per year',
  V:'volts',mA:'milliamps',kN:'kilonewtons','kN·m':'kilonewton meters',Hz:'hertz',
  '°':'degrees',rad:'radians','°C':'degrees Celsius',kJ:'kilojoules','×':'times','%':'percent'
};
function measurement(value){
  if(value===undefined)return {};
  const text=String(value);
  const parts=text.match(/^(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*(.*)$/);
  if(!parts)return {speech:text.replace('—','no samples').replace('⅓','one third')};
  const [,number,unit]=parts;
  const speech=number.replace(/^-/, 'minus ').replace(/e([+-]?\d+)$/,(_,n)=>' times ten to the power '+String(Number(n)).replace(/^-/, 'minus '));
  if(unit==='!')return {speech:speech+' factorial'};
  if(unit.startsWith('/ '))return {speech:speech+' of '+unit.slice(2)};
  const name=units[unit]??unit;
  const spokenUnit=Math.abs(Number(number))===1?name.replace(/(meter|second|unit|year|volt|milliamp|kilonewton|degree|radian|kilojoule|time)s\b/,'$1'):name;
  return {number:Number(number),unit,speech:unit?speech+' '+spokenUnit:speech};
}

export function summarize(scene,state,previousState,event){
  const before=previousState?read(scene,previousState):{};
  const {t}=state;
  const percent=t===1?100:Math.min(99,Math.round(t*100));
  const summary=[scene.title,event+' at '+percent+' percent'];
  if(scene.id==='flight'){
    summary.push(t===0?'Launch':t===1?'Landed':t===.5?'At the apex':t<.5?'Rising':'Descending');
  }
  for(const [label,value] of Object.entries(read(scene,state))){
    if(label==='Tangent'&&value==='No derivative'){
      summary.push('Derivative undefined at x equals '+measurement(state.x).speech);
      continue;
    }
    const now=measurement(value),prior=measurement(before[label]);
    // Only compare like quantities. A unit switch is not a reversal of motion.
    const difference=now.number!=null&&prior.number!=null&&now.unit===prior.unit?now.number-prior.number:0;
    const change=difference>0?' increased to ':difference<0?' decreased to ':' ';
    summary.push(label.replace('at 3 m','at 3 meters')+change+now.speech);
  }
  return summary.join('. ')+'.';
}
