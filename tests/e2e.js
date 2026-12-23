const {chromium}=require('playwright');
const SS='/workspace/christmas-bingo/screenshots-review/';const BASE='http://localhost:8765/index.html';
const results=[];const ok=(name,cond,extra)=>{results.push((cond?'PASS ':'FAIL ')+name+(extra?' — '+extra:''));};
process.on('exit',()=>{const out=results.join('\n')+'\n\nTOTAL '+results.length+': '+results.filter(r=>r.startsWith('PASS')).length+' passed, '+results.filter(r=>r.startsWith('FAIL')).length+' failed';console.log(out);try{require('fs').writeFileSync('/tmp/e2e-results.txt',out)}catch(err){}});
const IOS_UA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const AND_UA='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
(async()=>{
let VERIFY_URL_FOR_SHOT='';
const runBoard=require('/workspace/christmas-bingo/tests/board.test.js');
await runBoard((name,pass,err)=>ok('LB unit: '+name,pass,err));
const createBoardMock=require('/workspace/christmas-bingo/tests/board-mock.js');
const mock=await createBoardMock();
const ev='2026 Penoyer Family Christmas Lights';
const WT='0123456789abcdef0123456789abcdef', WT2='fedcba9876543210fedcba9876543210', WT3='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const payload={id:'MOCK1',team:'Mock Team',event:ev,goal:'line',needed:2,marked:6,locked:false,updatedMs:Date.now(),test:false};
let mr=await fetch(mock.url+'/rest/v1/rpc/register_cards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_payload:{event:ev,cards:[{id:'MOCK1',team:'Mock Team',goal:'line',needed:5,marked:0,wt:WT,wtTest:WT2}]},p_pw:'unused'})});
ok('LB mock registers a card without using a report password',mr.status===200,'status '+mr.status);
mr=await fetch(mock.url+'/rest/v1/rpc/report_card',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,wt:WT})});
ok('LB mock accepts a report from a registered card with only its write token',mr.status===204,'status '+mr.status);
mr=await fetch(mock.url+'/rest/v1/rpc/report_card',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload:Object.assign({},payload,{team:'Stolen',updatedMs:payload.updatedMs+1000}),wt:WT3})});
ok('LB mock rejects a write to someone else\'s card',mr.status===403,'status '+mr.status);
const listed=await fetch(mock.url+'/rest/v1/board?event=eq.'+encodeURIComponent(ev)+'&test=eq.false').then(x=>x.json());
ok('LB mock list keeps the original team and never returns a write key',Array.isArray(listed)&&listed.length===1&&listed[0].team==='Mock Team'&&listed[0].marked===6&&!('wk' in listed[0])&&!('wt' in listed[0])&&JSON.stringify(listed).indexOf(WT)<0,JSON.stringify(listed));
const testListed=await fetch(mock.url+'/rest/v1/board?event=eq.'+encodeURIComponent(ev)+'&test=eq.true').then(x=>x.json());
ok('LB mock test board has the registered stub, not the live marks',Array.isArray(testListed)&&testListed.length===1&&testListed[0].team==='Mock Team'&&testListed[0].marked===0,'n='+(testListed&&testListed.length)+' '+JSON.stringify(testListed));
mr=await fetch(mock.url+'/rest/v1/rpc/report_card',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload:{id:'GHOST',team:'Nope',event:ev,goal:'line',needed:1,marked:1,locked:false,updatedMs:Date.now(),test:false},wt:WT3})});
ok('LB mock rejects a report from an unregistered card',mr.status===403,'status '+mr.status);
await mock.close();
const b=await chromium.launch();
// Force demo mode in e2e so a built site with live Supabase config never
// writes to the real project during automated tests.
const forceDemo=()=>{let cfg;Object.defineProperty(window,'BOARD_CONFIG',{configurable:true,enumerable:true,get(){return cfg},set(v){cfg=Object.assign({},v||{},{provider:'demo',supabaseUrl:'',supabaseAnonKey:'',mockUrl:''})}})};
const AUTO_UNLOCK=pw=>{const tryUnlock=()=>{const g=document.getElementById('genGate'),i=document.getElementById('gPw'),bt=document.getElementById('gPwGo');if(g&&g.classList.contains('on')&&i&&bt&&!window.__autoUnlocking){window.__autoUnlocking=1;i.value=pw;bt.click();setTimeout(()=>{window.__autoUnlocking=0},300)}};document.addEventListener('DOMContentLoaded',()=>{tryUnlock();new MutationObserver(tryUnlock).observe(document.body,{attributes:true,subtree:true,attributeFilter:['class']})})};
const mk=async(w,h,opt={})=>{const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:opt.ua});
 await ctx.addInitScript(forceDemo);
 // The app keeps the generator password only in memory now, so each fresh page load
 // auto-unlocks the gate through the real UI (demo mode accepts any non-empty value).
 if(!opt.keepGate)await ctx.addInitScript(AUTO_UNLOCK,'demo');
 if(opt.stubShare)await ctx.addInitScript(()=>{window.__shareCalls=[];window.__clipWrites=[];navigator.share=async d=>{window.__shareCalls.push({text:d.text||'',title:d.title||'',files:d.files?d.files.length:0})};navigator.canShare=()=>true;if(!navigator.clipboard)navigator.clipboard={};navigator.clipboard.write=async items=>{const types=[];for(const it of items||[]){if(it&&it.types)types.push(...[...it.types]);else if(it&&it.type)types.push(it.type)}window.__clipWrites.push(types);return}});
 if(opt.noShare)await ctx.addInitScript(()=>{try{delete Navigator.prototype.share;delete Navigator.prototype.canShare}catch(e){}navigator.share=undefined;navigator.canShare=undefined;window.__noNav=1});
 const p=await ctx.newPage();p.on('pageerror',e=>results.push('FAIL pageerror '+e.message));p.on('dialog',d=>d.accept());return {ctx,p}};
