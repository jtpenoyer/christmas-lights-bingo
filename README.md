# Christmas Lights Bingo (prototype)

Single self-contained file: **index.html** (inline CSS/JS + embedded QR generator, no CDN, no backend).
Source pieces: index.src.html, app.css, app.js, qr.js -> `node build.js` rebuilds index.html.

## Use
1. Host index.html on any static host (GitHub Pages, Netlify Drop, Cloudflare Pages, etc.).
2. Open the hosted URL -> generator. Enter event name, one team/vehicle per line, goal, theme, free center, item list.
3. Generate -> per-card Share (text/email via share sheet), Copy link, QR, Open. "Share all links" sends a list.
4. Each family opens its own link. The whole card (items, goal, theme, team, id) is inside the link (#c=...).
   Marks, lock-in and timestamp save in that browser's localStorage under the card ID.

Tap = mark. Double-tap a marked square = un-mark. When the goal is complete, a prompt asks to lock in;
lock-in records the time (local with seconds + ISO) and freezes the card. The certificate can be sent to the group chat (share sheet with the image + a short announcement, or SMS with the text) or copied as a PNG. A read-only verification link (`&w=` / `&ws=`) still exists in the app, but it is not included in the shared text.

Tests: /workspace/bingo-test/e2e.js (Playwright). Results: test-results.txt. Screenshots: screenshots-review/.

## v2 (review fixes)
- Organizer code (generator, optional): only a 10-char HMAC fingerprint goes in each card. Locked cards hide Reset; "Organizer reset" appears only if a code was set and requires it.
- Right after lock-in the certificate opens with “📲 Send certificate to group chat” (share sheet with the certificate image + a short announcement, or SMS with the text). The shared text is only `🎄` plus the playful theme line, or `🧪 TEST 🎄` plus the line in test mode. The announcement’s time is a short local time with seconds (no date or time zone). The official result is the lock-in timestamp on the certificate image; ties go to the first certificate image posted in the group chat. The bottom of the certificate has only Copy Image and Close.
- Links are signed: `#c=<payload>&s=<hmac16>`; verification links add `&w=<marks>.<ms>&ws=<hmac16>`. HMAC-SHA256 keyed with a build constant (build.js, override with BINGO_SIGN_KEY; changing it invalidates old links). Mismatch, missing signature, or impossible lock time (before card creation / in the future) shows a red MODIFIED CARD banner and flags the certificate text.
- Text floor 11px: wider landscape board, compact short-landscape sidebar, emoji-inline/tight modes, soft-hyphen dictionary used only when whole words would get small, shorter default labels.
- SMS fallback: iOS `sms:?&body=`, others `sms:?body=`.
- Generator warns on labels > 26 chars and when card links get too long/dense for QR (per row, summary, and in the QR modal).
- v2.1: generator stores only a derived code key (never the plaintext organizer code; legacy plaintext is migrated on open); "Remove code" button; tamper banner text cleared on genuine links; e2e covers 844x344.

## Live
https://jtpenoyer.github.io/christmas-lights-bingo/

Tests: serve this folder on http://localhost:8765 (python3 -m http.server 8765), then `cd tests && npm i && npx playwright install chromium && node e2e.js`.

## Trivia lock-in (v3)
When a team confirms lock-in, they get a 15-second multiple-choice Christmas trivia question. A correct answer records the finish time and opens the certificate. A wrong answer or a timeout plays a "Bah Humbug!" animation, unmarks the most recently marked square, and swaps in a new unused item (the link is re-signed so verification still works). The next lock-in attempt gets a new question (no repeats on a card until the bank is used up, then questions cycle). Each card in a batch gets a unique first question and its own shuffled order. Closing the app during a question counts as a timeout and does not skip to a new question; backgrounding continues the timer from a saved timestamp.

Tests and screenshots use dummy questions (`TEST 1`, `TEST 2`, …) via `&qtest=1` so the real bank is not shown in QA.

The generator has an **🧪 Open in test mode** button on each card (for the organizer only). It opens the dummy question and stores marks separately so it will not change the real card. Share, Copy, QR, and Share all still send the real link.

Card themes include a tileable pixel-knit Ugly Sweater, photo backgrounds for Rudolph (glowing nose) and Griswold Vacation (a house covered in white lights), plus **Mean One** — original lime-fur and Santa-suit textures, without any character likeness.

## Leaderboard (prototype, `leaderboard` branch)

A live, event-scoped leaderboard ranks teams from the same year + family name (for example “2026 Penoyer Family Christmas Lights”). Each card quietly reports its progress; marking a square is never blocked if the database is down (reports queue and retry). The board shows team, goal, squares still needed, squares marked, and lock status. Team names are capped at 40 characters in the generator (shared `TEAM_MAX` in `board.js`, also the database limit) so they stay readable on the card header and the board. The year-and-family field stays at 60 characters (`EVENT_INPUT_MAX`); the full event string is capped at 120 (`EVENT_MAX`). Over-long names from an older or handmade link are truncated before a report is sent. It never shows another team’s card items or trivia questions. Test-mode cards go to a separate, clearly labeled test board (`leaderboard.html?event=…&test=1`).

Ranking:
1. Locked-in (finished) teams first, earliest lock-in time at the top.
2. Then fewest squares still needed to complete the goal (the shortest remaining path, min over every way to satisfy it).
3. Ties break by most squares marked, then by most recent progress, then by team name.
4. A team with exactly one square left flashes “ONE AWAY!”

Official certificate ties are still decided by the first certificate image posted in the group chat; the board is a live feed, not a replacement for that rule.

### Backend: Supabase (recommended)

The site is a static GitHub Pages app, so the backend has to work from the browser with a public client key and tight rules. **Supabase** (free tier) is the best fit:

- A single SQL script (`board.sql`) is the entire backend: a private table, a public view, and a `report_card` function.
- The card’s signed-link signature (`&s=`, 16 hex characters) is the write key. A client can only update its own card. Readers of the public `board` view never see that key, so opening the leaderboard cannot hijack a card. (Firebase Realtime Database / Firestore security rules cannot hide a write key on a publicly readable node or verify HMAC, and a Cloud Function to do it usually needs a paid Blaze plan — more setup than we want for Jeff.)
- The project URL and the **anon / publishable** key are public config, the same class of values as a Firebase API key. The **service_role** key is a secret and must never be pasted into the app, a commit, or chat.
- Until those public values are filled into `board-config.js`, the app runs in clearly labeled **demo mode** (a simulated board on the device, plus sample teams for the default event).

How Jeff sets this up (no secrets in chat):

1. Create a free account at https://supabase.com and a new project (any region close to Colorado is fine). Wait until the project shows as ready.
2. In the project, open **SQL Editor**, paste the full contents of `board.sql` from this repo, and run it once.
3. Open **Project Settings → API**. Copy the **Project URL** and the **anon public** key (sometimes labeled “publishable”). Do **not** copy the `service_role` secret key. You do not need to send that secret to anyone.
4. Reply with only those two public values (the Project URL and the anon key). They will be placed in `board-config.js` (`provider: 'supabase'`) and the preview / a future official release can be rebuilt. Domain restrictions can also be added later under API settings if desired.

Local / prototype testing does not need an account: `node tests/board.test.js` covers the squares-needed math, ranking, event scoping, test-mode isolation, write-key rules, and the offline queue. `node tests/board-mock.js` is a local HTTP stand-in of the same REST API.

### Preview hosting

The live site at https://jtpenoyer.github.io/christmas-lights-bingo/ stays on tagged **v1.0** (`main`, commit 75f9ffd) until this branch is deliberately merged. A separate public preview repo can serve this branch in demo mode so phones can try the UI without a database account.
