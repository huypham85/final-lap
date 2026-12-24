// Keyboard + Xbox pad (standard mapping). One player: whichever was touched last wins. Two players: one each.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
export function deadzone(v, dz = .09) { const a = Math.abs(v); return a < dz ? 0 : Math.sign(v) * Math.min(1, (a - dz) / (.97 - dz)); }
export const curve = (v, sens) => Math.sign(v) * Math.abs(v) ** (2.1 - sens * .25); // sens 1..5
// brake pedal, bite 1..3: how much braking the first part of the trigger gives, and how fast the key gets there
export const pedal = (v, bite) => v ** [1.25, .85, .55][bite - 1];
const KEY = [5, 10, 20];
// the player's own brake key: anything that is free. Space and Shift may move over from boost, which keeps the other one.
const TAKEN = /^(Arrow.*|Key[WADCREQBPFTG]|Escape|Tab|CapsLock|(Meta|Control|Alt|OS).*|F\d+|ContextMenu|)$/;
export const canBrake = code => !TAKEN.test(code);
export const keyName = code => { const m = code.match(/^(?:Key|Digit)(.)$/); if (m) return m[1]; const side = code.match(/^(.+)(Left|Right)$/); if (side && !code.startsWith('Bracket')) return side[2] + ' ' + side[1]; return { Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`' }[code] || code.replace(/([a-z])([A-Z0-9])/g, '$1 $2'); };
export function makeInput(cfg) {
  const keys = new Set(), pressed = new Set(); let prev = [], kSteer = 0, kThr = 0, kBrk = 0, rep = 0, held = '';
  const I = { device: 'kb', padName: '', connected: false, steer: 0, throttle: 0, brake: 0, boost: false, back: false, ev: new Set(), capture: null, onLost: null, onFound: null, onDevice: null };
  const set = () => ({ steer: 0, throttle: 0, brake: 0, boost: false, back: false, ev: new Set() }); I.kb = set(); I.gp = set(); I.two = false;
  const setDev = d => { if (I.device !== d) { I.device = d; I.onDevice?.(d); } };
  addEventListener('keydown', e => { if (I.capture) { e.preventDefault(); if (!e.repeat) I.capture(e.code); return; } if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); const ok = e.code === 'Enter' || e.code === 'Space'; if (ok && I.menu && e.target?.closest?.('.list')) e.preventDefault(); /* or the browser clicks the button as well */ if (!e.repeat || I.menu && !ok) pressed.add(e.code); keys.add(e.code); setDev('kb'); });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', () => setDev('kb'));
  addEventListener('gamepadconnected', e => { I.connected = true; I.padName = e.gamepad.id; I.onFound?.(e.gamepad.id); });
  addEventListener('gamepaddisconnected', () => { I.connected = [...navigator.getGamepads()].some(Boolean); if (!I.connected) I.onLost?.(); });
  const pad = () => { const l = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : []; return l.find(p => p.mapping === 'standard') || l[0]; };
  I.poll = (dt, speed) => {
    const all = I.ev, gev = I.gp.ev; all.clear(); gev.clear(); const ev = I.kb.ev; ev.clear(); const K = (...c) => c.some(k => keys.has(k)), P = (...c) => c.some(k => pressed.has(k));
    if (P('ArrowUp', 'KeyW')) ev.add('up'); if (P('ArrowDown', 'KeyS')) ev.add('down'); if (P('ArrowLeft', 'KeyA')) ev.add('left'); if (P('ArrowRight', 'KeyD')) ev.add('right');
    if (P('Enter', 'Space')) ev.add('ok'); if (P('Escape')) { ev.add('cancel'); ev.add('pause'); } if (P('KeyP')) ev.add('pause'); if (P('KeyC')) ev.add('camera'); if (P('KeyR')) ev.add('reset'); if (P('KeyE')) ev.add('gup'); if (P('KeyQ')) ev.add('gdown'); if (P('KeyF')) ev.add('pit'); if (P('KeyT')) ev.add('tyre'); pressed.clear();
    // keyboard: ease in, quicker back to centre, gentler at speed
    const ks = (K('ArrowLeft', 'KeyA') ? 1 : 0) - (K('ArrowRight', 'KeyD') ? 1 : 0), rate = ks === 0 || ks * kSteer < 0 ? 7 : 4.2 - 2.2 * clamp(speed / 80, 0, 1);
    kSteer += clamp(ks - kSteer, -rate * dt, rate * dt); kThr += clamp((K('ArrowUp', 'KeyW') ? 1 : 0) - kThr, -9 * dt, 5 * dt); kBrk += clamp((K('ArrowDown', cfg.brakeKey) ? 1 : 0) - kBrk, -12 * dt, KEY[cfg.bite - 1] * dt);
    Object.assign(I.kb, { steer: kSteer, throttle: kThr, brake: kBrk, boost: K(...['Space', 'ShiftLeft', 'ShiftRight'].filter(k => k !== cfg.brakeKey)), back: K('KeyB') }); Object.assign(I.gp, { steer: 0, throttle: 0, brake: 0, boost: false, back: false });
    const p = pad(); I.pad = p || null;
    if (p) { const ev = gev;
      I.connected = true; const v = i => p.buttons[i]?.value || 0, d = i => !!p.buttons[i]?.pressed, now = p.buttons.map(b => b.pressed), hit = i => now[i] && !prev[i];
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0; if (now.some(Boolean) || Math.abs(ax) > .3 || Math.abs(ay) > .3) setDev('pad');
      if (hit(PAD.A)) ev.add('ok'); if (hit(PAD.B)) ev.add('cancel'); if (hit(PAD.MENU)) ev.add('pause'); if (hit(PAD.Y)) ev.add('camera'); if (hit(PAD.X)) ev.add('reset'); if (hit(PAD.RB)) ev.add('gup'); if (hit(PAD.LB)) ev.add('gdown'); if (hit(PAD.UP)) ev.add('pit'); if (hit(PAD.RIGHT)) ev.add('tyre'); if (hit(PAD.LEFT)) ev.add('tyreB');
      const dir = d(PAD.UP) || ay < -.6 ? 'up' : d(PAD.DOWN) || ay > .6 ? 'down' : d(PAD.LEFT) || ax < -.6 ? 'left' : d(PAD.RIGHT) || ax > .6 ? 'right' : '';
      if (dir !== held) { held = dir; rep = .38; if (dir) ev.add(dir); } else if (dir && (rep -= dt) <= 0) { rep = .11; ev.add(dir); }
      prev = now;
      Object.assign(I.gp, { steer: -curve(deadzone(ax), cfg.sens), throttle: clamp((v(PAD.RT) - .03) / .95, 0, 1), brake: pedal(clamp((v(PAD.LT) - .03) / .95, 0, 1), cfg.bite), boost: d(PAD.A), back: d(PAD.B) });
    }
    for (const e of ev) all.add(e); for (const e of gev) all.add(e); const { ev: _, ...now } = p && I.device === 'pad' ? I.gp : I.kb; return Object.assign(I, now);
  };
  let nextR = 0; I.rumble = (strong, weak, lt = 0, rt = 0) => {
    const a = I.pad?.vibrationActuator, g = cfg.rumble / 100, now = performance.now(); if (!a || !g || (I.device !== 'pad' && !I.two) || now < nextR) return; nextR = now + 50;
    const o = { duration: 90, strongMagnitude: clamp(strong * g, 0, 1), weakMagnitude: clamp(weak * g, 0, 1), leftTrigger: clamp(lt * g, 0, 1), rightTrigger: clamp(rt * g, 0, 1) };
    try { const type = a.effects?.includes?.('trigger-rumble') ? 'trigger-rumble' : 'dual-rumble'; a.playEffect(type, o)?.catch?.(() => {}); } catch {}
  };
  I.stopRumble = () => { try { I.pad?.vibrationActuator?.reset?.()?.catch?.(() => {}); } catch {} };
  return I;
}