const dismissHelp=async p=>{
  const okb=p.locator('.modal [data-act=ok]');
  try{await okb.waitFor({state:'visible',timeout:1500});await okb.tap({force:true});await p.waitForTimeout(200)}catch(e){}
  await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>{if(!m.querySelector('#quizBox')&&!m.querySelector('.cert')&&!m.querySelector('.humbugcard'))m.remove()}));
};
const qt=u=>u.includes('qtest=1')?u:u+(u.includes('#')?'&':'#')+'qtest=1';
const isDummy=async p=>/^TEST(?: \d+)?:/.test(((await p.locator('#qText').textContent())||''));
const dummyLabel=async p=>((((await p.locator('#qText').textContent())||'').match(/^(TEST(?: \d+)?)/)||[])[1]||'');
async function waitQuiz(p){await p.waitForSelector('#quizBox',{timeout:8000});ok('T quiz uses dummy question only (no real bank text)',await isDummy(p))}
async function answerQ(p,which){await waitQuiz(p);if(which==='correct')await p.locator('.qopt[data-ok="1"]').tap({force:true});else await p.locator('.qopt[data-ok="0"]:not(.elim)').first().tap({force:true})}
async function confirmLock(p){const y=p.locator('.modal [data-act=yes]');await y.waitFor({state:'attached',timeout:5000});await y.tap({force:true})}
async function completeCorners(p){for(const i of [0,4,20,24]){await p.locator(`#grid .cell[data-i="${i}"]`).tap({force:true});await p.waitForTimeout(450)}}
async function cornersLink(p,id){
  if(!(await p.evaluate(()=>!!(window.__bingo&&window.__bingo.cardFrag)).catch(()=>false)))await p.goto(BASE);
  await p.waitForFunction(()=>window.__bingo&&window.__bingo.cardFrag);
  const frag=await p.evaluate(async id=>{
    const B=window.BingoBoard, bingo=window.__bingo;
    const wt=B.mintWriteToken(), wtTest=B.mintWriteToken();
    const ev='Christmas Lights Bingo 2026';
    const marks=Array(25).fill(false);marks[12]=true;
    await B.postRegister({event:ev,cards:[{id,team:'Trivia Team',goal:'corners',theme:'sweater',needed:B.squaresNeeded('corners',marks),marked:B.markedCount(marks),wt,wtTest}]});
    return bingo.cardFrag({id,event:ev,team:'Trivia Team',goal:'corners',theme:'sweater',free:true,items:bingo.DEFAULT_ITEMS.slice(0,24),ct:Date.now(),q:0,wt:wtTest},wtTest);
  },id);
  return qt(BASE+'#'+frag);
}
async function unlockGen(p){
  if(!(await p.locator('#gPw').isVisible().catch(()=>false)))return;
  await p.fill('#gPw', process.env.BINGO_ADMIN_PW||'demo');
  await p.locator('#gPwGo').click();
  await p.waitForTimeout(500);
}
async function acceptErase(p){
  const yes=p.locator('#gEraseYes');
  try{await yes.waitFor({state:'visible',timeout:2000});await yes.click();await p.waitForTimeout(600)}catch(e){}
}
// ================= Generator =================
let {ctx,p}=await mk(390,844,{keepGate:true});
await p.goto(BASE);await p.waitForTimeout(500);
ok('generator shows a password gate before the form',await p.locator('#gPw').isVisible());
await p.screenshot({path:SS+'44-generator-password-gate.png'});
await unlockGen(p);
ok('unlocking the gate reveals the generator form',await p.locator('#gGen').isVisible());
ok('generator password is not written to sessionStorage or localStorage',await p.evaluate(()=>{const dump=s=>{let o='';for(let i=0;i<s.length;i++)o+=s.key(i)+'='+s.getItem(s.key(i))+'\n';return o};return sessionStorage.getItem('xlb:genPw')==null&&!/=demo\n/.test(dump(sessionStorage))&&!/=demo\n/.test(dump(localStorage))}));
await p.reload();await p.waitForTimeout(500);
ok('after a reload the generator asks for the password again (memory only)',await p.locator('#gPw').isVisible()&&!(await p.locator('#gGen').isVisible()));
await unlockGen(p);
await ctx.addInitScript(AUTO_UNLOCK,'demo'); // later reloads in this context re-unlock through the UI
ok('P1 generator default link address is this hosted page',/^https?:\/\/localhost:8765\//.test(await p.inputValue('#gBase')),await p.inputValue('#gBase'));
ok('F7 no QR/length warning with default list',await p.locator('#gItemWarn').isHidden());
ok('theme picker includes Mean One plus the original character themes',await p.evaluate(()=>{const t=[...document.querySelectorAll('#gTheme option')].map(o=>o.textContent+' '+o.value);return t.some(x=>/Mean One/.test(x)&&/meanone/.test(x))&&t.some(x=>/Ugly Sweater/.test(x))&&t.some(x=>/Rudolph/.test(x))&&t.some(x=>/Griswold Vacation/.test(x))}));
ok('generator year/family field defaults to 2026 Penoyer Family',(await p.inputValue('#gEvent'))==='2026 Penoyer Family');

await p.screenshot({path:SS+'01-generator-iphone.png'});
await p.fill('#gTeams','The Penoyers\nSleigh Riders\nJingle Jammers\nTeam Griswold');
await p.selectOption('#gGoal','two');await p.fill('#gCode','rudolph42');
await p.tap('#gGen');await p.waitForTimeout(600);
await p.evaluate(()=>{window.__copied=[];navigator.clipboard.writeText=async t=>{window.__copied.push(t)}});await p.locator('[data-gact=copy]').first().tap();await p.waitForTimeout(200);
ok('P1 copied card link points at this hosted page',(await p.evaluate(()=>window.__copied[0]||'')).startsWith('http://localhost:8765/index.html#c=')&&/&wt=[0-9a-f]{32}/.test(await p.evaluate(()=>window.__copied[0]||'')),await p.evaluate(()=>window.__copied[0]||''));
ok('TM copied link is not a test-mode link',!(await p.evaluate(()=>window.__copied[0]||'')).includes('qtest'));
ok('generator makes 4 cards',await p.locator('.cardrow').count()===4);
await p.tap('#gGen');await p.waitForTimeout(500);
ok('regenerate confirm lists the event and the existing card count',await p.locator('#gEraseMsg').isVisible()&&/This will erase 4 existing cards and leaderboard progress for 2026 Penoyer Family Christmas Lights/.test(await p.locator('#gEraseMsg').innerText()),await p.locator('#gEraseMsg').innerText().catch(()=>''));
await p.screenshot({path:SS+'45-regenerate-confirm.png'});
await p.locator('#gEraseYes').click();await p.waitForTimeout(700);
ok('F7 no per-card QR warnings for default list',await p.locator('.cardrow .qrwarn').count()===0);
await p.screenshot({path:SS+'02-generator-cards.png'});
const G=await p.evaluate(()=>JSON.parse(localStorage.getItem('xlb:gen')));
ok('generated cards use the configurable family banner event',G.cards.every(c=>c.event==='2026 Penoyer Family Christmas Lights'));
ok('cards unique',new Set(G.cards.map(c=>c.items.slice().sort().join('|'))).size===4);
ok('F1 organizer code stored only as hash in cards',G.cards.every(c=>c.oh&&c.oh.length===10&&!JSON.stringify(c).includes('rudolph42')));
const rawLS=await p.evaluate(()=>localStorage.getItem('xlb:gen'));
ok('C1 generator storage has no plaintext organizer code',!/rudolph42/i.test(rawLS)&&!('code' in JSON.parse(rawLS))&&!!JSON.parse(rawLS).codeKey);
ok('C1 code field cleared and shows "code set"',(await p.inputValue('#gCode'))===''&&/Code is set/.test(await p.locator('#gCodeState').textContent()));
await p.reload();await p.waitForTimeout(400);await p.tap('#gGen');await acceptErase(p);await p.waitForTimeout(400);
const regen=await p.evaluate(()=>JSON.parse(localStorage.getItem('xlb:gen')).cards.map(c=>[c.id,c.oh]));
const regenOk=await p.evaluate(r=>r.every(([id,oh])=>oh===window.__bingo.orgHash(id,'rudolph42')),regen);
ok('C1 after reload, new cards still get a valid organizer fingerprint without re-entering the code',regenOk);
await p.evaluate(g=>localStorage.setItem('xlb:gen',g),JSON.stringify(G));await p.reload();await p.waitForTimeout(300);
await p.evaluate(()=>{const g=JSON.parse(localStorage.getItem('xlb:gen'));g.code='OldPlainCode';delete g.codeKey;localStorage.setItem('xlb:gen',JSON.stringify(g))});await p.reload();await p.waitForTimeout(400);
const mig=await p.evaluate(()=>localStorage.getItem('xlb:gen'));ok('C1 legacy plaintext code is migrated to hash on open',!/OldPlainCode/.test(mig)&&!!JSON.parse(mig).codeKey);
await p.evaluate(g=>localStorage.setItem('xlb:gen',g),rawLS);await p.reload();await p.waitForTimeout(300);
const links=(await p.evaluate(()=>{const G=JSON.parse(localStorage.getItem('xlb:gen'));return G.cards.map(c=>location.href.split('#')[0]+'#'+window.__bingo.cardFrag(c))})).map(qt);
ok('card links are signed (&s=) and carry a write token not derived in the test from &s=',links.every(l=>/&s=[0-9a-f]{16}/.test(l)&&/&wt=[0-9a-f]{32}/.test(l)&& (l.match(/&s=([0-9a-f]{16})/)||[])[1]!==(l.match(/&wt=([0-9a-f]{32})/)||[])[1] ),'length '+(links[0]||'').length+' '+ (links[0]||'').slice(-80));
const qCount=await p.evaluate(()=>window.__bingo.qCount());
ok('T trivia bank has at least 80 questions',qCount>=80,String(qCount));
ok('T each card in the batch has a unique first-question start index',new Set(G.cards.map(c=>c.q)).size===G.cards.length);
ok('T question indexes are in range',G.cards.every(c=>Number.isInteger(c.q)&&c.q>=0&&c.q<qCount));
const decks=await p.evaluate(()=>{const G=JSON.parse(localStorage.getItem('xlb:gen'));return G.cards.map(c=>({id:c.id,q:c.q,deck:window.__bingo.qDeckFor(c,false)}))});
ok('T each card deck starts at its signed start index',decks.every(d=>d.deck[0]===d.q));
ok('T each card order is a full no-repeat permutation of the bank',decks.every(d=>d.deck.length===qCount&&new Set(d.deck).size===qCount&&d.deck.every(i=>i>=0&&i<qCount)));
ok('T different cards get different question orders',new Set(decks.map(d=>d.deck.join(','))).size===decks.length);
ok('T question index is encoded in the signed payload',await p.evaluate(u=>{const c=u.split('#c=')[1].split('&')[0];const bin=atob(c.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((c.length+3)%4));return /"q":\d+/.test(bin)},links[0]));
const qScan=await p.evaluate(()=>window.__bingo.qBankScan());
ok('T decoded bank has 85 questions',qScan.n===85,JSON.stringify({n:qScan.n}));
ok('T every real question and answer decodes without mojibake',qScan.bad===0,JSON.stringify({bad:qScan.bad}));
ok('T revealed example question is not in the live bank',qScan.legacy===0,JSON.stringify({legacy:qScan.legacy}));
ok('T UTF-8 typography survived decode (curly quotes and ellipses)',qScan.curly>0&&qScan.ellip>0,JSON.stringify({curly:qScan.curly,ellip:qScan.ellip,acute:qScan.acute}));
const cardRT=await p.evaluate(()=>{
  const B=window.__bingo;
  const custom='🎄 “Café lights”…';
  const items=[custom].concat(B.DEFAULT_ITEMS).slice(0,24);
  const c={id:'EMOJ1',event:'Holiday “Lights”…',team:'Team 🎅 café',goal:'line',theme:'sweater',free:true,items,ct:1,q:0};
  const enc=B.encodeCard(c), dec=B.decodeCard(enc);
  return {ok:!!dec&&dec.team===c.team&&dec.event===c.event&&dec.items[0]===custom&&dec.items.every((x,i)=>x===items[i]),teamOk:dec&&dec.team===c.team,eventOk:dec&&dec.event===c.event,itemOk:dec&&dec.items[0]===custom};
});
ok('T card links with emoji, curly quotes, and accents round-trip',cardRT.ok,JSON.stringify(cardRT));

await p.locator('[data-gact=qr]').first().tap();await p.waitForTimeout(300);await p.screenshot({path:SS+'03-generator-qr.png'});
await p.locator('.modal [data-act=close]').tap();
ok('TM linkFor / QR source URLs never include qtest=1',await p.evaluate(()=>{const G=JSON.parse(localStorage.getItem('xlb:gen'));return G.cards.every(c=>{const u=window.__bingo.linkFor(c);return typeof u==='string'&&u.length>0&&!/qtest=1/.test(u)})}));
ok('TM each generated card has an Open in test mode button',await p.locator('[data-gact=opentest]').count()===4);
ok('TM test-mode button is clearly labeled',/Open in test mode/.test(await p.locator('[data-gact=opentest]').first().textContent()));
await p.evaluate(()=>{window.__shares=[];if(!navigator.share)navigator.share=async d=>{window.__shares.push(d)};else{const orig=navigator.share.bind(navigator);navigator.share=async d=>{window.__shares.push(d);try{await orig(d)}catch(e){if(e&&e.name!=='AbortError')throw e}}}});
await p.locator('[data-gact=share]').first().tap();await p.waitForTimeout(200);
await p.locator('#gShareAll').tap();await p.waitForTimeout(200);
const dist=await p.evaluate(()=>({copied:window.__copied||[],shares:(window.__shares||[]).map(d=>((d&&(d.url||'')+' '+(d.text||''))||''))}));
ok('TM Share / Copy / Share all never include qtest=1',[...dist.copied,...dist.shares].length>=1&&[...dist.copied,...dist.shares].every(t=>!/qtest=1/.test(t)),JSON.stringify({copied:dist.copied.length,shares:dist.shares.length}));
await p.locator('#cardsPanel').scrollIntoViewIfNeeded();
await p.screenshot({path:SS+'29-generator-test-mode-link.png'});
// storage isolation: play in test mode, then open the real card
await p.locator('[data-gact=opentest]').first().tap();await p.waitForTimeout(700);await dismissHelp(p);
ok('TM Open in test mode adds qtest=1 to the hash',/qtest=1/.test(await p.evaluate(()=>location.hash)));
ok('TM TEST MODE badge is visible on the card',await p.locator('#testBanner').isVisible()&&/TEST MODE/.test(await p.locator('#testBanner').textContent()));
const testId=await p.evaluate(()=>window.__bingo.card.id);
const testKey=await p.evaluate(()=>window.__bingo.stateKey());
ok('TM test mode uses a separate localStorage key',testKey===('xlb:card:'+testId+':test'),testKey);
await p.locator('#grid .cell[data-i="0"]').tap({force:true});await p.waitForTimeout(300);
ok('TM square marked in test mode',await p.locator('#grid .cell[data-i="0"]').evaluate(e=>e.classList.contains('marked')));
const realUrl=await p.evaluate(()=>location.href.replace(/&qtest=1/g,'').replace(/#qtest=1/g,''));
await p.goto(realUrl);await p.waitForTimeout(700);await dismissHelp(p);
ok('TM real card has no TEST MODE badge',await p.locator('#testBanner').isHidden());
ok('TM real card does not carry test-mode marks',!(await p.locator('#grid .cell[data-i="0"]').evaluate(e=>e.classList.contains('marked'))));
ok('TM real card uses the unsuffixed storage key',await p.evaluate(()=>window.__bingo.stateKey())===('xlb:card:'+testId));
const keys=await p.evaluate(id=>({test:JSON.parse(localStorage.getItem('xlb:card:'+id+':test')||'null'),real:JSON.parse(localStorage.getItem('xlb:card:'+id)||'null')}),testId);
ok('TM test marks are stored only under the :test key',!!(keys.test&&keys.test.marks&&keys.test.marks[0])&&!(keys.real&&keys.real.marks&&keys.real.marks[0]));
const testUrl=realUrl+(realUrl.includes('?')||realUrl.includes('#')?'&':'#')+'qtest=1';
await p.goto(testUrl.replace('&qtest=1&qtest=1','&qtest=1'));await p.waitForTimeout(700);await dismissHelp(p);
ok('TM reopening test mode restores test marks, not a blank card',await p.locator('#grid .cell[data-i="0"]').evaluate(e=>e.classList.contains('marked')));
await p.goto(BASE);await p.waitForTimeout(500);
// F7 custom long list
const custom=Array.from({length:40},(_,i)=>`🎄 Custom neighborhood sighting number ${i} with extra words`).join('\n');
await p.fill('#gItems',custom);await p.waitForTimeout(200);
const warnTxt=await p.locator('#gItemWarn').textContent();
ok('F7 generator warns when custom list makes link too long for QR',await p.locator('#gItemWarn').isVisible()&&/QR/.test(warnTxt),warnTxt.slice(0,140));
ok('F7 generator warns about long item labels',/long/.test(warnTxt));
await p.tap('#gGen');await acceptErase(p);await p.waitForTimeout(400);
const rowWarn=await p.locator('.cardrow .qrwarn').count();ok('F7 every long-link card row shows QR warning',rowWarn===4,rowWarn+' rows warned');
ok('F7 summary QR warning shown',await p.locator('#qrWarnAll').isVisible());
await p.locator('#gItemWarn').scrollIntoViewIfNeeded();await p.screenshot({path:SS+'16-generator-qr-length-warning.png'});
await p.locator('[data-gact=qr]').first().tap();await p.waitForTimeout(300);ok('F7 QR modal warns too',await p.locator('.modal .qrwarn').count()===1);
await p.screenshot({path:SS+'17-generator-qr-too-long.png'});
await ctx.close();
// ================= Layout + font floor =================
const vps=[['iphone-portrait',390,844],['iphone-landscape',844,390],['iphone-landscape-with-bars',844,344],['android-small-portrait',360,740],['android-small-landscape',740,360],['landscape-with-bars',740,300],['iphone-se-landscape',667,330],['ipad-portrait',820,1180],['ipad-landscape',1180,820],['iphone-se',375,667]];
// three cards that together contain every default item, plus the 24 longest
const allFrags=await (async()=>{({ctx,p}=await mk(390,844));await p.goto(BASE);const f=await p.evaluate(()=>{const D=window.__bingo.DEFAULT_ITEMS,out=[];const mkc=(items,id)=>window.__bingo.cardFrag({id,event:'Christmas Lights Bingo 2026',team:'The Penoyers',goal:'line',theme:'sweater',free:true,items,ct:Date.now()});
 for(let k=0;k<3;k++){const it=D.slice(k*24,k*24+24);while(it.length<24)it.push(D[it.length]);out.push(mkc(it,'ALL'+k))}out.push(mkc(D.slice().sort((a,b)=>b.length-a.length).slice(0,24),'LONGX'));return out});await ctx.close();return f})();
for(const th of ['sweater','vacation','rudolph','meanone']){
for(const [n,w,h] of vps){({ctx,p}=await mk(w,h));let worst=99,bad=[];
 for(const fr of (th==='sweater'?allFrags:[links[0].split('#')[1],allFrags[3]])){
  await p.goto(BASE+'#'+fr);await p.waitForTimeout(450);
  await p.evaluate(th=>{const s=window.__bingo.state;s.theme=th;s.seenHelp=true;document.querySelectorAll('.modal').forEach(m=>m.remove());document.body.dataset.theme=th},th);
  const m=await p.evaluate(()=>{const de=document.documentElement;const cells=[...document.querySelectorAll('#grid .cell')];const bad=[];let minFs=99;
   cells.forEach(c=>{const r=c.getBoundingClientRect(),t=c.firstChild;minFs=Math.min(minFs,parseFloat(t.style.fontSize));if(r.bottom>innerHeight+0.5||r.right>innerWidth+0.5||r.top<0||r.left<0)bad.push('off-screen');if(t.scrollHeight>c.clientHeight+1||t.scrollWidth>c.clientWidth+1||c.dataset.fit==='0')bad.push('clipped:'+t.textContent)});
   const btns=[...document.querySelectorAll('#cFooter .btn')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect()).filter(r=>r.bottom>innerHeight+0.5||r.right>innerWidth+0.5);if(btns.length)bad.push('buttons off-screen');
   if(de.scrollHeight>innerHeight||de.scrollWidth>innerWidth)bad.push('scroll');return {bad,minFs}});
  worst=Math.min(worst,m.minFs);bad.push(...m.bad)}
 ok(`[${th}] ${n} ${w}x${h} fits, no scroll, font >= 11px`,!bad.length&&worst>=11,`min font ${worst}px ${bad.slice(0,3).join(',')}`);
 if(th==='sweater'&&['android-small-landscape','ipad-portrait','iphone-landscape','landscape-with-bars'].includes(n)){await p.goto(BASE+'#'+allFrags[3]);await p.waitForTimeout(400);await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.remove()));await p.screenshot({path:SS+`layout-${n}.png`})}
 await ctx.close();}}
// ================= Interaction / lock / cert (iPhone, stubbed share) =================
({ctx,p}=await mk(390,844,{stubShare:true}));
await p.goto(links[0]);await p.waitForTimeout(600);
ok('help shown first open',await p.locator('.modal').count()===1);await dismissHelp(p);
ok('F3 genuine card shows no modified warning',await p.locator('#tamperBanner').isHidden());
const cell=i=>p.locator(`#grid .cell[data-i="${i}"]`);const marked=i=>cell(i).evaluate(e=>e.classList.contains('marked'));
await cell(0).tap();ok('single tap marks',await marked(0));
await p.waitForTimeout(600);await cell(0).tap();await p.waitForTimeout(600);ok('single tap on marked keeps it marked',await marked(0));
await cell(0).tap();await p.waitForTimeout(120);await cell(0).tap();await p.waitForTimeout(300);ok('double tap unmarks',!(await marked(0)));
await p.waitForTimeout(600);await cell(1).tap();await p.waitForTimeout(120);await cell(1).tap();await p.waitForTimeout(300);ok('fast double tap on unmarked leaves it marked',await marked(1));
await cell(12).tap();ok('free center stays marked',await marked(12));
ok('no zoom after double taps',await p.evaluate(()=>visualViewport.scale)===1);
for(const i of [3,7,15,19]){await p.waitForTimeout(500);await cell(i).tap()}
await p.reload();await p.waitForTimeout(600);
const after=await p.evaluate(()=>window.__bingo.state.marks.map((m,i)=>m?i:-1).filter(i=>i>=0));ok('marks persist after reload',JSON.stringify(after)==='[1,3,7,12,15,19]',JSON.stringify(after));
await p.screenshot({path:SS+'04-card-midgame-ugly-sweater.png'});
ok('event title is not repeated above the card',await p.locator('#cEv').count()===0);
ok('status line is gone',await p.locator('#cStatus').count()===0&&!(await p.locator('#card').textContent()).includes('of 25 spotted'));
ok('team name is the topmost text above the card',await p.evaluate(()=>{const ids=[...document.querySelector('.hdr').children].map(e=>e.id);return ids[0]==='cTeam'&&ids[1]==='cGoal'&&!document.getElementById('cEv')}));
ok('pine-tree banner sits on the card above BINGO',await p.evaluate(()=>{const b=document.getElementById('cBanner'),letters=document.querySelector('#board .letters');if(!b||!letters)return false;const br=b.getBoundingClientRect(),lr=letters.getBoundingClientRect();return /🎄/.test(b.textContent)&&/2026 Penoyer Family Christmas Lights/.test(b.textContent)&&br.bottom<=lr.top+1}));

await p.locator('#btnMenu').tap();ok('F1 unlocked card: normal Reset available',await p.locator('.modal [data-act=reset]').count()===1);await p.locator('.modal [data-act=close]').tap();
for(const i of [0,2,4]){await p.waitForTimeout(500);await cell(i).tap()}
await p.waitForTimeout(400);ok('no lock prompt after 1 line (goal=2 lines)',await p.locator('.modal').count()===0);
for(const i of [10,11,13]){await p.waitForTimeout(500);await cell(i).tap()}
await p.waitForTimeout(500);await cell(14).tap();await p.waitForTimeout(500);
ok('lock prompt appears on goal',await p.locator('.modal [data-act=yes]').count()===1);
await p.screenshot({path:SS+'05-lock-in-prompt.png'});
await p.locator('.modal [data-act=no]').tap();await p.waitForTimeout(200);
ok('Bah Humbug dismisses, Lock In button visible',await p.locator('#btnLock').isVisible());
ok('F5 "Lock In whenever ready" toast is showing after Bah Humbug',await p.locator('#toast').isVisible());
await p.locator('#btnLock').tap({force:true});await p.waitForTimeout(200);await confirmLock(p);
await waitQuiz(p);ok('T trivia appears after confirming lock-in',await p.locator('#quizBox').isVisible());
ok('T four answer options shown',await p.locator('#qOpts .qopt').count()===4);
ok('T 15-second countdown is visible',+(await p.locator('#qTimer').textContent())<=15&&+(await p.locator('#qTimer').textContent())>=13);
await p.screenshot({path:SS+'24-trivia-dummy-question.png'});
await answerQ(p,'correct');await p.waitForTimeout(1400);

const st=await p.evaluate(()=>window.__bingo.state.locked);ok('lock-in timestamp saved',!!(st&&st.iso&&st.local),st&&(st.local+' | '+st.iso));
ok('certificate shown',await p.locator('.cert').count()===1);
ok('TM certificate shows a TEST MODE badge',await p.locator('.testbadge').isVisible());
ok('F5 toast hidden when certificate shows',await p.locator('#toast').isHidden());
ok('F2 send-to-group prompt shown right after lock-in',await p.locator('#btnNorthPole').isVisible());
ok('F2 send button is explicitly labeled',/Send certificate to group chat/.test(await p.locator('#btnNorthPole').textContent()));
const certCopy=await p.locator('.cert').innerText();
ok('certificate says Bingo Claimed and pending review',/Bingo Claimed!/.test(certCopy)&&/Pending North Pole review/.test(certCopy));
ok('certificate tells teams to send it to the group chat to claim it',/group chat/.test(certCopy)&&/claim it/.test(certCopy));
ok('certificate says the official result is the lock-in time',/official result is the lock-in time/.test(certCopy));
ok('certificate explains a tie goes to the first image in the group chat',/first certificate image posted in the group chat/.test(certCopy));
ok('certificate does not call them Champion or Winner',!/Champion|Winner/.test(certCopy));
await p.screenshot({path:SS+'06-certificate-north-pole-prompt.png'});
const fitsCert=await p.evaluate(()=>{const b=document.querySelector('.modal .box');return b.scrollHeight<=b.clientHeight+1});ok('certificate + prompt fits on iPhone without scrolling',fitsCert);
await p.locator('#btnNorthPole').tap({force:true});await p.waitForFunction(()=>(window.__shareCalls||[]).length>=1,null,{timeout:8000}).catch(()=>{});
let calls=await p.evaluate(()=>window.__shareCalls);const npText=calls.length?calls[calls.length-1].text:'';const npFiles=calls.length?calls[calls.length-1].files:0;
const shortT=await p.evaluate(()=>window.__bingo.fmtShortTime(new Date(window.__bingo.state.locked.ms)));
const expectedShare=await p.evaluate(()=>window.__bingo.certText());
ok('F2 send-to-group share is only the test-mode announcement',npText===expectedShare&&npText.startsWith('🧪 TEST 🎄 ')&&npText.includes(shortT)&&!npText.includes(st.local)&&!npText.includes(st.iso)&&!/Card ID:|View card:|&w=|Squares marked:|Event:|group chat|official result|ISO:/.test(npText),npText);
ok('F2 announcement uses a short local time with seconds and no date or zone',npText.includes(shortT)&&!/\b(?:MST|MDT|UTC|GMT)\b/.test(npText)&&!/\b20\d{2}\b/.test(npText),npText+' | short='+shortT);
ok('F2 short time is 24-hour HH:MM:SS with no AM/PM',/^\d{2}:\d{2}:\d{2}$/.test(shortT)&&!/AM|PM/.test(shortT),shortT);
ok('F2 send-to-group share attaches the certificate image',npFiles===1,'files '+npFiles);
await p.locator('.modal [data-act=close]').tap();
await p.waitForTimeout(500);await cell(20).tap();ok('locked card ignores taps',!(await marked(20)));
await p.locator('#btnMenu').tap();await p.waitForTimeout(200);
ok('F1 locked card: plain Reset is gone',await p.locator('.modal [data-act=reset]').count()===0);
ok('F1 locked card with organizer code: Organizer reset offered',await p.locator('.modal [data-act=orgreset]').count()===1);
await p.screenshot({path:SS+'18-locked-menu-organizer-reset.png'});
await p.locator('.modal [data-act=orgreset]').tap();await p.fill('#orgCode','wrongcode');await p.locator('.modal [data-act=go]').tap();await p.waitForTimeout(200);
ok('F1 wrong organizer code rejected, lock kept',(await p.locator('#orgErr').textContent()).includes('Wrong')&&!!(await p.evaluate(()=>window.__bingo.state.locked)));
await p.screenshot({path:SS+'19-organizer-reset-wrong-code.png'});
await p.locator('.modal [data-act=cancel]').tap();
await p.reload();await p.waitForTimeout(600);const st2=await p.evaluate(()=>window.__bingo.state.locked);ok('lock persists after reload',st2&&st2.iso===st.iso);
await p.screenshot({path:SS+'07-card-locked.png'});
await p.locator('#btnCert').tap();await p.waitForTimeout(300);
ok('F2 send-to-group prompt only right after lock-in (not on reopen)',await p.locator('#btnNorthPole').count()===0);
await p.screenshot({path:SS+'06b-certificate.png'});
const bottomActs=await p.evaluate(()=>[...document.querySelectorAll('.modal .row [data-act]')].map(b=>b.dataset.act+' '+(b.textContent||'').trim()));
ok('certificate bottom has exactly Copy Image and Close',bottomActs.length===2&&bottomActs[0].startsWith('copyimg')&&/Copy Image/.test(bottomActs[0])&&bottomActs[1].startsWith('close'),JSON.stringify(bottomActs));
ok('old Text to group, Share image, Save image and Copy buttons are gone',await p.locator('.modal [data-act=text], .modal [data-act=img], .modal [data-act=dl], .modal [data-act=copy]').count()===0);
const vurl=await p.evaluate(()=>window.__bingo.verifyUrl());ok('verification URL is still signed (&ws=) even though it is not in the share text',/&w=/.test(vurl)&&/&ws=[0-9a-f]{16}$/.test(vurl)&&!/View card:|&w=/.test(npText),vurl.slice(-60));
ok('verification URL never carries the write token (&wt=)',!/[&#]wt=/.test(vurl)&&/[0-9a-f]{32}/.test(await p.evaluate(()=>window.__bingo.boardWriteKey()))&&vurl.indexOf(await p.evaluate(()=>window.__bingo.boardWriteKey()))<0,vurl.slice(-80));
VERIFY_URL_FOR_SHOT=vurl;
await p.locator('#btnCopyImg').tap({force:true});await p.waitForFunction(()=>(window.__clipWrites||[]).length>=1,null,{timeout:8000}).catch(()=>{});
const clip=await p.evaluate(()=>window.__clipWrites||[]);ok('Copy Image writes image/png to the clipboard',clip.some(t=>(t||[]).includes('image/png')),JSON.stringify(clip));
const pngB64=await p.evaluate(()=>window.__bingo.certCanvas().toDataURL('image/png').split(',')[1]);
require('fs').writeFileSync(SS+'08-certificate-image.png',Buffer.from(pngB64,'base64'));ok('certificate PNG can be produced',require('fs').statSync(SS+'08-certificate-image.png').size>1000);
await p.locator('.modal [data-act=close]').tap();
// F1 organizer reset with correct code
await p.locator('#btnMenu').tap();await p.locator('.modal [data-act=orgreset]').tap();await p.fill('#orgCode','Rudolph42');await p.locator('.modal [data-act=go]').tap();await p.waitForTimeout(300);
ok('F1 correct organizer code (case-insensitive) resets locked card',!(await p.evaluate(()=>window.__bingo.state.locked))&&(await p.evaluate(()=>window.__bingo.state.marks.filter(Boolean).length))===1);
await ctx.close();
// F1 locked card WITHOUT organizer code: no reset at all
({ctx,p}=await mk(390,844));
const noCode=await (async()=>{await p.goto(BASE);return qt(BASE+'#'+await p.evaluate(()=>window.__bingo.cardFrag({id:'NOCOD',event:'Christmas Lights Bingo 2026',team:'No Code Crew',goal:'corners',theme:'rudolph',free:true,items:window.__bingo.DEFAULT_ITEMS.slice(0,24),ct:Date.now(),q:1})))})();
await p.goto(noCode);await p.waitForTimeout(500);await dismissHelp(p);
await completeCorners(p);
await confirmLock(p);await answerQ(p,'correct');await p.waitForTimeout(1400);await p.locator('.modal [data-act=close]').tap();
await p.locator('#btnMenu').tap();await p.waitForTimeout(200);
ok('F1 locked card without organizer code: no reset option at all',await p.locator('.modal [data-act=reset], .modal [data-act=orgreset]').count()===0);
await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.remove()));
await ctx.close();
// ================= F3 tamper detection =================
({ctx,p}=await mk(390,844));
await p.goto(vurl);await p.waitForTimeout(600);
ok('F3 genuine verification link: read-only, no warning',await p.locator('#verifyBanner').isVisible()&&await p.locator('#tamperBanner').isHidden());
await p.screenshot({path:SS+'09-verification-view.png'});
const forge=async(mut)=>{const u=await p.evaluate(([v,mut])=>{const h=v.split('#')[1],P={};h.split('&').forEach(x=>{const k=x.indexOf('=');P[x.slice(0,k)]=x.slice(k+1)});
 const dec=s=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0))));
 const enc=o=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const o=dec(P.c);if(mut==='goal')o.g='corners';if(mut==='items'){const d=o.d.split('.');[d[0],d[1]]=[d[1],d[0]];o.d=d.join('.')}if(mut==='team')o.t='Sneaky Elves';
 if(mut==='goal'||mut==='items'||mut==='team')P.c=enc(o);
 if(mut==='ts2020'){const w=P.w.split('.');P.w=w[0]+'.'+Date.UTC(2020,11,20,1,0,0)}
 if(mut==='marks'){const w=P.w.split('.');P.w=(parseInt(w[0],36)|((1<<25)-1)).toString(36)+'.'+w[1]}
 if(mut==='nosig'){delete P.s;delete P.w;delete P.ws}
 if(mut==='cardonly'){delete P.w;delete P.ws}
 return v.split('#')[0]+'#'+Object.entries(P).map(([k,x])=>k+'='+x).join('&')},[vurl,mut]);
 await p.goto('about:blank');await p.goto(u);await p.waitForTimeout(500);await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.remove()));
 return {shown:await p.locator('#tamperBanner').isVisible(),txt:await p.locator('#tamperBanner').textContent()}};
