import { trace } from '../../lab/models/search.mjs';

const group = 'Computer science';
const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
const index = (t,n) => Math.floor(t*n+1e-7);
const ease = x => x*x*(3-2*x);
const values = [1,3,5,7,9,11,13,15];
const searchTrace = s => trace({values, target:s.target});
const width8 = w => Math.min(92,(w-24)/8);
function searchGrid({w,h},count){
  const dx=width8(w), dy=Math.min((h-120)/count,78);
  return {dx,dy,x:i=>w/2+dx*(i-3.5),y0:h/2-dy*count/2,ch:Math.min(dy*.8,dx*.98)};
}

const search = {
  id:'search',group,title:'Binary search',formula:'mid = ⌊(lo + hi) / 2⌋',
  intro:'Each comparison rules out part of a sorted array. Tap a number to find it, or choose an even target to see a miss.',
  questions:['Why discard the midpoint too?', 'How many comparisons can this take?'],
  params:{target:['Target',0,16,1,13,'']}, start:0, duration:7, progress:'Search',
  steps:s=>searchTrace(s).length,
  metrics(s,t){
    const rows=searchTrace(s), k=index(t,rows.length), r=rows[k-1];
    return {'Target':s.target,'Comparisons':k-Number(r?.status==='missing'),
      'Result':!r?'Ready':r.mid===null?'Absent':r.status==='found'?'Index '+r.mid:'Go '+r.status};
  },
  draw(g,s,t){
    const {w,h,text,rect,dim,mint,gold,ink,bg,grid,blue}=g;
    const rows=searchTrace(s), k=index(t,rows.length);
    const {dx,dy,x,y0,ch}=searchGrid(g,rows.length);
    const size=Math.min(22,dx*.47,dy*.52);
    const r=rows[k-1];
    const caption=!r?'Find '+s.target:r.mid===null?'No candidates left':
      r.status==='found'?'Found '+s.target+' at index '+r.mid:
        s.target+(r.status==='left'?' < ':' > ')+values[r.mid]+'   →   keep '+r.status;
    text(caption,w/2,y0-ch/2-24,ink,Math.min(21,w/18),'center',600);
    for(let i=0;i<8;i++){
      rect(x(i)-dx*.44,y0-ch/2,dx*.88,ch,grid,5);
      text(values[i],x(i),y0,ink,size);
    }
    for(let j=0;j<rows.length;j++){
      const {lo,hi,mid,status}=rows[j],y=y0+(j+1)*dy;
      const frac=clamp(t*rows.length-j,0,1);
      for(let i=0;i<8;i++)g.dot(x(i),y,2,grid);
      if(!frac)continue;
      const y1=y, reveal=ease(frac);
      for(let i=lo;i<=hi;i++){
        const focus=i===mid&&j<k;
        rect(x(i)-dx*.44,y1-ch/2,dx*.88,ch*reveal,focus?(status==='found'?mint:gold):'#1d3849',5);
        if(reveal>.78)text(values[i],x(i),y1,focus?bg:blue,size,'center',focus?700:500);
      }
      if(mid===null&&reveal>.78)text('∅',w/2,y1,gold,size);
    }
    text('Array index',w/2,y0+dy*rows.length+ch/2+27,dim,11);
    for(let i=0;i<8;i++)text(i,x(i),y0+dy*rows.length+ch/2+11,dim,11);
  },
  drag(g,s,t,x,y){
    const rows=searchTrace(s), grid=searchGrid(g,rows.length);
    const i=values.findIndex((_,j)=>Math.abs(x-grid.x(j))<=grid.dx*.44);
    if(i<0)return null;
    const row=Math.round((y-grid.y0)/grid.dy), tile=rows[row-1];
    const top=grid.y0+row*grid.dy-grid.ch/2;
    if(row!==0&&(!tile||i<tile.lo||i>tile.hi))return null;
    const reveal=row===0?1:ease(clamp(t*rows.length-row+1,0,1));
    if(reveal<=.78||y<top||y>top+grid.ch*reveal)return null;
    return {target:values[i],t:0};
  }
};

const decks={
  Mixed:[6,3,7,2,3,5,1,4], Descending:[8,7,6,5,4,3,2,1], Paired:[4,3,4,1,2,3,2,1]
};
export function insertion(s){
  const cards=decks[s.deck].map((v,id)=>({v,id}));
  const rows=[{cards:cards.slice(),moves:0,dest:0}];
  let moves=0;
  for(let i=1;i<cards.length;i++){
    const key=cards[i];
    let j=i;
    while(j>0 && cards[j-1].v>key.v){
      cards[j]=cards[j-1]; j--; moves++;
    }
    cards[j]=key;
    rows.push({cards:cards.slice(),moves,dest:j});
  }
  return rows;
}

