// Optional tests. Use only the pinned SDK and ephemeral loopback ports.
import test from 'node:test'; import assert from 'node:assert/strict';
import { once } from 'node:events'; import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { Session, NEUTRAL } from '../../sdk/src/index.mjs';
import { serve } from './serve.mjs'; import { wheel } from './drivers.js';

const sdk = createRequire(new URL('../../sdk/package.json', import.meta.url));
test('the wheel centres, respects brake response and can steer and boost together', () => {
  const state = NEUTRAL(), cfg = { bite: 2, sens: 3 };
  state.axes[0] = .05; state.buttons[6] = .02;
  assert(!wheel(state, cfg).steer && !wheel(state, cfg).brake);
  state.axes[0] = -1; state.buttons[7] = state.buttons[0] = 1;
  assert.deepEqual(wheel(state, cfg), { steer: 1, throttle: 1, brake: 0, boost: true, back: false });
  state.buttons[6] = .4; state.axes[0] = .6;
  assert(wheel(state, cfg).steer < 0);
  assert(wheel(state, cfg).brake < wheel(state, { ...cfg, bite: 3 }).brake);
});

test('two local wheels, private views, loss, resume and deliberate leave', async t => {
  const server = serve('', '127.0.0.1', 0);
  t.after(() => server.close());
  await once(server, 'listening');
  const local = '127.0.0.1:' + server.address().port, WebSocket = sdk('ws');
  const game = new WebSocket('ws://' + local + '/phones', { origin: 'http://' + local }), log = [];
  t.after(() => game.close());
  game.on('message', raw => log.push(JSON.parse(raw)));
  async function read(match) {
    for (let i = 0; i < 200; i++) {
      const at = log.findIndex(match);
      if (at >= 0) return log.splice(at, 1)[0];
      await delay(10);
    }
    assert.fail('Timed out waiting for controller message');
  }
  const { qr } = await read(m => m.qr), img = sdk('pngjs').PNG.sync.read(Buffer.from(qr, 'base64'));
  const { data } = sdk('jsqr')(new Uint8ClampedArray(img.data), img.width, img.height);
  assert.equal(new URL(data).hostname, '127.0.0.1');
  const join = async resume => {
    const s = Session.fromQR(data, { peer: false, relayMove: false, resume });
    t.after(() => s.close()); await s.connect();
    await read(m => m.status === 'paired' && m.id === s.playerId);
    return s;
  };
  const a = await join(), b = await join(), state = NEUTRAL();
  assert.notEqual(a.playerId, b.playerId);
  const views = [];
  for (const s of [a, b]) s.on('view', ({ view }) => { if (view.id) views.push([s.playerId, view.id]); });
  game.send(JSON.stringify({ id: b.playerId, view: { kind: 'gamepad', id: 'wheel' } }));
  state.buttons[7] = 1; a.input(state, true); b.event('press', { key: 'pit', view: 'wheel' });
  await read(m => m.id === a.playerId && m.input?.buttons[7] === 1);
  await read(m => m.id === b.playerId && m.key === 'pit');
  const ticket = a.resume; a.close();
  await read(m => m.id === a.playerId && m.input?.buttons[7] === 0);
  await read(m => m.id === a.playerId && m.status === 'lost');
  const back = await join(ticket);
  assert.equal(back.playerId, a.playerId);
  assert.deepEqual(views, [[b.playerId, 'wheel']]);
  back.event('controller-leave');
  await read(m => m.id === a.playerId && m.status === 'left');
  assert(b.ready);
  assert((await read(m => m.qr)).qr !== qr);
});