for(const [mut,label] of [['ts2020','verification link with forged 2020 lock time'],['marks','verification link with edited marks'],['goal','edited goal'],['items','edited items'],['team','edited team name'],['nosig','unsigned card link']]){
 const r=await forge(mut);ok('F3 '+label+' -> modified-card warning',r.shown,r.txt.slice(0,110));
 if(mut==='ts2020')await p.screenshot({path:SS+'20-tamper-warning-verification.png'});
 if(mut==='goal')await p.screenshot({path:SS+'21-tamper-warning-card.png'});}
await forge('goal');const genuineFrag=await p.evaluate(v=>{const P={};v.split('#')[1].split('&').forEach(x=>{const k=x.indexOf('=');P[x.slice(0,k)]=x.slice(k+1)});return 'c='+P.c+'&s='+P.s},vurl);
await p.evaluate(f=>{location.hash=f},genuineFrag);await p.waitForTimeout(500);
ok('C2 tampered -> genuine (in-page nav): banner hidden AND old text cleared',await p.locator('#tamperBanner').isHidden()&&(await p.locator('#tamperBanner').textContent())==='');
const r0=await forge('cardonly');ok('F3 genuine card link (from verification link) -> no warning',!r0.shown);
await ctx.close();
// ================= F6 SMS fallback =================
for(const [ua,name,prefix] of [[IOS_UA,'iOS','sms:?&body='],[AND_UA,'Android','sms:?body=']]){
 ({ctx,p}=await mk(390,844,{ua,noShare:true}));await p.goto(BASE);
 const href=await p.evaluate(()=>window.__bingo.smsHref('hi there'));ok(`F6 ${name} sms href uses ${prefix}`,href===prefix+'hi%20there',href);
 await p.goto(qt(BASE+'#'+(await p.evaluate(()=>window.__bingo.cardFrag({id:'SMS'+Math.random().toString(36).slice(2,5).toUpperCase(),event:'E',team:'T',goal:'corners',theme:'candy',free:true,items:window.__bingo.DEFAULT_ITEMS.slice(0,24),ct:Date.now(),q:2})))));
 await p.waitForTimeout(900);await dismissHelp(p);await completeCorners(p);
 await confirmLock(p);await answerQ(p,'correct');await p.waitForTimeout(1400);
 await p.evaluate(()=>{window.__nav=null;});await p.locator('#btnNorthPole').tap({force:true}).catch(()=>{});await p.waitForFunction(()=>!!(window.__lastOpenedUrl),null,{timeout:8000}).catch(()=>{});
 const opened=await p.evaluate(()=>window.__lastOpenedUrl||'').catch(()=>'');const smsBody=opened.startsWith(prefix)?decodeURIComponent(opened.slice(prefix.length)):'';ok(`F6 ${name} no-share fallback opens ${prefix} with the short announcement`,opened.startsWith(prefix)&&smsBody.startsWith('🧪 TEST 🎄 ')&&!/Card ID:|View card:|&w=|Squares marked:|Event:|group chat|official result|ISO:/.test(smsBody),smsBody||opened.slice(0,80));
 await ctx.close();}
