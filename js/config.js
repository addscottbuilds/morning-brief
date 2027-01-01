// Personal configuration — edit freely; the app reads everything from here.
// Keep this file free of sensitive detail: amounts you track are entered on
// the phone and stored in localStorage, never in the repo.
window.MB_CONFIG = {
  // Fallback location when GPS is unavailable or denied
  fallback: { lat: -37.8136, lon: 144.9631, name: "Melbourne" },

  // Personal reminders belong only on this device.
  deadlines: [],

  // Wordle epoch: puzzle #1 was this date; index advances daily
  gameEpoch: "2026-07-09",

  // Sport section: ESPN scoreboard leagues, rendered in order. Match leagues
  // show recent results + upcoming fixtures; race leagues show last podium +
  // next race. A league with no events in its window hides itself.
  sports: [
    { key: "afl", label: "AFL", type: "match", sport: "afl", path: "australian-football/afl", pastH: 36, futureD: 6, results: 3, upcoming: 4, standings: true },
    { key: "epl", label: "Premier League", type: "match", sport: "soccer", path: "soccer/eng.1", pastH: 36, futureD: 7, results: 3, upcoming: 4, standings: true },
    { key: "cricket", label: "Cricket", type: "cricket", results: 3, upcoming: 3 },
    { key: "f1", label: "Formula 1", type: "race", path: "racing/f1", pastH: 120, futureD: 24 },
  ],

  // Web Push public key (safe to publish; the private half lives in repo secrets)
  vapidPublicKey: "BEQjlu7uRVc0lYBo6VQc6ZNneQH7kmKN3GBYE98ls59esm36AaXnBdnTP09KIb31WqOJYY36B_UBFp2d4bkYpVg",
};
