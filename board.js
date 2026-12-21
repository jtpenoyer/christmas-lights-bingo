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
var WK_LEN=32; /* random write token; not the &s= signature */
var PAYLOAD_MAX=2000;
var RATE_MAX=8;
var RATE_WINDOW_MS=10000;
var LOCK_MIN_MS=1577836800000; /* 2020-01-01 UTC */
var LOCK_FUTURE_MS=3600000;
var POLL_MS=60000; /* leaderboard refresh: once a minute (plus first load, manual refresh, tab focus) */
var QUEUE_KEY='xlb:board:queue';
var DEMO_KEY='xlb:board:demo';
var WT_RE=/^[0-9a-f]{32}$/;
var WK_RE=WT_RE; /* alias: tests and older names */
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
  p.lockMs=(p.locked&&+p.lockMs>0)?secMs(+p.lockMs):null;
  p.updatedMs=secMs(+p.updatedMs||Date.now());
  p.theme=clipTheme(p.theme);
  p.test=!!p.test;
  return p;
}
function secMs(n){n=+n;if(!isFinite(n))return null;return Math.floor(n/1000)*1000}
function isAuthError(status){return status===401||status===403}
function isRateLimited(status,error){return status===429||(status===400&&/rate limited/i.test(String(error||'')))}
function isFatalClientError(status,error){
  if(isAuthError(status)||isRateLimited(status,error)||status===408)return false;
  return status>=400&&status<500;
}
function pad2(n){return (n<10?'0':'')+n}
function zoneLabel(d){
  try{
    var parts=new Intl.DateTimeFormat(undefined,{timeZoneName:'short'}).formatToParts(d instanceof Date?d:new Date(d));
    var z=parts.filter(function(x){return x.type==='timeZoneName'}).map(function(x){return x.value})[0];
    return z||'';
  }catch(e){return ''}
}
function fmtClock(ms,withZone){
  if(!ms)return '';
  var d=new Date(+ms);
  if(isNaN(+d))return '';
  try{
    var opts={hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'};
    if(withZone)opts.timeZoneName='short';
    return new Intl.DateTimeFormat(undefined,opts).format(d);
  }catch(e){
    var t=pad2(d.getHours())+':'+pad2(d.getMinutes())+':'+pad2(d.getSeconds());
    if(withZone){var z=zoneLabel(d);if(z)t+=' '+z}
    return t;
  }
}
function fmtLocal(d){
  d=d instanceof Date?d:new Date(d);
  if(isNaN(+d))return '';
  try{return new Intl.DateTimeFormat(undefined,{weekday:'short',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'short'}).format(d)}
  catch(e){return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())+' '+fmtClock(+d,true)}
}
function fmtUtc(d){
  d=d instanceof Date?d:new Date(d);
  if(isNaN(+d))return '';
  return d.getUTCFullYear()+'-'+pad2(d.getUTCMonth()+1)+'-'+pad2(d.getUTCDate())+' '+pad2(d.getUTCHours())+':'+pad2(d.getUTCMinutes())+':'+pad2(d.getUTCSeconds())+' UTC';
}
function mintWriteToken(){
  var a=new Uint8Array(16),i,s='';
  try{if(typeof crypto!=='undefined'&&crypto.getRandomValues)crypto.getRandomValues(a);else throw 0}
  catch(e){for(i=0;i<16;i++)a[i]=Math.floor(Math.random()*256)}
  for(i=0;i<16;i++)s+=(a[i]<16?'0':'')+a[i].toString(16);
  return s;
}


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
      var aOk=at>0,bOk=bt>0;
      if(aOk!==bOk)return aOk? -1:1; /* timed locks beat a missing/zero time */
      if(aOk&&at!==bt)return at-bt;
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
    test:!!row.test,
    receivedAt:row.receivedAt||row.received_at||null
  };
}

