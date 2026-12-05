// Plays a full game over WebSocket like real devices: 1 host + N phones.
// Usage: npx tsx tools/bots/play.ts [url] [players]   (default ws://localhost:5173/ws, 3)
import WebSocket from 'ws';
import type { HostView, Intent, PlayerView, ServerMessage } from '@app/shared';

const URL = process.argv[2] ?? 'ws://localhost:5173/ws';
const N = Number(process.argv[3] ?? 3);
const HEROES = ['warrior', 'trickster', 'seer', 'healer'] as const;
const IDEAS = ['ring the bell', 'search the hut', 'climb the tower', 'follow the waves', 'ask the ferryman'];

function connect(onMsg: (m: ServerMessage, send: (i: Intent) => void) => void) {
  return new Promise<(i: Intent) => void>((resolve) => {
    const ws = new WebSocket(URL);
    const send = (i: Intent) => ws.send(JSON.stringify(i));
    ws.on('message', (d) => onMsg(JSON.parse(String(d)), send));
    ws.on('open', () => resolve(send));
  });
}

let roomId = '';
let hostView: HostView | null = null;
const host = await connect((m) => {
  if (m.type === 'roomCreated') roomId = m.roomId;
  if (m.type === 'view') hostView = m.view as HostView;
  if (m.type === 'error') console.log('[host] error', m.code);
});
host({ type: 'createRoom' });
while (!roomId) await new Promise((r) => setTimeout(r, 50));
console.log('room', roomId);

for (let i = 0; i < N; i++) {
  const sentFor = new Set<string>();
  const send = await connect((m, send) => {
    if (m.type === 'joined') send({ type: 'pickHero', hero: HEROES[i] });
    if (m.type === 'error') console.log(`[P${i + 1}] error`, m.code);
    if (m.type !== 'view') return;
    const v = m.view as PlayerView;
    if (v.yourTurn && v.turn && !sentFor.has(v.turn.turnId)) {
      sentFor.add(v.turn.turnId);
      send({ type: 'act', turnId: v.turn.turnId, text: IDEAS[Math.floor(Math.random() * IDEAS.length)], via: 'text' });
    }
  });
  send({ type: 'join', roomId, name: `Bot${i + 1}` });
}

while (!hostView || hostView.players.length < N || hostView.players.some((p) => !p.hero)) {
  await new Promise((r) => setTimeout(r, 50));
}
host({ type: 'start' });

const t0 = Date.now();
while ((hostView as HostView | null)?.phase !== 'ended') {
  if (Date.now() - t0 > 60_000) throw new Error('game did not finish in 60 s');
  await new Promise((r) => setTimeout(r, 100));
}
const v = hostView as HostView;
for (const l of v.log) console.log(`  [${l.kind}] ${l.text}`);
console.log(`RESULT: ${v.result}  tide ${v.tide.value}/${v.tide.limit}  scores ${v.players.map((p) => `${p.name}=${p.score}`).join(' ')}`);
process.exit(0);
