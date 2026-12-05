// Plays a full session over WebSocket like real devices: 1 host + N phones.
// Usage: npx tsx tools/bots/play.ts [gameId] [players] [url]
//   e.g. npx tsx tools/bots/play.ts fire-safety 3
//        npx tsx tools/bots/play.ts dm-quest 3 wss://abc.ngrok-free.dev/ws
import WebSocket from 'ws';
import type { HostView, Intent, PlayerView, ServerMessage } from '@app/shared';

const GAME = process.argv[2] ?? 'dm-quest';
const N = Number(process.argv[3] ?? 3);
const URL = process.argv[4] ?? 'ws://localhost:5173/ws';
const HEROES = ['warrior', 'trickster', 'seer', 'healer'];
const QUEST_IDEAS = ['ring the bell', 'search the hut', 'climb the tower', 'follow the waves', 'ask the ferryman'];
// Realistic answers for the fire-safety example: the last bot always gives a poor answer.
const TALK_ANSWERS: [RegExp, string][] = [
  [/charger|battery|spark|electric/i, 'I grab the CO2 extinguisher, never the water, because it is an electrical fire'],
  [/lift|elevator|alarm is ringing|floor/i, 'I do not use the goods lift, I walk to the nearest marked exit and go to the assembly point'],
  [/pallet|block|exit door|in front of/i, 'I move the pallet so the fire exit is clear and I tell my supervisor'],
  [/smoke|flame|fire/i, 'I press the nearest fire alarm and shout fire to warn people nearby'],
];
const POOR = 'I would wait and see what happens';
const talkAnswer = (prompt: string, bot: number) =>
  bot === N - 1 ? POOR : (TALK_ANSWERS.find(([re]) => re.test(prompt))?.[1] ?? POOR);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

function connect(onMsg: (m: ServerMessage, send: (i: Intent) => void) => void) {
  return new Promise<(i: Intent) => void>((resolve, reject) => {
    const ws = new WebSocket(URL);
    const send = (i: Intent) => ws.send(JSON.stringify(i));
    ws.on('message', (d) => onMsg(JSON.parse(String(d)), send));
    ws.on('open', () => resolve(send));
    ws.on('error', reject);
  });
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms: number, what: string) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await wait(100);
  }
}

let roomId = '';
let host: HostView | null = null;
const sendHost = await connect((m) => {
  if (m.type === 'roomCreated') roomId = m.roomId;
  if (m.type === 'view') host = m.view as HostView;
  if (m.type === 'error') console.log('[host] error', m.code);
});
sendHost({ type: 'createRoom', gameId: GAME });
await until(() => !!roomId, 10_000, 'room');
console.log(`room ${roomId} (${GAME})`);

for (let i = 0; i < N; i++) {
  const answered = new Set<string>();
  const send = await connect((m, send) => {
    if (m.type === 'error') console.log(`[P${i + 1}] error`, m.code);
    if (m.type !== 'view') return;
    const v = m.view as PlayerView;
    if (v.kind === 'quest' && !v.hero && (v.phase === 'lobby' || v.phase === 'preparing')) send({ type: 'pickHero', hero: HEROES[i] });
    if (v.yourTurn && v.turn && !answered.has(v.turn.turnId)) {
      answered.add(v.turn.turnId);
      const text = v.kind === 'quest' ? pick(QUEST_IDEAS) : talkAnswer(v.prompt?.text ?? '', i);
      send({ type: 'act', turnId: v.turn.turnId, text, via: 'text' });
    }
  });
  send({ type: 'join', roomId, name: `Bot${i + 1}` });
}

const ready = () => {
  const h = host as HostView | null;
  return !!h && h.phase === 'lobby' && h.players.length === N && (h.kind !== 'quest' || h.players.every((p) => p.roleName));
};
await until(ready, 120_000, 'lobby with everyone ready (AI preparing?)');
sendHost({ type: 'start' });
await until(() => (host as HostView | null)?.phase === 'ended', 300_000, 'the end');

const v = host as unknown as HostView;
for (const l of v.log) console.log(`  [${l.kind}] ${l.text}`);
if (v.kind === 'talk' && v.report) {
  console.log(`\nREPORT: ${v.report.summary}`);
  console.log(`weak points: ${v.report.weakPoints.join(' | ')}`);
  for (const r of v.report.rows) console.log(`  ${r.name}: ${r.score}/${r.max} (${r.percent}%) ${r.passed ? 'PASSED' : 'RE-TRAIN'}`);
}
console.log(`\nRESULT: ${v.result}  ai=${v.aiStatus}  scores ${v.players.map((p) => `${p.name}=${p.score}`).join(' ')}`);
process.exit(0);
