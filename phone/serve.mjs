// One game tab on loopback. Only Connect opens the second, phone-facing listener.
import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { ControllerHost, serveControllerAssets } from '../../sdk/adapters/node-host.mjs';

const sdk = createRequire(new URL('../../sdk/package.json', import.meta.url));
const { WebSocketServer } = sdk('ws');
const assets = new Map([
  ['/join', ['text/html', './wheel.html']], ['/wheel.js', ['text/javascript', './wheel.js']],
  ['/license', ['text/plain', '../../sdk/LICENSE.md']],
].map(([path, [type, file]]) => [path, { type, body: readFileSync(new URL(file, import.meta.url)) }]));

function controller(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src data:; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self' ws://" + req.headers.host + "; frame-ancestors 'none'");
  if (/^\/sdk\/src\/[a-z0-9-]+\.mjs$/.test(req.url)) return serveControllerAssets(req, res);
  const file = assets.get(req.url);
  if (!file || req.method !== 'GET') return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': file.type + '; charset=utf-8' }).end(file.body);
}

function room(game, ip) {
  let host, timer, address;
  const lan = createServer((req, res) => req.headers.host === address ? controller(req, res) : res.writeHead(403).end());
  const send = data => {
    if (game.bufferedAmount > 65536) return game.terminate();
    if (game.readyState === 1) game.send(JSON.stringify(data));
  };
  game.once('close', () => {
    clearTimeout(timer);
    if (host) {
      for (const id of host.players.keys()) host.remove(id);
      host.close();
    }
    lan.close(); lan.closeAllConnections();
  });
  lan.on('error', () => game.close(1011));
  lan.listen(0, ip, () => {
    if (game.readyState !== 1) return lan.close();
    address = ip + ':' + lan.address().port;
    host = new ControllerHost({ server: lan, origin: 'http://' + address, maxPlayers: 2,
      game: { id: 'final-lap', name: 'Final Lap', controls: {} } });
    timer = setTimeout(() => game.close(4003), host.expires - Date.now());
    const invite = async () => {
      try { send({ qr: (await host.qrPNG()).toString('base64') }); } catch { game.close(1011); }
    };
    host.on('invitation', invite);
    host.on('join', ({ playerId }) => send({ id: playerId, status: 'paired' }));
    host.on('disconnect', ({ playerId }) => send({ id: playerId, status: 'lost' }));
    host.on('removed', ({ playerId }) => send({ id: playerId, status: 'left' }));
    host.on('input', ({ playerId, input }) => send({ id: playerId, input }));
    host.on('event', ({ playerId, event, payload }) => {
      if (event === 'controller-leave') host.remove(playerId);
      else if (event === 'press' && typeof payload.key === 'string' && payload.key.length <= 12 && typeof payload.view === 'string' && payload.view.length <= 16) send({ id: playerId, key: payload.key, view: payload.view });
    });
    game.on('message', data => {
      try {
        const { id, view, remove } = JSON.parse(data);
        if (remove) host.remove(id);
        else if (view) host.setView(id, view);
      } catch { game.close(1008); }
    });
    invite();
  });
}

export function serve(html, ip = '127.0.0.1', port = 4815) {
  if (!isIPv4(ip) || !/^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip))
    throw Error('Choose a private IPv4 address on this computer.');
  let local;
  const server = createServer((req, res) => {
    if (req.headers.host !== local || req.method !== 'GET' || req.url !== '/') return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "connect-src ws://" + local + "; frame-ancestors 'none'" }).end(html);
  });
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  server.on('upgrade', (req, socket, head) => {
    if (req.headers.host !== local || req.headers.origin !== 'http://' + local || req.url !== '/phones' || sockets.clients.size)
      return socket.destroy();
    sockets.handleUpgrade(req, socket, head, game => room(game, ip));
  });
  return server.listen(port, '127.0.0.1', () => {
    local = '127.0.0.1:' + server.address().port;
    if (port) console.log('Open http://' + local, ip === '127.0.0.1' ? '(loopback test only)' : '(trusted Wi-Fi)');
  });
}
