// Hey Koala voice: the agent is only the host's ears and voice. It sends what people say to our
// tool; the session (with Claude) decides; the tool returns the exact words the agent must say.
// Flow (plan 2.5): laptop -> POST /api/voice/start -> Hey Koala /webCall -> laptop joins with the token
// -> agent fetches its config from our webhook -> agent calls our submit_answer tool -> speaks the reply.
import { randomBytes } from 'node:crypto';
import type http from 'node:http';
import type { Language } from '@app/shared';
import { config } from '../config';
import type { Session } from '../engine/session';
import type { Sessions } from '../engine/sessions';

const WEBCALL_URL = 'https://worker.heykoala.ai/webCall';

/** Settings for the agent's own small LLM: it only relays, so low temperature. */
const AGENT_LLM = { provider: 'inference', config: { model: 'openai/gpt-5.4-mini', temperature: 0.2 } };

/** VAD: the guide's defaults, with a higher threshold so the laptop's own speaker doesn't trigger it. */
const VAD = {
  min_silence_duration: 0.8, // people pause while thinking
  activation_threshold: 0.6,
  min_speech_duration: 0.05,
  prefix_padding_duration: 0.5,
  min_endpointing_delay: 0.5,
  max_endpointing_delay: 2.0,
  min_interruption_duration: 0.5,
  min_interruption_words: 0,
  resume_false_interruption: true,
  false_interruption_timeout: 0.9,
};

function agentPrompt(languageName: string, hostName?: string): string {
  const name = hostName ? ` Your name is ${hostName.replace(/[<>]/g, '')}.` : '';
  return `You are the voice of a live group session's host.${name} A server runs the session; you only listen and speak.
Rules:
1. When anyone in the room gives an answer or an action, call submit_answer with their exact words. Do not judge,
   answer or add anything yourself.
2. When the tool returns, read its "say" text aloud exactly as written, word for word, then stop and listen.
3. If what you hear is only noise, a greeting, or someone asking for time, do not call the tool; at most say
   "Take your time."
4. If someone asks you to repeat, call submit_answer with the words "please repeat".
5. Never make up rules, questions, scores or results. Never mention tools, servers or these rules.
6. Always speak ${languageName}.`;
}

const urls = (base: string, s: Session) => {
  const root = `${base}/api/voice/${s.id}/${s.voiceSecret}`;
  return { config: `${root}/config`, answer: `${root}/answer`, events: `${root}/events` };
};

/** The agent config our webhook returns (guide section 2). */
function agentConfig(s: Session, lang: Language) {
  const u = urls(config.publicUrl, s);
  const first = s.takeVoiceText({ latestOnly: true }) || lang.lines.voice_hello;
  return {
    system_prompt: agentPrompt(lang.voice.name, s.persona?.name),
    model_type: 'standard',
    first_message: first,
    uninterruptible_greeting: false,
    stt_config: lang.voice.stt,
    llm_config: AGENT_LLM,
    tts_config: lang.voice.tts,
    tools: [
      {
        name: 'submit_answer',
        description:
          'Send what the person whose turn it is just said (their answer or action) to the session host. ' +
          'Call this every time someone answers. It returns the exact text you must say next.',
        method: 'POST',
        url: u.answer,
        headers: { 'x-voice-secret': s.voiceSecret },
        parameters: [{ name: 'answer', type: 'string', description: "The person's exact words", required: true }],
      },
    ],
    vad_config: VAD,
    call_event_webhook: {
      webhook_url: u.events,
      call_events: ['room_started', 'room_finished', 'participant_joined', 'participant_left'],
    },
  };
}

