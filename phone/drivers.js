import { curve, deadzone, pedal, PAD } from '../src/input.js';

export function wheel(input, cfg) {
  const { axes, buttons: b } = input, trigger = i => Math.max(0, Math.min(1, (b[i] - .03) / .95));
  return { steer: -curve(deadzone(axes[0]), cfg.sens), throttle: trigger(PAD.RT), brake: pedal(trigger(PAD.LT), cfg.bite),
    boost: !!b[PAD.A], back: !!b[PAD.B] };
}

export function makePhones(cfg, input, ui, players, pause) {
  const phones = new Map(), driver = n => [...phones.values()].find(p => p.seat === n);
  const colors = ['#aebac6', '#47e1cd', '#ffc460'];
  const seats = () => cfg.players === 2 ? [1, 2] : [1];
  const device = n => driver(n) ? 'phone' : cfg.players === 1 ? '' : n === 1 ? cfg.dev1 : cfg.dev1 === 'kb' ? 'pad' : 'kb';
  const usesPad = () => seats().some(n => !device(n) || device(n) === 'pad');
  const ready = () => seats().every(n => device(n) === 'pad' ? !!input.pad : !driver(n)?.lost);
  const help = () => seats().some(n => driver(n)?.lost) ? 'Phone disconnected. Reconnect or release it in Phone controls.'
    : 'Connect a gamepad and press a button, or choose a driver in Phone controls.';
  const label = n => driver(n)?.name || ({ kb: 'Keyboard', pad: 'Gamepad' })[device(n)] || 'Keyboard or gamepad';
  const clear = p => {
    const neutral = { steer: 0, throttle: 0, brake: 0, boost: false, back: false };
    Object.assign(p, neutral, { ev: new Set(), keys: [] });
    const car = players().find(q => q.no === p.seat)?.car;
    if (car && !car.done && !car.out) Object.assign(car.ctl, neutral, { up: false, down: false });
  };
  const box = document.createElement('dialog');
  box.id = 'phones'; box.setAttribute('aria-labelledby', 'phoneTitle');
  box.innerHTML = `<h2 id="phoneTitle">Phone controls</h2>
    <p>Use trusted Wi-Fi only. Connect opens an unencrypted Controller+ room on this computer. No internet service or account.</p>
    <div class="pair"><figure hidden><img alt="Scan with your phone camera"><figcaption></figcaption></figure>
    <div><strong role="status"></strong><p class="guide"></p><div class="seats"></div></div></div><footer></footer>`;
  document.body.append(box);
  const find = s => box.querySelector(s), rows = find('.seats'), bar = find('footer');
  let socket, qr, error, timeout, serial = 0;
  const send = data => { if (socket?.readyState === 1) socket.send(JSON.stringify(data)); };
  const close = reason => {
    clearTimeout(timeout);
    if (seats().some(driver)) pause('Phone controls ended. Check the drivers before resuming.');
    phones.forEach(clear); socket?.close(); socket = null; qr = ''; error = reason; phones.clear(); sync(); draw();
  };
  const connect = () => {
    error = ''; const ws = socket = new WebSocket('ws://' + location.host + '/phones');
    draw();
    timeout = setTimeout(() => close('Connection timed out.'), 8000);
    ws.onclose = () => { if (socket === ws) close('Room unavailable. Check the local server and retry.'); };
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return;
      const { id, status, input: state, key, view, qr: code } = JSON.parse(data);
      if (code) { clearTimeout(timeout); qr = code; draw(); return; }
      let p = phones.get(id);
      if (status === 'paired') {
        if (!p) {
          const name = [...phones.values()].some(q => q.name === 'Phone A') ? 'Phone B' : 'Phone A';
          p = { name, id, seat: 0 }; phones.set(id, p);
        }
        clear(p); p.lost = false; p.mode = '';
        if (p.seat && ui.screen === 'pause') ui.pauseNote(p.name + ' reconnected. Choose Resume.');
      } else if (!p) return;
      else if (status) {
        clear(p); p.lost = true;
        if (p.seat && p.seat <= cfg.players) pause(p.name + ' disconnected. Reconnect or check Phone controls.');
        if (status === 'left') phones.delete(id);
      } else {
        if (!p.lost && p.active) {
          if (state && p.driving) Object.assign(p, wheel(state, cfg));
          if (key && view === p.view && p.keys.length < 8) p.keys.push(key);
        }
        return;
      }
      sync(); draw();
      if (!box.open && status === 'left' && ['menu', 'seasonNew', 'pause'].includes(ui.screen)) ui.redraw();
    };
  };
  function sync() {
    for (const p of players()) {
      p.hud.dev = p.dev = device(p.no);
      p.hud.keys(input.device === 'pad');
    }
  }
  function button(parent, text, action) {
    const b = document.createElement('button'); b.textContent = text; b.onclick = action; parent.append(b);
  }
  function draw() {
    const show = !!qr && phones.size < 2;
    find('figure').hidden = !show;
    if (show) find('img').src = 'data:image/png;base64,' + qr;
    else find('img').removeAttribute('src');
    find('strong').textContent = error || (!socket ? 'Local play' : !qr ? 'Connecting…' :
      phones.size === 2 ? 'Both slots in use' : phones.size ? 'Scan to add a second phone' : 'Scan with your camera');
    find('.guide').textContent = !qr ? 'Keyboard and gamepad stay available.' :
      (show ? 'Open the link in your browser. ' : '') + 'Choose a driver here, then press Done.';
    rows.replaceChildren(); bar.replaceChildren();
    const row = (title, n) => {
      const r = document.createElement('div'), t = document.createElement('b');
      t.textContent = title; t.style.color = colors[n]; r.append(t); rows.append(r); return r;
    };
    for (const n of seats()) {
      const p = driver(n), r = row('P' + n + ' · ' + label(n) + (p?.lost ? ' · Reconnecting' : device(n) === 'pad' && !input.pad ? ' · Offline' : ''), n);
      if (p) button(r, 'Release', () => { p.seat = 0; sync(); draw(); });
      else if (cfg.players === 2 && driver(3 - n)) button(r, device(n) === 'pad' ? 'Use keyboard' : 'Use gamepad', () => {
        cfg.dev1 = cfg.dev1 === 'pad' ? 'kb' : 'pad'; sync(); draw();
      });
    }
    if (cfg.players === 2 && driver(1) && driver(2)) button(bar, 'Swap drivers', () => {
      for (const p of phones.values()) p.seat = 3 - p.seat;
      sync(); draw();
    });
    for (const p of phones.values()) {
      if (p.seat && p.seat <= cfg.players && !p.lost) continue;
      const r = row(p.name + (p.lost ? ' · Reserved 5 min' : p.seat ? ' · P2 idle' : ' · Paired'), 0);
      if (!p.lost) for (const n of seats()) if (!driver(n)) button(r, 'Assign P' + n, () => { p.seat = n; sync(); draw(); });
      button(r, 'Remove', () => send({ id: p.id, remove: true }));
    }
    if (!socket) {
      button(bar, 'Back', () => box.close());
      button(bar, error ? 'Retry' : 'Connect', connect);
    } else if (!qr) button(bar, 'Cancel', () => close(''));
    else {
      button(bar, 'Disconnect all', () => close(''));
      button(bar, 'Done', () => box.close());
    }
  }
  const open = () => { draw(); box.showModal(); bar.lastChild.focus(); };
  box.onkeydown = e => e.stopPropagation();
  box.onclose = () => {
    if (!qr && socket) close('');
    ui.menuNote(''); ui.pauseNote(''); ui.seasonNote(''); ui.redraw();
    if (seats().some(driver) && (ui.screen === 'menu' || ui.screen === 'pause')) ui.focus(0);
  };
  addEventListener('pagehide', () => close(''));
  function menu(items) {
    const screen = ui.screen;
    if (!['menu', 'seasonNew', 'season', 'pause', 'quali', 'result'].includes(screen)) return;
    const at = items.findIndex(it => it?.label === 'Player 1 uses');
    if (at >= 0 && seats().some(driver)) items.splice(at, 1);
    const side = () => seats().some(driver) ? seats().map(n => 'P' + n + ' ' + label(n).replace('Phone ', '')).join(' / ') : 'Pair';
    if (screen === 'quali' || screen === 'result') { items.push({ label: 'Phones', go: open }); return; }
    items.splice(screen === 'menu' ? 4 : 1, 0, { label: 'Phone controls', side, go: open });
  }
  function poll(race) {
    if (box.open) {
      const ev = input.ev, buttons = [...box.querySelectorAll('button')], i = buttons.indexOf(document.activeElement);
      if (ev.has('cancel')) box.close();
      else if (ev.has('ok')) buttons[i]?.click();
      else if (ev.size) buttons[(i + (ev.has('up') || ev.has('left') ? -1 : 1) + buttons.length) % buttons.length].focus();
      ev.clear();
    }
    if (ui.screen === 'race' && !ready()) pause(help());
    for (const p of phones.values()) {
      if (p.lost) continue;
      const active = !box.open && p.seat > 0 && p.seat <= cfg.players;
      const car = players().find(q => q.no === p.seat)?.car;
      const screen = active ? ui.screen : 'waiting', driving = screen === 'race';
      const idle = driving && (!car || car.done || car.out), reset = driving && race.free && !race.q;
      const action = active && !driving && document.activeElement?.firstElementChild?.textContent;
      const select = ['Race', 'Free practice', 'Restart', 'End the session', 'Race again', 'Quit to menu', 'Start race'].includes(action) ? action : 'Select';
      // Keep queued directions when only the name on Select changes.
      const mode = [screen, p.seat, idle, reset, cfg.auto].join('/');
      if (mode !== p.mode || select !== p.select) {
        p.select = select;
        if (mode !== p.mode) {
          clear(p); Object.assign(p, { mode, active, driving, view: String(++serial) });
        }
        send({ id: p.id, view: { kind: 'gamepad', id: p.view, title: 'Final Lap', screen, idle, reset, select, manual: !cfg.auto,
          playerLabel: (p.seat ? 'P' + p.seat + ' / ' : '') + p.name, playerColor: colors[p.seat] } });
      }
      p.ev.clear();
      if (!active) continue;
      for (const key of p.keys.splice(0, driving ? p.keys.length : 1)) {
        if (driving && key === 'pause') input.ev.add(key);
        else if (driving && !idle && ['pit', 'tyre', 'tyreB', 'camera', 'gup', 'gdown', 'reset'].includes(key)) p.ev.add(key);
        else if (!driving && ['up', 'down', 'left', 'right', 'cancel', 'ok'].includes(key)) input.ev.add(key);
      }
    }
  }
  return { driver, poll, menu, ready, help, sync, usesPad };
}