const sort = {
  id:'sort',group,title:'Stable insertion sort',formula:'Shift while previous > key',
  intro:'Each pass inserts one bar into a sorted prefix. Drag across the bars to step through passes. Letters track the original order of ties.',
  questions:['Why not shift on equality?', 'When are there 28 shifts?'],
  params:{deck:['Input',Object.keys(decks),'Mixed']},start:0,steps:7,duration:12,progress:'Insertion pass',
  metrics(s,t){
    const k=index(t,7), r=insertion(s)[k];
    return {'Sorted':(k+1)+' / 8','Shifts':r.moves,'Next key':k===7?'Done':r.cards[k+1].v};
  },
  draw(g,s,t){
    const {w,h,rect,text,mint,gold,bg,dim,ink,grid}=g;
    const rows=insertion(s),k=index(t,7),row=rows[k],next=rows[k+1];
    const dx=width8(w), x=i=>w/2+(i-3.5)*dx, bw=dx*.74;
    const p=clamp(t*7-k,0,1), f=ease(clamp((p-.22)/.56,0,1));
    const base=h*.81, pitch=(base-78)/8, barH=v=>Math.max(25,v*pitch);
    const msg=!next?'All eight bars are sorted':next.dest===k+1?'Keep '+row.cards[k+1].v+' in place':
      'Move '+row.cards[k+1].v+' to index '+next.dest;
    text(msg,w/2,25,ink,Math.min(20,w/18),'center',600);
    g.line(x(0)-dx*.45,base,x(7)+dx*.45,base,grid);
    for(let i=0;i<8;i++)text(i,x(i),base+14,dim,12);
    // The lifted key travels as a compact tag so its path clears the tallest bars.
    function paint(i){
      const {v,id}=row.cards[i],key=i===k+1;
      const moved=key?next.dest-i:next&&i>=next.dest&&i<=k?1:0;
      const u=x(i+moved*f), lift=key?ease(clamp(Math.min(p,1-p)/.22,0,1)):0;
      const bh=barH(v)*(1-lift)+24*lift;
      const y=(base-barH(v))*(1-lift)+42*lift;
      const color=key?gold:i<=k?mint:g.blue;
      const twins=decks[s.deck].filter(a=>a===v).length>1;
      const label=String(v)+(twins?String.fromCharCode(65+id):'');
      rect(u-bw/2,y,bw,bh,color,Math.min(6,bw*.14));
      text(label,u,y+Math.min(18,bh/2),bg,Math.min(dx*.36,17),'center',700);
    }
    for(let i=0;i<8;i++)if(i!==k+1)paint(i);
    if(next)paint(k+1);
    const bottom=base+(h-base)*.72;
    g.line(x(0)-bw/2,bottom,x(k)+bw/2,bottom,mint,3);
    if(next)g.dot(x(k+1),bottom,4,gold);
  },
  drag(g,s,t,x){return {t:clamp(Math.round((x-g.w/2)/width8(g.w)+3.5),0,7)/7}}
};

