/* Live test against the real Supabase project.
   Not part of the default e2e suite (those force demo mode).
   Always uses &qtest=1 dummy questions.
   Requires BINGO_ADMIN_PW in the environment (or /tmp/bingo-admin.env).
   The plaintext password must never be written to the repo, logs, or results. */
const {chromium} = require('playwright');
const fs = require('fs');
const crypto = require('crypto');
const cfg = require('../board-config.js');
const BASE = 'http://localhost:8765/index.html';
const EVENT_INPUT = '2026 Live Verify Family';
const EVENT = '2026 Live Verify Family Christmas Lights';
const EVENT_OTHER = '2026 Other Live Event Christmas Lights';
const TEAM_A = 'Live Alpha';
const TEAM_B = 'Live Bravo';
const results = [];
const ok = (name, cond, extra) => {
  results.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) console.error('FAIL', name, extra || '');
  else console.log('PASS', name, extra || '');
};
const restHeaders = {
  apikey: cfg.supabaseAnonKey,
  Authorization: 'Bearer ' + cfg.supabaseAnonKey
};
function restUrl(path) {
  return String(cfg.supabaseUrl).replace(/\/$/, '') + path;
}
function loadAdminPw() {
  if (process.env.BINGO_ADMIN_PW) return process.env.BINGO_ADMIN_PW;
  try {
    const t = fs.readFileSync('/tmp/bingo-admin.env', 'utf8');
    const m = t.match(/^BINGO_ADMIN_PW=(.*)$/m);
    if (m) return m[1].replace(/^['"]|['"]$/g, '');
  } catch (e) {}
  return '';
}
const ADMIN = loadAdminPw();
function mint() { return crypto.randomBytes(16).toString('hex'); }
function secMs(n) { return Math.floor(Number(n) / 1000) * 1000; }
async function rpc(name, body, preferMinimal) {
  const headers = Object.assign({'Content-Type': 'application/json'}, restHeaders);
  if (preferMinimal) headers.Prefer = 'return=minimal';
  const r = await fetch(restUrl('/rest/v1/rpc/' + name), {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });
  const text = await r.text();
  return {status: r.status, ok: r.ok, text};
}
async function listBoard(test, event) {
  const ev = event || EVENT;
  const u = restUrl(
    '/rest/v1/board?event=eq.' + encodeURIComponent(ev) +
    '&test=eq.' + (test ? 'true' : 'false') +
    '&select=card_id,team,goal,needed,marked,locked,lock_ms,updated_ms,theme,test,received_at'
  );
  const r = await fetch(u, {headers: restHeaders});
  const t = await r.text();
  if (!r.ok) throw new Error('list failed ' + r.status + ' ' + t);
  return JSON.parse(t);
}
async function listAll() {
  const r = await fetch(restUrl('/rest/v1/board?select=card_id,event,team,test'), {headers: restHeaders});
  const t = await r.text();
  if (!r.ok) throw new Error('list all failed ' + r.status + ' ' + t);
  return JSON.parse(t);
}
async function waitRow(pred, label, timeout) {
  const ms = timeout || 12000;
  const start = Date.now();
  let last = [];
  while (Date.now() - start < ms) {
    last = await listBoard(true);
    if (pred(last)) return last;
    await new Promise(r => setTimeout(r, 350));
  }
  throw new Error(label + ' timed out last=' + JSON.stringify(last));
}
function rowFor(rows, team) {
  return (rows || []).find(r => r.team === team);
}
/* report_card takes only payload + write token. Never send the password. */
async function report(payload, wt) {
  const body = {payload, wt};
  if (Object.prototype.hasOwnProperty.call(body, 'p_pw') || Object.prototype.hasOwnProperty.call(body, 'password')) {
    throw new Error('report must not include a password field');
  }
  return rpc('report_card', body, true);
}
function payloadFor(id, team, extra) {
  return Object.assign({
    id, team, event: EVENT, goal: 'line', needed: 4, marked: 2,
    locked: false, updatedMs: secMs(Date.now()), theme: 'sweater', test: true
  }, extra || {});
}
const dismissHelp = async p => {
  const okb = p.locator('.modal [data-act=ok]');
  try { await okb.waitFor({state: 'visible', timeout: 1500}); await okb.tap({force: true}); await p.waitForTimeout(200); } catch (e) {}
  await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => {
    if (!m.querySelector('#quizBox') && !m.querySelector('.cert') && !m.querySelector('.humbugcard') && !m.querySelector('#gEraseYes') && !m.querySelector('#gEraseType')) m.remove();
  }));
};
const waitQuiz = async p => { await p.waitForSelector('#quizBox', {timeout: 8000}); };
const answerQ = async (p, which) => {
  await waitQuiz(p);
  const dummy = await p.locator('#qText').textContent();
  ok('trivia uses dummy test-mode question only', /^TEST(?: \d+)?:/.test(dummy || ''), dummy);
  if (which === 'correct') await p.locator('.qopt[data-ok="1"]').tap({force: true});
  else await p.locator('.qopt[data-ok="0"]:not(.elim)').first().tap({force: true});
};
const confirmLock = async p => {
  const y = p.locator('.modal [data-act=yes]');
  await y.waitFor({state: 'attached', timeout: 5000});
  await y.tap({force: true});
};
const tapCell = async (p, i) => {
  await p.locator(`#grid .cell[data-i="${i}"]`).tap({force: true});
};

