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

test('shared limits are TEAM_MAX 40 and EVENT_MAX 120',()=>{
  ok(B.TEAM_MAX===40,'TEAM_MAX '+B.TEAM_MAX);
  ok(B.EVENT_MAX===120,'EVENT_MAX '+B.EVENT_MAX);
  ok(B.EVENT_INPUT_MAX===60);
  ok(B.THEME_MAX===20);
  ok(B.CARD_ID_MAX===16);
});
test('code points count emoji as one character and do not use UTF-16 length',()=>{
  ok(B.codePointCount('🎅')===1);
  ok(B.codePointCount('🎅🎄')===2);
  ok(B.codePointCount('A'.repeat(40))===40);
  ok('🎅'.length===2); // UTF-16 units, to show why we must not use .length
});
test('clipTeam caps at TEAM_MAX without splitting an emoji',()=>{
  const clipped=B.clipTeam('🎅'.repeat(41));
  ok(clipped==='🎅'.repeat(40), 'got '+B.codePointCount(clipped));
  ok(B.truncateTo('x🎅',1)==='x');
  ok(B.truncateTo('x🎅',2)==='x🎅');
});
test('sanitizePayload truncates team/event/theme and clamps other fields so old links still report',()=>{
  const p=B.sanitizePayload({
    id:'ABCD1',team:'T'.repeat(100),event:'E'.repeat(200),goal:'nope',
    needed:99,marked:-3,locked:false,theme:'z'.repeat(50),test:false,updatedMs:1
  });
  ok(B.codePointCount(p.team)===B.TEAM_MAX);
  ok(B.codePointCount(p.event)===B.EVENT_MAX);
  ok(p.goal==='line');
  ok(p.needed===25&&p.marked===0);
  ok(B.codePointCount(p.theme)===B.THEME_MAX);
  ok(p.lockMs===null);
});
test('applyReport accepts an over-long team by truncating instead of rejecting',()=>{
  const store=B.makeStore();
  const r=store.upsert({id:'LONG1',team:'Z'.repeat(100),event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:2,marked:6,locked:false,updatedMs:1,test:false},'cccccccccccccccc');
  ok(r.ok&&r.row.team==='Z'.repeat(B.TEAM_MAX),'ok='+r.ok+' teamLen='+(r.row&&B.codePointCount(r.row.team))+' err='+r.error);
});
test('flushQueue drops a 4xx validation error with a warning and does not retry it',async()=>{
  const mem={};
  const prevLS=global.localStorage, prevFetch=global.fetch, prevCfg=global.BOARD_CONFIG, prevWarn=console.warn;
  global.localStorage={getItem:k=>mem[k]||null,setItem:(k,v)=>{mem[k]=v},removeItem:k=>{delete mem[k]}};
  const warns=[];
  console.warn=(...a)=>warns.push(a.join(' '));
  global.BOARD_CONFIG={provider:'mock',mockUrl:'http://127.0.0.1:9',supabaseUrl:'',supabaseAnonKey:''};
  global.fetch=async()=>({ok:false,status:400,text:async()=>'bad team'});
  B.writeQueue([]);
  B.enqueue({id:'XXXXX',team:'X',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:1,marked:1,locked:false,updatedMs:1,test:false},'1111111111111111');
  ok(B.readQueue().length===1);
  await B.flushQueue();
  const left=B.readQueue().length;
  const warned=warns.some(w=>/validation error \(400\)/.test(w));
  console.warn=prevWarn;global.fetch=prevFetch;global.BOARD_CONFIG=prevCfg;global.localStorage=prevLS;
  ok(left===0&&warned,'left='+left+' warns='+JSON.stringify(warns));
});
test('flushQueue keeps a report after a 5xx so it can retry',async()=>{
  const mem={};
  const prevLS=global.localStorage, prevFetch=global.fetch, prevCfg=global.BOARD_CONFIG;
  global.localStorage={getItem:k=>mem[k]||null,setItem:(k,v)=>{mem[k]=v},removeItem:k=>{delete mem[k]}};
  global.BOARD_CONFIG={provider:'mock',mockUrl:'http://127.0.0.1:9',supabaseUrl:'',supabaseAnonKey:''};
  global.fetch=async()=>({ok:false,status:503,text:async()=>'busy'});
  B.writeQueue([]);
  B.enqueue({id:'YYYYY',team:'Y',event:'2026 Penoyer Family Christmas Lights',goal:'line',needed:1,marked:1,locked:false,updatedMs:1,test:false},'1111111111111111');
  await B.flushQueue();
  const left=B.readQueue().length;
  global.fetch=prevFetch;global.BOARD_CONFIG=prevCfg;global.localStorage=prevLS;
  ok(left===1,'left='+left);
});
test('isFatalClientError treats validation 4xx as final and leaves 429/5xx retryable',()=>{
  ok(B.isFatalClientError(400)&&B.isFatalClientError(403)&&B.isFatalClientError(422));
  ok(!B.isFatalClientError(429)&&!B.isFatalClientError(408)&&!B.isFatalClientError(503)&&!B.isFatalClientError(0));
});

module.exports=async function runBoardTests(okFn){
  const results=[];
  for(const t of tests){
    try{
      const ret=t.fn();
      if(ret&&typeof ret.then==='function')await ret;
      results.push({name:t.name,pass:true});if(okFn)okFn(t.name,true);
    }catch(e){results.push({name:t.name,pass:false,err:String(e&&e.message||e)});if(okFn)okFn(t.name,false,String(e&&e.message||e));else throw e}
  }
  return results;
};

if(require.main===module){
  module.exports((name,pass,err)=>{console.log((pass?'PASS':'FAIL')+' '+name+(err?' — '+err:''))}).then(r=>{
    const fail=r.filter(x=>!x.pass).length;
    console.log('board unit '+r.length+': '+(r.length-fail)+' passed, '+fail+' failed');
    process.exit(fail?1:0);
  }).catch(e=>{console.error(e);process.exit(1)});
}
