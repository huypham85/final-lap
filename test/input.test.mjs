import test from 'node:test'; import assert from 'node:assert/strict';
test('brake key: free keys only, any choice brakes, boost keeps a key', async () => {
  const on = {}; globalThis.addEventListener = (n, f) => (on[n] ||= []).push(f); const { makeInput, canBrake, keyName } = await import('../src/input.js');
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
  for (const k of ['ArrowUp', 'KeyW', 'KeyC', 'Escape', 'ControlLeft', 'MetaLeft', '']) assert(!canBrake(k), k); for (const k of ['KeyS', 'Space', 'ShiftLeft', 'KeyJ', 'Numpad0', 'Enter']) assert(canBrake(k), k);
  assert.deepEqual(['KeyJ', 'ShiftLeft', 'Space', 'Numpad0', 'BracketLeft'].map(keyName), ['J', 'Left Shift', 'Space', 'Numpad 0', '[']);
  const cfg = { bite: 2, sens: 3, rumble: 0, brakeKey: 'Space' }, I = makeInput(cfg), key = (t, code) => on[t].forEach(f => f({ code, repeat: false, preventDefault() {} })), hold = () => { for (let i = 0; i < 30; i++) I.poll(1 / 60, 50); return [I.brake, I.boost]; };
  key('keydown', 'Space'); assert.deepEqual(hold(), [1, false]); key('keyup', 'Space'); assert.deepEqual(hold(), [0, false]);
  key('keydown', 'ShiftLeft'); assert.deepEqual(hold(), [0, true]); key('keyup', 'ShiftLeft'); key('keydown', 'ArrowDown'); assert.equal(hold()[0], 1); key('keyup', 'ArrowDown');
  cfg.brakeKey = 'KeyJ'; key('keydown', 'KeyS'); assert.equal(hold()[0], 0); key('keyup', 'KeyS'); key('keydown', 'KeyJ'); assert.equal(hold()[0], 1);
});
test('Enter on a menu button counts once: the browser must not click it too, and holding it does not repeat', async () => {
  const on = {}; globalThis.addEventListener = (n, f) => (on[n] ||= []).push(f); const { makeInput } = await import('../src/input.js'); const I = makeInput({ bite: 2, sens: 3, rumble: 0, brakeKey: 'Space' }); I.menu = true; let stopped = 0, seen = 0;
  const press = (code, repeat) => on.keydown.forEach(f => f({ code, repeat, target: { closest: () => ({}) }, preventDefault() { stopped++; } })); for (const rep of [false, true, true]) { press('Enter', rep); I.poll(1 / 60, 0); if (I.kb.ev.has('ok')) seen++; }
  assert.equal(stopped, 3); assert.equal(seen, 1);
});