const walls={Gate:[2,8,20,26,16,22],Open:[],Sealed:[2,8,14,20,26]};
const coord=i=>String.fromCharCode(65+i%6)+(Math.floor(i/6)+1);
export function flood({layout,goal}){
  const blocked=walls[layout], queue=[0], dist=Array(30).fill(-1), parent=[];
  const rows=[];
  dist[0]=0;
  function record(current){
    const path=[];
    if(current===goal)for(let i=goal;i!==undefined;i=parent[i])path.unshift(i);
    rows.push({current,queue:queue.slice(),dist:dist.slice(),path});
  }
  record(null);
  while(queue.length){
    const i=queue.shift();
    if(i!==goal){
      for(const j of [i+1,i+6,i-1,i-6]){
        if(j<0||j>=30||Math.abs(i%6-j%6)>1||dist[j]!==-1||blocked.includes(j))continue;
        parent[j]=i;
        dist[j]=dist[i]+1;
        queue.push(j);
      }
    }
    record(i);
    if(i===goal)break;
  }
  return rows;
}
const goalOf=s=>6*(s.row-1)+5;
const visits=s=>flood({layout:s.layout,goal:goalOf(s)});
function board({w,h}){
  const cell=Math.min((w-36)/6,(h-80)/5,92);
  return {cell,x:i=>w/2+cell*(i%6-2.5)+6,y:i=>(h-42)/2+cell*(Math.floor(i/6)-2)};
}
const bfs={
  id:'bfs',group,title:'Breadth-first search',formula:'Distance = parent distance + 1',
  intro:'Each number counts moves from A1, and the blue cells are queued. Drag vertically to change the goal in column F.',
  questions:['Why use a queue?', 'Can the sealed wall be crossed?'],
  params:{layout:['Walls',Object.keys(walls),'Gate'],row:['Goal row',1,5,1,5,'']},
  start:0,steps:s=>visits(s).length-1,duration:17,progress:'Cells explored',
  metrics(s,t){
    const rows=visits(s),k=index(t,rows.length-1),r=rows[k], goal=goalOf(s);
    return {'Goal':coord(goal),'Explored':k,'Distance':r.dist[goal]<0?(t===1?'Blocked':'Unknown'):r.dist[goal]};
  },
  draw(g,s,t){
    const {w,h,text,rect,dim,bg,grid,gold,mint,blue}=g;
    const {cell,x,y}=board(g),rows=visits(s),k=index(t,rows.length-1),r=rows[k];
    const goal=goalOf(s),size=cell*.86;
    for(let i=0;i<30;i++){
      const a=x(i),b=y(i);
      if(i<6)text(coord(i)[0],a,y(0)-cell*.5-8,dim,11);
      if(i%6===0)text(coord(i)[1],x(0)-cell*.5-9,b,dim,11);
      if(walls[s.layout].includes(i)){
        const d=size*.28;
        rect(a-size/2,b-size/2,size,size,grid,4);
        g.line(a-d,b+d,a+d,b-d,dim,2);
        continue;
      }
      const active=r.current===i, waiting=r.queue.includes(i), seen=r.dist[i]!==-1;
      const fill=active?gold:r.path.includes(i)?mint:waiting?blue:seen?'#1a3d40':'#172331';
      if(i===goal)rect(a-size/2-2,b-size/2-2,size+4,size+4,gold,6);
      rect(a-size/2,b-size/2,size,size,fill,4);
      if(seen||i===goal)text(seen?r.dist[i]:'G',a,b,active||waiting||r.path.includes(i)?bg:i===goal?gold:mint,Math.min(19,cell*.38),'center',650);
    }
    const qy=h-28,dx=Math.min(48,(w-94)/Math.max(1,r.queue.length));
    const origin=(w-r.queue.length*dx-60)/2;
    if(t===1){
      text(r.path.length?'Shortest path · '+(r.path.length-1)+' moves':'Queue empty · goal unreachable',w/2,qy,gold,15);
    }else{
      text('Queue →',origin,qy,dim,13,'left');
      r.queue.forEach((i,j)=>{
        const u=origin+60+dx*j;
        rect(u,qy-13,dx-3,26,blue,5);
        text(coord(i),u+(dx-3)/2,qy,bg,Math.min(14,dx*.43),'center',650);
      });
    }
  },
  drag(g,s,t,x,y){
    const b=board(g);
    const row=Math.round((y-b.y(0))/b.cell);
    if(row<0||row>4||Math.abs(y-b.y(row*6))>b.cell*.43||
       x<b.x(0)-b.cell*.43||x>b.x(5)+b.cell*.43)return null;
    return {row:row+1,t:0};
  }
};

export function factorial(n,k){
  // k counts recursive calls and subsequent returns, including the base case.
  const active=n-Math.abs(n-k);
  const a=n-active;
  let product=1;
  for(let j=1;j<=a;j++)product*=j;
  return {depth:active+1,a,product:k>=n?product:null};
}
const recursion={
  id:'recursion',group,title:'Factorial call stack',formula:'n! = n × (n − 1)!',
  intro:'Drag up to build the stack until 0! returns 1. Keep dragging to pass each result back to its caller.',
  questions:['Why does 0! return 1?', 'How many calls are waiting?'],
  params:{n:['Input n',1,7,1,5,'']},start:0,duration:12,steps:s=>2*s.n,progress:'Calls and returns',
  metrics(s,t){
    const k=index(t,2*s.n),r=factorial(s.n,k);
    return {'Active':r.a+'!','Depth':r.depth,'Value':r.product??'Waiting'};
  },
  draw(g,s,t){
    const {w,h,mint,gold,ink,grid,dim,bg,rect,text}=g;
    const n=s.n,k=index(t,2*n),r=factorial(n,k);
    const pitch=Math.min((h-68)/(n+1),55),width=Math.min(w*.66,365);
    const x=(w-width)/2, y=i=>h/2+10+(n/2-i)*pitch;
    const state=k<n?'Call '+(r.a-1)+'!':k===n?'Base case · 0! = 1':
      k===2*n?'Result · '+n+'! = '+r.product:'Return '+r.product+' to '+(r.a+1)+'!';
    text(state,w/2,22,ink,Math.min(20,w/18),'center',600);
    for(let i=0;i<=n;i++){
      const a=n-i, top=i===r.depth-1, exists=i<r.depth;
      const col=r.product===null?gold:mint;
      const size=Math.min(18,pitch*.48);
      const boxH=pitch-4;
      const caption=a===0?'0! = 1':top&&r.product!==null?a+'! = '+a+' × '+r.product/a+' = '+r.product:a+'! = '+a+' × '+(a-1)+'!';
      if(exists){
        rect(x,y(i)-boxH/2,width,boxH,top?col:grid,5);
        text(caption,w/2,y(i),top?bg:ink,size,'center',600);
        if(top)g.arrow(x-32,y(i),x-7,y(i),col,2);
      }else{
        g.line(x,y(i),x+width,y(i),grid,1,[4,5]);
      }
      text(i+1,x+width+18,y(i),top?col:dim,12);
    }
  },
  drag(g,s,t,x,y){return {t:clamp(1-y/g.h,0,1)}}
};

export default [search,sort,bfs,recursion];