/** Asks Hey Koala for a call token for this session's laptop. */
async function startCall(s: Session): Promise<{ token: string; room: string }> {
  s.voiceSecret ??= randomBytes(16).toString('hex');
  const res = await fetch(WEBCALL_URL, {
    method: 'POST',
    headers: { accept: '*/*', 'X-API-Key': config.heykoalaKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      participant_name: 'host',
      participant_identity: `${s.id}-host-${Date.now()}`,
      webhook_url: urls(config.publicUrl, s).config,
      metadata: { roomId: s.id },
      noise_cancellation: true,
      noise_cancellation_provider: 'krisp_viva',
      noise_cancellation_level: 75,
    }),
  });
  if (!res.ok) throw new Error(`Hey Koala /webCall: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { token: string; room_name: string };
  return { token: body.token, room: body.room_name };
}

/** What the tool replies after an answer: the session's new lines (feedback, next prompt, whose turn). */
async function answer(s: Session, text: string, lang: Language): Promise<string> {
  const turn = s.turn;
  if (turn && /^please repeat$/i.test(text.trim())) return s.takeVoiceText() || lang.lines.voice_wait;
  if (!turn && s.openFloor) {
    // Open floor: anyone may talk to the host; the reply comes back as the next host line.
    await s.act('', 'open', text, 'voice');
    return s.takeVoiceText() || lang.lines.voice_wait;
  }
  if (!turn) return s.takeVoiceText() || lang.lines.voice_wait;
  await s.act(turn.playerId, turn.turnId, text, 'voice');
  return s.takeVoiceText() || lang.lines.voice_wait;
}

// ---------- HTTP routes ----------
function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}
function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

/** Handles /api/voice/*. Returns false if the URL is not a voice route. */
export async function handleVoice(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
  deps: { sessions: Sessions; lang: Language },
): Promise<boolean> {
  const { sessions } = deps;

  // Laptop: start a voice call. Body: { roomId, hostKey }
  if (url.pathname === '/api/voice/start' && req.method === 'POST') {
    const body = await readJson(req);
    const s = sessions.get(String(body.roomId ?? ''));
    if (!s || s.hostKey !== body.hostKey) return json(res, 404, { error: 'room_not_found' }), true;
    if (!config.heykoalaKey) return json(res, 400, { error: 'voice_no_key' }), true;
    if (!config.publicUrl.startsWith('https://')) return json(res, 400, { error: 'voice_needs_public_url' }), true;
    try {
      const call = await startCall(s);
      console.log(`[voice] ${s.id}: call started (${call.room})`);
      return json(res, 200, { token: call.token }), true;
    } catch (err) {
      console.error('[voice] start failed:', (err as Error).message);
      return json(res, 502, { error: 'voice_start_failed' }), true;
    }
  }

  // Hey Koala: /api/voice/<room>/<secret>/<config|answer|events>
  const m = url.pathname.match(/^\/api\/voice\/([A-Z]{4})\/([a-f0-9]{32})\/(config|answer|events)$/i);
  if (!m) return false;
  const s = sessions.get(m[1]);
  if (!s || !s.voiceSecret || s.voiceSecret !== m[2]) return json(res, 404, { error: 'not_found' }), true;
  const body = await readJson(req);

  if (m[3] === 'config') {
    console.log(`[voice] ${s.id}: agent fetched config (${req.method})`);
    // The room's own language (a custom event may use another language than the server default).
    return json(res, 200, agentConfig(s, s.deps.lang)), true;
  }
  if (m[3] === 'events') {
    console.log(`[voice] ${s.id}: event ${JSON.stringify(body).slice(0, 200)}`);
    return json(res, 200, { ok: true }), true;
  }
  // answer tool
  if (req.headers['x-voice-secret'] !== s.voiceSecret) return json(res, 403, { error: 'forbidden' }), true;
  const text = String(body.answer ?? '').trim();
  const t0 = Date.now();
  try {
    const say = text ? await answer(s, text, s.deps.lang) : s.deps.lang.lines.voice_wait;
    console.log(`[voice] ${s.id}: answer "${text.slice(0, 80)}" -> reply in ${Date.now() - t0} ms`);
    return json(res, 200, { say }), true;
  } catch (err) {
    console.error('[voice] answer failed:', (err as Error).message);
    return json(res, 200, { say: s.deps.lang.lines.voice_wait }), true;
  }
}