(async () => {
  if (cfg.provider !== 'supabase' || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    throw new Error('board-config.js is not set to supabase');
  }
  if (!ADMIN) throw new Error('BINGO_ADMIN_PW is not set (export it or put it in /tmp/bingo-admin.env)');

  // Wrong password is rejected on every password-gated RPC.
  const bad = await rpc('verify_admin', {p_pw: 'not-the-password'});
  ok('verify_admin rejects a wrong password', !bad.ok && (bad.status === 401 || bad.status === 403), 'status ' + bad.status);
  const badReg = await rpc('register_cards', {p_payload: {event: EVENT, cards: []}, p_pw: 'not-the-password'});
  ok('register_cards rejects a wrong password', !badReg.ok && (badReg.status === 401 || badReg.status === 403), 'status ' + badReg.status);
  const badWipe = await rpc('wipe_all', {p_pw: 'not-the-password'});
  ok('wipe_all rejects a wrong password', !badWipe.ok && (badWipe.status === 401 || badWipe.status === 403), 'status ' + badWipe.status);

  const wiped = await rpc('wipe_all', {p_pw: ADMIN});
  ok('wipe_all with the real password succeeds at start', wiped.ok, 'status ' + wiped.status + ' ' + wiped.text.slice(0, 120));
  ok('database is empty after wipe-all', (await listAll()).length === 0, 'n=' + (await listAll()).length);

  const b = await chromium.launch();
  const mk = async (w, h) => {
    const ctx = await b.newContext({
      viewport: {width: w, height: h},
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => results.push('FAIL pageerror ' + e.message));
    p.on('dialog', d => d.accept());
    return {ctx, p};
  };

  // --- generate two test-mode cards through the password-gated UI ---
  let {ctx: genCtx, p: gen} = await mk(390, 844);
  await gen.goto(BASE);
  await gen.waitForTimeout(500);
  ok('live generator shows the password gate', await gen.locator('#gPw').isVisible());
  await gen.fill('#gPw', ADMIN);
  await gen.locator('#gPwGo').click();
  await gen.waitForTimeout(800);
  ok('live generator unlocks with the env password', await gen.locator('#gGen').isVisible());
  await gen.fill('#gBase', 'http://localhost:8765/index.html');
  await gen.fill('#gEvent', EVENT_INPUT);
  await gen.fill('#gTeams', TEAM_A + '\n' + TEAM_B);
  await gen.selectOption('#gGoal', 'corners');
  await gen.locator('#gGen').tap();
  await gen.waitForTimeout(1500);
  const cards = await gen.evaluate(() => {
    const G = JSON.parse(localStorage.getItem('xlb:gen') || '{}');
    return (G.cards || []).map(c => ({
      id: c.id, team: c.team, event: c.event, goal: c.goal,
      wt: c.wt, wtTest: c.wtTest,
      fragLive: window.__bingo.cardFrag(c, c.wt),
      fragTest: window.__bingo.cardFrag(c, c.wtTest)
    }));
  });
  ok('generator created two cards in the verify event', cards.length === 2 && cards.every(c => c.event === EVENT), JSON.stringify(cards.map(c => c.team + ' ' + c.id + ' ' + c.event)));
  const cardA = cards.find(c => c.team === TEAM_A);
  const cardB = cards.find(c => c.team === TEAM_B);
  ok('both named teams were generated', !!(cardA && cardB));
  ok('each card has distinct 32-hex live and test write tokens', !!(cardA && cardB)
    && /^[0-9a-f]{32}$/.test(cardA.wt) && /^[0-9a-f]{32}$/.test(cardA.wtTest)
    && /^[0-9a-f]{32}$/.test(cardB.wt) && /^[0-9a-f]{32}$/.test(cardB.wtTest)
    && cardA.wt !== cardA.wtTest && cardB.wt !== cardB.wtTest
    && cardA.wt !== cardB.wt && cardA.wtTest !== cardB.wtTest);
  const urlA = BASE + '#' + cardA.fragTest + '&qtest=1';
  const urlB = BASE + '#' + cardB.fragTest + '&qtest=1';

  const testRows0 = await listBoard(true);
  const liveRows0 = await listBoard(false);
  ok('register created test-board stubs for both cards', !!(rowFor(testRows0, TEAM_A) && rowFor(testRows0, TEAM_B)), JSON.stringify(testRows0));
  ok('register created live-board stubs for both cards (no test play yet)', !!(rowFor(liveRows0, TEAM_A) && rowFor(liveRows0, TEAM_B)) && liveRows0.every(r => r.locked === false), JSON.stringify(liveRows0));

  // A registered card can report with only its write token — no password in the body.
  const noPw = await report(payloadFor(cardA.id, TEAM_A, {goal: 'corners', needed: 3, marked: 2, updatedMs: secMs(Date.now())}), cardA.wtTest);
  ok('a card reports successfully with no password, only its write token', noPw.ok && (noPw.status === 204 || noPw.status === 200), 'status ' + noPw.status + ' ' + noPw.text.slice(0, 160));
  const afterNoPw = await listBoard(true);
  ok('the no-password report updated the registered test row', rowFor(afterNoPw, TEAM_A) && rowFor(afterNoPw, TEAM_A).marked === 2, JSON.stringify(rowFor(afterNoPw, TEAM_A)));

  const unreg = await report(payloadFor('GHOST1', 'Ghost Team'), mint());
  ok('unregistered card report is rejected', !unreg.ok && (unreg.status === 401 || unreg.status === 403), 'status ' + unreg.status);
  const forged = await report(payloadFor(cardA.id, TEAM_A, {goal: 'corners', marked: 9, needed: 0, updatedMs: secMs(Date.now() + 1000)}), mint());
  ok('forged write token is rejected', !forged.ok && (forged.status === 401 || forged.status === 403), 'status ' + forged.status);
  const crossTok = await report(payloadFor(cardA.id, TEAM_A, {goal: 'corners', marked: 9, needed: 0, updatedMs: secMs(Date.now() + 2000)}), cardB.wtTest);
  ok("cross-card write token is rejected", !crossTok.ok && (crossTok.status === 401 || crossTok.status === 403), 'status ' + crossTok.status);
  const liveTokOnTest = await report(payloadFor(cardA.id, TEAM_A, {goal: 'corners', marked: 9, needed: 0, updatedMs: secMs(Date.now() + 3000)}), cardA.wt);
  ok('live write token is rejected on the test-board row', !liveTokOnTest.ok && (liveTokOnTest.status === 401 || liveTokOnTest.status === 403), 'status ' + liveTokOnTest.status);
  const crossEv = await report(payloadFor(cardA.id, TEAM_A, {event: EVENT_OTHER, goal: 'corners', marked: 3, needed: 1, updatedMs: secMs(Date.now() + 4000)}), cardA.wtTest);
  ok('cross-event report is rejected', !crossEv.ok && (crossEv.status === 401 || crossEv.status === 403), 'status ' + crossEv.status);

  const zeroLock = await report(payloadFor(cardB.id, TEAM_B, {goal: 'corners', needed: 0, marked: 5, locked: true, lockMs: 0, updatedMs: secMs(Date.now())}), cardB.wtTest);
  ok('null/zero lock time is rejected', !zeroLock.ok && (zeroLock.status === 400 || zeroLock.status === 422), 'status ' + zeroLock.status + ' ' + zeroLock.text.slice(0, 160));
  const nullLock = await report(payloadFor(cardB.id, TEAM_B, {goal: 'corners', needed: 0, marked: 5, locked: true, lockMs: null, updatedMs: secMs(Date.now())}), cardB.wtTest);
  ok('missing lock time on a locked report is rejected', !nullLock.ok && (nullLock.status === 400 || nullLock.status === 422), 'status ' + nullLock.status);

  // Play on the cards (test mode only), then ranking + lock rules.
  const pageA = await mk(390, 844);
  const pageB = await mk(390, 844);

  await pageA.p.goto(urlA);
  await pageA.p.waitForTimeout(700);
  await dismissHelp(pageA.p);
  ok('team A opened in test mode', /qtest=1/.test(await pageA.p.evaluate(() => location.hash)));
  const wkA = await pageA.p.evaluate(() => window.__bingo.boardWriteKey());
  ok('team A reports with its 32-hex test write token and no password', /^[0-9a-f]{32}$/.test(wkA) && wkA === cardA.wtTest, 'len=' + (wkA || '').length);

  let rows = await waitRow(r => rowFor(r, TEAM_A), 'team A initial report');
  let a0 = rowFor(rows, TEAM_A);
  ok('opening the test card reported a row for Live Alpha', !!(a0 && a0.card_id === cardA.id && a0.test === true && a0.locked === false), JSON.stringify(a0));
  const marked0 = a0.marked;
  const needed0 = a0.needed;
  const updated0 = a0.updated_ms;

  await tapCell(pageA.p, 0);
  await pageA.p.waitForTimeout(200);
  rows = await waitRow(r => rowFor(r, TEAM_A) && rowFor(r, TEAM_A).marked === marked0 + 1 && rowFor(r, TEAM_A).updated_ms !== updated0, 'team A after tap');
  let a1 = rowFor(rows, TEAM_A);
  ok('tapping a square updated marked and needed for Live Alpha', a1.marked === marked0 + 1 && a1.needed === needed0 - 1, JSON.stringify({before: a0, after: a1}));

  await pageA.p.waitForTimeout(500);
  await tapCell(pageA.p, 0);
  await pageA.p.waitForTimeout(80);
  await tapCell(pageA.p, 0);
  await pageA.p.waitForTimeout(200);
  rows = await waitRow(r => rowFor(r, TEAM_A) && rowFor(r, TEAM_A).marked === marked0 && rowFor(r, TEAM_A).updated_ms !== a1.updated_ms, 'team A after untap');
  let a2 = rowFor(rows, TEAM_A);
  ok('untapping the square rolled the report back', a2.marked === marked0 && a2.needed === needed0 && a2.locked === false, JSON.stringify(a2));

  await tapCell(pageA.p, 0);
  await pageA.p.waitForTimeout(150);
  await tapCell(pageA.p, 4);
  rows = await waitRow(r => rowFor(r, TEAM_A) && rowFor(r, TEAM_A).marked === marked0 + 2, 'team A two corners');
  ok('Live Alpha sits at two corners marked, not locked', rowFor(rows, TEAM_A).needed === needed0 - 2 && rowFor(rows, TEAM_A).locked === false);

  await pageB.p.goto(urlB);
  await pageB.p.waitForTimeout(700);
  await dismissHelp(pageB.p);
  const wkB = await pageB.p.evaluate(() => window.__bingo.boardWriteKey());
  ok('team B has a 32-hex write token distinct from A', /^[0-9a-f]{32}$/.test(wkB) && wkB === cardB.wtTest && wkB !== wkA, 'same=' + (wkB === wkA));
  rows = await waitRow(r => rowFor(r, TEAM_B), 'team B initial report');
  let b0 = rowFor(rows, TEAM_B);
  ok('opening the test card reported a row for Live Bravo', !!(b0 && b0.card_id === cardB.id && b0.test === true && b0.locked === false), JSON.stringify(b0));

  for (const i of [0, 4, 20, 24]) {
    await tapCell(pageB.p, i);
    await pageB.p.waitForTimeout(200);
  }
  rows = await waitRow(r => rowFor(r, TEAM_B) && rowFor(r, TEAM_B).needed === 0, 'team B completed corners');
  ok('Live Bravo reached needed=0 after four corners', rowFor(rows, TEAM_B).needed === 0 && rowFor(rows, TEAM_B).locked === false, JSON.stringify(rowFor(rows, TEAM_B)));

  await confirmLock(pageB.p);
  await answerQ(pageB.p, 'wrong');
  await pageB.p.waitForTimeout(2200);
  rows = await waitRow(r => rowFor(r, TEAM_B) && rowFor(r, TEAM_B).needed >= 1 && rowFor(r, TEAM_B).locked === false, 'team B after failed trivia swap');
  let bSwap = rowFor(rows, TEAM_B);
  ok('failed trivia swapped a square and reported needed>=1, still unlocked', bSwap.needed >= 1 && bSwap.locked === false, JSON.stringify(bSwap));
  ok('swap report shows fewer marked squares than a completed corners card', bSwap.marked < b0.marked + 4, 'marked=' + bSwap.marked + ' needed=' + bSwap.needed);

  const missing = await pageB.p.evaluate(() => {
    const marks = window.__bingo.state.marks;
    return [0, 4, 20, 24].find(i => !marks[i]);
  });
  ok('after the swap, one corner is unmarked', missing === 0 || missing === 4 || missing === 20 || missing === 24, 'missing=' + missing);
  if (missing != null) {
    await tapCell(pageB.p, missing);
    await pageB.p.waitForTimeout(300);
  }
  rows = await waitRow(r => rowFor(r, TEAM_B) && rowFor(r, TEAM_B).needed === 0, 'team B re-completed corners');
  await confirmLock(pageB.p);
  await answerQ(pageB.p, 'correct');
  await pageB.p.waitForTimeout(500);
  rows = await waitRow(r => rowFor(r, TEAM_B) && rowFor(r, TEAM_B).locked === true, 'team B lock-in report');
  let bLock = rowFor(rows, TEAM_B);
  ok('correct trivia locked Live Bravo and sent lock_ms', !!(bLock && bLock.locked === true && bLock.needed === 0 && bLock.lock_ms > 0), JSON.stringify(bLock));
  const lockedOnCard = await pageB.p.evaluate(() => !!(window.__bingo.state.locked && window.__bingo.state.locked.ms));
  ok('card UI is locked after a correct answer', lockedOnCard);

  // Lock / monotonic rules on a dedicated event so earlier play reports
  // do not trip the per-card rate limit before the assertion can run.
  const LOCK_EVENT = '2026 Lock Rules Family Christmas Lights';
  const lockId = 'LOCK01', lockWt = mint(), lockWtT = mint();
  const lockReg = await rpc('register_cards', {p_payload: {event: LOCK_EVENT, cards: [
    {id: lockId, team: 'Lock Rules', goal: 'line', needed: 0, marked: 5, wt: lockWt, wtTest: lockWtT}
  ]}, p_pw: ADMIN});
  ok('lock-rules event registered', lockReg.ok, 'status ' + lockReg.status);
  const lockMs = secMs(Date.now());
  const lockOk = await report({
    id: lockId, team: 'Lock Rules', event: LOCK_EVENT, goal: 'line', needed: 0, marked: 5,
    locked: true, lockMs, updatedMs: lockMs, theme: 'sweater', test: true
  }, lockWtT);
  ok('lock-rules card locks with a valid client lock time', lockOk.ok, 'status ' + lockOk.status + ' ' + lockOk.text.slice(0, 160));
  const unlockTry = await report({
    id: lockId, team: 'Lock Rules', event: LOCK_EVENT, goal: 'line', needed: 0, marked: 5,
    locked: false, lockMs: null, updatedMs: lockMs + 1000, theme: 'sweater', test: true
  }, lockWtT);
  ok('a report cannot unlock a locked card', !unlockTry.ok && (unlockTry.status === 400 || unlockTry.status === 422), 'status ' + unlockTry.status + ' ' + unlockTry.text.slice(0, 160));
  const moveLock = await report({
    id: lockId, team: 'Lock Rules', event: LOCK_EVENT, goal: 'line', needed: 0, marked: 5,
    locked: true, lockMs: lockMs + 60000, updatedMs: lockMs + 2000, theme: 'sweater', test: true
  }, lockWtT);
  ok('a report cannot change a lock time', !moveLock.ok && (moveLock.status === 400 || moveLock.status === 422), 'status ' + moveLock.status);
  const backdated = await report({
    id: lockId, team: 'Lock Rules', event: LOCK_EVENT, goal: 'line', needed: 0, marked: 5,
    locked: true, lockMs, updatedMs: lockMs - 5000, theme: 'sweater', test: true
  }, lockWtT);
  ok('a backdated updated_ms is rejected', !backdated.ok && (backdated.status === 400 || backdated.status === 422), 'status ' + backdated.status);
  const lockRows = await listBoard(true, LOCK_EVENT);
  const lockRow = lockRows.find(r => r.card_id === lockId);
  ok('rejected unlock/move/backdate did not change the stored lock', !!(lockRow && lockRow.locked === true && lockRow.lock_ms === lockMs), JSON.stringify(lockRow));

  const evQ = encodeURIComponent(EVENT);
  const boardPage = await mk(390, 844);
  await boardPage.p.goto('http://localhost:8765/leaderboard.html?event=' + evQ + '&test=1');
  await boardPage.p.waitForTimeout(1500);
  const testUi = await boardPage.p.evaluate(() => {
    const flags = (document.querySelector('#lbFlags') || {}).innerText || '';
    const rows = [...document.querySelectorAll('.lb-row')].map(el => ({
      team: (el.querySelector('.lb-team') || {}).textContent || '',
      rank: +el.dataset.rank,
      locked: el.classList.contains('locked'),
      lockLine: el.innerText
    }));
    return {flags, rows, demo: /DEMO MODE/.test(flags), test: /TEST BOARD/.test(flags)};
  });
  ok('test board is labeled TEST BOARD and is not demo mode', testUi.test && !testUi.demo, JSON.stringify({flags: testUi.flags, rows: testUi.rows}));
  ok('test board lists both live-verify teams', testUi.rows.some(r => r.team.includes(TEAM_A)) && testUi.rows.some(r => r.team.includes(TEAM_B)), JSON.stringify(testUi.rows));
  const rankB = testUi.rows.find(r => r.team.includes(TEAM_B));
  const rankA = testUi.rows.find(r => r.team.includes(TEAM_A));
  ok('locked Live Bravo ranks ahead of unlocked Live Alpha', !!(rankB && rankA && rankB.locked && !rankA.locked && rankB.rank === 1 && rankA.rank === 2), JSON.stringify(testUi.rows));
  ok('test board lock time is 24-hour to the second with no AM/PM', !!(rankB && /\d{2}:\d{2}:\d{2}/.test(rankB.lockLine) && !/AM|PM/.test(rankB.lockLine)), rankB && rankB.lockLine);

  const liveBoard = await mk(390, 844);
  await liveBoard.p.goto('http://localhost:8765/leaderboard.html?event=' + evQ);
  await liveBoard.p.waitForTimeout(1500);
  const liveUi = await liveBoard.p.evaluate(() => {
    const flags = (document.querySelector('#lbFlags') || {}).innerText || '';
    const teams = [...document.querySelectorAll('.lb-team')].map(el => el.textContent);
    return {flags, teams, test: /TEST BOARD/.test(flags), demo: /DEMO MODE/.test(flags)};
  });
  ok('real event board is not the test board and not demo mode', !liveUi.test && !liveUi.demo, liveUi.flags);
  ok('real event board shows the registered live stubs, not the test-mode lock', liveUi.teams.some(t => t.includes(TEAM_A)) && liveUi.teams.some(t => t.includes(TEAM_B)) && !liveUi.teams.some(t => /🧪/.test(t)), JSON.stringify(liveUi.teams));
  const liveRows = await listBoard(false);
  ok('REST live board stubs are unlocked (test play did not leak)', liveRows.every(r => r.team !== TEAM_A && r.team !== TEAM_B ? true : r.locked === false), JSON.stringify(liveRows));

  const boardStar = await fetch(restUrl('/rest/v1/board?event=eq.' + encodeURIComponent(EVENT) + '&test=eq.true&select=*'), {headers: restHeaders});
  const boardBody = await boardStar.text();
  ok('board JSON does not contain write tokens or hash columns', boardStar.ok
    && boardBody.indexOf(cardA.wt) < 0 && boardBody.indexOf(cardA.wtTest) < 0
    && boardBody.indexOf(cardB.wt) < 0 && boardBody.indexOf(cardB.wtTest) < 0
    && !/"wk"\s*:/.test(boardBody) && !/"wt"\s*:/.test(boardBody)
    && !/"wt_hash"/.test(boardBody) && !/"org_key_hash"/.test(boardBody), 'status ' + boardStar.status);
  const wkCol = await fetch(restUrl('/rest/v1/board?select=wk'), {headers: restHeaders});
  ok('board view has no wk column', wkCol.status >= 400, 'status ' + wkCol.status);
  const reportsRead = await fetch(restUrl('/rest/v1/reports?select=card_id,wt_hash'), {headers: restHeaders});
  const reportsBody = await reportsRead.text();
  ok('direct reports table read is denied', reportsRead.status >= 400 && reportsBody.indexOf(cardA.wt) < 0, 'status ' + reportsRead.status);

  // Rate limit on a dedicated event so register does not wipe A/B mid-test.
  const rateId = 'RATE01', rateWt = mint(), rateWtT = mint();
  const RATE_EVENT = '2026 Rate Limit Family Christmas Lights';
  const rateReg2 = await rpc('register_cards', {p_payload: {event: RATE_EVENT, cards: [
    {id: rateId, team: 'Rate Limit', goal: 'line', needed: 5, marked: 1, wt: rateWt, wtTest: rateWtT}
  ]}, p_pw: ADMIN});
  ok('rate-limit event registered', rateReg2.ok, 'status ' + rateReg2.status + ' ' + rateReg2.text.slice(0, 120));
  let lastRate = {status: 0};
  for (let i = 0; i < 9; i++) {
    lastRate = await report({
      id: rateId, team: 'Rate Limit', event: RATE_EVENT, goal: 'line', needed: 5,
      marked: 1, locked: false, updatedMs: secMs(Date.now()) + i * 1000, theme: 'sweater', test: true
    }, rateWtT);
    if (i < 8 && !lastRate.ok) {
      ok('rate-limit write ' + (i + 1) + ' should succeed', false, 'status ' + lastRate.status + ' ' + lastRate.text.slice(0, 160));
      break;
    }
  }
  ok('ninth write in 10 seconds is rate-limited', lastRate.status === 429 || /rate limited/i.test(lastRate.text), 'status ' + lastRate.status + ' ' + lastRate.text.slice(0, 160));

  // Regenerating wipes previous cards; old tokens are rejected.
  const oldA = {id: cardA.id, wtTest: cardA.wtTest};
  await gen.locator('#gGen').tap();
  try {
    await gen.locator('#gEraseYes').waitFor({state: 'visible', timeout: 4000});
    const msg = await gen.locator('#gEraseMsg').innerText();
    ok('regenerate confirm names the event and existing card count', /This will erase \d+ existing cards and leaderboard progress for 2026 Live Verify Family Christmas Lights/.test(msg), msg);
    await gen.locator('#gEraseYes').click();
  } catch (e) {
    ok('regenerate confirm names the event and existing card count', false, String(e && e.message || e));
  }
  await gen.waitForTimeout(1500);
  const cards2 = await gen.evaluate(() => {
    const G = JSON.parse(localStorage.getItem('xlb:gen') || '{}');
    return (G.cards || []).map(c => ({id: c.id, team: c.team, wt: c.wt, wtTest: c.wtTest}));
  });
  ok('regenerate minted new cards', cards2.length === 2 && cards2.every(c => c.id !== oldA.id), JSON.stringify(cards2.map(c => c.team + ' ' + c.id)));
  const oldTok = await report(payloadFor(oldA.id, TEAM_A, {goal: 'corners', marked: 3, needed: 1, updatedMs: secMs(Date.now() + 8000)}), oldA.wtTest);
  ok('old write token is rejected after regenerate wiped the previous cards', !oldTok.ok && (oldTok.status === 401 || oldTok.status === 403), 'status ' + oldTok.status);
  const afterRegen = await listBoard(true);
  ok('previous card ids are gone after regenerate', !afterRegen.some(r => r.card_id === oldA.id), JSON.stringify(afterRegen));

  // Cleanup: wipe everything so the project is left empty.
  const wipeEnd = await rpc('wipe_all', {p_pw: ADMIN});
  ok('wipe-all after the tests succeeds', wipeEnd.ok, 'status ' + wipeEnd.status);
  const leftover = await listAll();
  ok('database is empty after final wipe-all', leftover.length === 0, 'n=' + leftover.length + ' ' + JSON.stringify(leftover).slice(0, 200));

  fs.writeFileSync('/tmp/live-supabase-ids.json', JSON.stringify({
    event: EVENT, test: true, cleaned: leftover.length === 0
  }));

  await genCtx.close();
  await pageA.ctx.close();
  await pageB.ctx.close();
  await boardPage.ctx.close();
  await liveBoard.ctx.close();
  await b.close();

  const out = results.join('\n') + '\n\nTOTAL ' + results.length + ': ' +
    results.filter(r => r.startsWith('PASS')).length + ' passed, ' +
    results.filter(r => r.startsWith('FAIL')).length + ' failed';
  console.log('\n' + out);
  fs.writeFileSync('/tmp/live-supabase-results.txt', out);
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(async e => {
  console.error(e);
  results.push('FAIL uncaught ' + (e && e.stack || e));
  try {
    if (ADMIN) {
      await fetch(String(cfg.supabaseUrl).replace(/\/$/, '') + '/rest/v1/rpc/wipe_all', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + cfg.supabaseAnonKey},
        body: JSON.stringify({p_pw: ADMIN})
      });
    }
  } catch (e2) {}
  fs.writeFileSync('/tmp/live-supabase-results.txt', results.join('\n') + '\n' + String(e && e.stack || e));
  process.exit(1);
});
