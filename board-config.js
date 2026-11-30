/* =============================================================================
   BACKEND CONFIG — public values only (safe to ship in the static site)

   The leaderboard talks to a Supabase project from the browser. Leave
   `provider` as "demo" to try the board with a simulated, on-device board
   (no account required). After you create a free Supabase project and run
   board.sql, set:

     provider:        'supabase'
     supabaseUrl:     'https://YOUR-PROJECT.supabase.co'   // public
     supabaseAnonKey: 'eyJ...'                             // public "anon" / "publishable" key

   NEVER put the service_role (secret) key in this file, in a commit, or in
   chat. The anon key is meant to be public and is limited by the SQL rules.
   ============================================================================= */
var BOARD_CONFIG = {
  provider: 'supabase',
  supabaseUrl: 'https://kyzbktbicjmxcgkcdrvh.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt5emJrdGJpY2pteGNna2NkcnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNDM2NTAsImV4cCI6MjExMTYxOTY1MH0.UIRJwVWiQ_e0QdBzr_w8gyOHg4irGY00J9c70dhnbgE',
  // Used only by local tests (a stand-in of the Supabase REST API):
  mockUrl: ''
};
if(typeof module!=='undefined'&&module.exports) module.exports=BOARD_CONFIG;
