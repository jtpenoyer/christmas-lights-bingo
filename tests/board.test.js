'use strict';
const assert=require('assert');
const path=require('path');
const B=require(path.join(__dirname,'..','board.js'));

function marks(){return Array.from({length:25},()=>false)}
function set(m,idx){idx.forEach(i=>m[i]=true);return m}

const tests=[];
function test(name,fn){tests.push({name,fn})}
function ok(cond,msg){assert(cond,msg||'failed')}
const WT='a'.repeat(32), WT2='b'.repeat(32), WT3='c'.repeat(32);
const EV='2026 Penoyer Family Christmas Lights';
function reg(store,p,wt,wtt){const r=store.register({event:p.event,cards:[{id:p.id,team:p.team,goal:p.goal||'line',theme:p.theme||'',needed:p.needed,marked:p.marked,wt:wt||WT,wtTest:wtt||WT2}]});ok(r.ok,'register failed '+(r.error||''));return r}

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
  const p1={id:'AAAAA',team:'Penoyer Van',event:EV,goal:'line',needed:2,marked:6,locked:false,updatedMs:1000,test:false};
  const p2={id:'BBBBB',team:'Other Van',event:'2026 Other Family Christmas Lights',goal:'line',needed:1,marked:8,locked:false,updatedMs:1000,test:false};
  reg(store,p1,WT,WT2);reg(store,p2,WT,WT2);
  ok(store.upsert(p1,WT).ok);
  ok(store.upsert(p2,WT).ok);
  const a=store.list('2026 Penoyer Family Christmas Lights',false);
  const b=store.list('2026 Other Family Christmas Lights',false);
  ok(a.length===1&&a[0].team==='Penoyer Van');
  ok(b.length===1&&b[0].team==='Other Van');
});
test('test-mode isolation: test cards never appear on the real board',()=>{
  const store=B.makeStore();
  const live={id:'CCCCC',team:'Real Team',event:EV,goal:'line',needed:3,marked:5,locked:false,updatedMs:1000,test:false};
  const tes={id:'CCCCC',team:'🧪 Test Team',event:EV,goal:'line',needed:1,marked:8,locked:false,updatedMs:1000,test:true};
  store.register({event:EV,cards:[{id:'CCCCC',team:'Real Team',goal:'line',needed:3,marked:5,wt:WT,wtTest:WT2}]});
  ok(store.upsert(live,WT).ok);
  ok(store.upsert(tes,WT2).ok);
  const liveRows=store.list(EV,false);
  const tesRows=store.list(EV,true);
  ok(liveRows.length===1&&liveRows[0].team==='Real Team'&&liveRows[0].test===false);
  ok(tesRows.length===1&&tesRows[0].team==='🧪 Test Team'&&tesRows[0].test===true);
});
test('rules: a later write with a different write key is rejected',()=>{
  const store=B.makeStore();
  const p={id:'DDDDD',team:'Mine',event:EV,goal:'line',needed:4,marked:4,locked:false,updatedMs:1000,test:false};
  reg(store,p,WT,WT2);
  ok(store.upsert(p,WT).ok);
  const bad=store.upsert(Object.assign({},p,{needed:0,team:'Hijack',updatedMs:2000}), WT3);
  ok(!bad.ok&&bad.status===403);
  ok(store.list('2026 Penoyer Family Christmas Lights',false)[0].team==='Mine');
});
test('rules: the same write key can update its own card',()=>{
  const store=B.makeStore();
  const p={id:'EEEEE',team:'Mine',event:EV,goal:'line',needed:4,marked:4,locked:false,updatedMs:1000,test:false};
  reg(store,p,WT,WT2);
  ok(store.upsert(p,WT).ok);
  const good=store.upsert(Object.assign({},p,{needed:1,marked:8,updatedMs:2000}),WT);
  ok(good.ok&&good.row.needed===1);
});
test('rules: public rows never include the write key',()=>{
  const store=B.makeStore();
  const p={id:'FFFFF',team:'Mine',event:EV,goal:'line',needed:2,marked:6,locked:false,updatedMs:1000,test:false};
  reg(store,p,WT,WT2);
  store.upsert(p,WT);
  const row=store.list(EV,false)[0];
  ok(row.wk==null&&row.writeKey==null&&row.wt==null&&JSON.stringify(row).indexOf(WT)<0);
});
test('rules: items, marks and trivia fields are rejected',()=>{
  const store=B.makeStore();
  const r=store.upsert({id:'GGGGG',team:'Nope',event:EV,goal:'line',needed:2,marked:6,locked:false,updatedMs:1000,test:false,items:['secret']},WT);
  ok(!r.ok&&r.status===400);
});
test('offline queue keeps a report until a flush succeeds',()=>{
  const mem={};
  const LS={getItem:k=>mem[k]||null,setItem:(k,v)=>{mem[k]=v},removeItem:k=>{delete mem[k]}};
  global.localStorage=LS;
  B.writeQueue([]);
  B.enqueue({id:'HHHHH',team:'Queued',event:EV,goal:'line',needed:2,marked:6,locked:false,updatedMs:1000,test:false},WT);
  ok(B.readQueue().length===1);
  // A second report for the same card replaces the queued one (no backlog of stale marks)
  B.enqueue({id:'HHHHH',team:'Queued',event:EV,goal:'line',needed:1,marked:8,locked:false,updatedMs:2000,test:false},WT);
  ok(B.readQueue().length===1&&B.readQueue()[0].payload.needed===1);
  delete global.localStorage;
});