function lsGet(k,d){try{if(typeof localStorage==='undefined')return d;var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function lsSet(k,v){try{if(typeof localStorage==='undefined')return;localStorage.setItem(k,JSON.stringify(v))}catch(e){}}

/* ---- in-memory / demo store with the same write rules as board.sql ---- */
function rowKey(eventKey,id,test){return String(eventKey)+'\0'+String(id)+'\0'+(test?'1':'0')}
function findRow(rows,eventKey,id,test){
  var k=rowKey(eventKey,id,test),i;
  for(i=0;i<rows.length;i++)if(rowKey(rows[i].eventKey,rows[i].id,rows[i].test)===k)return i;
  return -1;
}

function makeStore(seed){
  var rows=seed?seed.slice():[];
  return {
    _rows:rows,
    list:function(event,test){
      var ek=eventKey(event),want=!!test;
      return rankTeams(rows.filter(function(r){return r.eventKey===ek&&!!r.test===want}).map(publicRow));
    },
    eventCardCount:function(event){
      var ev=eventName(event),ek=eventKey(ev),seen={},n=0,i,r;
      for(i=0;i<rows.length;i++){
        r=rows[i];
        if(r.seed)continue;
        if(r.eventKey===ek&&r.event===ev&&!seen[r.id]){seen[r.id]=1;n++}
      }
      return n;
    },
    register:function(payload){return registerCards(rows,payload)},
    upsert:function(payload,wt){return applyReport(rows,payload,wt)},
    reset:function(payload,orgKey,pw){return resetCard(rows,payload,orgKey,pw)},
    wipeEvent:function(event){
      var ev=eventName(event),ek=eventKey(ev),kept=[],i,n=0;
      for(i=0;i<rows.length;i++){
        if(rows[i].eventKey===ek&&rows[i].event===ev&&!rows[i].seed){n++;continue}
        kept.push(rows[i]);
      }
      rows.length=0;for(i=0;i<kept.length;i++)rows.push(kept[i]);
      return {ok:true,status:200,removed:n};
    },
    wipeAll:function(){
      var n=0,kept=[],i;
      for(i=0;i<rows.length;i++){if(rows[i].seed)kept.push(rows[i]);else n++}
      rows.length=0;for(i=0;i<kept.length;i++)rows.push(kept[i]);
      return {ok:true,status:200,removed:n};
    }
  };
}

function registerCards(rows,payload){
  payload=payload&&typeof payload==='object'?payload:{};
  var ev=clipEvent(payload.event),ek=eventKey(ev),cards=payload.cards||[],org=payload.orgKeyHash||null,i,c,marks,needed,marked,wt,wtt,now=Date.now();
  if(!ev)return {ok:false,status:400,error:'bad event'};
  /* wipe previous registered (non-seed) cards for this event */
  for(i=rows.length-1;i>=0;i--)if(rows[i].eventKey===ek&&rows[i].event===ev&&!rows[i].seed)rows.splice(i,1);
  for(i=0;i<cards.length;i++){
    c=cards[i]||{};
    wt=String(c.wt||'').toLowerCase();wtt=String(c.wtTest||'').toLowerCase();
    if(!ID_RE.test(String(c.id||'')))return {ok:false,status:400,error:'bad card id'};
    if(!WT_RE.test(wt)||!WT_RE.test(wtt)||wt===wtt)return {ok:false,status:400,error:'bad write token'};
    needed=clampInt(c.needed!=null?c.needed:25,0,25);
    marked=clampInt(c.marked!=null?c.marked:0,0,25);
    function stub(test,token){
      return {
        id:String(c.id),team:clipTeam(c.team),event:ev,eventKey:ek,
        goal:GOAL_IDS.indexOf(c.goal)>=0?c.goal:'line',needed:needed,marked:marked,
        locked:false,lockMs:null,updatedMs:0,theme:clipTheme(c.theme||''),
        test:!!test,wt:token,orgKeyHash:org,registeredAt:now,receivedAt:null,
        writeWindowStart:null,writesInWindow:0,registered:true
      };
    }
    rows.push(stub(false,wt));
    rows.push(stub(true,wtt));
  }
  return {ok:true,status:201,count:cards.length};
}

function applyReport(rows,payload,wt){
  payload=sanitizePayload(payload);
  var err=validatePayload(payload,wt);
  if(err)return {ok:false,status:400,error:err};
  var test=!!payload.test,id=String(payload.id),ek=eventKey(payload.event);
  var idx=findRow(rows,ek,id,test),existing=idx>=0?rows[idx]:null;
  if(!existing)return {ok:false,status:403,error:'not registered'};
  if(existing.wt!==wt)return {ok:false,status:403,error:'not your card'};
  var now=Date.now(),lockMs=payload.locked?secMs(payload.lockMs):null,updated=secMs(payload.updatedMs||now);
  if(payload.locked){
    if(!(lockMs>0))return {ok:false,status:400,error:'bad lock time'};
    if(lockMs<LOCK_MIN_MS||lockMs>now+LOCK_FUTURE_MS)return {ok:false,status:400,error:'bad lock time'};
    if(existing.registeredAt&&lockMs<existing.registeredAt-300000)return {ok:false,status:400,error:'bad lock time'};
  }
  if(existing.writeWindowStart!=null&&now-existing.writeWindowStart<RATE_WINDOW_MS){
    if((existing.writesInWindow||0)>=RATE_MAX)return {ok:false,status:429,error:'rate limited'};
  }
  var inWin=existing.writeWindowStart!=null&&now-existing.writeWindowStart<RATE_WINDOW_MS;
  /* Locked rows are frozen (same rule as board.sql): an identical re-send is a
     no-op success; any change gets 409, which the queue drops (no retry loop). */
  if(existing.locked){
    if(!payload.locked)return {ok:false,status:409,error:'card is locked: already locked'};
    if(existing.lockMs!==lockMs)return {ok:false,status:409,error:'card is locked: lock time is fixed'};
    if(existing.team!==payload.team||existing.goal!==payload.goal||+existing.needed!==+payload.needed||+existing.marked!==+payload.marked)
      return {ok:false,status:409,error:'card is locked: score and team are frozen'};
    existing.receivedAt=now;
    existing.writeWindowStart=inWin?existing.writeWindowStart:now;
    existing.writesInWindow=inWin?(existing.writesInWindow||0)+1:1;
    return {ok:true,status:200,row:publicRow(existing),unchanged:true};
  }
  if(!(updated>=coalesceNum(existing.updatedMs,0)))return {ok:false,status:400,error:'updated_ms not monotonic'};
  var row={
    id:id,team:payload.team,event:payload.event,eventKey:ek,goal:payload.goal,
    needed:+payload.needed,marked:+payload.marked,
    locked:!!payload.locked,
    lockMs:lockMs,
    updatedMs:updated,theme:payload.theme,test:test,wt:existing.wt,
    orgKeyHash:existing.orgKeyHash,registeredAt:existing.registeredAt,
    receivedAt:now,registered:true,seed:existing.seed,
    writeWindowStart:inWin?existing.writeWindowStart:now,
    writesInWindow:inWin?(existing.writesInWindow||0)+1:1
  };
  rows[idx]=row;
  return {ok:true,status:200,row:publicRow(row)};
}
function coalesceNum(n,d){n=+n;return isFinite(n)?n:d}

function resetCard(rows,payload,orgKey,pw){
  payload=payload||{};
  var ev=clipEvent(payload.event),ek=eventKey(ev),id=String(payload.id||''),test=!!payload.test;
  var idx=findRow(rows,ek,id,test),row;
  if(idx<0)return {ok:false,status:403,error:'not registered'};
  row=rows[idx];
  var admin=!!pw; /* demo/mock: a non-empty pw is treated as already-verified by the caller */
  if(!admin){
    if(!row.orgKeyHash||!orgKey||row.orgKeyHash!==orgKey)return {ok:false,status:403,error:'bad organizer code'};
  }
  row.locked=false;row.lockMs=null;row.receivedAt=Date.now();
  rows[idx]=row;
  return {ok:true,status:200,row:publicRow(row)};
}

function validatePayload(p,wt){
  if(!p||typeof p!=='object')return 'missing payload';
  if(!WT_RE.test(String(wt||'')))return 'bad write token';
  if(!ID_RE.test(String(p.id||'')))return 'bad card id';
  if(!p.team||codePointCount(String(p.team).trim())<1||codePointCount(String(p.team).trim())>TEAM_MAX)return 'bad team';
  if(!p.event||codePointCount(String(p.event).trim())<1||codePointCount(String(p.event).trim())>EVENT_MAX)return 'bad event';
  if(p.theme!=null&&codePointCount(String(p.theme))>THEME_MAX)return 'bad theme';
  if(GOAL_IDS.indexOf(p.goal)<0)return 'bad goal';
  if(!(p.needed>=0&&p.needed<=25)||p.needed!==(p.needed|0))return 'bad needed';
  if(!(p.marked>=0&&p.marked<=25)||p.marked!==(p.marked|0))return 'bad marked';
  if(typeof p.locked!=='boolean'&&p.locked!==0&&p.locked!==1)return 'bad locked';
  if(p.locked&&!(+p.lockMs>0))return 'bad lock time';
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
      updatedMs:now-i*15000,theme:t.theme,test:!!test,wt:new Array(33).join('0'),seed:true,registeredAt:now-86400000,lockMs:t.lockMs?secMs(t.lockMs):null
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
function httpHeaders(anon){
  return {
    'Content-Type':'application/json',
    'apikey':anon||'local',
    'Authorization':'Bearer '+(anon||'local'),
    'Prefer':'return=minimal'
  };
}
function httpRpc(base,anon,name,body){
  return fetch(String(base).replace(/\/$/,'')+'/rest/v1/rpc/'+name,{
    method:'POST',headers:httpHeaders(anon),body:JSON.stringify(body)
  }).then(function(res){
    return res.text().then(function(t){
      if(res.ok){
        var data=null;
        if(t){try{data=JSON.parse(t)}catch(e){data=t}}
        return {ok:true,status:res.status,data:data};
      }
      return {ok:false,status:res.status,error:t||('http '+res.status)};
    });
  });
}
function httpReport(base,anon,payload,wt){
  return httpRpc(base,anon,'report_card',{payload:payload,wt:wt});
}
function httpList(base,anon,event,test){
  var u=String(base).replace(/\/$/,'')+'/rest/v1/board?event=eq.'+encodeURIComponent(eventName(event))+'&test=eq.'+(test?'true':'false')+'&select=card_id,event,event_key,team,goal,needed,marked,locked,lock_ms,updated_ms,theme,test,received_at';
  return fetch(u,{headers:{'apikey':anon||'local','Authorization':'Bearer '+(anon||'local')}}).then(function(res){
    if(!res.ok)return Promise.reject(new Error('list failed '+res.status));
    return res.json();
  }).then(function(rows){
    return rankTeams((rows||[]).map(function(r){
      return publicRow({
        id:r.card_id||r.id,team:r.team,event:r.event,eventKey:r.event_key||r.eventKey,
        goal:r.goal,needed:r.needed,marked:r.marked,locked:r.locked,
        lockMs:r.lock_ms,updatedMs:r.updated_ms,theme:r.theme,test:r.test,receivedAt:r.received_at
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
  return Promise.resolve(demoList(event,test));
}
function demoList(event,test){
  var all=lsGet(DEMO_KEY,{});
  var ev=eventName(event),ek=eventKey(ev),want=!!test,rows=[],i,r,seen={};
  if(!(all._all||[]).length&&eventName(event)===DEFAULT_EVENT){
    /* first open of the default event in demo: show the sample roster */
    return rankTeams(demoSeed(event,test).map(publicRow));
  }
  for(i=0;i<(all._all||[]).length;i++){
    r=all._all[i];
    if(r.eventKey===ek&&!!r.test===want){rows.push(publicRow(r));seen[r.id]=1}
  }
  if(!rows.length&&eventName(event)===DEFAULT_EVENT){
    return rankTeams(demoSeed(event,test).map(publicRow));
  }
  return rankTeams(rows);
}

function postReport(payload,wt){
  var c=config(),p=activeProvider();
  if(p==='supabase')return httpReport(c.supabaseUrl,c.supabaseAnonKey,payload,wt);
  if(p==='mock')return httpReport(c.mockUrl,c.supabaseAnonKey||'local',payload,wt);
  try{
    return Promise.resolve(demoStore().upsert(payload,wt));
  }catch(e){return Promise.resolve({ok:false,status:0,error:String(e&&e.message||e)})}
}

function demoStore(){
  var all=lsGet(DEMO_KEY,{});
  if(!all._all)all._all=[];
  return {
    upsert:function(payload,wt){
      var r=applyReport(all._all,payload,wt);
      if(r.ok)lsSet(DEMO_KEY,all);
      return r;
    },
    register:function(payload){
      var r=registerCards(all._all,payload);
      if(r.ok)lsSet(DEMO_KEY,all);
      return r;
    },
    eventCardCount:function(event){
      var ev=eventName(event),ek=eventKey(ev),seen={},n=0,i,row;
      for(i=0;i<(all._all||[]).length;i++){
        row=all._all[i];
        if(row.seed)continue;
        if(row.eventKey===ek&&row.event===ev&&!seen[row.id]){seen[row.id]=1;n++}
      }
      return n;
    },
    reset:function(payload,orgKey,pw){
      var r=resetCard(all._all,payload,orgKey,pw);
      if(r.ok)lsSet(DEMO_KEY,all);
      return r;
    },
    wipeEvent:function(event){
      var ev=eventName(event),ek=eventKey(ev),kept=[],i,n=0;
      for(i=0;i<(all._all||[]).length;i++){
        if(all._all[i].eventKey===ek&&all._all[i].event===ev&&!all._all[i].seed){n++;continue}
        kept.push(all._all[i]);
      }
      all._all=kept;lsSet(DEMO_KEY,all);
      return {ok:true,status:200,removed:n};
    },
    wipeAll:function(){
      var kept=[],n=0,i;
      for(i=0;i<(all._all||[]).length;i++){if(all._all[i].seed)kept.push(all._all[i]);else n++}
      all._all=kept;lsSet(DEMO_KEY,all);
      return {ok:true,status:200,removed:n};
    }
  };
}

function verifyAdmin(pw){
  var c=config(),p=activeProvider();
  if(p==='supabase')return httpRpc(c.supabaseUrl,c.supabaseAnonKey,'verify_admin',{p_pw:pw});
  if(p==='mock')return httpRpc(c.mockUrl,c.supabaseAnonKey||'local','verify_admin',{p_pw:pw});
  /* demo: UI may unlock with any non-empty password; the live DB still enforces it */
  return Promise.resolve({ok:!!String(pw||'').length,status:!!String(pw||'').length?200:401,error:pw?'':'bad password'});
}
function eventCardCount(event,pw){
  var c=config(),p=activeProvider();
  if(p==='supabase')return httpRpc(c.supabaseUrl,c.supabaseAnonKey,'event_card_count',{p_event:eventName(event),p_pw:pw});
  if(p==='mock')return httpRpc(c.mockUrl,c.supabaseAnonKey||'local','event_card_count',{p_event:eventName(event),p_pw:pw});
  return Promise.resolve({ok:true,status:200,data:demoStore().eventCardCount(event)});
}
function postRegister(payload,pw){
  var c=config(),p=activeProvider();
  if(p==='supabase')return httpRpc(c.supabaseUrl,c.supabaseAnonKey,'register_cards',{p_payload:payload,p_pw:pw});
  if(p==='mock')return httpRpc(c.mockUrl,c.supabaseAnonKey||'local','register_cards',{p_payload:payload,p_pw:pw});
  return Promise.resolve(demoStore().register(payload));
}
function postWipeEvent(event,pw){
  var c=config(),p=activeProvider();
  if(p==='supabase')return httpRpc(c.supabaseUrl,c.supabaseAnonKey,'wipe_event',{p_event:eventName(event),p_pw:pw});
  if(p==='mock')return httpRpc(c.mockUrl,c.supabaseAnonKey||'local','wipe_event',{p_event:eventName(event),p_pw:pw});
  return Promise.resolve(demoStore().wipeEvent(event));
}
function postWipeAll(pw){
  var c=config(),p=activeProvider();
  if(p==='supabase')return httpRpc(c.supabaseUrl,c.supabaseAnonKey,'wipe_all',{p_pw:pw});
  if(p==='mock')return httpRpc(c.mockUrl,c.supabaseAnonKey||'local','wipe_all',{p_pw:pw});
  return Promise.resolve(demoStore().wipeAll());
}
function postResetCard(payload,orgKey,pw){
  var c=config(),p=activeProvider();
  var body={p_payload:payload,p_org_key:orgKey||null,p_pw:pw||null};
  if(p==='supabase')return httpRpc(c.supabaseUrl,c.supabaseAnonKey,'reset_card',body);
  if(p==='mock')return httpRpc(c.mockUrl,c.supabaseAnonKey||'local','reset_card',body);
  return Promise.resolve(demoStore().reset(payload,orgKey,pw));
}

/* ---- offline queue: never throws into the card UI ---- */
function readQueue(){var q=lsGet(QUEUE_KEY,[]);return Array.isArray(q)?q:[]}
function writeQueue(q){lsSet(QUEUE_KEY,q)}

function enqueue(payload,wt){
  try{
    var q=readQueue(),i,seq=0,item;
    /* each queued entry gets a unique seq so a completed send can tell whether it is still the entry it sent */
    for(i=0;i<q.length;i++)if(q[i]&&+q[i].seq>seq)seq=+q[i].seq;
    seq=Math.max(seq,queueSeq)+1;queueSeq=seq;
    item={payload:payload,wt:wt,wk:wt,tries:0,queuedMs:Date.now(),nextTry:0,seq:seq};
    for(i=0;i<q.length;i++)if(q[i]&&q[i].payload&&q[i].payload.id===payload.id&&!!q[i].payload.test===!!payload.test){
      /* a queued lock-in is never replaced by an older, unlocked state */
      if(q[i].payload.locked&&!(payload&&payload.locked))return;
      q[i]=item;writeQueue(q);return
    }
    q.push(item);writeQueue(q);
  }catch(e){}
}

var flushing=false,authFailCount=0,syncListeners=[],queueSeq=0;
function onSyncStatus(fn){if(typeof fn==='function')syncListeners.push(fn)}
var activeCard=null,activeRejected=false;
var OUTDATED_MSG='This card link is outdated or unregistered \u2014 ask the organizer for the latest link.';
/* The card page tells the queue which card is open, so a rejection of some other
   (stale) card left in the shared queue never shows a banner on this card. */
function cardKey(id,event,test){return eventKey(event)+'\0'+String(id||'')+'\0'+(test?'1':'0')}
function setActiveCard(card,test){
  var k=(card&&card.id)?cardKey(card.id,card.event,test):null;
  if(k!==activeCard){activeCard=k;activeRejected=false;renderSyncBanner()}
  else if(activeRejected)renderSyncBanner();
}
function isActiveItem(item){
  try{return !!activeCard&&!!item&&!!item.payload&&cardKey(item.payload.id,item.payload.event,item.payload.test)===activeCard}catch(e){return false}
}
function renderSyncBanner(){
  try{
    if(typeof document==='undefined')return;
    var el=document.getElementById('boardSyncFail');
    if(!el)return;
    if(activeRejected&&activeCard){el.classList.remove('hidden');el.textContent=OUTDATED_MSG}
    else el.classList.add('hidden');
  }catch(e){}
}
function setSyncStatus(state,detail){
  try{for(var i=0;i<syncListeners.length;i++)syncListeners[i](state,detail)}catch(e){}
  renderSyncBanner();
}
/* Find the queued entry that is the exact one sent (same seq). Entries queued by an
   older build have no seq; fall back to identity/queuedMs for those. */
function findSent(q,item){
  var i;
  for(i=0;i<q.length;i++){
    var e=q[i];if(!e)continue;
    if(item.seq!=null&&e.seq!=null){if(e.seq===item.seq)return i}
    else if(e===item||(e.queuedMs===item.queuedMs&&e.payload&&item.payload&&e.payload.id===item.payload.id&&!!e.payload.test===!!item.payload.test))return i;
  }
  return -1;
}
/* Remove the sent entry only if it has not been replaced by a newer state meanwhile. */
function removeSent(item){
  var q=readQueue(),i=findSent(q,item);
  if(i>=0)q.splice(i,1);
  writeQueue(q);return q;
}
function bumpSent(item,retryMs){
  var q=readQueue(),i=findSent(q,item);
  if(i>=0){q[i].tries=(q[i].tries||0)+1;if(retryMs!=null)q[i].nextTry=Date.now()+retryMs}
  writeQueue(q);
}
/* Position of the first queued entry that is ready to send now and has not
   already been tried in this flush pass. A backed-off or already-tried entry
   for one card never blocks a ready entry for another card behind it. */
function nextReadyIndex(q,attempted){
  var now=Date.now(),i;
  for(i=0;i<q.length;i++){
    var e=q[i];
    if(!e)return i;
    if(e.nextTry&&now<e.nextTry)continue;
    if(attempted[entryKey(e,i)])continue;
    return i;
  }
  return -1;
}
function entryKey(e,i){
  if(e&&e.seq!=null)return 's'+e.seq;
  return 'q'+(e&&e.queuedMs)+'|'+(e&&e.payload&&e.payload.id)+'|'+i;
}
/* Permanent card rejections: the server says this card is not registered
   (e.g. its event was regenerated) or the write token is not its own.
   Retrying can never succeed, so the entry is dropped. */
function isDeadCardRejection(status,error){
  return isAuthError(status);
}
function flushQueue(){
  if(flushing)return Promise.resolve();
  flushing=true;
  var attempted={},q;
  function next(){
    q=readQueue();
    if(!q.length){flushing=false;return Promise.resolve()}
    var idx=nextReadyIndex(q,attempted);
    if(idx<0){flushing=false;return Promise.resolve()}
    var item=q[idx];
    if(!item){q.splice(idx,1);writeQueue(q);return next()}
    attempted[entryKey(item,idx)]=1;
    return postReport(item.payload,item.wt||item.wk).then(function(r){
      if(r&&r.ok){
        authFailCount=0;
        removeSent(item);
        if(isActiveItem(item)){activeRejected=false;setSyncStatus('ok')}
        return next();
      }
      if(r&&isRateLimited(r.status,r.error)){
        bumpSent(item,Math.min(30000,2000*Math.pow(2,Math.min((item.tries||0)+1,4))));
        return next();
      }
      if(r&&isDeadCardRejection(r.status,r.error)){
        authFailCount=(authFailCount||0)+1;
        try{console.warn('Leaderboard report dropped: card '+(item.payload&&item.payload.id||'')+' was rejected ('+r.status+' '+(r.error||'')+'); its link is outdated or unregistered.')}catch(e){}
        var before=readQueue().length;
        var left=removeSent(item);
        if(isActiveItem(item)){
          /* only if that exact entry was dropped; if a newer state for this card
             replaced it meanwhile, that newer entry decides */
          var stillSame=false,j;
          for(j=0;j<left.length;j++)if(left[j]&&isActiveItem(left[j]))stillSame=true;
          if(left.length<before||!stillSame){activeRejected=true;setSyncStatus('outdated',r.status)}
        }
        return next();
      }
      if(r&&isFatalClientError(r.status,r.error)){
        try{if(r.status===409)console.info('Leaderboard report ignored: this card is already locked on the board (409). Its locked row stays as it was.');else console.warn('Leaderboard report dropped after a validation error ('+r.status+'): '+(r.error||'rejected')+' (card '+(item.payload&&item.payload.id||'')+')')}catch(e){}
        removeSent(item);return next();
      }
      /* 5xx / 408: keep it queued and retry on a later flush; try other cards now */
      bumpSent(item,null);
      return next();
    }).catch(function(){bumpSent(item,null);flushing=false});
  }
  return next();
}

function reportProgress(card,state,opts){
  try{
    if(!card||!state||!state.marks)return;
    if(opts&&opts.verify)return;
    if(opts&&opts.tamper)return;
    var test=!!(opts&&opts.test);
    var wt=String((opts&&opts.wt)||(opts&&opts.wk)||'');
    if(!WT_RE.test(wt))return;
    var payload=sanitizePayload({
      id:String(card.id||''),
      team:card.team,
      event:eventName(card.event),
      goal:card.goal||'line',
      needed:squaresNeeded(card.goal,state.marks),
      marked:markedCount(state.marks),
      locked:!!state.locked,
      lockMs:state.locked&&state.locked.ms?secMs(+state.locked.ms):null,
      updatedMs:secMs(Date.now()),
      theme:(state.theme||card.theme||''),
      test:test
    });
    if(!payload.team||!ID_RE.test(payload.id))return;
    setActiveCard({id:payload.id,event:payload.event},payload.test);
    enqueue(payload,wt);
    flushQueue();
  }catch(e){}
}

/* Loads the board immediately, then every POLL_MS (60 s). The returned stop
   function also has .refresh() for a manual refresh / tab-focus refresh;
   a refresh restarts the 60 s timer so loads never bunch up. */
function subscribe(event,test,onRows,opts){
  var stopped=false,timer=null,inflight=false,every=(opts&&+opts.intervalMs>0)?+opts.intervalMs:POLL_MS;
  function tick(){
    if(stopped||inflight)return Promise.resolve();
    inflight=true;
    return listBoard(event,test).then(function(rows){inflight=false;if(!stopped&&typeof onRows==='function')onRows(rows,activeProvider())}).catch(function(){inflight=false;if(!stopped&&typeof onRows==='function')onRows(null,activeProvider(),'offline')});
  }
  function arm(){if(timer)clearInterval(timer);timer=setInterval(tick,every)}
  tick();arm();
  var stop=function(){stopped=true;if(timer)clearInterval(timer)};
  stop.refresh=function(){if(stopped)return Promise.resolve();arm();return tick()};
  stop.intervalMs=every;
  return stop;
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

function goalName(id){
  return ({line:'Single Line',two:'Two Lines',three:'Three Lines',corners:'Four Corners',x:'The Big X',plus:'Plus Sign',frame:'Picture Frame',blackout:'Blackout'})[id]||id||'Single Line';
}

var api={
  DEFAULT_EVENT:DEFAULT_EVENT,
  TEAM_MAX:TEAM_MAX,EVENT_MAX:EVENT_MAX,EVENT_INPUT_MAX:EVENT_INPUT_MAX,THEME_MAX:THEME_MAX,CARD_ID_MAX:CARD_ID_MAX,WK_LEN:WK_LEN,PAYLOAD_MAX:PAYLOAD_MAX,
  RATE_MAX:RATE_MAX,RATE_WINDOW_MS:RATE_WINDOW_MS,POLL_MS:POLL_MS,LOCK_MIN_MS:LOCK_MIN_MS,
  codePointCount:codePointCount,truncateTo:truncateTo,clipTeam:clipTeam,clipEvent:clipEvent,clipTheme:clipTheme,sanitizePayload:sanitizePayload,isFatalClientError:isFatalClientError,isAuthError:isAuthError,isRateLimited:isRateLimited,secMs:secMs,mintWriteToken:mintWriteToken,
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
  registerCards:registerCards,
  resetCard:resetCard,
  validatePayload:validatePayload,
  makeStore:makeStore,
  demoSeed:demoSeed,
  activeProvider:activeProvider,
  listBoard:listBoard,
  postReport:postReport,
  verifyAdmin:verifyAdmin,
  eventCardCount:eventCardCount,
  postRegister:postRegister,
  postWipeEvent:postWipeEvent,
  postWipeAll:postWipeAll,
  postResetCard:postResetCard,
  enqueue:enqueue,
  flushQueue:flushQueue,
  readQueue:readQueue,
  writeQueue:writeQueue,
  reportProgress:reportProgress,
  onSyncStatus:onSyncStatus,
  setActiveCard:setActiveCard,
  subscribe:subscribe,
  boardUrl:boardUrl,
  fmtClock:fmtClock,
  fmtLocal:fmtLocal,
  fmtUtc:fmtUtc,
  zoneLabel:zoneLabel,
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
