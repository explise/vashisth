import {test} from 'node:test';
import assert from 'node:assert/strict';
import scenes,{insertion,flood,factorial} from '../scenes/computing.mjs';
const [search,sort,bfs,recursion]=scenes;

for(const [w,h] of [[340,340],[900,530]]){
  test('computing · blank taps preserve completed traces at width '+w,()=>{
    const tiles=[];
    const g={w,h,text(){},dot(){},line(){},rect(x,y,width,height){tiles.push([x+width/2,y+height/2])}};
    const miss={target:16}, open={layout:'Open',row:5};
    for(const [scene,s] of [[search,miss],[bfs,open]]){
      assert.equal(scene.drag(g,s,1,6,6),null);
      assert.equal(scene.drag(g,s,1,w/2,h-28),null);
    }
    search.draw(g,miss,1);
    assert.deepEqual(search.drag(g,miss,1,...tiles[2]),{target:5,t:0});
    assert.deepEqual(search.drag(g,miss,1,...tiles[8]),{target:1,t:0});
    assert.equal(search.drag(g,miss,0,...tiles[8]),null);
    assert.equal(search.drag(g,miss,1,tiles[0][0],tiles[16][1]),null);
    assert.equal(search.drag(g,miss,1,w/2,tiles[0][1]),null);
    tiles.length=0;
    bfs.draw(g,open,1);
    assert.deepEqual(bfs.drag(g,open,1,...tiles[11]),{row:2,t:0});
    assert.equal(bfs.drag(g,open,1,6,tiles[11][1]),null);
    assert.equal(bfs.drag(g,open,1,tiles[11][0],(tiles[11][1]+tiles[17][1])/2),null);
  });
}

for(let target=0;target<=16;target++){
  test('search · target '+target+' terminates after the expected comparison count',()=>{
    const s={target}, result=search.metrics(s,1);
    const expected=[3,3,3,2,3,3,3,1,3,3,3,2,3,3,4,4,4][target];
    assert.equal(result.Comparisons,expected);
    assert.equal(result.Result,target%2?'Index '+((target-1)/2):'Absent');
    assert.equal(search.steps(s),expected+Number(target%2===0));
    assert.equal(search.metrics(s,0).Comparisons,0);
  });
}

const original={
  Mixed:[6,3,7,2,3,5,1,4],Descending:[8,7,6,5,4,3,2,1],Paired:[4,3,4,1,2,3,2,1]
};
for(const [deck,input] of Object.entries(original)){
  for(const pass of [0,1,2,3,4,5,6,7]){
    test('sort · '+deck+' stable permutation at pass '+pass,()=>{
      const s={deck}, row=insertion(s)[pass];
      const expected=input.map((v,id)=>({v,id}));
      const prefix=expected.splice(0,pass+1);
      const inversions=prefix.reduce((a,v,i)=>a+prefix.slice(0,i).filter(u=>u.v>v.v).length,0);
      prefix.sort((u,v)=>u.v-v.v||u.id-v.id);
      assert.deepEqual(row.cards,prefix.concat(expected));
      assert.equal(row.moves,inversions);
      assert.equal(sort.metrics(s,pass/7).Shifts,inversions);
    });
  }
}

const distances={Gate:[9,8,9,10,9],Open:[5,6,7,8,9],Sealed:[-1,-1,-1,-1,-1]};
for(const [layout,expected] of Object.entries(distances)){
  for(const [i,distance] of expected.entries()){
    test('bfs · '+layout+' → F'+(i+1)+' shortest path and queue order',()=>{
      const goal=5+i*6,rows=flood({layout,goal}),last=rows.at(-1),s={layout,row:i+1};
      assert.equal(last.dist[goal],distance);
      assert.equal(last.path.length,distance+1);
      assert.equal(bfs.steps(s),rows.length-1);
      assert.equal(bfs.metrics(s,1).Distance,distance<0?'Blocked':distance);
      const seen=new Set();
      for(const [k,r] of rows.entries()){
        assert.equal(new Set(r.queue).size,r.queue.length);
        if(k===0)continue;
        assert.equal(rows[k-1].queue[0],r.current);
        assert.ok(!seen.has(r.current));
        seen.add(r.current);
        for(const v of r.queue)assert.ok(!seen.has(v));
      }
      if(distance<0)assert.equal(last.queue.length,0);
      else{
        assert.equal(last.path[0],0);
        assert.equal(last.path.at(-1),goal);
        for(const [j,cell] of last.path.entries()){
          assert.equal(last.dist[cell],j);
          if(j>0){
            const prev=last.path[j-1];
            assert.equal(Math.abs(cell%6-prev%6)+Math.abs(Math.floor(cell/6)-Math.floor(prev/6)),1);
          }
        }
      }
    });
  }
}

const products=[1,1,2,6,24,120,720,5040];
for(let n=1;n<=7;n++){
  for(const k of [0,n,2*n]){
    test('recursion · '+n+'! step '+k+' stack, base and result',()=>{
      const r=factorial(n,k);
      assert.equal(r.depth,k===n?n+1:1);
      assert.equal(r.a,k===n?0:n);
      assert.equal(r.product,k===0?null:k===n?1:products[n]);
      assert.equal(recursion.metrics({n},k/(2*n)).Value,r.product??'Waiting');
    });
  }
  test('recursion · '+n+'! intermediate products unwind in order',()=>{
    for(let j=0;j<=n;j++){
      const r=factorial(n,n+j);
      assert.equal(r.product,products[j]);
      assert.equal(r.depth,n+1-j);
    }
  });
}
