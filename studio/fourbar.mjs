// Planar four-bar linkage position model and analytic rocker rate.
// Pivots O2=(0,0), O4=(ground,0). Angles are radians unless a name says Degrees.
const DEG=Math.PI/180;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));

export const FOURBAR_DEFAULTS={ground:80,crank:10,coupler:55,rocker:45,crankRateRadPerSec:2};

export function linkLengths(params){
  const {ground,crank,coupler,rocker}=params;
  return {ground,crank,coupler,rocker};
}

export function pivotDistance({ground,crank},thetaRad){
  // Distance from the crank tip A to the fixed pivot O4.
  const ax=crank*Math.cos(thetaRad),ay=crank*Math.sin(thetaRad);
  return Math.hypot(ground-ax,-ay);
}

// Intersection branch +1 (open assembly) is used consistently.
export function poseAt(params,thetaDeg,branch=1){
  const {ground,crank,coupler,rocker}=params;
  const theta=thetaDeg*DEG;
  const O4=[ground,0], A=[crank*Math.cos(theta),crank*Math.sin(theta)];
  const d=Math.hypot(O4[0]-A[0],O4[1]-A[1]);
  const maxReach=coupler+rocker, minReach=Math.abs(coupler-rocker);
  if(d>maxReach+1e-7)return {feasible:false,status:'infeasible',thetaDeg,d,maxReach,minReach,
    crankTip:A,reason:`pivot-to-crank-tip distance ${d.toFixed(2)} mm exceeds coupler + rocker = ${maxReach} mm`};
  if(d<minReach-1e-7)return {feasible:false,status:'infeasible',thetaDeg,d,maxReach,minReach,
    crankTip:A,reason:`pivot-to-crank-tip distance ${d.toFixed(2)} mm is shorter than |coupler − rocker| = ${minReach} mm`};
  const limit=Math.abs(d-maxReach)<1e-7||Math.abs(d-minReach)<1e-7;
  const base=Math.atan2(O4[1]-A[1],O4[0]-A[0]);
  const a2=(coupler*coupler-rocker*rocker+d*d)/(2*d);
  const h2=coupler*coupler-a2*a2;
  const h=Math.sqrt(Math.max(0,h2));
  const alpha=Math.atan2(h,a2);
  const arm=base+branch*alpha;
  const B=[A[0]+coupler*Math.cos(arm),A[1]+coupler*Math.sin(arm)];
  const rockerAngle=Math.atan2(B[1]-O4[1],B[0]-O4[0]);
  return {
    feasible:true,status:limit?'limit':'ok',limit,thetaDeg,theta,
    d,maxReach,minReach,crankTip:A,rockerJoint:B,rockerAngle,
    closure:{couplerError:Math.abs(Math.hypot(B[0]-A[0],B[1]-A[1])-coupler),
      rockerError:Math.abs(Math.hypot(B[0]-O4[0],B[1]-O4[1])-rocker)},
    reason:limit?`pivot-to-crank-tip distance ${d.toFixed(2)} mm equals the reach limit (${Math.abs(d-maxReach)<1e-7?'coupler + rocker':'|coupler − rocker|'})`:undefined
  };
}

// Analytic signed rocker angular velocity dφ/dt in rad/s given a constant
// physical crank angular rate. Playback speed is not an input.
export function rockerRate(params,thetaDeg,crankAngularVelocityRadPerSec=FOURBAR_DEFAULTS.crankRateRadPerSec){
  const pose=poseAt(params,thetaDeg);
  if(!pose.feasible||pose.status==='limit')return null;
  const {crank,coupler,rocker,ground}=params;
  const theta=thetaDeg*DEG;
  const A=pose.crankTip,B=pose.rockerJoint;
  const u=[(B[0]-A[0])/coupler,(B[1]-A[1])/coupler];
  const v=[(B[0]-ground)/rocker,(B[1]-0)/rocker];
  const Aprime=[-crank*Math.sin(theta),crank*Math.cos(theta)];
  const rhs=u[0]*Aprime[0]+u[1]*Aprime[1];
  const det=u[0]*v[1]-u[1]*v[0];
  if(Math.abs(det)<1e-10)return null;
  const Bprime=[rhs*v[1]/det,-v[0]*rhs/det];
  const phiPrime=(v[0]*Bprime[1]-v[1]*Bprime[0])/rocker;
  const rate=phiPrime*crankAngularVelocityRadPerSec;
  return Number.isFinite(rate)?rate:null;
}

