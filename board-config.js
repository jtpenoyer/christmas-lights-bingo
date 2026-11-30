/* =============================================================================
   BACKEND CONFIG — public values only (safe to ship in the static site)

   The leaderboard talks to a Supabase project from the browser. Leave
   `provider` as "demo" to try the board with a simulated, on-device board
   (no account required). After you create a free Supabase project and run
   board.sql, set:

     provider:        'supabase'
     supabaseUrl:     'https://YOUR-PROJECT.supabase.co'   // public
     supabaseAnonKey: 'eyJ...'                             // public "anon" / "publishable" key

   Send those two public values back when you are ready to go live.
   NEVER put the service_role (secret) key in this file, in a commit, or in
   chat. The anon key is meant to be public and is limited by the SQL rules.
   ============================================================================= */
var BOARD_CONFIG = {
  provider: 'demo',
  supabaseUrl: '',
  supabaseAnonKey: '',
  // Used only by local tests (a stand-in of the Supabase REST API):
  mockUrl: ''
};
if(typeof module!=='undefined'&&module.exports) module.exports=BOARD_CONFIG;