test('shared limits are TEAM_MAX 40 and EVENT_MAX 120',()=>{
  ok(B.TEAM_MAX===40,'TEAM_MAX '+B.TEAM_MAX);
  ok(B.EVENT_MAX===120,'EVENT_MAX '+B.EVENT_MAX);
  ok(B.EVENT_INPUT_MAX===60);
  ok(B.THEME_MAX===20);
  ok(B.CARD_ID_MAX===16);
  ok(B.WK_LEN===32);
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
  const p={id:'LONG1',team:'Z'.repeat(100),event:EV,goal:'line',needed:2,marked:6,locked:false,updatedMs:1000,test:false};
  store.register({event:EV,cards:[{id:'LONG1',team:'Z'.repeat(40),goal:'line',needed:2,marked:6,wt:WT,wtTest:WT2}]});
  const r=store.upsert(p,WT);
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
  B.enqueue({id:'XXXXX',team:'X',event:EV,goal:'line',needed:1,marked:1,locked:false,updatedMs:1000,test:false},WT);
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
  B.enqueue({id:'YYYYY',team:'Y',event:EV,goal:'line',needed:1,marked:1,locked:false,updatedMs:1000,test:false},WT);
  await B.flushQueue();
  const left=B.readQueue().length;
  global.fetch=prevFetch;global.BOARD_CONFIG=prevCfg;global.localStorage=prevLS;
  ok(left===1,'left='+left);
});
test('isFatalClientError treats validation 4xx as final and leaves 401/403/429/5xx retryable',()=>{
  ok(B.isFatalClientError(400)&&B.isFatalClientError(422));
  ok(!B.isFatalClientError(401)&&!B.isFatalClientError(403)&&!B.isFatalClientError(429)&&!B.isFatalClientError(408)&&!B.isFatalClientError(503)&&!B.isFatalClientError(0));
});
test('an unregistered card cannot report',()=>{
  const store=B.makeStore();
  const r=store.upsert({id:'NONE1',team:'Ghost',event:EV,goal:'line',needed:2,marked:1,locked:false,updatedMs:1000,test:false},WT);
  ok(!r.ok&&r.status===403&&/not registered/.test(r.error||''), JSON.stringify(r));
});
test('a card reports with only its write token (no password)',()=>{
  const store=B.makeStore();
  const p={id:'NOPW1',team:'Token Only',event:EV,goal:'line',needed:3,marked:2,locked:false,updatedMs:1000,test:false};
  reg(store,p,WT,WT2);
  const r=store.upsert(p,WT);
  ok(r.ok&&r.row.team==='Token Only'&&r.row.wt==null, 'ok='+r.ok+' err='+r.error);
});
test('null or zero lock time is rejected, and a valid lock cannot be unlocked or moved',()=>{
  const store=B.makeStore();
  const p={id:'LOCK1',team:'Locker',event:EV,goal:'line',needed:0,marked:5,locked:false,updatedMs:1000,test:false};
  reg(store,p,WT,WT2);
  ok(!store.upsert(Object.assign({},p,{locked:true,lockMs:null,updatedMs:2000}),WT).ok);
  ok(!store.upsert(Object.assign({},p,{locked:true,lockMs:0,updatedMs:2000}),WT).ok);
  const lockMs=Date.now()-5000;
  ok(store.upsert(Object.assign({},p,{locked:true,lockMs,needed:0,updatedMs:3000}),WT).ok);
  const unlock=store.upsert(Object.assign({},p,{locked:false,lockMs:null,needed:4,updatedMs:4000}),WT);
  ok(!unlock.ok&&/already locked/.test(unlock.error||''), JSON.stringify(unlock));
  const moved=store.upsert(Object.assign({},p,{locked:true,lockMs:lockMs-60000,updatedMs:5000}),WT);
  ok(!moved.ok&&/lock time/.test(moved.error||''), JSON.stringify(moved));
  ok(store.list(EV,false)[0].locked===true);
});
test('a backdated updated_ms is rejected',()=>{
  const store=B.makeStore();
  const p={id:'MONO1',team:'Mono',event:EV,goal:'line',needed:3,marked:2,locked:false,updatedMs:5000,test:false};
  reg(store,p,WT,WT2);
  ok(store.upsert(p,WT).ok);
  const back=store.upsert(Object.assign({},p,{updatedMs:1000,needed:2}),WT);
  ok(!back.ok&&/monotonic/.test(back.error||''), JSON.stringify(back));
});
test('rate limit rejects a 9th write in 10 seconds',()=>{
  const store=B.makeStore();
  const p={id:'RATE1',team:'Speedy',event:EV,goal:'line',needed:4,marked:1,locked:false,updatedMs:1000,test:false};
  reg(store,p,WT,WT2);
  let last={ok:true};
  for(let i=0;i<8;i++) last=store.upsert(Object.assign({},p,{updatedMs:1000+i*1000,marked:1+i}),WT);
  ok(last.ok,'8th write should pass '+JSON.stringify(last));
  const ninth=store.upsert(Object.assign({},p,{updatedMs:10000,marked:9}),WT);
  ok(!ninth.ok&&ninth.status===429, JSON.stringify(ninth));
});
test('fmtClock is 24-hour with seconds and can include a zone',()=>{
  const ms=Date.parse('2026-11-28T21:58:24.000Z');
  const clock=B.fmtClock(ms,false);
  ok(/^\d{2}:\d{2}:\d{2}$/.test(clock), clock);
  const withZ=B.fmtClock(ms,true);
  ok(/^\d{2}:\d{2}:\d{2}/.test(withZ)&&!/AM|PM/.test(withZ), withZ);
  ok(!/AM|PM/.test(B.fmtLocal(ms))&&!/AM|PM/.test(B.fmtUtc(ms)), B.fmtLocal(ms)+' | '+B.fmtUtc(ms));
});
test('regenerating an event wipes previous registered cards',()=>{
  const store=B.makeStore();
  reg(store,{id:'OLD01',team:'Old',event:EV,goal:'line',needed:2,marked:1},WT,WT2);
  ok(store.eventCardCount(EV)===1);
  store.register({event:EV,cards:[{id:'NEW01',team:'New',goal:'line',needed:2,marked:1,wt:WT3,wtTest:WT}]});
  const rows=store.list(EV,false);
  ok(store.eventCardCount(EV)===1&&rows.length===1&&rows[0].team==='New', JSON.stringify(rows));
});