export function rockerAngleDeg(params,thetaDeg){
  const pose=poseAt(params,thetaDeg);
  return pose.feasible?pose.rockerAngle/DEG:null;
}

// Find the first infeasible crank angle starting at 0° and scanning forward.
// For a feasible boundary, that boundary angle is returned as the stopping limit.
export function geometricLimit(params){
  const maxReach=params.coupler+params.rocker,minReach=Math.abs(params.coupler-params.rocker);
  const {ground,crank}=params;
  // d(θ) = sqrt(G² + a² − 2Ga cosθ). Solve boundary cosines.
  const solve=target=>{
    const cos=(ground*ground+crank*crank-target*target)/(2*ground*crank);
    if(cos<-1||cos>1)return null;
    const base=Math.acos(clamp(cos,-1,1))/DEG;
    return base;
  };
  const upper=solve(maxReach),lower=solve(minReach);
  // Check feasibility across a fine grid for general geometry and refine near transitions.
  const step=.25;
  let first=null,prevFeasible=true;
  for(let deg=0;deg<=360+1e-9;deg+=step){
    const p=poseAt(params,deg);
    if(!p.feasible&&prevFeasible){
      // Binary refine between last feasible and this angle.
      let lo=Math.max(0,deg-step),hi=deg;
      for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(poseAt(params,mid).feasible)lo=mid;else hi=mid;}
      first=lo;break;
    }
    prevFeasible=p.feasible;
  }
  const fullTurn=first===null;
  if(fullTurn)return {fullTurn:true,exists:false,limitAngleDeg:null,limitT:null,reason:null};
  // Identify which reach constraint is active at the boundary.
  const at=poseAt(params,Math.min(360,first+1e-4));
  const boundary=poseAt(params,first);
  const reason=boundary.d>=maxReach-1e-4
    ?`crank tip reaches ${boundary.d.toFixed(2)} mm from the fixed pivot = coupler + rocker (${maxReach} mm)`
    :`crank tip gets within ${boundary.d.toFixed(2)} mm of the fixed pivot = |coupler − rocker| (${minReach} mm)`;
  return {fullTurn:false,exists:true,limitAngleDeg:Number(first.toFixed(6)),
    limitT:Number((first/360).toFixed(9)),maxReach,minReach,
    boundaryDistance:boundary.d,reason,at:at.feasible?at:boundary};
}

// Signed crank-angle derivative dφ/dθ by independent central differences.
export function rockerGradientCentral(params,thetaDeg,stepDeg=.001){
  const a=poseAt(params,thetaDeg-stepDeg),b=poseAt(params,thetaDeg+stepDeg);
  if(!a.feasible||!b.feasible||a.status==='limit'||b.status==='limit')return null;
  return (b.rockerAngle-a.rockerAngle)/(2*stepDeg*DEG);
}

// Sample a rocker-rate curve, leaving undefined intervals as null and
// splitting plotted lines instead of drawing through gaps.
export function rockerRateCurve(params,{limitDeg=null,samples=120}={}){
  const points=[],segments=[];let current=[];
  const end=limitDeg===null?360:limitDeg;
  for(let i=0;i<=samples;i++){
    const deg=end*i/samples;
    const pose=poseAt(params,deg);
    const rate=pose.feasible&&!pose.limit?rockerRate(params,deg):null;
    const point={thetaDeg:deg,value:rate};
    points.push(point);
    if(rate===null){
      if(current.length>=2)segments.push(current);
      current=[];
    }else current.push(point);
  }
  if(current.length>=2)segments.push(current);
  return {points,segments,limitDeg,domain:{kind:'angle',unit:'deg',min:0,max:end},
    rateUnit:'rad/s',crankRateRadPerSec:FOURBAR_DEFAULTS.crankRateRadPerSec};
}