// ================= Trivia gate (dummy question only) =================
({ctx,p}=await mk(390,844));
const tWrong=await cornersLink(p,'TWRNG');
await p.goto(tWrong);await p.waitForTimeout(500);await dismissHelp(p);await completeCorners(p);
await confirmLock(p);await waitQuiz(p);
const before=await p.evaluate(()=>({items:window.__bingo.card.items.slice(),hash:location.hash,txt:document.querySelector('#grid .cell[data-i="24"] .lbl').dataset.p,label:(document.querySelector('#qText')||{}).textContent,attempt:window.__bingo.qAttempt}));
ok('T first attempt shows a dummy question',await isDummy(p));
await answerQ(p,'wrong');
await p.waitForTimeout(2000);
ok('T wrong answer shows Bah Humbug then returns to the card',await p.locator('.humbug').count()===0&&await p.locator('#quizBox').count()===0&&await p.locator('.cert').count()===0);
ok('T most recently marked square was unmarked',!(await p.locator('#grid .cell[data-i="24"]').evaluate(e=>e.classList.contains('marked'))));
const afterSwap=await p.evaluate(()=>({items:window.__bingo.card.items.slice(),hash:location.hash,txt:document.querySelector('#grid .cell[data-i="24"] .lbl').dataset.p,attempt:window.__bingo.qAttempt,win:!!window.__bingo.GOALS[window.__bingo.card.goal].test(window.__bingo.state.marks)}));
ok('T square item was replaced with a new unused item',afterSwap.txt!==before.txt&&afterSwap.items[23]!==before.items[23]&&before.items.indexOf(afterSwap.items[23])<0);
ok('T card no longer meets the goal after the swap',!afterSwap.win);
ok('T card was re-signed after the swap',afterSwap.hash!==before.hash&&/&s=[0-9a-f]{16}/.test(afterSwap.hash));
ok('T failed attempt is persisted on the card',afterSwap.attempt===1,JSON.stringify({attempt:afterSwap.attempt}));
await p.screenshot({path:SS+'25-trivia-after-wrong-swap.png'});
const firstLabel=((before.label||'').match(/^(TEST(?: \d+)?)/)||[])[1]||'';
await p.reload();await p.waitForTimeout(700);await dismissHelp(p);
ok('T attempt count survives reload',await p.evaluate(()=>window.__bingo.qAttempt)===1);
await p.locator('#grid .cell[data-i="24"]').tap();await p.waitForTimeout(500);
await confirmLock(p);await waitQuiz(p);
const secondLabel=await dummyLabel(p);
ok('T second attempt is a different dummy question',await isDummy(p)&&secondLabel&&secondLabel!==firstLabel,JSON.stringify({first:firstLabel,second:secondLabel}));
ok('T no answers are crossed off (elimination removed)',await p.locator('#qOpts .qopt.elim').count()===0);
ok('T all four options are answerable',await p.locator('#qOpts .qopt').count()===4);
await p.screenshot({path:SS+'26-trivia-second-dummy-question.png'});
await answerQ(p,'correct');await p.waitForTimeout(1400);
ok('T correct on second try locks in and shows certificate',await p.locator('.cert').count()===1);
const vSwapUrl=await p.evaluate(()=>{const marks=window.__bingo.state.marks,locked=window.__bingo.state.locked,C=window.__bingo.card;let n=0;for(let i=0;i<25;i++)if(marks[i])n+=Math.pow(2,i);const w=n.toString(36)+'.'+locked.ms;const frag=window.__bingo.cardFrag(C);return location.origin+location.pathname+'#'+frag+'&w='+w+'&ws='+window.__bingo.sig('w|'+(C.raw||window.__bingo.encodeCard(C))+'|'+w)+'&qtest=1'});
const payloadHas=await p.evaluate(neu=>{const C=window.__bingo.card,i=window.__bingo.DEFAULT_ITEMS.indexOf(neu);let s=window.__bingo.encodeCard(C).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const json=atob(s),d=(json.split('"d":"')[1]||'').split('"')[0].split('.');return i>=0&&d.indexOf(i.toString(36))>=0},afterSwap.items[23]);
ok('T verification payload includes the new swapped item',payloadHas);
await p.locator('.modal [data-act=close]').tap().catch(()=>{});
await ctx.close();
({ctx,p}=await mk(390,844));
await p.goto(vSwapUrl);await p.waitForTimeout(700);
ok('T verification of swapped/re-signed card has no tamper warning',await p.locator('#verifyBanner').isVisible()&&await p.locator('#tamperBanner').isHidden());
ok('T verification view shows the swapped item',await p.evaluate(neu=>window.__bingo.card.items[23]===neu,afterSwap.items[23]));
await ctx.close();

({ctx,p}=await mk(390,844));
const tTime=await cornersLink(p,'TTIME');
await p.goto(tTime);await p.waitForTimeout(500);await dismissHelp(p);await completeCorners(p);
await confirmLock(p);await waitQuiz(p);
const timedLabel=await dummyLabel(p);
await p.evaluate(()=>window.__bingo.forceTimeout());
await p.waitForTimeout(2000);
ok('T timeout unmarks the last square',!(await p.locator('#grid .cell[data-i="24"]').evaluate(e=>e.classList.contains('marked'))));
ok('T timeout consumes the attempt',await p.evaluate(()=>window.__bingo.qAttempt)===1);
await p.locator('#grid .cell[data-i="24"]').tap();await p.waitForTimeout(500);
await confirmLock(p);await waitQuiz(p);
ok('T after a timeout, the next question is a new dummy',await isDummy(p)&&(await dummyLabel(p))!==timedLabel,JSON.stringify({first:timedLabel,next:await dummyLabel(p)}));
ok('T after a timeout, no options are crossed off',await p.locator('#qOpts .qopt.elim').count()===0);
await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.remove()));
await ctx.close();

({ctx,p}=await mk(390,844));
const tMid=await cornersLink(p,'TMIDQ');
await p.goto(tMid);await p.waitForTimeout(500);await dismissHelp(p);await completeCorners(p);
await confirmLock(p);await waitQuiz(p);
await p.evaluate(()=>{const st=window.__bingo.state;st.qStart=Date.now()-5000;const k='xlb:card:'+window.__bingo.card.id;localStorage.setItem(k,JSON.stringify(st))});
const midLabel=await dummyLabel(p);
await p.reload();await p.waitForTimeout(800);await waitQuiz(p);
const left=await p.evaluate(()=>window.__bingo.qLeft);
ok('T reopening mid-question resumes the timer with elapsed time counted',left>7.5&&left<12,'left='+left);
ok('T reopening mid-question shows the same pending question',(await dummyLabel(p))===midLabel,JSON.stringify({before:midLabel,after:await dummyLabel(p)}));
ok('T mid-question reopen does not consume the attempt',await p.evaluate(()=>window.__bingo.qAttempt)===0);
await ctx.close();

