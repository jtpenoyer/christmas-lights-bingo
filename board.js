/* Christmas Lights Bingo — live leaderboard core.
   Works in the browser and in Node tests. No CDN. */
(function(root){
'use strict';

var LINES=(function(){var L=[],r,c;for(r=0;r<5;r++)L.push([0,1,2,3,4].map(function(x){return r*5+x}));for(c=0;c<5;c++)L.push([0,1,2,3,4].map(function(x){return x*5+c}));L.push([0,6,12,18,24]);L.push([4,8,12,16,20]);return L})();
var SHAPES={
  corners:[0,4,20,24],
  x:[0,6,12,18,24,4,8,16,20],
  plus:[10,11,12,13,14,2,7,17,22],
  frame:[0,1,2,3,4,5,9,10,14,15,19,20,21,22,23,24],
  blackout:(function(){var a=[],i;for(i=0;i<25;i++)a.push(i);return a})()
};
var GOAL_N={line:1,two:2,three:3};
var GOAL_IDS=['line','two','three','corners','x','plus','frame','blackout'];
var DEFAULT_EVENT='2026 Penoyer Family Christmas Lights';
/* Shared limits. TEAM_MAX is the generator/card/report cap (header readability).
   EVENT_MAX and THEME_MAX match board.sql char_length checks. Postgres char_length
   counts Unicode code points, so we count and truncate by code points and never
   split a surrogate pair / grapheme cluster. */
var TEAM_MAX=40;
var EVENT_MAX=120;
var EVENT_INPUT_MAX=60; /* year+family field; plus " Christmas Lights" stays <= EVENT_MAX */
var THEME_MAX=20;
var CARD_ID_MAX=16;
var WK_LEN=16;
var PAYLOAD_MAX=2000;
var QUEUE_KEY='xlb:board:queue';
var DEMO_KEY='xlb:board:demo';
var WK_RE=/^[0-9a-f]{16}$/;
var ID_RE=/^[A-Za-z0-9]{1,16}$/;

function codePointCount(s){return Array.from(String(s==null?'':s)).length}
function truncateTo(s,max){
  s=String(s==null?'':s);
  if(!(max>=0))return s;
  if(codePointCount(s)<=max)return s;
  try{
    if(typeof Intl!=='undefined'&&Intl.Segmenter){
      var out='',n=0,it=new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s),part,add;
      for(part of it){
        add=Array.from(part.segment).length;
        if(n+add>max)break;
        out+=part.segment;n+=add;
      }
      return out;
    }
  }catch(e){}
  return Array.from(s).slice(0,max).join('');
}
function clipTeam(s){return truncateTo(String(s||'').trim(),TEAM_MAX)}
function clipEvent(s){return truncateTo(eventName(s),EVENT_MAX)}
function clipTheme(s){return truncateTo(String(s||''),THEME_MAX)}
function clampInt(n,lo,hi){n=n|0;if(n<lo)return lo;if(n>hi)return hi;return n}
function sanitizePayload(p){
  p=p&&typeof p==='object'?Object.assign({},p):{};
  p.id=String(p.id||'').slice(0,CARD_ID_MAX);
  p.team=clipTeam(p.team);
  p.event=clipEvent(p.event);
  p.goal=GOAL_IDS.indexOf(p.goal)>=0?p.goal:'line';
  p.needed=clampInt(p.needed,0,25);
  p.marked=clampInt(p.marked,0,25);
  p.locked=!!p.locked;
  p.lockMs=(p.locked&&+p.lockMs>0)?+p.lockMs:null;
  p.updatedMs=+p.updatedMs||Date.now();
  p.theme=clipTheme(p.theme);
  p.test=!!p.test;
  return p;
}
function isFatalClientError(status){return status>=400&&status<500&&status!==408&&status!==429}


function eventName(event){var s=String(event||'').trim();return s||DEFAULT_EVENT}
function eventKey(event){var s=eventName(event),n=0,i;for(i=0;i<s.length;i++)n=(n*33+s.charCodeAt(i))>>>0;return ('00000000'+n.toString(16)).slice(-8)}

function combos(arr,k){var out=[];(function rec(start,cur){var i;if(cur.length===k){out.push(cur.slice());return}for(i=start;i<arr.length;i++){cur.push(arr[i]);rec(i+1,cur);cur.pop()}})(0,[]);return out}
function unmarked(marks,idx){var n=0,i;for(i=0;i<idx.length;i++)if(!marks[idx[i]])n++;return n}
function unionNeed(marks,lines){var u={},i,j,n=0;for(i=0;i<lines.length;i++)for(j=0;j<lines[i].length;j++)u[lines[i][j]]=1;Object.keys(u).forEach(function(k){if(!marks[+k])n++});return n}

/* Min unmarked squares still needed to satisfy the goal (min over every
   way to complete it). Returns 0 when the goal is already met. */
function squaresNeeded(goal,marks){
  marks=marks||[];
  var i,best,sets,n=GOAL_N[goal];
  if(n){
    sets=combos(LINES,n);best=Infinity;
    for(i=0;i<sets.length;i++)best=Math.min(best,unionNeed(marks,sets[i]));
    return best===Infinity?25:best;
  }
  if(SHAPES[goal])return unmarked(marks,SHAPES[goal]);
  return squaresNeeded('line',marks);
}

function markedCount(marks){var n=0,i;for(i=0;i<(marks||[]).length;i++)if(marks[i])n++;return n}

/* Sort: locked teams first (earliest lock-in time wins); then fewest
   squares still needed; then most squares marked; then most recent
   progress; then team name. */
function rankTeams(rows){
  return (rows||[]).slice().sort(function(a,b){
    var al=a.locked?1:0,bl=b.locked?1:0;
    if(al!==bl)return bl-al;
    if(al&&bl){
      var at=+(a.lockMs||0),bt=+(b.lockMs||0);
      if(at!==bt)return at-bt;
      return String(a.team||'').localeCompare(String(b.team||''));
    }
    var an=+a.needed,bn=+b.needed;
    if(an!==bn)return an-bn;
    var am=+(a.marked||0),bm=+(b.marked||0);
    if(am!==bm)return bm-am;
    var au=+(a.updatedMs||0),bu=+(b.updatedMs||0);
    if(au!==bu)return bu-au;
    return String(a.team||'').localeCompare(String(b.team||''));
  }).map(function(r,i){var o={};Object.keys(r).forEach(function(k){if(k!=='wk'&&k!=='writeKey')o[k]=r[k]});o.rank=i+1;return o});
}

function publicRow(row){
  if(!row)return null;
  return {
    id:row.id||row.card_id,
    team:String(row.team||''),
    event:String(row.event||''),
    eventKey:row.eventKey||row.event_key||eventKey(row.event),
    goal:String(row.goal||'line'),
    needed:+row.needed,
    marked:+row.marked,
    locked:!!row.locked,
    lockMs:row.lockMs==null&&row.lock_ms==null?null:+(row.lockMs||row.lock_ms),
    updatedMs:+(row.updatedMs||row.updated_ms||0),
    theme:row.theme||'',
    test:!!row.test
  };
}

function lsGet(k,d){try{if(typeof localStorage==='undefined')return d;var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function lsSet(k,v){try{if(typeof localStorage==='undefined')return;localStorage.setItem(k,JSON.stringify(v))}catch(e){}}

/* ---- in-memory / demo store with the same write rules as board.sql ---- */
function makeStore(seed){
  var rows=seed?seed.slice():[];
  function keyOf(id,test){return String(id)+'\0'+(test?'1':'0')}
  function find(id,test){var k=keyOf(id,test),i;for(i=0;i<rows.length;i++)if(keyOf(rows[i].id,rows[i].test)===k)return i;return -1}
  return {
    _rows:rows,
    list:function(event,test){
      var ek=eventKey(event),want=!!test;
      return rankTeams(rows.filter(function(r){return r.eventKey===ek&&!!r.test===want}).map(publicRow));
    },
    /* Apply a report. Returns {ok, status, row?, error}. Never echoes wk. */
    upsert:function(payload,wk){return applyReport(rows,payload,wk)}
  };
}

function applyReport(rows,payload,wk){
  payload=sanitizePayload(payload);
  var err=validatePayload(payload,wk);
  if(err)return {ok:false,status:400,error:err};
  var test=!!payload.test,id=String(payload.id),i,existing=null,idx=-1;
  for(i=0;i<rows.length;i++)if(rows[i].id===id&&!!rows[i].test===test){idx=i;existing=rows[i];break}
  if(existing && existing.wk!==wk)return {ok:false,status:403,error:'not your card'};
  var row={
    id:id,
    team:payload.team,
    event:payload.event,
    eventKey:eventKey(payload.event),
    goal:payload.goal,
    needed:+payload.needed,
    marked:+payload.marked,
    locked:!!payload.locked,
    lockMs:payload.locked?(+payload.lockMs||null):null,
    updatedMs:+payload.updatedMs||Date.now(),
    theme:payload.theme,
    test:test,
    wk:wk
  };
  if(idx>=0)rows[idx]=row;else rows.push(row);
  return {ok:true,status:existing?200:201,row:publicRow(row)};
}

function validatePayload(p,wk){
  if(!p||typeof p!=='object')return 'missing payload';
  if(!WK_RE.test(String(wk||'')))return 'bad write key';
  if(!ID_RE.test(String(p.id||'')))return 'bad card id';
  if(!p.team||codePointCount(String(p.team).trim())<1||codePointCount(String(p.team).trim())>TEAM_MAX)return 'bad team';
  if(!p.event||codePointCount(String(p.event).trim())<1||codePointCount(String(p.event).trim())>EVENT_MAX)return 'bad event';
  if(p.theme!=null&&codePointCount(String(p.theme))>THEME_MAX)return 'bad theme';
  if(GOAL_IDS.indexOf(p.goal)<0)return 'bad goal';
  if(!(p.needed>=0&&p.needed<=25)||p.needed!==(p.needed|0))return 'bad needed';
  if(!(p.marked>=0&&p.marked<=25)||p.marked!==(p.marked|0))return 'bad marked';
  if(typeof p.locked!=='boolean'&&p.locked!==0&&p.locked!==1)return 'bad locked';
  if(p.locked&&p.lockMs!=null&&!(+p.lockMs>0))return 'bad lock time';
  if(p.items!=null||p.marks!=null||p.question!=null||p.q!=null||p.trivia!=null)return 'forbidden field';
  if(JSON.stringify(p).length>PAYLOAD_MAX)return 'too large';
  return null;
}

function demoSeed(event,test){
  var ev=eventName(event),now=Date.now(),rows=[],i;
  var teams=test?[
    {id:'TDEMO1',team:'🧪 Test Dasher',goal:'line',needed:1,marked:8,locked:false,theme:'sweater'},
    {id:'TDEMO2',team:'🧪 Test Dancer',goal:'corners',needed:0,marked:6,locked:true,lockMs:now-120000,theme:'candy'},
    {id:'TDEMO3',team:'🧪 Test Prancer',goal:'two',needed:4,marked:7,locked:false,theme:'rudolph'}
  ]:[
    {id:'DEMO1',team:'Demo Dasher',goal:'line',needed:0,marked:10,locked:true,lockMs:now-300000,theme:'sweater'},
    {id:'DEMO2',team:'Demo Dancer',goal:'line',needed:1,marked:8,locked:false,theme:'wonderland'},
    {id:'DEMO3',team:'Demo Prancer',goal:'corners',needed:1,marked:5,locked:false,theme:'vacation'},
    {id:'DEMO4',team:'Demo Vixen',goal:'two',needed:3,marked:9,locked:false,theme:'candy'},
    {id:'DEMO5',team:'Demo Comet',goal:'blackout',needed:11,marked:14,locked:false,theme:'meanone'},
    {id:'DEMO6',team:'Demo Cupid',goal:'plus',needed:0,marked:12,locked:true,lockMs:now-180000,theme:'rudolph'}
  ];
  for(i=0;i<teams.length;i++){
    var t=teams[i];
    rows.push({
      id:t.id,team:t.team,event:ev,eventKey:eventKey(ev),goal:t.goal,
      needed:t.needed,marked:t.marked,locked:!!t.locked,lockMs:t.lockMs||null,
      updatedMs:now-i*15000,theme:t.theme,test:!!test,wk:'0000000000000000'
    });
  }
  return rows;
}

function config(){return (root&&root.BOARD_CONFIG)||(typeof BOARD_CONFIG!=='undefined'?BOARD_CONFIG:{provider:'demo'})}

function demoBucket(event,test){
  var all=lsGet(DEMO_KEY,{});
  var k=eventKey(event)+':'+(test?'t':'l');
  if(!all[k]){all[k]=(eventName(event)===DEFAULT_EVENT)?demoSeed(event,test):[];lsSet(DEMO_KEY,all)}
  return {
    list:function(){return rankTeams((all[k]||[]).map(publicRow))},
    upsert:function(payload,wk){
      if(!all[k])all[k]=[];
      var r=applyReport(all[k],payload,wk);
      if(r.ok){lsSet(DEMO_KEY,all)}
      return r;
    }
  };
}

/* ---- adapters ---- */
function httpReport(base,anon,payload,wk){
  return fetch(String(base).replace(/\/$/,'')+'/rest/v1/rpc/report_card',{
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      'apikey':anon||'local',
      'Authorization':'Bearer '+(anon||'local'),
      'Prefer':'return=minimal'
    },
    body:JSON.stringify({payload:payload,wk:wk})
  }).then(function(res){
    if(res.ok)return {ok:true,status:res.status};
    return res.text().then(function(t){return {ok:false,status:res.status,error:t||('http '+res.status)}});
  });
}
function httpList(base,anon,event,test){
  var u=String(base).replace(/\/$/,'')+'/rest/v1/board?event=eq.'+encodeURIComponent(eventName(event))+'&test=eq.'+(test?'true':'false')+'&select=card_id,event,event_key,team,goal,needed,marked,locked,lock_ms,updated_ms,theme,test';
  return fetch(u,{headers:{'apikey':anon||'local','Authorization':'Bearer '+(anon||'local')}}).then(function(res){
    if(!res.ok)return Promise.reject(new Error('list failed '+res.status));
    return res.json();
  }).then(function(rows){
    return rankTeams((rows||[]).map(function(r){
      return publicRow({
        id:r.card_id||r.id,team:r.team,event:r.event,eventKey:r.event_key||r.eventKey,
        goal:r.goal,needed:r.needed,marked:r.marked,locked:r.locked,
        lockMs:r.lock_ms,updatedMs:r.updated_ms,theme:r.theme,test:r.test
      });
    }));
  });
}

function activeProvider(){
  var c=config(),p=c.provider||'demo';
  if(c.mockUrl)return 'mock';
  if(p==='supabase'&&c.supabaseUrl&&c.supabaseAnonKey)return 'supabase';
  return 'demo';
}

function listBoard(event,test){
  var c=config(),p=activeProvider();
  if(p==='supabase')return httpList(c.supabaseUrl,c.supabaseAnonKey,event,test);
  if(p==='mock')return httpList(c.mockUrl,c.supabaseAnonKey||'local',event,test);
  return Promise.resolve(demoBucket(event,test).list());
}

function postReport(payload,wk){
  var c=config(),p=activeProvider();
  if(p==='supabase')return httpReport(c.supabaseUrl,c.supabaseAnonKey,payload,wk);
  if(p==='mock')return httpReport(c.mockUrl,c.supabaseAnonKey||'local',payload,wk);
  try{
    var r=demoBucket(payload.event,payload.test).upsert(payload,wk);
    return Promise.resolve(r);
  }catch(e){return Promise.resolve({ok:false,status:0,error:String(e&&e.message||e)})}
}

/* ---- offline queue: never throws into the card UI ---- */
function readQueue(){var q=lsGet(QUEUE_KEY,[]);return Array.isArray(q)?q:[]}
function writeQueue(q){lsSet(QUEUE_KEY,q)}

function enqueue(payload,wk){
  try{
    var q=readQueue(),i,item={payload:payload,wk:wk,tries:0,queuedMs:Date.now()};
    for(i=0;i<q.length;i++)if(q[i]&&q[i].payload&&q[i].payload.id===payload.id&&!!q[i].payload.test===!!payload.test){q[i]=item;writeQueue(q);return}
    q.push(item);writeQueue(q);
  }catch(e){}
}

var flushing=false;
function flushQueue(){
  if(flushing)return Promise.resolve();
  flushing=true;
  var q=readQueue();
  function next(){
    if(!q.length){writeQueue(q);flushing=false;return Promise.resolve()}
    var item=q[0];
    return postReport(item.payload,item.wk).then(function(r){
      if(r&&r.ok){q.shift();writeQueue(q);return next()}
      if(r&&isFatalClientError(r.status)){
        try{console.warn('Leaderboard report dropped after a validation error ('+r.status+'): '+(r.error||'rejected')+' (card '+(item.payload&&item.payload.id||'')+')')}catch(e){}
        q.shift();writeQueue(q);return next()}
      item.tries=(item.tries||0)+1;
      writeQueue(q);
      flushing=false;
    }).catch(function(){item.tries=(item.tries||0)+1;writeQueue(q);flushing=false});
  }
  return next();
}

function reportProgress(card,state,opts){
  try{
    if(!card||!state||!state.marks)return;
    if(opts&&opts.verify)return;
    if(opts&&opts.tamper)return;
    var test=!!(opts&&opts.test);
    var wk=String((opts&&opts.wk)||'');
    if(!WK_RE.test(wk))return;
    var payload=sanitizePayload({
      id:String(card.id||''),
      team:card.team,
      event:eventName(card.event),
      goal:card.goal||'line',
      needed:squaresNeeded(card.goal,state.marks),
      marked:markedCount(state.marks),
      locked:!!state.locked,
      lockMs:state.locked&&state.locked.ms?+state.locked.ms:null,
      updatedMs:Date.now(),
      theme:(state.theme||card.theme||''),
      test:test
    });
    if(!payload.team||!ID_RE.test(payload.id))return;
    enqueue(payload,wk);
    flushQueue();
  }catch(e){}
}

function subscribe(event,test,onRows){
  var stopped=false,timer=null;
  function tick(){
    if(stopped)return;
    listBoard(event,test).then(function(rows){if(!stopped&&typeof onRows==='function')onRows(rows,activeProvider())}).catch(function(){if(!stopped&&typeof onRows==='function')onRows(null,activeProvider(),'offline')});
  }
  tick();
  timer=setInterval(tick,2500);
  return function(){stopped=true;if(timer)clearInterval(timer)};
}

function boardUrl(event,test){
  try{
    var path=(root.location&&root.location.pathname||'/').replace(/index\.html$/,'').replace(/leaderboard\.html$/,'');
    var u=(root.location?root.location.origin:'')+path+'leaderboard.html';
    u+='?event='+encodeURIComponent(eventName(event));
    if(test)u+='&test=1';
    return u;
  }catch(e){return 'leaderboard.html?event='+encodeURIComponent(eventName(event))+(test?'&test=1':'')}
}

function fmtClock(ms){
  if(!ms)return '';
  try{return new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',second:'2-digit'}).format(new Date(+ms))}
  catch(e){var d=new Date(+ms),h=d.getHours(),ap=h>=12?'PM':'AM';h=h%12||12;function z(n){return (n<10?'0':'')+n}return h+':'+z(d.getMinutes())+':'+z(d.getSeconds())+' '+ap}
}

function goalName(id){
  return ({line:'Single Line',two:'Two Lines',three:'Three Lines',corners:'Four Corners',x:'The Big X',plus:'Plus Sign',frame:'Picture Frame',blackout:'Blackout'})[id]||id||'Single Line';
}

var api={
  DEFAULT_EVENT:DEFAULT_EVENT,
  TEAM_MAX:TEAM_MAX,EVENT_MAX:EVENT_MAX,EVENT_INPUT_MAX:EVENT_INPUT_MAX,THEME_MAX:THEME_MAX,CARD_ID_MAX:CARD_ID_MAX,WK_LEN:WK_LEN,PAYLOAD_MAX:PAYLOAD_MAX,
  codePointCount:codePointCount,truncateTo:truncateTo,clipTeam:clipTeam,clipEvent:clipEvent,clipTheme:clipTheme,sanitizePayload:sanitizePayload,isFatalClientError:isFatalClientError,
  GOAL_IDS:GOAL_IDS,
  LINES:LINES,
  SHAPES:SHAPES,
  eventName:eventName,
  eventKey:eventKey,
  squaresNeeded:squaresNeeded,
  markedCount:markedCount,
  rankTeams:rankTeams,
  publicRow:publicRow,
  applyReport:applyReport,
  validatePayload:validatePayload,
  makeStore:makeStore,
  demoSeed:demoSeed,
  activeProvider:activeProvider,
  listBoard:listBoard,
  postReport:postReport,
  enqueue:enqueue,
  flushQueue:flushQueue,
  readQueue:readQueue,
  writeQueue:writeQueue,
  reportProgress:reportProgress,
  subscribe:subscribe,
  boardUrl:boardUrl,
  fmtClock:fmtClock,
  goalName:goalName,
  QUEUE_KEY:QUEUE_KEY,
  DEMO_KEY:DEMO_KEY
};

if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.BingoBoard=api;

if(typeof addEventListener==='function'){
  addEventListener('online',function(){try{flushQueue()}catch(e){}});
  addEventListener('visibilitychange',function(){if(typeof document!=='undefined'&&document.visibilityState==='visible')try{flushQueue()}catch(e){}});
}
})(typeof window!=='undefined'?window:typeof global!=='undefined'?global:this);
