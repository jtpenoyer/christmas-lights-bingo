/* Live UI probes against the real Supabase project (test-mode cards only, &qtest=1).
   Uses BINGO_ADMIN_PW from the environment or /tmp/bingo-admin.env; never prints it.
   Never calls wipe_all with the real password. Creates uniquely named probe events
   and removes only those with wipe_event. Every other row must be unchanged. */
const {chromium}=require('playwright');const fs=require('fs');const crypto=require('crypto');
const cfg=require('../board-config.js');const B=require('../board.js');
const BASE='http://localhost:8765/index.html',LB='http://localhost:8765/leaderboard.html';
const SS=process.env.PROBE_SS||'';
const RUN=Date.now().toString(36).toUpperCase().slice(-6)+crypto.randomBytes(2).toString('hex').toUpperCase();
const EVENT='2026 UIProbe '+RUN+' Christmas Lights', EVENT_FC='2026 UIProbe '+RUN+' FailClosed Christmas Lights';
const MY=[EVENT,EVENT_FC];
function loadAdmin(){if(process.env.BINGO_ADMIN_PW)return process.env.BINGO_ADMIN_PW;try{const m=fs.readFileSync('/tmp/bingo-admin.env','utf8').match(/^(?:export\s+)?BINGO_ADMIN_PW=(.*)$/m);if(m)return m[1].replace(/^['"]|['"]$/g,'')}catch(e){}return ''}
const ADMIN=loadAdmin();
const red=s=>{s=String(s==null?'':s);return ADMIN?s.split(ADMIN).join('<REDACTED>'):s};
const R=[];const ok=(n,c,x)=>{const l=red((c?'PASS ':'FAIL ')+n+(x?' — '+x:''));R.push(l);console.log(l)};
const H={apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+cfg.supabaseAnonKey,'Content-Type':'application/json'};
const rest=p=>cfg.supabaseUrl.replace(/\/$/,'')+p;
const rpc=async(n,b)=>{const r=await fetch(rest('/rest/v1/rpc/'+n),{method:'POST',headers:H,body:JSON.stringify(b)});const t=red(await r.text());return {ok:r.ok,status:r.status,text:t}};
const list=async(ev,test)=>(await fetch(rest('/rest/v1/board?event=eq.'+encodeURIComponent(ev)+'&test=eq.'+test+'&select=card_id,team,goal,locked,lock_ms,marked,needed,theme,updated_ms'),{headers:H})).json();
const all=async()=>(await fetch(rest('/rest/v1/board?select=card_id,event,event_key,team,goal,needed,marked,locked,lock_ms,updated_ms,theme,test,received_at&order=event.asc,card_id.asc,test.asc'),{headers:H})).json();
const others=rows=>JSON.stringify(rows.filter(r=>!MY.includes(r.event)));
const dismiss=async p=>p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>{if(!m.querySelector('#quizBox')&&!m.querySelector('.cert'))m.remove()}));
let BEFORE=null;
async function cleanup(){for(const ev of MY){try{await rpc('wipe_event',{p_event:ev,p_pw:ADMIN})}catch(_){}}}
(async()=>{
 if(!ADMIN)throw new Error('BINGO_ADMIN_PW not set');
 BEFORE=others(await all());
 const b=await chromium.launch();
 // A) generator gate: memory-only password, reload re-prompts, base default
 let ctx=await b.newContext({viewport:{width:390,height:844}});let p=await ctx.newPage();
 await p.goto(BASE);await p.waitForTimeout(500);
 await p.fill('#gPw',ADMIN);await p.locator('#gPwGo').click();
 ok('generator unlocks with the organizer password',await p.locator('#gGen').waitFor({state:'visible',timeout:10000}).then(()=>true).catch(()=>false));
 ok('password input is cleared after unlock',await p.evaluate(()=>(document.querySelector('#gPw')||{value:''}).value===''));
 ok('password is not in localStorage',!(await p.evaluate(pw=>Object.values(localStorage).some(v=>String(v).indexOf(pw)>=0),ADMIN)));
 ok('password is not in sessionStorage (no xlb:genPw)',!(await p.evaluate(pw=>Object.values(sessionStorage).some(v=>String(v).indexOf(pw)>=0)||sessionStorage.getItem('xlb:genPw')!=null,ADMIN)));
 ok('generator base defaults to this hosted page',/^http:\/\/localhost:8765\//.test(await p.inputValue('#gBase')));
 // E) fail closed on the live generator: count call throws -> nothing registered
 await p.fill('#gEvent',EVENT_FC.replace(/ Christmas Lights$/,''));await p.fill('#gTeams','FC One\nFC Two');
 await p.evaluate(()=>{window.__reg=0;const Bb=window.BingoBoard,o=Bb.postRegister;Bb.eventCardCount=()=>Promise.reject(new Error('simulated network failure'));Bb.postRegister=function(){window.__reg++;return o.apply(this,arguments)}});
 await p.locator('#gGen').click();await p.waitForTimeout(1500);
 const fc=await p.evaluate(()=>({reg:window.__reg,confirm:!!document.querySelector('#gEraseYes'),err:(document.querySelector('#gGenErr')||{}).innerText||''}));
 ok('live generator fails closed when the card count throws (no register, no prompt, clear error)',fc.reg===0&&!fc.confirm&&/nothing was erased/.test(fc.err),JSON.stringify(fc));
 ok('no rows were created for the fail-closed event',(await list(EVENT_FC,false)).length===0&&(await list(EVENT_FC,true)).length===0);
 await p.reload();await p.waitForTimeout(600);
 ok('after a reload the generator asks for the password again',await p.locator('#gPw').isVisible()&&!(await p.locator('#gGen').isVisible()));
 await ctx.close();
 // B) register a probe card; play in test mode; offline lock + sync
 const wt=B.mintWriteToken(),wtt=B.mintWriteToken();
 const reg=await rpc('register_cards',{p_payload:{event:EVENT,cards:[{id:'UIP1',team:'UI Probe',goal:'corners',theme:'sweater',needed:4,marked:1,wt,wtTest:wtt}]},p_pw:ADMIN});
 ok('probe event registered',reg.ok,'status '+reg.status);
 ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});p=await ctx.newPage();
 await p.goto(BASE);await p.waitForTimeout(300);
 const frag=await p.evaluate(a=>window.__bingo.cardFrag({id:'UIP1',event:a.ev,team:'UI Probe',goal:'corners',theme:'sweater',free:true,items:window.__bingo.DEFAULT_ITEMS.slice(0,24),ct:Date.now(),q:0},a.wtt),{ev:EVENT,wtt});
 ok('play link carries the write token',new RegExp('&wt='+wtt).test(frag));
 await p.goto(BASE+'#'+frag+'&qtest=1');await p.waitForSelector('#grid .cell[data-i="0"]');await p.waitForTimeout(800);await dismiss(p);
 await p.waitForTimeout(1500);
 const opened=(await list(EVENT,true))[0];
 ok('opening the card reports with only the write token (no password)',opened&&opened.marked===1,JSON.stringify(opened));
 await ctx.setOffline(true);
 for(const i of [0,4,20]){await p.locator(`#grid .cell[data-i="${i}"]`).tap({force:true});await p.waitForTimeout(250)}
 await p.locator('#grid .cell[data-i="24"]').tap({force:true});
 const y=p.locator('.modal [data-act=yes]');
 const prompt=await y.waitFor({state:'attached',timeout:6000}).then(()=>true).catch(()=>false);
 ok('lock prompt appears offline',prompt);
 let L=null;
 if(prompt){await y.tap({force:true});await p.waitForSelector('#quizBox',{timeout:8000});
  ok('quiz is a dummy test-mode question',/^TEST(?: \d+)?:/.test(await p.locator('#qText').textContent()||''));
  await p.locator('.qopt[data-ok="1"]').tap({force:true});await p.waitForTimeout(1800);
  L=await p.evaluate(()=>window.__bingo.state.locked);
  ok('offline lock uses the device clock to the second',L&&L.ms%1000===0&&Math.abs(L.ms-Date.now())<60000);
  ok('certificate local time is 24-hour',L&&/(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d/.test(L.local)&&!/AM|PM/.test(L.local),L&&L.local);
  const vurl=await p.evaluate(()=>window.__bingo.verifyUrl());
  ok('verify link from a real card has no write token',!/[&#]wt=/.test(vurl)&&vurl.indexOf(wtt)<0);
  await ctx.setOffline(false);
  let synced=null;for(let k=0;k<15;k++){await p.evaluate(()=>window.BingoBoard&&BingoBoard.flushQueue&&BingoBoard.flushQueue());await p.waitForTimeout(1000);synced=(await list(EVENT,true))[0];if(synced&&synced.locked)break}
  ok('offline lock syncs once back online with the device lock time',synced&&synced.locked&&synced.lock_ms===L.ms,JSON.stringify(synced));
  // post-lock tamper from the browser with the real token: 409, queue drops it, row unchanged
  const tam=await p.evaluate(async a=>{const Bb=window.BingoBoard;const base={id:'UIP1',team:'Hacked Name',event:a.ev,goal:'corners',needed:0,marked:25,locked:true,lockMs:a.ms,updatedMs:Date.now(),theme:'sweater',test:true};const r=await Bb.postReport(Bb.sanitizePayload(base),a.wtt);Bb.writeQueue([]);Bb.enqueue(Bb.sanitizePayload(Object.assign({},base,{updatedMs:Date.now()+1000})),a.wtt);await Bb.flushQueue();return {status:r.status,err:r.error,q:Bb.readQueue().length}},{ev:EVENT,ms:L.ms,wtt});
  ok('post-lock rename/score change with the real token gets 409',tam.status===409&&/locked/.test(tam.err||''),JSON.stringify({status:tam.status}));
  ok('the card queue drops the 409 instead of retrying',tam.q===0,'queue='+tam.q);
  const after=(await list(EVENT,true))[0];
  ok('locked row unchanged after the tamper attempts',after&&after.team==='UI Probe'&&after.marked===synced.marked&&after.needed===synced.needed&&after.lock_ms===L.ms,JSON.stringify(after));
  // the card itself re-reporting its locked state (e.g. reopen) is accepted
  await p.reload();await p.waitForTimeout(2000);
  const qAfter=await p.evaluate(()=>window.BingoBoard.readQueue().length);
  ok('reopening the locked card drains its queue (identical re-send accepted)',qAfter===0,'queue='+qAfter);
 }
 await ctx.close();
 // C) sync-fail indicator with a wrong token on a registered card
 ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});p=await ctx.newPage();
 await p.goto(BASE);await p.waitForTimeout(300);
 const badFrag=await p.evaluate(a=>window.__bingo.cardFrag({id:'UIP1',event:a.ev,team:'UI Probe',goal:'corners',theme:'sweater',free:true,items:window.__bingo.DEFAULT_ITEMS.slice(0,24),ct:Date.now(),q:0},'ffffffffffffffffffffffffffffffff'),{ev:EVENT});
 await p.goto(BASE+'#'+badFrag+'&qtest=1');await p.waitForSelector('#grid .cell[data-i="0"]');await p.waitForTimeout(600);await dismiss(p);
 for(const i of [1,2]){await p.locator(`#grid .cell[data-i="${i}"]`).tap({force:true});await p.waitForTimeout(700)}
 let banner=null;for(let k=0;k<15;k++){await p.evaluate(()=>window.BingoBoard&&BingoBoard.flushQueue&&BingoBoard.flushQueue());await p.waitForTimeout(1000);banner=await p.evaluate(()=>{const e=document.getElementById('boardSyncFail');return e&&{hidden:e.classList.contains('hidden')}});if(banner&&!banner.hidden)break}
 ok('"board sync failed" shows after repeated auth rejections',banner&&!banner.hidden);
 ok('auth-rejected report stays queued (401/403 are not dropped)',(await p.evaluate(()=>window.BingoBoard.readQueue().length))>=1);
 await ctx.close();
 // D) live leaderboard: no generator link, 60 s poll, refresh, 24-hour times
 ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});p=await ctx.newPage();
 await ctx.addInitScript(()=>{window.__iv=[];const si=window.setInterval;window.setInterval=function(fn,ms){window.__iv.push(ms);return si.apply(this,arguments)}});
 await p.goto(LB+'?event='+encodeURIComponent(EVENT)+'&test=1');await p.waitForTimeout(2500);
 const txt=(await p.evaluate(()=>document.querySelector('#lbList').innerText)).replace(/\s+/g,' ');
 ok('live board loads immediately and shows the probe team',/UI Probe/.test(txt),txt.slice(0,120));
 ok('live board lock time is 24-hour with seconds',/Locked in at (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d/.test(txt)&&!/AM|PM/.test(txt));
 ok('live board has no generator link',await p.evaluate(()=>!document.querySelector('#lbHome')&&![...document.querySelectorAll('a[href]')].some(a=>/index\.html/.test(a.getAttribute('href')))));
 ok('live board polls every 60 s',await p.evaluate(()=>window.__iv.includes(60000)&&!window.__iv.includes(2500)),JSON.stringify(await p.evaluate(()=>window.__iv)));
 ok('live board is LIVE, not demo',/LIVE/.test(await p.locator('#lbFlags').innerText())&&!/DEMO/.test(await p.locator('#lbFlags').innerText()));
 const s1=await p.locator('#lbUpdated').innerText();await p.waitForTimeout(1100);await p.locator('#lbRefresh').click();await p.waitForTimeout(1500);
 ok('Refresh button reloads the live board',(await p.locator('#lbUpdated').innerText())!==s1);
 if(SS)await p.screenshot({path:SS});
 await ctx.close();await b.close();
 // cleanup only probe events
 for(const ev of MY){const r=await rpc('wipe_event',{p_event:ev,p_pw:ADMIN});ok('cleanup wipe_event '+ev,r.ok,'status '+r.status)}
 const fin=await all();
 ok('no probe rows left',!fin.some(r=>MY.includes(r.event)));
 ok('all non-probe rows (official event included) unchanged',others(fin)===BEFORE);
 const out=R.join('\n')+`\n\nTOTAL ${R.length}: ${R.filter(x=>x.startsWith('PASS')).length} passed, ${R.filter(x=>x.startsWith('FAIL')).length} failed`;
 fs.writeFileSync('/tmp/live-ui-probes.txt',red(out));console.log(red(out.split('\n\n').pop()));
 process.exit(R.some(x=>x.startsWith('FAIL'))?1:0);
})().catch(async e=>{console.error(red(e.stack||e));await cleanup();if(BEFORE!=null){try{console.log((others(await all())===BEFORE?'PASS':'FAIL')+' after failure cleanup, non-probe rows unchanged')}catch(_){}}process.exit(1)});
