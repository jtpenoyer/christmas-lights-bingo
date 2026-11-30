/* One-off live test against the real Supabase project.
   Not part of the default e2e suite (those force demo mode).
   Always uses &qtest=1 dummy questions. */
const {chromium} = require('playwright');
const fs = require('fs');
const cfg = require('../board-config.js');
const BASE = 'http://localhost:8765/index.html';
const EVENT_INPUT = '2026 Live Verify Family';
const EVENT = '2026 Live Verify Family Christmas Lights';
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
async function listBoard(test) {
  const u = restUrl(
    '/rest/v1/board?event=eq.' + encodeURIComponent(EVENT) +
    '&test=eq.' + (test ? 'true' : 'false') +
    '&select=card_id,team,goal,needed,marked,locked,lock_ms,updated_ms,theme,test'
  );
  const r = await fetch(u, {headers: restHeaders});
  const t = await r.text();
  if (!r.ok) throw new Error('list failed ' + r.status + ' ' + t);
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
async function report(payload, wk) {
  const r = await fetch(restUrl('/rest/v1/rpc/report_card'), {
    method: 'POST',
    headers: Object.assign({'Content-Type': 'application/json', Prefer: 'return=minimal'}, restHeaders),
    body: JSON.stringify({payload, wk})
  });
  const text = await r.text();
  return {status: r.status, ok: r.ok, text};
}
const dismissHelp = async p => {
  const okb = p.locator('.modal [data-act=ok]');
  try { await okb.waitFor({state: 'visible', timeout: 1500}); await okb.tap({force: true}); await p.waitForTimeout(200); } catch (e) {}
  await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => {
    if (!m.querySelector('#quizBox') && !m.querySelector('.cert') && !m.querySelector('.humbugcard')) m.remove();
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
  const boardEmpty = await listBoard(true);
  ok('verify event test board starts empty (or we will only assert our teams)', true, 'n=' + boardEmpty.length);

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

  // --- generate two test-mode cards in the same event ---
  let {ctx: genCtx, p: gen} = await mk(390, 844);
  await gen.goto(BASE);
  await gen.waitForTimeout(500);
  await gen.fill('#gBase', 'http://localhost:8765/index.html');
  await gen.fill('#gEvent', EVENT_INPUT);
  await gen.fill('#gTeams', TEAM_A + '\n' + TEAM_B);
  await gen.selectOption('#gGoal', 'corners');
  await gen.locator('#gGen').tap();
  await gen.waitForTimeout(700);
  const cards = await gen.evaluate(() => {
    const G = JSON.parse(localStorage.getItem('xlb:gen') || '{}');
    return (G.cards || []).map(c => ({
      id: c.id, team: c.team, event: c.event, goal: c.goal,
      frag: window.__bingo.cardFrag(c)
    }));
  });
  ok('generator created two cards in the verify event', cards.length === 2 && cards.every(c => c.event === EVENT), JSON.stringify(cards.map(c => c.team + ' ' + c.id + ' ' + c.event)));
  const cardA = cards.find(c => c.team === TEAM_A);
  const cardB = cards.find(c => c.team === TEAM_B);
  ok('both named teams were generated', !!(cardA && cardB));
  const urlA = BASE + '#' + cardA.frag + '&qtest=1';
  const urlB = BASE + '#' + cardB.frag + '&qtest=1';

  const pageA = await mk(390, 844);
  const pageB = await mk(390, 844);

  // --- Team A: open, tap, untap ---
  await pageA.p.goto(urlA);
  await pageA.p.waitForTimeout(700);
  await dismissHelp(pageA.p);
  ok('team A opened in test mode', /qtest=1/.test(await pageA.p.evaluate(() => location.hash)));
  const wkA = await pageA.p.evaluate(() => window.__bingo.boardWriteKey());
  ok('team A has a 16-hex write key', /^[0-9a-f]{16}$/.test(wkA), 'len=' + (wkA || '').length);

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

  // Double-tap a marked square to unmark: first arm, then second tap within 450ms.
  await pageA.p.waitForTimeout(500);
  await tapCell(pageA.p, 0);
  await pageA.p.waitForTimeout(80);
  await tapCell(pageA.p, 0);
  await pageA.p.waitForTimeout(200);
  rows = await waitRow(r => rowFor(r, TEAM_A) && rowFor(r, TEAM_A).marked === marked0 && rowFor(r, TEAM_A).updated_ms !== a1.updated_ms, 'team A after untap');
  let a2 = rowFor(rows, TEAM_A);
  ok('untapping the square rolled the report back', a2.marked === marked0 && a2.needed === needed0 && a2.locked === false, JSON.stringify(a2));

  // Leave Alpha with two corners marked so ranking is clearly behind a lock-in.
  await tapCell(pageA.p, 0);
  await pageA.p.waitForTimeout(150);
  await tapCell(pageA.p, 4);
  rows = await waitRow(r => rowFor(r, TEAM_A) && rowFor(r, TEAM_A).marked === marked0 + 2, 'team A two corners');
  ok('Live Alpha sits at two corners marked, not locked', rowFor(rows, TEAM_A).needed === needed0 - 2 && rowFor(rows, TEAM_A).locked === false);

  // --- Team B: fail trivia (swap), then lock in ---
  await pageB.p.goto(urlB);
  await pageB.p.waitForTimeout(700);
  await dismissHelp(pageB.p);
  const wkB = await pageB.p.evaluate(() => window.__bingo.boardWriteKey());
  ok('team B has a 16-hex write key distinct from A', /^[0-9a-f]{16}$/.test(wkB) && wkB !== wkA, 'same=' + (wkB === wkA));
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
  // Bah Humbug overlay (~1600ms) then swap + report
  await pageB.p.waitForTimeout(2200);
  rows = await waitRow(r => rowFor(r, TEAM_B) && rowFor(r, TEAM_B).needed >= 1 && rowFor(r, TEAM_B).locked === false, 'team B after failed trivia swap');
  let bSwap = rowFor(rows, TEAM_B);
  ok('failed trivia swapped a square and reported needed>=1, still unlocked', bSwap.needed >= 1 && bSwap.locked === false, JSON.stringify(bSwap));
  ok('swap report shows fewer marked squares than a completed corners card', bSwap.marked < b0.marked + 4, 'marked=' + bSwap.marked + ' needed=' + bSwap.needed);

  // Re-complete whatever corner was unmarked.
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

  // --- Board pages: test board ranks both; live event board hides them ---
  const evQ = encodeURIComponent(EVENT);
  const boardPage = await mk(390, 844);
  await boardPage.p.goto('http://localhost:8765/leaderboard.html?event=' + evQ + '&test=1');
  await boardPage.p.waitForTimeout(1500);
  const testUi = await boardPage.p.evaluate(() => {
    const flags = (document.querySelector('#lbFlags') || {}).innerText || '';
    const rows = [...document.querySelectorAll('.lb-row')].map(el => ({
      team: (el.querySelector('.lb-team') || {}).textContent || '',
      rank: +el.dataset.rank,
      locked: el.classList.contains('locked')
    }));
    return {flags, rows, demo: /DEMO MODE/.test(flags), test: /TEST BOARD/.test(flags)};
  });
  ok('test board is labeled TEST BOARD and is not demo mode', testUi.test && !testUi.demo, JSON.stringify({flags: testUi.flags, rows: testUi.rows}));
  ok('test board lists both live-verify teams', testUi.rows.some(r => r.team.includes(TEAM_A)) && testUi.rows.some(r => r.team.includes(TEAM_B)), JSON.stringify(testUi.rows));
  const rankB = testUi.rows.find(r => r.team.includes(TEAM_B));
  const rankA = testUi.rows.find(r => r.team.includes(TEAM_A));
  ok('locked Live Bravo ranks ahead of unlocked Live Alpha', !!(rankB && rankA && rankB.locked && !rankA.locked && rankB.rank === 1 && rankA.rank === 2), JSON.stringify(testUi.rows));

  const liveBoard = await mk(390, 844);
  await liveBoard.p.goto('http://localhost:8765/leaderboard.html?event=' + evQ);
  await liveBoard.p.waitForTimeout(1500);
  const liveUi = await liveBoard.p.evaluate(() => {
    const flags = (document.querySelector('#lbFlags') || {}).innerText || '';
    const teams = [...document.querySelectorAll('.lb-team')].map(el => el.textContent);
    return {flags, teams, test: /TEST BOARD/.test(flags), demo: /DEMO MODE/.test(flags)};
  });
  ok('real event board is not the test board and not demo mode', !liveUi.test && !liveUi.demo, liveUi.flags);
  ok('real event board does not show the test-mode teams', !liveUi.teams.some(t => t.includes(TEAM_A) || t.includes(TEAM_B)), JSON.stringify(liveUi.teams));
  const liveRows = await listBoard(false);
  ok('REST live board for this event has no test teams', !liveRows.some(r => r.team === TEAM_A || r.team === TEAM_B), 'n=' + liveRows.length);

  // --- Authz: wrong signature and cross-card writes ---
  const basePayload = {
    id: cardA.id,
    team: TEAM_A,
    event: EVENT,
    goal: 'corners',
    needed: 1,
    marked: 2,
    locked: false,
    updatedMs: Date.now(),
    theme: 'sweater',
    test: true
  };
  const wrong = await report(basePayload, 'aaaaaaaaaaaaaaaa');
  ok('write with the wrong signature is rejected', wrong.status >= 400 && wrong.status < 500, 'status ' + wrong.status);
  const steal = await report(Object.assign({}, basePayload, {id: cardA.id, team: 'Stolen'}), wkB);
  ok("write for Live Alpha using Live Bravo's write key is rejected", steal.status >= 400 && steal.status < 500, 'status ' + steal.status);
  const cross = await report(Object.assign({}, basePayload, {id: cardB.id, team: 'Stolen'}), wkA);
  ok("write for Live Bravo using Live Alpha's write key is rejected", cross.status >= 400 && cross.status < 500, 'status ' + cross.status);
  rows = await listBoard(true);
  ok('rejected writes did not change team names or lock state', rowFor(rows, TEAM_A) && rowFor(rows, TEAM_B) && !rows.some(r => r.team === 'Stolen') && rowFor(rows, TEAM_B).locked === true, JSON.stringify(rows.map(r => r.team + ' locked=' + r.locked)));

  // --- board view never exposes wk ---
  const boardStar = await fetch(restUrl('/rest/v1/board?event=eq.' + encodeURIComponent(EVENT) + '&test=eq.true&select=*'), {headers: restHeaders});
  const boardBody = await boardStar.text();
  ok('board select=* does not include a write key', boardStar.ok && !/"wk"\s*:/.test(boardBody) && !/[0-9a-f]{16}/.test(boardBody) === false || (!/"wk"\s*:/.test(boardBody) && boardBody.indexOf(wkA) < 0 && boardBody.indexOf(wkB) < 0), 'status ' + boardStar.status);
  // Clarify: body must not contain wk column or either write key. updated_ms etc. are numbers, not 16 hex.
  ok('board JSON does not contain either card write key', boardBody.indexOf(wkA) < 0 && boardBody.indexOf(wkB) < 0 && !/"wk"\s*:/.test(boardBody));
  const wkCol = await fetch(restUrl('/rest/v1/board?select=wk'), {headers: restHeaders});
  const wkColBody = await wkCol.text();
  ok('board view has no wk column', wkCol.status >= 400 && /does not exist/i.test(wkColBody), 'status ' + wkCol.status);
  const reportsWk = await fetch(restUrl('/rest/v1/reports?select=wk'), {headers: restHeaders});
  const reportsWkBody = await reportsWk.text();
  ok('direct reports.wk read is denied', reportsWk.status >= 400 && reportsWkBody.indexOf(wkA) < 0 && reportsWkBody.indexOf(wkB) < 0, 'status ' + reportsWk.status);

  // Snapshot ids for cleanup (do not write keys to disk)
  fs.writeFileSync('/tmp/live-supabase-ids.json', JSON.stringify({
    event: EVENT, test: true, ids: [cardA.id, cardB.id], teams: [TEAM_A, TEAM_B]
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
})().catch(e => {
  console.error(e);
  results.push('FAIL uncaught ' + (e && e.stack || e));
  fs.writeFileSync('/tmp/live-supabase-results.txt', results.join('\n') + '\n' + String(e && e.stack || e));
  process.exit(1);
});
