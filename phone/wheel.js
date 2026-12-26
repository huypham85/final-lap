import { Session } from '/sdk/src/client.mjs';
import { NEUTRAL } from '/sdk/src/controls.mjs';

const $ = s => document.querySelector(s), wheel = $('#steer'), gas = $('#gas'), brake = $('#brake');
const held = new Map(), key = 'final-lap-wheel';
let session, view, saved, state = NEUTRAL();
const store = data => {
  saved = data;
  try { if (data) sessionStorage.setItem(key, JSON.stringify(data)); else sessionStorage.removeItem(key); } catch {}
};
function clear() {
  held.clear(); state = NEUTRAL();
  if (session?.ready) session.input(state, true);
  feedback();
}
function feedback() {
  wheel.querySelector('svg').style.transform = 'rotate(' + state.axes[0] * 115 + 'deg)';
  wheel.setAttribute('aria-valuenow', Math.round(state.axes[0] * 100));
  brake.style.setProperty('--level', state.buttons[6] * 100 + '%');
  gas.style.setProperty('--level', state.buttons[7] * 100 + '%');
  gas.classList.toggle('boost', !!state.buttons[0]);
  $('#look').classList.toggle('held', !!state.buttons[1]);
}
function show(message, retry = false) {
  clear(); view = null;
  $('main').hidden = $('nav').hidden = $('#pause').hidden = true;
  $('aside').hidden = false; $('#status').textContent = message; $('#retry').hidden = !retry;
}
function display(v) {
  if (!v.screen) return;
  show('Paired. Choose a driver on the computer, then press Done.');
  view = v; $('#player').textContent = v.playerLabel; document.body.style.setProperty('--team', v.playerColor);
  if (v.screen === 'waiting') return;
  const race = v.screen === 'race';
  $('aside').hidden = !v.idle;
  if (v.idle) $('#status').textContent = 'Waiting for the other cars';
  $('main').hidden = !race || v.idle; $('nav').hidden = race;
  $('#pause').hidden = !race;
  $('#screen').textContent = ({ pause: 'Paused', result: 'Results', quali: 'Qualifying', seasonNew: 'New season' })[v.screen] || v.screen;
  $('[data-key=ok]').textContent = v.select;
  $('[data-key=cancel]').hidden = ['menu', 'result', 'quali', 'champion', 'payday'].includes(v.screen);
  $('[data-key=cancel]').textContent = v.screen === 'pause' ? 'Resume' : 'Back';
  $('[data-key=reset]').hidden = !v.reset;
  $('[data-key=gdown]').hidden = $('[data-key=gup]').hidden = !v.manual;
  $('#brake small').hidden = v.manual;
}
function start() {
  session?.close(); show('Connecting…');
  if (!saved) return show('Scan the current code on the computer.');
  try {
    const s = session = Session.fromQR(saved.url, { name: 'Driver', resume: saved.resume, peer: false, relayMove: false, features: [] });
    if (s.endpoint !== 'ws://' + location.host + '/ws') throw Error();
    s.on('welcome', ({ resume }) => store({ url: saved.url, resume }));
    s.on('view', ({ view }) => display(view));
    s.on('disconnected', () => {
      if (s !== session || !saved) return;
      const retry = s.metrics.state === 'reconnecting';
      show(retry ? 'Connection lost. Reconnecting…' : 'Seat unavailable. Scan the current code.', retry);
    });
    s.connect().catch(() => { if (session === s && saved) show('Could not join. Check Wi-Fi and scan the current code.', true); });
  } catch { show('Invalid invitation. Scan the current code.'); }
}
if (location.hash) { store({ url: location.href }); history.replaceState(null, '', location.pathname); }
else try { saved = JSON.parse(sessionStorage.getItem(key)); } catch {}
$('#retry').onclick = start;
$('#leave').onclick = () => {
  show('Disconnected. Scan again to join.'); store(null);
  session?.event('controller-leave'); session?.close(); $('#player').textContent = '';
};
function press(key) { if (view && session.ready) session.event('press', { key, view: view.id }); }
for (const b of document.querySelectorAll('[data-key]')) b.onclick = () => press(b.dataset.key);

// Each thumb owns its contact until release. Slide up through full throttle into boost.
// A mouse and a touch can share an ID in Firefox's touch emulation.
const contact = e => e.pointerType + ':' + e.pointerId;
function sample(e, release) {
  const id = contact(e), item = held.get(id);
  if (!item || e.type === 'lostpointercapture' && e.target !== item.el) return;
  const { el, x } = item, r = el.getBoundingClientRect();
  const y = release ? 0 : Math.min(1, Math.max(0, (r.bottom - e.clientY) / r.height));
  if (el === wheel) state.axes[0] = release ? 0 : Math.max(-1, Math.min(1, (e.clientX - x) / (.38 * r.width)));
  else if (el === gas) { state.buttons[7] = Math.min(1, y * 2); state.buttons[0] = +(y > .77); }
  else if (el === brake) state.buttons[6] = Math.min(1, y * 2);
  else state.buttons[1] = +!release;
  if (release) held.delete(id);
  feedback(); session.input(state, release || e.type === 'pointerdown');
}
for (const el of [wheel, brake, gas, $('#look')]) {
  el.onpointerdown = e => {
    if (!session.ready || [...held.values()].some(h => h.el === el)) return;
    el.setPointerCapture(e.pointerId); held.set(contact(e), { el, x: e.clientX }); sample(e, false);
  };
  el.onlostpointercapture = e => sample(e, true);
}
document.onpointermove = e => sample(e, false);
document.onpointerup = document.onpointercancel = e => sample(e, true);
document.oncontextmenu = e => e.preventDefault();
document.onvisibilitychange = () => { if (document.hidden) { clear(); if (view?.screen === 'race') press('pause'); } };
addEventListener('blur', clear);
addEventListener('pagehide', () => session?.close());
addEventListener('pageshow', e => { if (e.persisted) start(); });
start();