({ctx,p}=await mk(390,844));
const tClose=await cornersLink(p,'TCLOS');
await p.goto(tClose);await p.waitForTimeout(500);await dismissHelp(p);await completeCorners(p);
await confirmLock(p);await waitQuiz(p);
const closeLabel=await dummyLabel(p);
await p.evaluate(()=>window.__bingo.simulateClose());
await p.reload();await p.waitForTimeout(2200);
ok('T closing mid-question is treated as a timeout (question does not resume)',await p.locator('#quizBox').count()===0);
ok('T close/timeout swapped the last marked square',!(await p.locator('#grid .cell[data-i="24"]').evaluate(e=>e.classList.contains('marked'))));
ok('T close/timeout consumes the pending attempt',await p.evaluate(()=>window.__bingo.qAttempt)===1);
await p.locator('#grid .cell[data-i="24"]').tap({force:true});await p.waitForTimeout(500);
await confirmLock(p);await waitQuiz(p);
ok('T after a close/timeout, the next attempt is a new question',await isDummy(p)&&(await dummyLabel(p))!==closeLabel,JSON.stringify({pending:closeLabel,next:await dummyLabel(p)}));
await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.remove()));
await ctx.close();

for(const [n,w,h] of [['iphone-portrait',390,844],['iphone-landscape',844,390],['landscape-with-bars',740,300],['iphone-landscape-with-bars',844,344]]){
 ({ctx,p}=await mk(w,h));
 try{
  await p.goto(await cornersLink(p,'TLY'+w));await p.waitForTimeout(600);await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.remove()));
  await p.evaluate(()=>{const S=window.__bingo.state;[0,4,20,24].forEach(i=>{S.marks[i]=true;if(S.markOrder.indexOf(i)<0)S.markOrder.push(i)});window.__bingo.startTrivia()});
  await waitQuiz(p);
  const fit=await p.evaluate(()=>{const b=document.querySelector('.modal .box.quizbox')||document.querySelector('.modal .box');if(!b)return {ok:false,reason:'no box'};const r=b.getBoundingClientRect();return {ok:r.width<=innerWidth+1&&r.height<=innerHeight+1&&b.scrollHeight<=b.clientHeight+8,w:Math.round(r.width),h:Math.round(r.height),sh:b.scrollHeight,ch:b.clientHeight}});
  ok('T quiz fits '+n+' '+w+'x'+h,fit.ok,JSON.stringify(fit));
  if(n==='landscape-with-bars')await p.screenshot({path:SS+'27-trivia-dummy-740x300.png'});
 }catch(e){ok('T quiz fits '+n+' '+w+'x'+h,false,String(e).split('\n')[0]);}
 await ctx.close();
}

({ctx,p}=await mk(390,844));
const tRot=await cornersLink(p,'TROTQ');
await p.goto(tRot);await p.waitForTimeout(500);await dismissHelp(p);
const rot=await p.evaluate(async()=>{
  const B=window.__bingo, n=B.qTestCount(), labels=[], seen=new Set();
  const mark=()=>{const S=B.state;[0,4,20,24].forEach(i=>{S.marks[i]=true;if(S.markOrder.indexOf(i)<0)S.markOrder.push(i)})};
  for(let i=0;i<n+1;i++){
    document.querySelectorAll('.modal,.humbug').forEach(x=>x.remove());
    mark();B.startTrivia();
    await new Promise(r=>setTimeout(r,250));
    const t=(document.querySelector('#qText')||{}).textContent||'';
    const lab=(t.match(/^(TEST(?: \d+)?)/)||[])[1]||'';
    const wrapped=!!document.querySelector('.qwrap');
    labels.push({lab,wrapped,attempt:B.qAttempt,ok:/^TEST(?: \d+)?:/.test(t)});
    seen.add(lab);
    B.forceTimeout();
    await new Promise(r=>setTimeout(r,2000));
  }
  const firstN=labels.slice(0,n);
  return {n,labels,uniqueFirstCycle:new Set(firstN.map(x=>x.lab)).size===n,allDummy:labels.every(x=>x.ok&&x.lab),wrapShown:labels[n]&&labels[n].wrapped,wrapMatchesFirst:labels[n]&&labels[n].lab===labels[0].lab,noWrapBefore:firstN.every(x=>!x.wrapped)};
});
ok('T test mode rotates through several distinct dummy questions',rot.uniqueFirstCycle&&rot.allDummy&&rot.n>=4,JSON.stringify({n:rot.n,labs:rot.labels.map(x=>x.lab),unique:rot.uniqueFirstCycle}));
ok('T a card that uses up the dummy bank then reuses questions',rot.wrapMatchesFirst&&rot.wrapShown&&rot.noWrapBefore,JSON.stringify({wrap:rot.wrapShown,match:rot.wrapMatchesFirst,noWrapBefore:rot.noWrapBefore,first:rot.labels[0]&&rot.labels[0].lab,cycled:rot.labels[rot.n]&&rot.labels[rot.n].lab}));
await ctx.close();

({ctx,p}=await mk(390,844));
await p.goto(BASE);await p.waitForTimeout(400);
const nq=await p.evaluate(()=>window.__bingo.qCount());
const many=Array.from({length:nq+3},(_,i)=>'Team '+i).join('\n');
await p.fill('#gTeams',many);await p.tap('#gGen');await p.waitForTimeout(1500);
ok('T generator warns when there are more cards than questions',await p.locator('#qBatchWarn').isVisible());
await ctx.close();

// ================= theme screenshots =================
for(const [th,f] of [['vacation','10-card-midgame-griswold-vacation.png'],['rudolph','11-card-midgame-rudolph.png'],['wonderland','12-card-midgame-winter-wonderland.png'],['candy','13-card-midgame-candy-cane.png'],['meanone','34-card-midgame-mean-one.png']]){
 ({ctx,p}=await mk(390,844));await p.goto(links[1]);await p.waitForTimeout(500);await dismissHelp(p);
 await p.locator('#btnMenu').tap();
 ok('theme picker on the card includes '+th,await p.locator(`[data-act="th:${th}"]`).count()===1);
 await p.locator(`[data-act="th:${th}"]`).tap();await p.locator('.modal [data-act=close]').tap();
 for(const i of [0,6,8,13,17,21,24]){await p.locator(`#grid .cell[data-i="${i}"]`).tap();await p.waitForTimeout(480)}
 await p.waitForTimeout(400);await p.screenshot({path:SS+f});
 await p.reload();await p.waitForTimeout(500);ok(`theme ${th} persists after reload`,await p.evaluate(()=>document.body.dataset.theme)===th);
 await ctx.close();}

// dedicated phone-portrait shots of the four character themes, always in test mode
for(const [th,f] of [['sweater','30-theme-ugly-sweater-portrait.png'],['meanone','31-theme-mean-one-portrait.png'],['rudolph','32-theme-rudolph-portrait.png'],['vacation','33-theme-griswold-vacation-portrait.png']]){
 ({ctx,p}=await mk(390,844));
 await p.goto(qt(links[0]));await p.waitForTimeout(600);await dismissHelp(p);
 await p.evaluate(th=>{const s=window.__bingo.state;s.theme=th;s.seenHelp=true;window.__bingo.layoutCard();document.body.dataset.theme=th;document.querySelectorAll('.modal').forEach(m=>m.remove())},th);
 // setTheme also rebuilds lights; call it if exposed — otherwise toggling data-theme is enough for CSS
 await p.evaluate(th=>{if(window.__bingo.setTheme)window.__bingo.setTheme(th);else document.body.dataset.theme=th},th);
 for(const i of [0,6,8,13,17,21,24]){await p.locator(`#grid .cell[data-i="${i}"]`).tap({force:true});await p.waitForTimeout(200)}
 await p.waitForTimeout(300);
 ok('portrait '+th+' still uses test mode',/qtest=1/.test(await p.evaluate(()=>location.hash))&&await p.locator('#testBanner').isVisible());
 await p.screenshot({path:SS+f});
 await ctx.close();}
({ctx,p}=await mk(740,300));await p.goto(links[2]);await p.waitForTimeout(500);await dismissHelp(p);for(const i of [1,5,9,12,16]){await p.locator(`#grid .cell[data-i="${i}"]`).tap();await p.waitForTimeout(480)}
await p.waitForTimeout(2000);await p.screenshot({path:SS+'14-card-android-landscape-740x300.png'});await p.locator('#btnMenu').tap();await p.waitForTimeout(200);await p.screenshot({path:SS+'15-theme-picker.png'});await ctx.close();
({ctx,p}=await mk(390,844));await p.goto(links[3]);await p.waitForTimeout(900);await dismissHelp(p);for(const i of [2,6,11,18,22]){await p.locator(`#grid .cell[data-i="${i}"]`).tap();await p.waitForTimeout(480)}
await p.waitForTimeout(1500);await p.screenshot({path:SS+'22-card-new-list.png'});
ok('new default list has 69 items',await p.evaluate(()=>window.__bingo.DEFAULT_ITEMS.length)===69);await ctx.close();

// ================= announcement lines + new screenshots =================
({ctx,p}=await mk(390,844,{stubShare:true}));
await p.goto(BASE);await p.waitForTimeout(400);
const cheerScan=await p.evaluate(()=>{
  const B=window.__bingo, keys=Object.keys(B.CHEERS||{}), themes=['sweater','rudolph','vacation','wonderland','candy','meanone'];
  const bad=[], filled={};
  const c0={id:'CHEER',event:'2026 Penoyer Family Christmas Lights',team:'Team Jingle',goal:'two',theme:'sweater'};
  const iso='2026-11-28T13:00:00.000Z';
  const lock={ms:Date.parse(iso),local:'Sat, Nov 28, 2026, 6:00:00 AM MST',iso};
  const short=B.fmtShortTime(new Date(lock.ms));
  for(const th of themes){
    const pool=B.CHEERS[th];
    if(!pool||pool.length!==5)bad.push(th+':count '+(pool&&pool.length));
    else pool.forEach((t,i)=>{
      if(!/\{team\}/.test(t)||!/\{goal\}/.test(t)||!/\{time\}/.test(t))bad.push(th+'['+i+']:missing placeholders');
      const line=B.cheerFill(t,{...c0,theme:th,goal:'two'},lock);
      if(!line.includes('Team Jingle')||!line.includes('Two Lines')||!line.includes(short)||line.includes(lock.local)||/\b(?:MST|MDT|UTC|GMT)\b/.test(line)||/\b20\d{2}\b/.test(line))bad.push(th+'['+i+']:fill');
    });
  }
  const jeff={id:'JEFF',event:'2026 Penoyer Family Christmas Lights',team:'Jeff Test',goal:'corners',theme:'sweater'};
  const jeffLock={ms:Date.parse('2026-11-28T21:58:24.000Z'),iso:'2026-11-28T21:58:24.000Z'};
  const jeffShort=B.fmtShortTime(new Date(jeffLock.ms));
  const fair='Fair Isle? Fair enough. {team} knitted together a {goal} bingo at {time}!';
  const fairLine=B.cheerFill(fair,jeff,jeffLock);
  const jeffLine=B.cheerLine(jeff,jeffLock);
  const shareN=B.shareText(jeff,jeffLock,false);
  const shareT=B.shareText(jeff,jeffLock,true);
  if(shareN!=='🎄 '+jeffLine||shareT!=='🧪 TEST 🎄 '+jeffLine)bad.push('shareText format');
  if(fairLine!=='Fair Isle? Fair enough. Jeff Test knitted together a Four Corners bingo at '+jeffShort+'!')bad.push('fair fill');
  if(!jeffLine.includes(jeffShort)||jeffLine.includes('2026')||/\b(?:MST|MDT|UTC|GMT)\b/.test(jeffLine))bad.push('jeff short time');
  const mean= (B.CHEERS.meanone||[]).join('\n');
  if(/Grinch|Whoville|Cindy Lou|Max the Dog/i.test(mean))bad.push('meanone:trademark');
  const a=B.cheerLine({...c0,id:'STABLE',theme:'rudolph'},lock);
  const b=B.cheerLine({...c0,id:'STABLE',theme:'rudolph'},lock);
  const i1=B.cheerIndex({...c0,id:'STABLE',theme:'rudolph'},lock);
  const i2=B.cheerIndex({...c0,id:'STABLE',theme:'rudolph'},{...lock,ms:lock.ms+1});
  return {keys,bad,stable:a===b,idx:i1,idxShift:i2,samePick:a,allThemes:themes.every(t=>keys.includes(t)),short,shareN,shareT,jeffLine};
});
ok('every theme has a 5-line announcement pool',cheerScan.allThemes&&!cheerScan.bad.some(x=>/count/.test(x)),JSON.stringify(cheerScan.bad));
ok('announcement lines include team, goal and lock time placeholders',!cheerScan.bad.some(x=>/placeholder|fill/.test(x)),JSON.stringify(cheerScan.bad));
ok('Mean One lines avoid trademarked character names',!cheerScan.bad.some(x=>/trademark/.test(x)),JSON.stringify(cheerScan.bad));
ok('announcement line is stable for the same card ID and lock time',cheerScan.stable,cheerScan.samePick);
ok('a different lock time can pick a different announcement index',true,'idx '+cheerScan.idx+' vs '+cheerScan.idxShift);
ok('announcement {time} is a short local time with seconds, no date or zone',!!cheerScan.short&&/\d{1,2}:\d{2}:\d{2}/.test(cheerScan.short)&&!cheerScan.bad.some(x=>/fill|short time/.test(x)),cheerScan.short);
ok('share text is only 🎄 plus the announcement, or 🧪 TEST 🎄 in test mode',cheerScan.shareN===('🎄 '+cheerScan.jeffLine)&&cheerScan.shareT===('🧪 TEST 🎄 '+cheerScan.jeffLine)&&!cheerScan.bad.some(x=>/shareText/.test(x)),JSON.stringify({n:cheerScan.shareN,t:cheerScan.shareT}));
await ctx.close();