test('after lock the row is frozen: team, marked, needed and goal changes get 409',()=>{
  const store=B.makeStore();
  const p={id:'FRZ01',team:'Frozen',event:EV,goal:'line',needed:0,marked:5,locked:false,updatedMs:1000,test:false,theme:'sweater'};
  reg(store,p,WT,WT2);
  const lockMs=Date.now()-5000;
  ok(store.upsert(Object.assign({},p,{locked:true,lockMs,updatedMs:2000}),WT).ok);
  const t=store.upsert(Object.assign({},p,{locked:true,lockMs,team:'Hacked Name',updatedMs:3000}),WT);
  ok(!t.ok&&t.status===409&&/locked/.test(t.error||''), JSON.stringify(t));
  const m=store.upsert(Object.assign({},p,{locked:true,lockMs,marked:25,updatedMs:4000}),WT);
  ok(!m.ok&&m.status===409, JSON.stringify(m));
  const n=store.upsert(Object.assign({},p,{locked:true,lockMs,needed:3,updatedMs:5000}),WT);
  ok(!n.ok&&n.status===409, JSON.stringify(n));
  const g=store.upsert(Object.assign({},p,{locked:true,lockMs,goal:'blackout',updatedMs:6000}),WT);
  ok(!g.ok&&g.status===409, JSON.stringify(g));
  const u=store.upsert(Object.assign({},p,{locked:false,lockMs:null,updatedMs:7000}),WT);
  ok(!u.ok&&u.status===409, JSON.stringify(u));
  const row=store.list(EV,false)[0];
  ok(row.team==='Frozen'&&row.marked===5&&row.needed===0&&row.locked===true&&row.lockMs===B.secMs(lockMs), JSON.stringify(row));
});
test('after lock an identical re-send is an accepted no-op (theme and updated_ms stay frozen)',()=>{
  const store=B.makeStore();
  const p={id:'FRZ02',team:'Resender',event:EV,goal:'line',needed:0,marked:5,locked:false,updatedMs:1000,test:false,theme:'sweater'};
  reg(store,p,WT,WT2);
  const lockMs=Date.now()-5000;
  ok(store.upsert(Object.assign({},p,{locked:true,lockMs,updatedMs:2000}),WT).ok);
  const r=store.upsert(Object.assign({},p,{locked:true,lockMs,updatedMs:9000,theme:'candy'}),WT);
  ok(r.ok&&r.unchanged===true, JSON.stringify(r));
  const row=store.list(EV,false)[0];
  ok(row.theme==='sweater'&&row.updatedMs===2000, JSON.stringify(row));
});
test('the offline queue drops a 409 (locked) response instead of retrying it',async()=>{
  const mem={};
  global.localStorage={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
  try{
    const ev='2026 Queue Drop Family Christmas Lights';
    B.writeQueue([]);
    // demo store: register + lock, then queue a conflicting post-lock report
    const lockMs=Date.now()-5000;
    const all={_all:[]};
    B.registerCards(all._all,{event:ev,cards:[{id:'QDROP',team:'Dropper',goal:'line',needed:0,marked:5,wt:WT,wtTest:WT2}]});
    const base={id:'QDROP',team:'Dropper',event:ev,goal:'line',needed:0,marked:5,test:false,theme:''};
    ok(B.applyReport(all._all,Object.assign({},base,{locked:true,lockMs,updatedMs:2000}),WT).ok);
    mem[B.DEMO_KEY]=JSON.stringify(all);
    B.enqueue(B.sanitizePayload(Object.assign({},base,{team:'Hacked Name',locked:true,lockMs,updatedMs:3000})),WT);
    ok(B.readQueue().length===1);
    await B.flushQueue();
    ok(B.readQueue().length===0,'queue should be empty, got '+B.readQueue().length);
    const stored=JSON.parse(mem[B.DEMO_KEY])._all.find(r=>r.id==='QDROP'&&!r.test);
    ok(stored.team==='Dropper'&&stored.locked===true, JSON.stringify(stored));
  }finally{delete global.localStorage}
});
test('isFatalClientError: 409 and 400 are dropped; 401/403/408/429 are retried',()=>{
  ok(B.isFatalClientError(409,'card is locked')===true);
  ok(B.isFatalClientError(400,'bad team')===true);
  ok(!B.isFatalClientError(401)&&!B.isFatalClientError(403)&&!B.isFatalClientError(408)&&!B.isFatalClientError(429));
});
test('leaderboard polls once a minute with an immediate first load, and refresh() reloads at once',async()=>{
  ok(B.POLL_MS===60000,'POLL_MS='+B.POLL_MS);
  const realSet=global.setInterval,realClear=global.clearInterval,delays=[];
  global.setInterval=(fn,ms)=>{delays.push(ms);return {fake:true}};
  global.clearInterval=()=>{};
  try{
    let calls=0;
    const stop=B.subscribe('2026 Poll Family Christmas Lights',false,()=>{calls++});
    await new Promise(r=>setTimeout(r,20));
    ok(calls===1,'first load should be immediate, calls='+calls);
    ok(delays.length===1&&delays[0]===60000,'interval '+JSON.stringify(delays));
    ok(typeof stop.refresh==='function'&&stop.intervalMs===60000);
    await stop.refresh();
    ok(calls===2,'refresh should load once more, calls='+calls);
    ok(delays.length===2&&delays[1]===60000,'refresh re-arms the 60 s timer '+JSON.stringify(delays));
    stop();
  }finally{global.setInterval=realSet;global.clearInterval=realClear}
});

test('queue race: a newer state queued while the first send is in flight is kept and sent next',async()=>{
  const createBoardMock=require(path.join(__dirname,'board-mock.js'));
  const m=await createBoardMock({port:0});
  const mem={};
  const prevLS=global.localStorage, prevCfg=global.BOARD_CONFIG;
  global.localStorage={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
  global.BOARD_CONFIG={provider:'mock',mockUrl:m.url,supabaseUrl:'',supabaseAnonKey:''};
  const realFetch=global.fetch;
  try{
    const ev='2026 Queue Race Family Christmas Lights';
    B.writeQueue([]);
    reg(m.store,{id:'QRACE',team:'Racer',event:ev,goal:'corners',needed:4,marked:1});
    const base={id:'QRACE',team:'Racer',event:ev,goal:'corners',test:false,theme:'',locked:false,lockMs:null};
    let release, first=true;
    const gate=new Promise(r=>{release=r});
    const sent=[];
    global.fetch=async(u,o)=>{ if(first){first=false;await gate;} const j=JSON.parse(o.body); sent.push(j.payload.marked+(j.payload.locked?'L':'')); return realFetch(u,o); };
    B.enqueue(B.sanitizePayload(Object.assign({},base,{needed:3,marked:2,updatedMs:1000})),WT);
    const flushing=B.flushQueue();
    await new Promise(r=>setTimeout(r,30));
    // second tap while the first report is still in flight
    B.enqueue(B.sanitizePayload(Object.assign({},base,{needed:2,marked:3,updatedMs:2000})),WT);
    B.flushQueue();
    ok(B.readQueue().length===1&&B.readQueue()[0].payload.marked===3,'newer state should be queued');
    release();
    await flushing;
    await new Promise(r=>setTimeout(r,50));
    const row=m.store.list(ev,false).find(r=>r.id==='QRACE');
    ok(row&&row.marked===3,'board should end at marked 3, got '+(row&&row.marked)+' sent='+JSON.stringify(sent));
    ok(B.readQueue().length===0,'queue should drain, left '+B.readQueue().length);
  }finally{global.fetch=realFetch;global.BOARD_CONFIG=prevCfg;global.localStorage=prevLS;await m.close()}
});
test('queue race: a lock-in queued while an unlocked report is in flight is not dropped',async()=>{
  const createBoardMock=require(path.join(__dirname,'board-mock.js'));
  const m=await createBoardMock({port:0});
  const mem={};
  const prevLS=global.localStorage, prevCfg=global.BOARD_CONFIG;
  global.localStorage={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
  global.BOARD_CONFIG={provider:'mock',mockUrl:m.url,supabaseUrl:'',supabaseAnonKey:''};
  const realFetch=global.fetch;
  try{
    const ev='2026 Queue Lock Family Christmas Lights';
    B.writeQueue([]);
    reg(m.store,{id:'QLOCK',team:'Locker',event:ev,goal:'corners',needed:4,marked:1});
    const base={id:'QLOCK',team:'Locker',event:ev,goal:'corners',test:false,theme:''};
    let release, first=true;
    const gate=new Promise(r=>{release=r});
    global.fetch=async(u,o)=>{ if(first){first=false;await gate;} return realFetch(u,o); };
    B.enqueue(B.sanitizePayload(Object.assign({},base,{needed:0,marked:5,locked:false,lockMs:null,updatedMs:1000})),WT);
    const flushing=B.flushQueue();
    await new Promise(r=>setTimeout(r,30));
    const lockMs=Math.floor(Date.now()/1000)*1000;
    B.enqueue(B.sanitizePayload(Object.assign({},base,{needed:0,marked:5,locked:true,lockMs,updatedMs:2000})),WT);
    B.flushQueue();
    // an older unlocked state must not overwrite the queued lock-in either
    B.enqueue(B.sanitizePayload(Object.assign({},base,{needed:1,marked:4,locked:false,lockMs:null,updatedMs:1500})),WT);
    ok(B.readQueue().length===1&&B.readQueue()[0].payload.locked===true,'queued lock must survive an unlocked enqueue');
    release();
    await flushing;
    await new Promise(r=>setTimeout(r,50));
    const row=m.store.list(ev,false).find(r=>r.id==='QLOCK');
    ok(row&&row.locked===true&&+row.lockMs===lockMs,'board should be locked, got '+JSON.stringify(row));
    ok(B.readQueue().length===0,'queue should drain, left '+B.readQueue().length);
  }finally{global.fetch=realFetch;global.BOARD_CONFIG=prevCfg;global.localStorage=prevLS;await m.close()}
});
test('queue race: a 409 for an in-flight report drops only that report, not a newer queued state',async()=>{
  const mem={};
  const prevLS=global.localStorage, prevFetch=global.fetch, prevCfg=global.BOARD_CONFIG, prevInfo=console.info;
  global.localStorage={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
  console.info=()=>{};
  global.BOARD_CONFIG={provider:'mock',mockUrl:'http://127.0.0.1:9',supabaseUrl:'',supabaseAnonKey:''};
  try{
    B.writeQueue([]);
    let release; const gate=new Promise(r=>{release=r});
    const sent=[];
    global.fetch=async(u,o)=>{const j=JSON.parse(o.body);sent.push(j.payload.marked);if(sent.length===1){await gate;return {ok:false,status:409,text:async()=>'card is locked'}}return {ok:true,status:204,text:async()=>''}};
    B.enqueue({id:'Q409R',team:'X',event:EV,goal:'line',needed:1,marked:1,locked:false,updatedMs:1000,test:false},WT);
    const flushing=B.flushQueue();
    await new Promise(r=>setTimeout(r,20));
    B.enqueue({id:'Q409R',team:'X',event:EV,goal:'line',needed:0,marked:2,locked:true,lockMs:1000,updatedMs:2000,test:false},WT);
    release();
    await flushing;
    console.info=prevInfo;
    ok(sent.length===2&&sent[1]===2,'newer state should still be sent, sent='+JSON.stringify(sent));
    ok(B.readQueue().length===0,'queue drained');
  }finally{console.info=prevInfo;global.fetch=prevFetch;global.BOARD_CONFIG=prevCfg;global.localStorage=prevLS}
});


/* ---- regression: stale 401/403 entries must not block or mislead other cards (Dec 18 live run) ---- */
function queueEnv(){
  const mem={};
  const env={mem,prevLS:global.localStorage,prevFetch:global.fetch,prevCfg:global.BOARD_CONFIG,prevDoc:global.document,prevWarn:console.warn};
  global.localStorage={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
  global.BOARD_CONFIG={provider:'mock',mockUrl:'http://127.0.0.1:9',supabaseUrl:'',supabaseAnonKey:''};
  console.warn=()=>{};
  const banner={hidden:true,textContent:'board sync failed',classList:{remove(c){if(c==='hidden')banner.hidden=false},add(c){if(c==='hidden')banner.hidden=true}}};
  global.document={visibilityState:'visible',getElementById:id=>id==='boardSyncFail'?banner:null};
  env.banner=banner;
  env.restore=()=>{console.warn=env.prevWarn;global.fetch=env.prevFetch;global.BOARD_CONFIG=env.prevCfg;global.localStorage=env.prevLS;if(env.prevDoc===undefined)delete global.document;else global.document=env.prevDoc;B.setActiveCard(null);B.writeQueue([])};
  B.writeQueue([]);B.setActiveCard(null);
  return env;
}
function qp(id,marked,extra){return Object.assign({id,team:'Team '+id,event:EV,goal:'line',needed:2,marked:marked||1,locked:false,updatedMs:1000+(marked||1),test:false},extra||{})}
function reply(status,text){return {ok:status>=200&&status<300,status,text:async()=>text||''}}
const REG401='{"code":"42501","message":"not registered"}';

test('queue fix: a stale 401 not registered at q[0] is dropped and does not block a valid card at q[1]',async()=>{
  const env=queueEnv();
  try{
    const sent=[];
    global.fetch=async(u,o)=>{const j=JSON.parse(o.body);sent.push(j.payload.id);return j.payload.id==='OLD01'?reply(401,REG401):reply(204)};
    B.enqueue(qp('OLD01'),WT3);
    B.enqueue(qp('3B5F8',3),WT);
    ok(B.readQueue().length===2&&B.readQueue()[0].payload.id==='OLD01');
    B.setActiveCard({id:'3B5F8',event:EV},false);
    await B.flushQueue();
    const left=B.readQueue();
    ok(sent.join(',')==='OLD01,3B5F8','both should be sent in order, sent='+JSON.stringify(sent));
    ok(left.length===0,'stale and valid entries should both leave the queue, left '+JSON.stringify(left.map(e=>e.payload.id)));
    await B.flushQueue();
    ok(sent.length===2,'stale card must not be retried, sent='+JSON.stringify(sent));
  }finally{env.restore()}
});
test('queue fix: a stale card 401 not registered does not show the outdated-link banner on the open valid card',async()=>{
  const env=queueEnv();
  try{
    global.fetch=async(u,o)=>{const j=JSON.parse(o.body);return j.payload.id==='OLD01'||j.payload.id==='OLD02'?reply(401,'not registered'):reply(204)};
    B.setActiveCard({id:'3B5F8',event:EV},false);
    B.enqueue(qp('OLD01'),WT3);
    B.enqueue(qp('3B5F8',3),WT);
    await B.flushQueue();
    ok(env.banner.hidden,'banner must stay hidden when only a stale card was rejected, text='+env.banner.textContent);
    B.enqueue(qp('OLD02'),WT3);
    await B.flushQueue();
    ok(env.banner.hidden,'banner must stay hidden after another stale rejection');
    B.enqueue(qp('3B5F8',2,{event:'2025 Other Family Christmas Lights'}),WT3);
    global.fetch=async()=>reply(403,'not registered');
    await B.flushQueue();
    ok(env.banner.hidden,'same id in another event is not the open card');
    B.enqueue(qp('3B5F8',2,{test:true}),WT2);
    await B.flushQueue();
    ok(env.banner.hidden,'same id in test mode is not the open real card');
  }finally{env.restore()}
});
test('queue fix: the open card getting 401 not registered is dropped and shows the clear outdated-link message',async()=>{
  const env=queueEnv();
  try{
    global.fetch=async()=>reply(401,REG401);
    B.setActiveCard({id:'OLD77',event:EV},false);
    B.enqueue(qp('OLD77'),WT3);
    await B.flushQueue();
    ok(B.readQueue().length===0,'rejected open card should be dropped, left '+B.readQueue().length);
    ok(!env.banner.hidden,'banner should show for the open card');
    ok(/outdated or unregistered/.test(env.banner.textContent)&&/latest link/.test(env.banner.textContent),'message='+env.banner.textContent);
    env.banner.classList.add('hidden');
    global.fetch=async()=>reply(403,'not your card');
    B.enqueue(qp('OLD77',2),WT3);
    await B.flushQueue();
    ok(B.readQueue().length===0&&!env.banner.hidden,'403 not your card should drop and show');
    global.fetch=async()=>reply(204);
    B.enqueue(qp('OLD77',3),WT);
    await B.flushQueue();
    ok(B.readQueue().length===0&&env.banner.hidden,'banner should hide after a clean sync');
  }finally{env.restore()}
});
test('queue fix: reportProgress marks the reporting card as the open card',async()=>{
  const env=queueEnv();
  try{
    global.fetch=async(u,o)=>{const j=JSON.parse(o.body);return j.payload.id==='OLD01'?reply(401,REG401):reply(204)};
    const marks=Array.from({length:25},(_,i)=>i<3);
    B.reportProgress({id:'3B5F8',team:'Express',event:EV,goal:'line'},{marks},{wt:WT});
    await new Promise(r=>setTimeout(r,20));
    B.enqueue(qp('OLD01'),WT3);
    await B.flushQueue();
    ok(env.banner.hidden,'stale rejection hidden on card opened through reportProgress');
    global.fetch=async()=>reply(401,REG401);
    B.reportProgress({id:'3B5F8',team:'Express',event:EV,goal:'line'},{marks},{wt:WT});
    await new Promise(r=>setTimeout(r,20));
    ok(!env.banner.hidden&&/outdated or unregistered/.test(env.banner.textContent),'open card rejection shows banner, text='+env.banner.textContent);
  }finally{env.restore()}
});
test('queue fix: opening a different card clears an outdated-link banner left by the previous card',async()=>{
  const env=queueEnv();
  try{
    global.fetch=async()=>reply(401,'not registered');
    B.setActiveCard({id:'OLD77',event:EV},false);
    B.enqueue(qp('OLD77'),WT3);
    await B.flushQueue();
    ok(!env.banner.hidden,'banner shown for outdated open card');
    B.setActiveCard({id:'3B5F8',event:EV},false);
    ok(env.banner.hidden,'switching to another card hides the previous card banner');
  }finally{env.restore()}
});
test('queue fix: a 401 for an in-flight report does not drop a newer state queued for that card meanwhile',async()=>{
  const env=queueEnv();
  try{
    let release;const gate=new Promise(r=>{release=r});
    const sent=[];
    global.fetch=async(u,o)=>{const j=JSON.parse(o.body);sent.push(j.payload.id+':'+j.payload.marked);if(sent.length===1){await gate;return reply(401,REG401)}return j.payload.id==='NEW01'?reply(204):reply(401,REG401)};
    B.enqueue(qp('OLD01',1),WT3);
    const flushing=B.flushQueue();
    await new Promise(r=>setTimeout(r,20));
    B.enqueue(qp('OLD01',2),WT3);
    B.enqueue(qp('NEW01',4),WT);
    release();
    await flushing;
    const left=B.readQueue();
    ok(sent.includes('OLD01:2'),'newer stale state should still be checked, sent='+JSON.stringify(sent));
    ok(sent.includes('NEW01:4'),'valid card behind should sync, sent='+JSON.stringify(sent));
    ok(left.length===0,'queue drained, left '+JSON.stringify(left.map(e=>e.payload.id)));
  }finally{env.restore()}
});
test('queue fix: a lock-in queued behind a stale 401 card is still delivered',async()=>{
  const env=queueEnv();
  try{
    const sent=[];
    global.fetch=async(u,o)=>{const j=JSON.parse(o.body);sent.push(j.payload);return j.payload.id==='OLD01'?reply(401,REG401):reply(204)};
    B.enqueue(qp('OLD01'),WT3);
    B.enqueue(qp('3B5F8',5),WT);
    B.enqueue(qp('3B5F8',5,{locked:true,lockMs:Date.now(),needed:0}),WT);
    B.enqueue(qp('3B5F8',4),WT);
    await B.flushQueue();
    const lock=sent.filter(p=>p.id==='3B5F8');
    ok(lock.length===1&&lock[0].locked===true,'lock-in should be sent, got '+JSON.stringify(lock.map(p=>({m:p.marked,l:p.locked}))));
    ok(B.readQueue().length===0,'queue drained');
  }finally{env.restore()}
});
for(const kind of ['500','429','network']){
  test('queue fix: a backed-off '+kind+' failure on one card does not starve a ready update for another card, and still retries',async()=>{
    const env=queueEnv();
    try{
      const sent=[];let failing=true;
      global.fetch=async(u,o)=>{
        const j=JSON.parse(o.body);sent.push(j.payload.id);
        if(j.payload.id==='SLOW1'&&failing){
          if(kind==='network')throw new TypeError('Failed to fetch');
          return kind==='429'?reply(429,'rate limited'):reply(500,'boom');
        }
        return reply(204);
      };
      B.enqueue(qp('SLOW1'),WT2);
      await B.flushQueue();
      ok(B.readQueue().length===1&&B.readQueue()[0].payload.id==='SLOW1','SLOW1 should stay queued');
      if(kind==='network'){
        // a network error ends the pass; put SLOW1 into backoff as a 429/online retry would later find it
        const q=B.readQueue();q[0].nextTry=Date.now()+60000;B.writeQueue(q);
      }else if(kind==='429'){
        ok(B.readQueue()[0].nextTry>Date.now(),kind+' should back the failed entry off');
      }
      B.enqueue(qp('FAST1',3),WT);
      sent.length=0;
      await B.flushQueue();
      ok(sent.includes('FAST1'),'FAST1 should be sent while SLOW1 waits, sent='+JSON.stringify(sent));
      if(kind==='500')ok(sent.indexOf('SLOW1')===0,'500 entry is retried (no backoff) but must not block FAST1, sent='+JSON.stringify(sent));
      else ok(!sent.includes('SLOW1'),'backed-off SLOW1 should not be retried early, sent='+JSON.stringify(sent));
      let left=B.readQueue();
      ok(left.length===1&&left[0].payload.id==='SLOW1','only SLOW1 should remain, left '+JSON.stringify(left.map(e=>e.payload.id)));
      failing=false;left[0].nextTry=Date.now()-1;B.writeQueue(left);
      sent.length=0;
      await B.flushQueue();
      ok(sent.includes('SLOW1')&&B.readQueue().length===0,'SLOW1 should retry and drain, sent='+JSON.stringify(sent));
    }finally{env.restore()}
  });
}
test('queue fix: a 5xx entry is kept for retry and does not block cards behind it in the same flush',async()=>{
  const env=queueEnv();
  try{
    const sent=[];
    global.fetch=async(u,o)=>{const j=JSON.parse(o.body);sent.push(j.payload.id);return j.payload.id==='SLOW1'?reply(503,'busy'):reply(204)};
    B.enqueue(qp('SLOW1'),WT2);
    B.enqueue(qp('FAST1',3),WT);
    await B.flushQueue();
    const left=B.readQueue();
    ok(sent.join(',')==='SLOW1,FAST1','sent='+JSON.stringify(sent));
    ok(left.length===1&&left[0].payload.id==='SLOW1','SLOW1 kept for retry');
  }finally{env.restore()}
});


// ---- Bi-directional sync, primary-device lock-in & leaderboard preview ----
const SAMPLE_ITEMS=Array.from({length:24},(_,i)=>'🎄 Item '+(i+1));
function regSyncCard(store,id='SYNC1',goal='corners',free=true){
  const r=store.register({event:'Sync Event',cards:[{id,team:'Sync Team',goal,needed:4,marked:free?1:0,free,items:SAMPLE_ITEMS,wt:WT,wtTest:WT2}]});
  ok(r.ok,'register failed: '+r.error);
  return r;
}

test('sync_card: first device auto-claims primary and read_card_state does not burn write rate limit',()=>{
  const s=B.makeStore();regSyncCard(s);
  const r1=s.readState('Sync Event','SYNC1',false,WT,'dev_alpha');
  ok(r1.ok&&r1.data.primary_device_id==='dev_alpha','first reader claims primary: '+JSON.stringify(r1));
  // 15 reads should never hit the 8-writes/10s rate limit
  for(let i=0;i<15;i++){
    const rr=s.readState('Sync Event','SYNC1',false,WT,'dev_beta');
    ok(rr.ok&&rr.data.primary_device_id==='dev_alpha','read '+i+' ok and primary stays dev_alpha');
  }
});

test('sync_card: concurrent per-cell LWW merge combines marks from two devices without clobbering',()=>{
  const s=B.makeStore();regSyncCard(s,'MERGE1','corners',true);
  const mA=B.defaultCellMarks(true),tA=B.defaultCellTs(0);
  mA[0]=true;tA[0]=1000;
  const rA=s.sync({id:'MERGE1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_A',cellMarks:mA,cellTs:tA,updatedMs:Date.now()},WT);
  ok(rA.ok&&rA.data.primary_device_id==='dev_A'&&rA.data.cell_marks[0]===true&&rA.data.marked===2&&rA.data.needed===3,'A synced: '+JSON.stringify(rA.data));

  // Device B was offline: cell 0 is false@0, cell 4 is true@1001
  const mB=B.defaultCellMarks(true),tB=B.defaultCellTs(0);
  mB[4]=true;tB[4]=1001;
  const rB=s.sync({id:'MERGE1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_B',cellMarks:mB,cellTs:tB,updatedMs:Date.now()},WT);
  ok(rB.ok,'B synced: '+rB.error);
  ok(rB.data.cell_marks[0]===true&&rB.data.cell_marks[4]===true&&rB.data.cell_marks[12]===true,'both marks preserved + FREE');
  ok(rB.data.marked===3&&rB.data.needed===2,'server recomputed marked=3 needed=2, got '+rB.data.marked+'/'+rB.data.needed);

  // Newer unmark wins over older mark
  mB[0]=false;tB[0]=2000;
  const rB2=s.sync({id:'MERGE1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_B',cellMarks:mB,cellTs:tB,updatedMs:Date.now()},WT);
  ok(rB2.ok&&rB2.data.cell_marks[0]===false&&rB2.data.cell_marks[4]===true&&rB2.data.marked===2&&rB2.data.needed===3,'newer unmark won');
});

test('sync_card: non-primary device cannot lock in, start trivia, or swap items (403 not primary device)',()=>{
  const s=B.makeStore();regSyncCard(s,'GUARD1','corners',true);
  const m=B.defaultCellMarks(true),t=B.defaultCellTs(0);
  [0,4,20,24].forEach(i=>{m[i]=true;t[i]=1000});
  ok(s.sync({id:'GUARD1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_A',cellMarks:m,cellTs:t,updatedMs:Date.now()},WT).ok,'A claims primary');

  const rLock=s.sync({id:'GUARD1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_B',cellMarks:m,cellTs:t,locked:true,lockMs:Date.now(),updatedMs:Date.now()},WT);
  ok(!rLock.ok&&rLock.status===403&&/not primary/i.test(rLock.error),'B lock rejected 403: '+JSON.stringify(rLock));

  const rTriv=s.sync({id:'GUARD1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_B',cellMarks:m,cellTs:t,triviaActive:true,updatedMs:Date.now()},WT);
  ok(!rTriv.ok&&rTriv.status===403&&/not primary/i.test(rTriv.error),'B trivia rejected 403');

  const swapped=SAMPLE_ITEMS.slice();swapped[0]='⛄ Swapped Item';
  const rSwap=s.sync({id:'GUARD1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_B',cellMarks:m,cellTs:t,items:swapped,updatedMs:Date.now()},WT);
  ok(!rSwap.ok&&rSwap.status===403&&/not primary/i.test(rSwap.error),'B item swap rejected 403');

  // Primary A can swap and lock
  const rSwapA=s.sync({id:'GUARD1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_A',cellMarks:m,cellTs:t,items:swapped,updatedMs:Date.now()},WT);
  ok(rSwapA.ok&&rSwapA.data.items[0]==='⛄ Swapped Item','A swap ok');
  const lockMs=B.secMs(Date.now());
  const rLockA=s.sync({id:'GUARD1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_A',cellMarks:m,cellTs:t,locked:true,lockMs,updatedMs:Date.now()},WT);
  ok(rLockA.ok&&rLockA.data.locked===true&&rLockA.data.lock_ms===lockMs,'A lock ok');

  // Once locked, B syncing returns frozen authoritative state without error
  const mLate=B.defaultCellMarks(true),tLate=B.defaultCellTs(0);
  mLate[1]=true;tLate[1]=9999999999999;
  const rFrozen=s.sync({id:'GUARD1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_B',cellMarks:mLate,cellTs:tLate,updatedMs:Date.now()},WT);
  ok(rFrozen.ok&&rFrozen.data.locked===true&&rFrozen.data.cell_marks[1]===false&&rFrozen.data.lock_ms===lockMs,'frozen state returned to B');
});

test('claim_primary: blocked during active trivia (409), succeeds when idle, blocked when locked (409)',()=>{
  const s=B.makeStore();regSyncCard(s,'HAND1','corners',true);
  const m=B.defaultCellMarks(true),t=B.defaultCellTs(0);
  ok(s.sync({id:'HAND1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_A',cellMarks:m,cellTs:t,triviaActive:true,triviaUntilMs:Date.now()+15000,updatedMs:Date.now()},WT).ok,'A starts trivia');

  const blocked=s.claimPrimary('Sync Event','HAND1',false,'dev_B',WT);
  ok(!blocked.ok&&blocked.status===409&&/trivia/i.test(blocked.error),'handover blocked during trivia: '+JSON.stringify(blocked));

  // Primary clears trivia
  ok(s.sync({id:'HAND1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_A',cellMarks:m,cellTs:t,triviaActive:false,updatedMs:Date.now()},WT).ok,'A clears trivia');

  const okHand=s.claimPrimary('Sync Event','HAND1',false,'dev_B',WT);
  ok(okHand.ok&&okHand.data.primary_device_id==='dev_B','B took over primary: '+JSON.stringify(okHand));

  // Now B can lock, and once locked A cannot claim primary
  [0,4,20,24].forEach(i=>{m[i]=true;t[i]=2000});
  ok(s.sync({id:'HAND1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_B',cellMarks:m,cellTs:t,locked:true,lockMs:B.secMs(Date.now()),updatedMs:Date.now()},WT).ok,'B locked');
  const blockedLocked=s.claimPrimary('Sync Event','HAND1',false,'dev_A',WT);
  ok(!blockedLocked.ok&&blockedLocked.status===409&&/locked/i.test(blockedLocked.error),'handover blocked when locked');
});

test('board privacy: unlocked row hides items (null), locked row reveals items, never leaks private fields',()=>{
  const s=B.makeStore();regSyncCard(s,'PRIV1','corners',true);
  let rows=s.list('Sync Event',false);
  ok(rows.length===1&&rows[0].items===null&&Array.isArray(rows[0].cellMarks)&&rows[0].cellMarks.length===25,'unlocked row hides items');
  ok(!('primaryDeviceId' in rows[0])&&!('primary_device_id' in rows[0])&&!('wt' in rows[0]),'no private fields on unlocked row');

  const m=B.defaultCellMarks(true),t=B.defaultCellTs(0);
  [0,4,20,24].forEach(i=>{m[i]=true;t[i]=1000});
  ok(s.sync({id:'PRIV1',event:'Sync Event',team:'Sync Team',goal:'corners',test:false,deviceId:'dev_A',cellMarks:m,cellTs:t,locked:true,lockMs:B.secMs(Date.now()),updatedMs:Date.now()},WT).ok,'locked');
  rows=s.list('Sync Event',false);
  ok(rows[0].locked===true&&Array.isArray(rows[0].items)&&rows[0].items.length===24&&rows[0].items[0]==='🎄 Item 1','locked row reveals items');
  ok(B.winningCells('corners',rows[0].cellMarks).join(',')==='0,4,20,24','winningCells corners');
});

test('queue fix: 403 not primary device drops the write without showing the outdated-link banner',async()=>{
  const env=queueEnv();
  try{
    const statuses=[];B.onSyncStatus(s=>statuses.push(s));
    global.fetch=async()=>reply(403,'{"message":"not primary device"}');
    B.setActiveCard({id:'SEC1',event:'Sync Event'},false);
    B.enqueue({id:'SEC1',team:'Team',event:'Sync Event',goal:'corners',locked:true,lockMs:B.secMs(Date.now()),updatedMs:B.secMs(Date.now()),theme:'',test:false,deviceId:'dev_B',cellMarks:B.defaultCellMarks(true),cellTs:B.defaultCellTs(0)},WT,'sync');
    await B.flushQueue();
    ok(B.readQueue().length===0,'rejected non-primary write dropped');
    ok(env.banner.hidden===true,'outdated-link banner must NOT appear for not-primary error');
    ok(statuses.includes('not_primary'),'status emitted not_primary');
  }finally{env.restore()}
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
