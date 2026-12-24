// Visits and time played, for Vercel Web Analytics and Speed Insights. Only on the website: a copy opened from disk sends nothing.
// Every 5 minutes of driving is one page view of /play/<player>/<minutes so far>, grouped under the route /play/<player>.
// The player is a random code kept in this browser; browsers that ask not to be tracked get none and only their visit counts.
const KEY = 'finallap-play', STEP = 300;
export function makeVisits(win = globalThis) {
  const V = { play() {} }, { location: at, document: doc, navigator: nav } = win; if (at?.protocol !== 'https:') return V;
  const load = (src, data) => { const s = doc.createElement('script'); s.src = src; s.defer = true; Object.assign(s.dataset, data); doc.head.append(s); };
  const view = (route, path = route) => win.va('pageview', { route, path });
  win.va ||= (...a) => { (win.vaq ||= []).push(a); }; win.si ||= (...a) => { (win.siq ||= []).push(a); };
  load('/_vercel/insights/script.js', { disableAutoTrack: '1' }); load('/_vercel/speed-insights/script.js', { route: '/' }); view('/');
  if (nav?.globalPrivacyControl || nav?.doNotTrack === '1') return V;
  let me; try { me = JSON.parse(win.localStorage.getItem(KEY)); } catch {} if (!me?.id || !(me.sec >= 0)) me = { id: Array.from({ length: 6 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join(''), sec: 0 };
  let kept = me.sec; const keep = () => { kept = me.sec; try { win.localStorage.setItem(KEY, JSON.stringify(me)); } catch {} };
  V.play = dt => { const n = Math.floor(me.sec / STEP); me.sec += dt; const m = Math.floor(me.sec / STEP); if (m > n) view(`/play/${me.id}`, `/play/${me.id}/${m * STEP / 60}`); if (m > n || me.sec - kept > 10) keep(); };
  return V;
}