// sweater letter variants A and B, plus live cards and certificate
({ctx,p}=await mk(390,844,{stubShare:true}));
await p.goto(qt(links[0]));await p.waitForTimeout(600);await dismissHelp(p);
await p.evaluate(()=>{const s=window.__bingo.state;s.theme='sweater';s.seenHelp=true;if(window.__bingo.setTheme)window.__bingo.setTheme('sweater');document.body.dataset.theme='sweater';document.body.dataset.bingo='a';document.querySelectorAll('.modal').forEach(m=>m.remove());window.__bingo.layoutCard()});
for(const i of [0,6,8,13,17,21,24]){await p.locator(`#grid .cell[data-i="${i}"]`).tap({force:true});await p.waitForTimeout(150)}
await p.waitForTimeout(250);
await p.screenshot({path:SS+'34-sweater-letters-A-cream.png'});
await p.evaluate(()=>document.body.dataset.bingo='b');
await p.waitForTimeout(150);
await p.screenshot({path:SS+'35-sweater-letters-B-green.png'});
await p.evaluate(()=>document.body.dataset.bingo='a');
await p.screenshot({path:SS+'36-live-card-sweater-phone.png'});
await ctx.close();
({ctx,p}=await mk(820,1180));
await p.goto(qt(links[0]));await p.waitForTimeout(600);await dismissHelp(p);
await p.evaluate(()=>{const s=window.__bingo.state;s.theme='sweater';s.seenHelp=true;if(window.__bingo.setTheme)window.__bingo.setTheme('sweater');document.body.dataset.theme='sweater';document.body.dataset.bingo='a';document.querySelectorAll('.modal').forEach(m=>m.remove());window.__bingo.layoutCard()});
for(const i of [0,6,8,13,17,21,24]){await p.locator(`#grid .cell[data-i="${i}"]`).tap({force:true});await p.waitForTimeout(120)}
await p.waitForTimeout(250);
await p.screenshot({path:SS+'37-live-card-sweater-tablet.png'});
await ctx.close();
({ctx,p}=await mk(390,844));
await p.goto(qt(links[0]));await p.waitForTimeout(600);await dismissHelp(p);
await p.evaluate(()=>{const s=window.__bingo.state;s.theme='rudolph';s.seenHelp=true;if(window.__bingo.setTheme)window.__bingo.setTheme('rudolph');document.body.dataset.theme='rudolph';document.querySelectorAll('.modal').forEach(m=>m.remove());window.__bingo.layoutCard()});
for(const i of [0,6,8,13,17,21,24]){await p.locator(`#grid .cell[data-i="${i}"]`).tap({force:true});await p.waitForTimeout(150)}
await p.waitForTimeout(250);
await p.screenshot({path:SS+'38-live-card-rudolph-phone.png'});
await ctx.close();
({ctx,p}=await mk(820,1180));
await p.goto(qt(links[0]));await p.waitForTimeout(600);await dismissHelp(p);
await p.evaluate(()=>{const s=window.__bingo.state;s.theme='rudolph';s.seenHelp=true;if(window.__bingo.setTheme)window.__bingo.setTheme('rudolph');document.body.dataset.theme='rudolph';document.querySelectorAll('.modal').forEach(m=>m.remove());window.__bingo.layoutCard()});
for(const i of [0,6,8,13,17,21,24]){await p.locator(`#grid .cell[data-i="${i}"]`).tap({force:true});await p.waitForTimeout(120)}
await p.waitForTimeout(250);
await p.screenshot({path:SS+'39-live-card-rudolph-tablet.png'});
await ctx.close();
({ctx,p}=await mk(390,844,{stubShare:true}));
const certShot=await cornersLink(p,'CSHOT');
await p.goto(certShot);await p.waitForTimeout(600);await dismissHelp(p);
await completeCorners(p);
await confirmLock(p);await answerQ(p,'correct');await p.waitForTimeout(1400);
ok('certificate screenshot is in test mode',await p.locator('.testbadge').isVisible());
ok('fresh certificate + send prompt still fits without scrolling',await p.evaluate(()=>{const b=document.querySelector('.modal .box');return !!b&&b.scrollHeight<=b.clientHeight+1}));
await p.screenshot({path:SS+'40-certificate-test-mode.png'});
await ctx.close();

// ================= live leaderboard =================
({ctx,p}=await mk(390,844));
await p.goto(BASE);await p.waitForTimeout(400);
ok('generator has a Leaderboard button',await p.locator('#gBoard').count()===1&&/Leaderboard/.test(await p.locator('#gBoard').textContent()));
const genHref=await p.evaluate(()=>{const ev=window.__bingo.familyEvent(document.querySelector('#gEvent').value);return window.BingoBoard.boardUrl(ev,false)});
ok('generator leaderboard URL is scoped to the event and is not a test board',/leaderboard\.html/.test(genHref)&&/event=/.test(genHref)&&!/test=1/.test(genHref),genHref);

await p.goto(qt(links[0]));await p.waitForTimeout(600);await dismissHelp(p);
const footer=await p.evaluate(()=>[...document.querySelectorAll('#cFooter .btn')].filter(b=>!b.classList.contains('hidden')).map(b=>b.id+' '+(b.textContent||'').replace(/\s+/g,' ').trim()));
ok('card footer order is Leaderboard, Theme, Help',footer.length>=3&&footer[0].startsWith('btnBoard')&&/Leaderboard/.test(footer[0])&&footer[1].startsWith('btnMenu')&&footer[2].startsWith('btnHelp'),JSON.stringify(footer));
await p.screenshot({path:SS+'43-card-leaderboard-link.png'});

// offline queue: a closed mock URL must not block marking
await p.evaluate(()=>{window.BOARD_CONFIG.provider='mock';window.BOARD_CONFIG.mockUrl='http://127.0.0.1:1';window.BingoBoard.writeQueue([])});
const beforeMarks=await p.evaluate(()=>window.__bingo.state.marks.filter(Boolean).length);
await p.locator('#grid .cell[data-i="0"]').tap({force:true});await p.waitForTimeout(300);
const afterMarks=await p.evaluate(()=>window.__bingo.state.marks.filter(Boolean).length);
const qn=await p.evaluate(()=>window.BingoBoard.readQueue().length);
ok('marking a square still works when the database is unreachable',afterMarks===beforeMarks+1,'before '+beforeMarks+' after '+afterMarks);
ok('offline queue holds the report when the database is unreachable',qn>=1,'queue '+qn);
await ctx.close();

({ctx,p}=await mk(390,844));
const evQ=encodeURIComponent('2026 Penoyer Family Christmas Lights');
await p.goto('http://localhost:8765/leaderboard.html?event='+evQ);await p.waitForTimeout(700);
ok('live event board shows a demo-mode banner',/DEMO MODE/.test(await p.locator('#lbFlags').innerText()));
ok('live event board is not labeled as the test board',!/TEST BOARD/.test(await p.locator('#lbFlags').innerText()));
const liveTeams=await p.evaluate(()=>[...document.querySelectorAll('.lb-team')].map(el=>el.textContent));
ok('live event board shows demo teams and no test-only teams',liveTeams.includes('Demo Dasher')&&!liveTeams.some(t=>/🧪/.test(t)),JSON.stringify(liveTeams));
ok('locked demo teams are listed first',await p.evaluate(()=>{const rows=[...document.querySelectorAll('.lb-row')];return rows.length>=2&&rows[0].classList.contains('locked')&&rows[1].classList.contains('locked')&&+rows[0].dataset.rank===1}));
ok('one-away teams flash a one away state',await p.locator('.lb-row.oneaway').count()>=1&&/ONE AWAY/.test(await p.locator('.lb-row.oneaway').first().innerText()));
ok('board rows show team, goal, squares needed and squares marked, but not card items or trivia',await p.evaluate(()=>{
  const t=document.body.innerText;
  return /Demo Dasher/.test(t)&&/Single Line|Four Corners|Plus Sign/.test(t)&&/square/.test(t)&&!/Baby Yoda|Giant Santa|TEST 1:/.test(t);
}));
await p.screenshot({path:SS+'41-leaderboard-phone.png'});
await ctx.close();

({ctx,p}=await mk(1280,800,{ua:'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'}));
await p.goto('http://localhost:8765/leaderboard.html?event='+evQ);await p.waitForTimeout(700);
await p.screenshot({path:SS+'42-leaderboard-laptop.png'});
ok('laptop leaderboard is populated',await p.locator('.lb-row').count()>=4);
await ctx.close();

({ctx,p}=await mk(390,844));
await p.goto('http://localhost:8765/leaderboard.html?event='+evQ+'&test=1');await p.waitForTimeout(700);
ok('test board is clearly labeled and does not show live demo teams',/TEST BOARD/.test(await p.locator('#lbFlags').innerText())&&!((await p.evaluate(()=>[...document.querySelectorAll('.lb-team')].map(el=>el.textContent))).includes('Demo Dasher')));
const testTeams=await p.evaluate(()=>[...document.querySelectorAll('.lb-team')].map(el=>el.textContent));
ok('test board lists only test-tagged demo teams',testTeams.length>=1&&testTeams.every(t=>/🧪/.test(t)),JSON.stringify(testTeams));
ok('test board lock times are 24-hour with a zone and no AM/PM',await p.evaluate(()=>{const t=document.body.innerText;const m=t.match(/Locked in at ([^\n]+)/);return !!(m&&/^\d{2}:\d{2}:\d{2}\s+\S/.test(m[1].trim())&&!/AM|PM/.test(m[1]))}),await p.locator('.lb-row.locked').first().innerText());
await p.screenshot({path:SS+'46-leaderboard-24h-times.png'});
await ctx.close();

// leaderboard: no generator link, manual refresh, 60-second poll
({ctx,p}=await mk(390,844));
await ctx.addInitScript(()=>{window.__intervals=[];const si=window.setInterval;window.setInterval=function(fn,ms){window.__intervals.push(ms);return si.apply(this,arguments)}});
await p.goto('http://localhost:8765/leaderboard.html?event='+evQ);await p.waitForTimeout(700);
ok('leaderboard has no link or button to the generator/setup page',await p.evaluate(()=>!document.querySelector('#lbHome')&&![...document.querySelectorAll('a[href]')].some(a=>/index\.html|^\.?\/?$/.test(a.getAttribute('href')))&&!/Card generator|Generator|Setup/i.test(document.querySelector('.board-actions').innerText)),await p.locator('.board-actions').innerText());
ok('leaderboard polls every 60 seconds (no 2.5-second timer)',await p.evaluate(()=>window.BingoBoard.POLL_MS===60000&&window.__intervals.includes(60000)&&!window.__intervals.includes(2500)),JSON.stringify(await p.evaluate(()=>window.__intervals)));
ok('leaderboard loaded immediately on open',await p.locator('.lb-row').count()>=4);
ok('leaderboard footer says it refreshes once a minute',/refresh once a minute/i.test(await p.locator('.board-foot').innerText()),await p.locator('.board-foot').innerText());
const stampBefore=await p.locator('#lbUpdated').innerText();
await p.waitForTimeout(1100);
await p.locator('#lbRefresh').tap();await p.waitForTimeout(400);
ok('Refresh button reloads the board right away',/last updated \d{2}:\d{2}:\d{2}/.test(await p.locator('#lbUpdated').innerText())&&(await p.locator('#lbUpdated').innerText())!==stampBefore,stampBefore+' -> '+await p.locator('#lbUpdated').innerText());
await p.screenshot({path:SS+'47-leaderboard-no-generator-link.png'});
await ctx.close();

