// Voice routes as Hey Koala calls them: config webhook, answer tool, secrets. Mock AI; no real call.
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { ShowSpecSchema, TalkContentSchema, TalkGameSchema } from '@app/shared';
import { createMockLlm } from '../ai/mock';
import { config } from '../config';
import { loadFile, loadLanguage } from '../content/load';
import { Sessions } from '../engine/sessions';
import { loadCatalog } from '../events';
import { ShowSession } from '../events/show/session';
import { TalkSession } from '../events/talk/session';
import { handleVoice } from './heykoala';

const lang = loadLanguage('en');
const game = loadFile(TalkGameSchema, 'games/fire-safety/game.yaml');
const content = loadFile(TalkContentSchema, 'games/fire-safety/en.yaml');
const sessions = new Sessions(
  (id) => new TalkSession(id, game, content, { appName: 'T', lang, llm: createMockLlm(0), aiTimeoutMs: 1000, onChange: () => {}, record: () => {} }),
);
let base = '';
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://local');
  if (!(await handleVoice(req, res, url, { sessions, lang }))) res.writeHead(404).end();
});
before(async () => {
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://localhost:${(server.address() as { port: number }).port}`;
  config.publicUrl = 'https://example.test';
});
after(() => server.close());

test('voice: config webhook gives Sarvam speech, our tool and a first message', async () => {
  const s = sessions.create('fire-safety') as TalkSession;
  await s.prepare();
  s.voiceSecret = 'a'.repeat(32);
  const res = await fetch(`${base}/api/voice/${s.id}/${s.voiceSecret}/config`, { method: 'POST', body: '{}' });
  assert.equal(res.status, 200);
  const cfg = await res.json();
  assert.equal((cfg.stt_config as { provider: string }).provider, 'sarvam');
  assert.equal((cfg.tts_config as { provider: string }).provider, 'sarvam');
  assert.equal(cfg.tools[0].name, 'submit_answer');
  assert.equal(cfg.tools[0].url, `https://example.test/api/voice/${s.id}/${s.voiceSecret}/answer`);
  assert.equal(cfg.tools[0].headers['x-voice-secret'], s.voiceSecret);
  assert.ok(cfg.first_message.length > 0);
  s.stop();
});

test('voice: a spoken answer is checked and the reply has feedback, then the next situation', async () => {
  const s = sessions.create('fire-safety') as TalkSession;
  await s.prepare();
  s.voiceSecret = 'b'.repeat(32);
  const [a, b] = [s.join('Asha'), s.join('Ravi')];
  s.start();
  s.takeVoiceText(); // the briefing and first prompt were already spoken
  const expected = s.pack!.prompts[0].expected.join(' and ');
  const res = await fetch(`${base}/api/voice/${s.id}/${s.voiceSecret}/answer`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-voice-secret': s.voiceSecret },
    body: JSON.stringify({ answer: expected }),
  });
  const { say } = (await res.json()) as { say: string };
  assert.equal(s.checks[0].playerName, 'Asha');
  assert.equal(s.checks[0].verdict, 'correct');
  assert.match(say, /Asha/); // feedback to Asha
  assert.match(say, /Ravi/); // then Ravi's situation
  assert.equal(s.turn!.playerId, b.id);
  void a;
  s.stop();
});

test('voice: wrong secret or missing header is refused', async () => {
  const s = sessions.create('fire-safety') as TalkSession;
  await s.prepare();
  s.voiceSecret = 'c'.repeat(32);
  const wrong = await fetch(`${base}/api/voice/${s.id}/${'d'.repeat(32)}/config`);
  assert.equal(wrong.status, 404);
  const noHeader = await fetch(`${base}/api/voice/${s.id}/${s.voiceSecret}/answer`, { method: 'POST', body: '{"answer":"x"}' });
  assert.equal(noHeader.status, 403);
  s.stop();
});

test('voice: a custom event in Kannada gives Kannada speech and the persona name to the agent', async () => {
  const kn = loadLanguage('kn');
  const spec = ShowSpecSchema.parse({ title: 'T', persona: { name: 'Meera', style: '' }, lang: 'kn', blocks: [{ activity: 'check', count: 1 }] });
  const s = sessions.add(
    (id) => new ShowSession(id, spec, loadCatalog('kn'), { appName: 'T', lang: kn, llm: createMockLlm(0), aiTimeoutMs: 1000, onChange: () => {}, record: () => {} }),
  );
  await s.prepare();
  s.voiceSecret = 'e'.repeat(32);
  const cfg = await (await fetch(`${base}/api/voice/${s.id}/${s.voiceSecret}/config`, { method: 'POST', body: '{}' })).json();
  assert.equal((cfg.stt_config as { config: { language: string } }).config.language, 'kn-IN');
  assert.equal((cfg.tts_config as { config: { target_language_code: string } }).config.target_language_code, 'kn-IN');
  assert.match(cfg.system_prompt, /Your name is Meera/);
  s.stop();
});
