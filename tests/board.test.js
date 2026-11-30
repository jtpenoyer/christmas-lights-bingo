'use strict';
const assert=require('assert');
const path=require('path');
const B=require(path.join(__dirname,'..','board.js'));

function marks(){return Array.from({length:25},()=>false)}
function set(m,idx){idx.forEach(i=>m[i]=true);return m}

const tests=[];
function test(name,fn){tests.push({name,fn})}
function ok(cond,msg){assert(cond,msg||'failed')}

test('squares needed: empty single line is 5',()=>{
  ok(B.squaresNeeded('line',marks())===5);
});
test('squares needed: four in a row is 1 (one away)',()=>{
  ok(B.squaresNeeded('line',set(marks(),[0,1,2,3]))===1);
});
test('squares needed: a complete row is 0',()=>{
  ok(B.squaresNeeded('line',set(marks(),[0,1,2,3,4]))===0);
});
test('squares needed: two lines uses union (shared square)',()=>{
  // row 0 needs 5, col 0 needs 5, union needs 9; a better pair might exist
  const m=marks();
  ok(B.squaresNeeded('two',m)===9);
  // fill row 0 (5) and 4 of col 1 (the remaining 4 below the already filled [1])
  // actually row0 filled => line done once, second line min is 4 (any other row/col/diag missing the shared)
  ok(B.squaresNeeded('two',set(marks(),[0,1,2,3,4]))===4);
});
test('squares needed: three lines on an empty card is 12 (two diagonals plus a row/column share the center and corners)',()=>{
  ok(B.squaresNeeded('three',marks())===12,'got '+B.squaresNeeded('three',marks()));
});
test('squares needed: corners empty is 4, three corners is 1, all four is 0',()=>{
  ok(B.squaresNeeded('corners',marks())===4);
  ok(B.squaresNeeded('corners',set(marks(),[0,4,20]))===1);
  ok(B.squaresNeeded('corners',set(marks(),[0,4,20,24]))===0);
});
test('squares needed: the Big X is 9 unique squares',()=>{
  ok(B.squaresNeeded('x',marks())===9);
  ok(B.squaresNeeded('x',set(marks(),[0,6,12,18,24,4,8,16]))===1);
  ok(B.squaresNeeded('x',set(marks(),[0,6,12,18,24,4,8,16,20]))===0);
});
test('squares needed: plus sign is 9 unique squares',()=>{
  ok(B.squaresNeeded('plus',marks())===9);
  ok(B.squaresNeeded('plus',set(marks(),[10,11,12,13,14,2,7,17]))===1);
  ok(B.squaresNeeded('plus',set(marks(),[10,11,12,13,14,2,7,17,22]))===0);
});
test('squares needed: picture frame is 16, blackout is 25',()=>{
  ok(B.squaresNeeded('frame',marks())===16);
  ok(B.squaresNeeded('blackout',marks())===25);
  const almost=set(marks(),Array.from({length:24},(_,i)=>i));
  ok(B.squaresNeeded('blackout',almost)===1);
  ok(B.squaresNeeded('blackout',set(almost,[24]))===0);
});
test('squares needed: free center helps lines that include square 12',()=>{
  const m=set(marks(),[12]);
  ok(B.squaresNeeded('line',m)===4);
  ok(B.squaresNeeded('plus',m)===8);
  ok(B.squaresNeeded('x',m)===8);
  ok(B.squaresNeeded('blackout',m)===24);
  ok(B.squaresNeeded('corners',m)===4);
});
test('eventKey is stable and event-scoped',()=>{
  const a=B.eventKey('2026 Penoyer Family Christmas Lights');
  const b=B.eventKey('2026 Penoyer Family Christmas Lights');
  const c=B.eventKey('2026 Other Family Christmas Lights');
  ok(a===b&&/^[0-9a-f]{8}$/.test(a)&&a!==c);
});
test('rank: locked teams first, earliest lock time wins',()=>{
  const rows=B.rankTeams([
    {team:'B',needed:0,marked:10,locked:true,lockMs:200,updatedMs:1},
    {team:'A',needed:0,marked:10,locked:true,lockMs:100,updatedMs:9},
    {team:'C',needed:1,marked:20,locked:false,updatedMs:9}
  ]);
  ok(rows[0].team==='A'&&rows[1].team==='B'&&rows[2].team==='C');
  ok(rows[0].rank===1);
});
test('rank: fewer squares needed, then more marked, then most recent',()=>{
  const rows=B.rankTeams([
    {team:'Late',needed:2,marked:8,locked:false,updatedMs:50},
    {team:'Hot',needed:2,marked:8,locked:false,updatedMs:90},
    {team:'Close',needed:1,marked:5,locked:false,updatedMs:10},
    {team:'Packed',needed:2,marked:12,locked:false,updatedMs:20}
  ]);
  ok(rows.map(r=>r.team).join(',')==='Close,Packed,Hot,Late');
});
test('event scoping: store only returns the requested event',()=>{
  const store=B.makeStore();
  const wk='aaaaaaaaaaaaaaaa';
  ok(store.upsert({id:'AAAAA',team:'Penoyer Van',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:2,marked:6,locked:false,updatedMs:1,test:false},wk).ok);
  ok(store.upsert({id:'BBBBB',team:'Other Van',event:'2026 Other Family Christmas Lights',goal:'line',needed:1,marked:8,locked:false,updatedMs:1,test:false},wk).ok);
  const a=store.list('2026 Penoyer Family Christmas Lights',false);
  const b=store.list('2026 Other Family Christmas Lights',false);
  ok(a.length===1&&a[0].team==='Penoyer Van');
  ok(b.length===1&&b[0].team==='Other Van');
});
test('test-mode isolation: test cards never appear on the real board',()=>{
  const store=B.makeStore();
  const wk='bbbbbbbbbbbbbbbb';
  ok(store.upsert({id:'CCCCC',team:'Real Team',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:3,marked:5,locked:false,updatedMs:1,test:false},wk).ok);
  ok(store.upsert({id:'CCCCC',team:'🧪 Test Team',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:1,marked:8,locked:false,updatedMs:1,test:true},wk).ok);
  const live=store.list('2026 Penoyer Family Christmas Lights',false);
  const tes=store.list('2026 Penoyer Family Christmas Lights',true);
  ok(live.length===1&&live[0].team==='Real Team'&&live[0].test===false);
  ok(tes.length===1&&tes[0].team==='🧪 Test Team'&&tes[0].test===true);
});
test('rules: a later write with a different write key is rejected',()=>{
  const store=B.makeStore();
  const p={id:'DDDDD',team:'Mine',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:4,marked:4,locked:false,updatedMs:1,test:false};
  ok(store.upsert(p,'cccccccccccccccc').ok);
  const bad=store.upsert(Object.assign({},p,{needed:0,team:'Hijack'}), 'dddddddddddddddd');
  ok(!bad.ok&&bad.status===403);
  ok(store.list('2026 Penoyer Family Christmas Lights',false)[0].team==='Mine');
});
test('rules: the same write key can update its own card',()=>{
  const store=B.makeStore();
  const p={id:'EEEEE',team:'Mine',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:4,marked:4,locked:false,updatedMs:1,test:false};
  ok(store.upsert(p,'cccccccccccccccc').ok);
  const good=store.upsert(Object.assign({},p,{needed:1,marked:8}),'cccccccccccccccc');
  ok(good.ok&&good.row.needed===1);
});
test('rules: public rows never include the write key',()=>{
  const store=B.makeStore();
  store.upsert({id:'FFFFF',team:'Mine',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:2,marked:6,locked:false,updatedMs:1,test:false},'eeeeeeeeeeeeeeee');
  const row=store.list('2026 Penoyer Family Christmas Lights',false)[0];
  ok(row.wk==null&&row.writeKey==null&&JSON.stringify(row).indexOf('eeeeeeeeeeeeeeee')<0);
});
test('rules: items, marks and trivia fields are rejected',()=>{
  const store=B.makeStore();
  const r=store.upsert({id:'GGGGG',team:'Nope',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:2,marked:6,locked:false,updatedMs:1,test:false,items:['secret']},'ffffffffffffffff');
  ok(!r.ok&&r.status===400);
});
test('offline queue keeps a report until a flush succeeds',()=>{
  const mem={};
  const LS={getItem:k=>mem[k]||null,setItem:(k,v)=>{mem[k]=v},removeItem:k=>{delete mem[k]}};
  global.localStorage=LS;
  B.writeQueue([]);
  B.enqueue({id:'HHHHH',team:'Queued',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:2,marked:6,locked:false,updatedMs:1,test:false},'1111111111111111');
  ok(B.readQueue().length===1);
  // A second report for the same card replaces the queued one (no backlog of stale marks)
  B.enqueue({id:'HHHHH',team:'Queued',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:1,marked:8,locked:false,updatedMs:2,test:false},'1111111111111111');
  ok(B.readQueue().length===1&&B.readQueue()[0].payload.needed===1);
  delete global.localStorage;
});

module.exports=function runBoardTests(okFn){
  const results=[];
  for(const t of tests){
    try{t.fn();results.push({name:t.name,pass:true});if(okFn)okFn(t.name,true);}
    catch(e){results.push({name:t.name,pass:false,err:String(e&&e.message||e)});if(okFn)okFn(t.name,false,String(e&&e.message||e));else throw e}
  }
  return results;
};

if(require.main===module){
  const r=module.exports((name,pass,err)=>{console.log((pass?'PASS':'FAIL')+' '+name+(err?' — '+err:''))});
  const fail=r.filter(x=>!x.pass).length;
  console.log('board unit '+r.length+': '+(r.length-fail)+' passed, '+fail+' failed');
  process.exit(fail?1:0);
}