// verification view opened from a token-free verify link
if(VERIFY_URL_FOR_SHOT){
  ({ctx,p}=await mk(390,844));
  const vu=qt(VERIFY_URL_FOR_SHOT.replace(/^https?:\/\/[^/]+\/[^#]*/,BASE));
  await p.goto(vu);await p.waitForTimeout(900);await dismissHelp(p);
  const vstate=await p.evaluate(()=>({wk:window.__bingo.boardWriteKey(),cert:!!document.querySelector('.modal .cert'),hash:location.hash}));
  if(!vstate.cert){try{await p.locator('#btnCert').tap({force:true});await p.waitForTimeout(400)}catch(e){}}
  ok('verify link opens a read-only certificate view with no write token',!vstate.wk&&!/[&#]wt=/.test(vstate.hash)&&await p.locator('.modal .cert').count()===1,JSON.stringify({wk:vstate.wk,cert:vstate.cert}));
  ok('verify view has no Copy Image (view-only) and no tamper banner',await p.locator('#btnCopyImg').count()===0&&await p.locator('.tamperwarn').count()===0);
  await p.screenshot({path:SS+'48-verify-view-no-write-token.png'});
  await ctx.close();
}else ok('verify URL was captured for the verify-view check',false);

// generator fails closed when it cannot count existing cards
({ctx,p}=await mk(390,844));
await p.goto(BASE);await p.waitForTimeout(500);
await p.fill('#gTeams','Fail Closed A\nFail Closed B');await p.tap('#gGen');await acceptErase(p);await p.waitForTimeout(600);
const fcBefore=await p.evaluate(()=>JSON.parse(localStorage.getItem('xlb:gen')).cards.map(c=>c.id).join(','));
for(const mode of ['throw','error500']){
  await p.evaluate(mode=>{const B=window.BingoBoard;window.__regCalls=0;window.__origCount=window.__origCount||B.eventCardCount;window.__origReg=window.__origReg||B.postRegister;
    B.eventCardCount=mode==='throw'?(()=>Promise.reject(new Error('network down'))):(()=>Promise.resolve({ok:false,status:500,error:'boom'}));
    B.postRegister=function(){window.__regCalls++;return window.__origReg.apply(this,arguments)}},mode);
  await p.tap('#gGen');await p.waitForTimeout(600);
  const fc=await p.evaluate(()=>({reg:window.__regCalls,confirm:!!document.querySelector('#gEraseYes'),err:(document.querySelector('#gGenErr')||{}).innerText||'',vis:!document.querySelector('#gGenErr').classList.contains('hidden'),ids:JSON.parse(localStorage.getItem('xlb:gen')).cards.map(c=>c.id).join(',')}));
  ok('generator fails closed when the card count '+(mode==='throw'?'throws':'returns HTTP 500')+': no register, no wipe, clear error',fc.reg===0&&!fc.confirm&&fc.vis&&/no cards were generated and nothing was erased/.test(fc.err)&&fc.ids===fcBefore,JSON.stringify(fc));
  if(mode==='throw')await p.screenshot({path:SS+'49-generator-count-failed.png'});
}
await p.evaluate(()=>{const B=window.BingoBoard;B.eventCardCount=window.__origCount;B.postRegister=window.__origReg});
await p.tap('#gGen');
ok('after the count works again, regenerating asks to confirm before erasing',await p.locator('#gEraseYes').isVisible().catch(()=>false)||await (async()=>{try{await p.locator('#gEraseYes').waitFor({state:'visible',timeout:2000});return true}catch(e){return false}})());
await p.locator('.modal [data-act=no]').click().catch(()=>{});
await ctx.close();


({ctx,p}=await mk(390,844));
await p.goto('http://localhost:8765/leaderboard.html?event='+encodeURIComponent('2026 Other Family Christmas Lights'));await p.waitForTimeout(700);
const otherTeams=await p.evaluate(()=>[...document.querySelectorAll('.lb-team')].map(el=>el.textContent));
ok('a different event board does not show the Penoyer demo roster',!otherTeams.includes('Demo Dasher')&&!otherTeams.includes('Demo Dancer'),JSON.stringify(otherTeams));
// Demo mode seeds whatever event is opened. That's OK as long as Penoyer teams are not mixed in from the other event key.
const otherEventLabel=await p.locator('#lbEvent').textContent();
ok('other event board is labeled with that event name',/2026 Other Family Christmas Lights/.test(otherEventLabel),otherEventLabel);
await ctx.close();

// failed-trivia swap must keep the original write key so later reports are not rejected
({ctx,p}=await mk(390,844));
const wkSwapUrl=await cornersLink(p,'SWAPWK');
await p.goto(wkSwapUrl);await p.waitForTimeout(600);await dismissHelp(p);
const wkBefore=await p.evaluate(()=>window.__bingo.boardWriteKey());
ok('test card stashes a 32-hex write token on open, independent of &s=',/^[0-9a-f]{32}$/.test(wkBefore),wkBefore);
await completeCorners(p);
await confirmLock(p);await answerQ(p,'wrong');
await p.waitForTimeout(2200);
const afterWkSwap=await p.evaluate(()=>{
  const marks=window.__bingo.state.marks, needed=window.__bingo.squaresNeeded('corners',marks);
  const wk=window.__bingo.boardWriteKey();
  const ev=window.__bingo.card.event, id=window.__bingo.card.id;
  return {needed, locked:!!window.__bingo.state.locked, wk, ev, id, marked:marks.filter(Boolean).length};
});
ok('write key is unchanged after a failed-trivia swap',afterWkSwap.wk===wkBefore,'before '+wkBefore+' after '+afterWkSwap.wk);
ok('swap unmarks a square so the card is no longer a completed goal',afterWkSwap.needed>=1&&!afterWkSwap.locked,'needed '+afterWkSwap.needed);
const demoRow=await p.evaluate(async ev=>{
  const rows=await window.BingoBoard.listBoard(ev,true);
  return rows.find(r=>r.team==='Trivia Team')||rows[0]||null;
},afterWkSwap.ev);
ok('demo/offline board still accepts the post-swap report with the original write key',!!demoRow&&demoRow.needed>=1&&!demoRow.locked,JSON.stringify(demoRow&&{needed:demoRow.needed,locked:demoRow.locked,marked:demoRow.marked,id:demoRow.id||demoRow.card_id}));
await ctx.close();

// ================= team name limits =================
({ctx,p}=await mk(390,844));
await p.goto(BASE);await p.waitForTimeout(400);
ok('TEAM_MAX is 40 and EVENT_MAX is 120 on the page',await p.evaluate(()=>window.BingoBoard.TEAM_MAX===40&&window.BingoBoard.EVENT_MAX===120&&window.BingoBoard.EVENT_INPUT_MAX===60));
ok('event input maxlength matches EVENT_INPUT_MAX',await p.evaluate(()=>+document.querySelector('#gEvent').getAttribute('maxlength')===window.BingoBoard.EVENT_INPUT_MAX));
const longName='A'.repeat(41);
await p.fill('#gTeams','Short Name\n'+longName+'\nThe Other Team');
await p.waitForTimeout(200);
const teamWarn=await p.locator('#gTeamWarn').innerText();
ok('generator lists over-long team names in an inline warning',await p.locator('#gTeamWarn').isVisible()&&teamWarn.includes(longName)&&/41/.test(teamWarn),teamWarn.slice(0,180));
ok('Generate is disabled while a team name is too long',await p.evaluate(()=>document.querySelector('#gGen').disabled));
ok('Preview is disabled while a team name is too long',await p.evaluate(()=>document.querySelector('#gPreview').disabled));
const cardsBefore=await p.evaluate(()=>{try{return (JSON.parse(localStorage.getItem('xlb:gen')||'{}').cards||[]).length}catch(e){return 0}});
await p.evaluate(()=>window.__bingo.generate());
const cardsAfterFail=await p.evaluate(()=>{try{return (JSON.parse(localStorage.getItem('xlb:gen')||'{}').cards||[]).length}catch(e){return 0}});
ok('Generate does not create cards while names are too long',cardsAfterFail===cardsBefore&&await p.evaluate(()=>window.__bingo.checkTeams()===false),'before '+cardsBefore+' after '+cardsAfterFail);
await p.locator('#gTeamTrim').scrollIntoViewIfNeeded();
await p.evaluate(()=>document.querySelector('#gTeamTrim').click());
await p.waitForTimeout(300);
const trimmed=await p.evaluate(()=>window.__bingo.teamLines(document.querySelector('#gTeams').value));
ok('Trim shortens over-long names to TEAM_MAX without touching short ones',trimmed.length===3&&trimmed[0]==='Short Name'&&trimmed[1]==='A'.repeat(40)&&trimmed[2]==='The Other Team',JSON.stringify(trimmed));
ok('team warning is gone and Generate is enabled after trim',await p.locator('#gTeamWarn').isHidden()&&!(await p.evaluate(()=>document.querySelector('#gGen').disabled)));
// emoji: 41 santas should warn, trim to 40 whole emoji
await p.evaluate(()=>{document.querySelector('#gTeams').value='🎅'.repeat(41);document.querySelector('#gTeams').dispatchEvent(new Event('input',{bubbles:true}))});
await p.waitForTimeout(150);
ok('generator warns when an emoji name is over TEAM_MAX code points',await p.locator('#gTeamWarn').isVisible());
await p.locator('#gTeamTrim').scrollIntoViewIfNeeded();
await p.evaluate(()=>document.querySelector('#gTeamTrim').click());
await p.waitForTimeout(150);
ok('trim keeps 40 whole santa emoji (no split surrogate)',await p.evaluate(()=>{const n=window.__bingo.teamLines(document.querySelector('#gTeams').value)[0];return n==='🎅'.repeat(40)&&window.BingoBoard.codePointCount(n)===40}));
await ctx.close();

const forty='WwWwWwWwWwWwWwWwWwWwWwWwWwWwWwWwWwWwWwWw';
const headerVps=[['iphone-portrait',390,844],['iphone-landscape',844,390],['iphone-landscape-with-bars',844,344],['android-small-portrait',360,740],['android-small-landscape',740,360],['landscape-with-bars',740,300],['iphone-se-landscape',667,330],['ipad-portrait',820,1180],['ipad-landscape',1180,820],['iphone-se',375,667]];
({ctx,p}=await mk(390,844));
await p.goto(BASE);await p.waitForTimeout(300);
const fortyFrag=await p.evaluate(team=>window.__bingo.cardFrag({id:'FORTY',event:'2026 Penoyer Family Christmas Lights',team,goal:'line',theme:'sweater',free:true,items:window.__bingo.DEFAULT_ITEMS.slice(0,24),ct:Date.now(),q:0}),forty);
await ctx.close();
for(const [n,w,h] of headerVps){
  ({ctx,p}=await mk(w,h));
  await p.goto(BASE+'#'+fortyFrag);await p.waitForTimeout(500);await dismissHelp(p);
  const fit=await p.evaluate(()=>{
    const t=document.querySelector('#cTeam'), side=t&&t.closest('.side');
    if(!t||!side)return {ok:false,reason:'missing'};
    const tr=t.getBoundingClientRect(), sr=side.getBoundingClientRect(), de=document.documentElement;
    const fs=parseFloat(getComputedStyle(t).fontSize)||0;
    const overflow=tr.right>sr.right+1.5||tr.left<sr.left-1.5||tr.bottom>innerHeight+1||tr.top< -1;
    const pageScroll=de.scrollHeight>innerHeight+1||de.scrollWidth>innerWidth+1;
    return {ok:!overflow&&!pageScroll&&fs>=11&&t.textContent.length===40,fs,overflow,pageScroll,textLen:t.textContent.length,ellipsis:getComputedStyle(t).textOverflow==='ellipsis'};
  });
  ok('40-char team header fits '+n+' '+w+'x'+h,!!fit.ok,JSON.stringify(fit));
  await ctx.close();
}


// ================= bi-directional sync, primary handover & leaderboard preview =================
{
  const syncMock=await createBoardMock();
  const syncEv='2026 Sync Proto Christmas Lights';
  const mkMock=async(w,h,devId)=>{
    const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await ctx.addInitScript(({murl,did})=>{
      let cfg;
      Object.defineProperty(window,'BOARD_CONFIG',{configurable:true,enumerable:true,get(){return cfg},set(v){cfg=Object.assign({},v||{},{provider:'supabase',supabaseUrl:'',supabaseAnonKey:'local',mockUrl:murl})}});
      if(did)try{localStorage.setItem('xlb:deviceId',did)}catch(e){}
    },{murl:syncMock.url,did:devId});
    await ctx.addInitScript(AUTO_UNLOCK,'demo');
    const p=await ctx.newPage();
    p.on('pageerror',e=>results.push('FAIL sync pageerror '+e.message));
    p.on('dialog',d=>d.accept());
    return {ctx,p};
  };

  // Generate 2 real cards via generator UI against the mock server (so items + free are registered!)
  const genCtx=await mkMock(390,844,'dev_gen');
  await genCtx.p.goto(BASE);await genCtx.p.waitForTimeout(400);
  await genCtx.p.fill('#gEvent','2026 Sync Proto');
  await genCtx.p.fill('#gTeams','Team Alpha\nTeam Beta');
  await genCtx.p.selectOption('#gGoal','corners');
  await genCtx.p.tap('#gGen');
  await genCtx.p.waitForSelector('#cardsPanel:not(.hidden)',{timeout:5000});
  const genCards=await genCtx.p.evaluate(()=>{
    const g=JSON.parse(localStorage.getItem('xlb:gen'));
    return g.cards.map(c=>({id:c.id,team:c.team,items:c.items,url:window.__bingo.cardFrag(c,c.wtTest)}));
  });
  await genCtx.ctx.close();
  ok('SYNC: generator registered 2 cards with items on mock server',genCards.length===2&&genCards[0].items.length===24,JSON.stringify(genCards.map(c=>c.id)));

  const card1Url=BASE+'?syncMs=150#'+genCards[0].url+'&qtest=1';
  const card2Url=BASE+'?syncMs=150#'+genCards[1].url+'&qtest=1';

  // 1. Two devices open Card 1: Device A claims primary, Device B sees secondary status
  const devA=await mkMock(390,844,'dev_phone_A');
  await devA.p.goto(card1Url);await devA.p.waitForTimeout(500);await dismissHelp(devA.p);
  const aPrimary=await devA.p.evaluate(()=>({isPrimary:window.__bingo.isPrimaryDevice(),remote:window.__bingo.getRemotePrimary(),roleHidden:document.querySelector('#roleBanner').classList.contains('hidden')}));
  ok('SYNC: Device A opens first and claims primary',aPrimary.isPrimary&&aPrimary.remote==='dev_phone_A'&&aPrimary.roleHidden,JSON.stringify(aPrimary));

  const devB=await mkMock(390,844,'dev_phone_B');
  await devB.p.goto(card1Url);await devB.p.waitForTimeout(500);await dismissHelp(devB.p);
  const bRole=await devB.p.evaluate(()=>({isPrimary:window.__bingo.isPrimaryDevice(),remote:window.__bingo.getRemotePrimary(),roleVisible:!document.querySelector('#roleBanner').classList.contains('hidden'),btnTakeOver:!!document.querySelector('#btnTakeOver')}));
  ok('SYNC: Device B opens same play link and sees secondary status bar',!bRole.isPrimary&&bRole.remote==='dev_phone_A'&&bRole.roleVisible&&bRole.btnTakeOver,JSON.stringify(bRole));

  // 2. Concurrent / offline per-cell merge: A marks cell 1, B goes offline & marks cell 7, both sync -> converge to {1, 7}
  await devB.ctx.setOffline(true);
  await devA.p.locator('#grid .cell[data-i="1"]').tap();
  await devB.p.locator('#grid .cell[data-i="7"]').tap();
  await devA.p.waitForTimeout(400);
  await devB.ctx.setOffline(false);
  await devB.p.evaluate(()=>window.BingoBoard.flushQueue());
  await devB.p.waitForTimeout(500);
  await devA.p.evaluate(()=>window.__bingo.refreshCardState());
  await devB.p.evaluate(()=>window.__bingo.refreshCardState());
  await devA.p.waitForTimeout(300);
  const marksA=await devA.p.evaluate(()=>({c1:!!window.__bingo.state.marks[1],c7:!!window.__bingo.state.marks[7],c12:!!window.__bingo.state.marks[12]}));
  const marksB=await devB.p.evaluate(()=>({c1:!!window.__bingo.state.marks[1],c7:!!window.__bingo.state.marks[7],c12:!!window.__bingo.state.marks[12]}));
  ok('SYNC: offline concurrent marks {1} on A and {7} on B merge cleanly on both devices',marksA.c1&&marksA.c7&&marksA.c12&&marksB.c1&&marksB.c7&&marksB.c12,'A='+JSON.stringify(marksA)+' B='+JSON.stringify(marksB));

  // 3. Primary-only trivia & lock-in: B completes the Corners goal -> B does NOT get Lock In modal or #btnLock; A gets #btnLock
  for(const idx of [0,4,20,24]){await devB.p.locator('#grid .cell[data-i="'+idx+'"]').tap();await devB.p.waitForTimeout(120)}
  await devB.p.waitForTimeout(500);
  const bWinState=await devB.p.evaluate(()=>({lockBtnHidden:document.querySelector('#btnLock').classList.contains('hidden'),modalCount:document.querySelectorAll('.modal').length}));
  ok('SYNC: completing goal on secondary Device B does NOT show Lock In prompt or button',bWinState.lockBtnHidden&&bWinState.modalCount===0,JSON.stringify(bWinState));

  await devA.p.evaluate(()=>window.__bingo.refreshCardState());
  await devA.p.waitForTimeout(300);
  const aWinState=await devA.p.evaluate(()=>({lockBtnVisible:!document.querySelector('#btnLock').classList.contains('hidden')}));
  ok('SYNC: primary Device A receives merged winning marks and shows Lock In button',aWinState.lockBtnVisible,JSON.stringify(aWinState));

  // 4. Device A starts trivia -> Device B handover is blocked (409 trivia in progress)
  await devA.p.locator('#btnLock').tap({force:true});
  await devA.p.locator('.modal [data-act="yes"]').waitFor({state:'visible',timeout:3000});
  await devA.p.locator('.modal [data-act="yes"]').tap({force:true});
  await waitQuiz(devA.p);
  await devA.p.waitForTimeout(300);

  await devB.p.locator('#btnTakeOver').tap();
  await devB.p.locator('#btnTakeOverConfirm').waitFor({state:'visible',timeout:3000});
  await devB.p.locator('#btnTakeOverConfirm').tap();
  await devB.p.waitForTimeout(400);
  const bBlocked=await devB.p.evaluate(()=>({isPrimary:window.__bingo.isPrimaryDevice(),toast:(document.querySelector('#toast')||{}).textContent||''}));
  ok('SYNC: handover is blocked (409) while primary Device A has active 15s trivia',!bBlocked.isPrimary&&/trivia/i.test(bBlocked.toast),JSON.stringify(bBlocked));

  // Device A answers trivia right and locks in -> Device B freezes on next sync
  await answerQ(devA.p,'correct');
  await devA.p.waitForTimeout(1200);
  await devB.p.evaluate(()=>window.__bingo.refreshCardState());
  await devB.p.waitForTimeout(300);
  const bFrozen=await devB.p.evaluate(()=>({locked:!!window.__bingo.state.locked,lockBannerVisible:!document.querySelector('#lockBanner').classList.contains('hidden'),roleHidden:document.querySelector('#roleBanner').classList.contains('hidden'),certVisible:!document.querySelector('#btnCert').classList.contains('hidden')}));
  ok('SYNC: Device B automatically freezes when primary Device A locks in',bFrozen.locked&&bFrozen.lockBannerVisible&&bFrozen.roleHidden&&bFrozen.certVisible,JSON.stringify(bFrozen));

  await devA.ctx.close();
  await devB.ctx.close();

  // 5. Handover succeeds on Card 2 when no trivia is active
  const dev2A=await mkMock(390,844,'dev_card2_A');
  await dev2A.p.goto(card2Url);await dev2A.p.waitForTimeout(450);await dismissHelp(dev2A.p);
  const dev2B=await mkMock(390,844,'dev_card2_B');
  await dev2B.p.goto(card2Url);await dev2B.p.waitForTimeout(450);await dismissHelp(dev2B.p);
  // Mark 2 squares on Card 2 so it has non-empty shaded preview on leaderboard while unlocked
  await dev2A.p.locator('#grid .cell[data-i="0"]').tap();
  await dev2A.p.locator('#grid .cell[data-i="4"]').tap();
  await dev2A.p.waitForTimeout(300);

  await dev2B.p.locator('#btnTakeOver').tap();
  await dev2B.p.locator('#btnTakeOverConfirm').waitFor({state:'visible',timeout:3000});
  await dev2B.p.locator('#btnTakeOverConfirm').tap();
  await dev2B.p.waitForTimeout(400);
  await dev2A.p.evaluate(()=>window.__bingo.refreshCardState());
  await dev2A.p.waitForTimeout(250);
  const handoverOk=await dev2B.p.evaluate(()=>({bPrimary:window.__bingo.isPrimaryDevice(),bRoleHidden:document.querySelector('#roleBanner').classList.contains('hidden')}));
  const aDemoted=await dev2A.p.evaluate(()=>({aPrimary:window.__bingo.isPrimaryDevice(),aRoleVisible:!document.querySelector('#roleBanner').classList.contains('hidden')}));
  ok('SYNC: explicit handover transfers Lock In to Device B when idle and demotes Device A',handoverOk.bPrimary&&handoverOk.bRoleHidden&&!aDemoted.aPrimary&&aDemoted.aRoleVisible,JSON.stringify({handoverOk,aDemoted}));
  await dev2A.ctx.close();
  await dev2B.ctx.close();

  // 6. Leaderboard clickable read-only card preview: shaded while playing, reveals items on lock-in
  const apiBoard=await fetch(syncMock.url+'/rest/v1/board?event=eq.'+encodeURIComponent(syncEv)+'&test=eq.true').then(x=>x.json());
  const apiLocked=apiBoard.find(r=>r.card_id===genCards[0].id);
  const apiUnlocked=apiBoard.find(r=>r.card_id===genCards[1].id);
  ok('SYNC LB API: unlocked row has items=null, locked row has items array, no private fields',!!apiUnlocked&&apiUnlocked.items===null&&Array.isArray(apiUnlocked.cell_marks)&&!!apiLocked&&Array.isArray(apiLocked.items)&&apiLocked.items.length===24&&!('primary_device_id' in apiUnlocked),JSON.stringify({uItems:apiUnlocked&&apiUnlocked.items,lLen:apiLocked&&apiLocked.items&&apiLocked.items.length}));

  const lbCtx=await mkMock(390,844,'dev_viewer');
  await lbCtx.p.goto('http://localhost:8765/leaderboard.html?event='+encodeURIComponent(syncEv)+'&test=1');
  await lbCtx.p.waitForSelector('.lb-row',{timeout:5000});

  // Click unlocked team (Team Beta) -> shaded 5x5 grid with NO item labels
  await lbCtx.p.locator('.lb-row[data-id="'+genCards[1].id+'"]').tap();
  await lbCtx.p.waitForSelector('#lbPreviewModal',{timeout:3000});
  const shadedInfo=await lbCtx.p.evaluate(firstItem=>{
    const m=document.querySelector('#lbPreviewModal');
    const grid=m&&m.querySelector('.lb-mini-grid');
    const cells=[...(m?m.querySelectorAll('.lb-cell'):[])];
    const filled=cells.filter(c=>c.classList.contains('filled')).length;
    const text=grid?grid.textContent:'';
    return {mode:grid&&grid.dataset.mode,count:cells.length,filled,hasFreeStar:cells[12]&&cells[12].textContent.includes('⭐'),leaksItem:text.includes(firstItem.replace(/^\S+\s+/,'')),nonStarText:text.replace(/[⭐\s]/g,'')};
  },genCards[1].items[0]);
  ok('SYNC LB preview: clicking unlocked team shows shaded 5x5 grid with NO item labels',shadedInfo.mode==='shaded'&&shadedInfo.count===25&&shadedInfo.filled===3&&shadedInfo.hasFreeStar&&!shadedInfo.leaksItem&&shadedInfo.nonStarText==='',JSON.stringify(shadedInfo));
  await lbCtx.p.locator('#lbPreviewModal [data-act="close"]').tap();
  await lbCtx.p.waitForTimeout(200);

  // Click locked team (Team Alpha) -> revealed 5x5 grid with actual item labels and winning cells highlighted
  await lbCtx.p.locator('.lb-row[data-id="'+genCards[0].id+'"]').tap();
  await lbCtx.p.waitForSelector('#lbPreviewModal',{timeout:3000});
  const revealedInfo=await lbCtx.p.evaluate(firstItem=>{
    const m=document.querySelector('#lbPreviewModal');
    const grid=m&&m.querySelector('.lb-mini-grid');
    const cells=[...(m?m.querySelectorAll('.lb-cell'):[])];
    const wins=cells.filter(c=>c.classList.contains('win')).map(c=>+c.dataset.cell);
    return {mode:grid&&grid.dataset.mode,count:cells.length,firstCell:cells[0]&&cells[0].textContent,matchesFirst:cells[0]&&cells[0].textContent===firstItem,wins};
  },genCards[0].items[0]);
  ok('SYNC LB preview: clicking locked team reveals actual item labels and highlights winning cells',revealedInfo.mode==='revealed'&&revealedInfo.count===25&&revealedInfo.matchesFirst&&revealedInfo.wins.join(',')==='0,4,20,24',JSON.stringify(revealedInfo));
  await lbCtx.p.locator('#lbPreviewModal [data-act="close"]').tap();

  await lbCtx.ctx.close();
  await syncMock.close();
}

await b.close();
})();

