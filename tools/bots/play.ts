// Plays a full session over WebSocket like real devices: 1 host + N phones.
// Usage: npx tsx tools/bots/play.ts [gameId] [players] [url]
//   e.g. npx tsx tools/bots/play.ts fire-safety 3
//        npx tsx tools/bots/play.ts placement-gd 3
//        npx tsx tools/bots/play.ts dm-quest 3 wss://abc.ngrok-free.dev/ws
import WebSocket from 'ws';
import type { HostView, Intent, PlayerView, ServerMessage } from '@app/shared';

const GAME = process.argv[2] ?? 'dm-quest';
const N = Number(process.argv[3] ?? 3);
const URL = process.argv[4] ?? 'ws://localhost:5173/ws';
const HEROES = ['warrior', 'trickster', 'seer', 'healer'];
const QUEST_IDEAS = ['ring the bell', 'search the hut', 'climb the tower', 'follow the waves', 'ask the ferryman'];
// Realistic answers for the example packs: the last bot always gives a poor answer.
const TALK_ANSWERS: [RegExp, string][] = [
  // scrim-briefing
  [/password|room id/i, 'I never share the room ID and password outside my squad'],
  [/checks? ?-?in|late|on time|slot/i, 'We must check in 15 minutes before match time, a late team loses its slot to the waiting list'],
  [/cheat|hack|script|emulator/i, 'Hacks, scripts and emulators are banned and the whole team gets banned'],
  [/substitut|fifth|extra player|registered player/i, 'Only the 4 registered players can play, I tell the organiser about a substitute before the match starts'],
  [/disconnect|connection|drops/i, 'The match continues and there is no rematch'],
  [/dispute|complain|broke the rules|unfair|report/i, 'As captain I send a screenshot or recording to the organiser within 10 minutes after the match, and the organiser decides'],
  [/mute|voice room|talking/i, 'I stay muted in the lobby voice room unless the host calls my team'],
  // event-quiz
  [/capital of karnataka|which city is the capital/i, 'Bengaluru'],
  [/rajyotsava|formation day|which date/i, 'It is on 1 November'],
  [/jog falls|which river/i, 'The Sharavathi river'],
  [/hampi|empire/i, 'The Vijayanagara Empire'],
  [/dance|coastal/i, 'Yakshagana'],
  [/dasara/i, 'Mysuru'],
  [/port|arabian/i, 'Mangaluru'],
  [/official language/i, 'Kannada'],
  // fire-safety
  [/charger|battery|spark|electric/i, 'I grab the CO2 extinguisher, never the water, because it is an electrical fire'],
  [/lift|elevator|alarm is ringing|floor/i, 'I do not use the goods lift, I walk to the nearest marked exit and go to the assembly point'],
  [/pallet|block|exit door|in front of/i, 'I move the pallet so the fire exit is clear and I tell my supervisor'],
  [/smoke|flame|fire/i, 'I press the nearest fire alarm and shout fire to warn people nearby'],
];
const POOR = 'I would wait and see what happens';
const talkAnswer = (prompt: string, bot: number) =>
  bot === N - 1 ? POOR : (TALK_ANSWERS.find(([re]) => re.test(prompt))?.[1] ?? POOR);
// Group discussion turns by round (opening, response, summary): the last bot is always off the topic.
const GD_TURNS = [
  'I think companies should hire for skills, because a person who can already do the job adds value from the first day. For example, many good programmers are self-taught.',
  'I agree with the earlier speaker that skills matter most, but I want to add that a degree still shows discipline, so companies should test skills and also look at the degree.',
  'To sum up, one side said skills show what a person can do today, and the other said degrees show discipline and basics. My final position is that skills should come first.',
];
const gdTurn = (round: number, bot: number) => (bot === N - 1 ? 'Umm, I like cricket a lot.' : (GD_TURNS[round - 1] ?? GD_TURNS[0]));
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
    // Auction: bid on about half the chances while the price is still low; the last bot never bids.
    if (v.kind === 'auction' && v.phase === 'bidding' && v.lot && !v.blocked && i < N - 1) {
      const key = `${v.lot.id}:${v.nextBid}`;
      if (!answered.has(key) && v.nextBid <= 8) {
        answered.add(key);
        if (Math.random() < 0.6) setTimeout(() => send({ type: 'bid', lotId: v.lot!.id }), 400 + Math.random() * 1500);
      }
    }
    if (v.yourTurn && v.turn && !answered.has(v.turn.turnId)) {
      answered.add(v.turn.turnId);
      const text =
        v.kind === 'quest'
          ? pick(QUEST_IDEAS)
          : v.style === 'discussion'
            ? gdTurn(v.prompt?.index ?? 1, i)
            : talkAnswer(v.prompt?.text ?? '', i);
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
if (v.kind === 'auction') {
  console.log(`\nSUMMARY: ${v.summary}`);
  for (const team of v.teams) console.log(`  ${team.name}: purse ${team.purse}  squad ${team.squad.map((b) => `${b.name} ${b.price}`).join(', ') || '-'}`);
}
if (v.kind === 'talk' && v.report) {
  console.log(`\nREPORT: ${v.report.summary}`);
  console.log(`weak points: ${v.report.weakPoints.join(' | ')}`);
  for (const r of v.report.rows) console.log(`  ${r.name}: ${r.score}/${r.max} (${r.percent}%) ${r.passed ? 'PASSED' : 'RE-TRAIN'}`);
}
console.log(`\nRESULT: ${v.result}  ai=${v.aiStatus}  scores ${v.players.map((p) => `${p.name}=${p.score}`).join(' ')}`);
process.exit(0);
