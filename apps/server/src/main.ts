// Wires everything together. Change providers and settings in .env, not here.
import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { createLlm } from './ai';
import { handleApi, readJson } from './api/v1';
import { runTask } from './ai';
import { draftTask } from './events/show/draft';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config';
import { loadLanguage } from './content/load';
import type { Language, RoomSummary, ShowSpec, LibraryResponse } from '@app/shared';
import { GameError, type Session, type SessionDeps } from './engine/session';
import { Sessions } from './engine/sessions';
import { loadCatalog, type EventCatalog } from './events';
import { ShowSession } from './events/show/session';
import { TalkSession } from './events/talk/session';
import { recordEvent } from './store/log';
import { attachWs } from './transport/ws';
import { handleVoice } from './voice/heykoala';

// Every language file and the templates in each language are loaded once; a custom event picks its language.
const langCodes = readdirSync(path.join(ROOT, 'languages'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5));
if (!langCodes.includes(config.lang)) throw new Error(`APP_LANG=${config.lang}: no languages/${config.lang}.json`);
const languages = new Map<string, Language>(langCodes.map((c) => [c, loadLanguage(c)]));
const catalogs = new Map<string, EventCatalog>(langCodes.map((c) => [c, loadCatalog(c)]));
const lang = languages.get(config.lang)!;
const catalog = catalogs.get(config.lang)!;
const llm = createLlm(config.llm);
if (!catalog.games.some((g) => g.id === config.game)) throw new Error(`GAME=${config.game} not found in games/`);

function lanAddress(): string {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return 'localhost';
}
// PUBLIC_URL=auto (or empty): use the running ngrok tunnel's address, re-checked every 10 s,
// so a restarted tunnel with a new address doesn't break the QR code or voice. (Same as master.)
const autoUrl = !config.publicUrl || config.publicUrl === 'auto';
async function findNgrokUrl() {
  try {
    const r = await fetch('http://127.0.0.1:4040/api/tunnels', { signal: AbortSignal.timeout(2000) });
    const { tunnels } = (await r.json()) as { tunnels: { public_url: string }[] };
    const url = tunnels.find((t) => t.public_url.startsWith('https://'))?.public_url ?? '';
    if (url && url !== config.publicUrl) console.log(`[server] public address (ngrok): ${url}`);
    config.publicUrl = url;
  } catch {
    config.publicUrl = ''; // no tunnel running: phones on the same Wi-Fi only
  }
}
if (autoUrl) {
  config.publicUrl = '';
  void findNgrokUrl();
  setInterval(findNgrokUrl, 10_000).unref();
}
const baseUrl = () => config.publicUrl || `http://${lanAddress()}:${config.webPort}`;
const joinUrl = (roomId: string) => `${baseUrl()}/#/play/${roomId}`;

let broadcast: (s: Session) => void = () => {};
const depsFor = (l: Language): SessionDeps => ({
  appName: config.appName,
  lang: l,
  llm,
  aiTimeoutMs: config.aiTimeoutMs,
  theme: config.theme || undefined,
  onChange: (s) => broadcast(s),
  record: recordEvent,
});
const sessions = new Sessions((id, gameId) => catalog.create(gameId, id, depsFor(lang)));

/** A custom event from the builder (or the API), in its own language. */
function createShow(spec: ShowSpec): Session {
  const code = languages.has(spec.lang) ? spec.lang : config.lang;
  const cat = catalogs.get(code)!;
  if (spec.blocks.some((b) => !cat.activities.some((t) => t.id === b.activity))) throw new GameError('bad_intent');
  return sessions.add((id) => new ShowSession(id, { ...spec, lang: code }, cat, depsFor(languages.get(code)!)));
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://local');
  if (url.pathname.startsWith('/api/voice/') && (await handleVoice(req, res, url, { sessions, lang }))) return;
  if (await handleApi(req, res, url, { sessions, catalog, baseUrl, joinUrl, createShow })) return;
  if (url.pathname === '/api/health') {
    const theme = config.theme || catalog.games.find((g) => g.id === config.game)?.theme;
    return json(res, 200, { ok: true, app: config.appName, theme, llm: llm.name, lang: lang.code, defaultGame: config.game });
  }
  if (url.pathname === '/api/games') {
    return json(res, 200, catalog.games);
  }
  // "Describe your event": the AI drafts a custom event for the builder. Body: { text, lang, reference? }.
  if (url.pathname === '/api/draft' && req.method === 'POST') {
    const body = await readJson(req);
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1500) : '';
    const code = typeof body.lang === 'string' && languages.has(body.lang) ? body.lang : config.lang;
    if (text.length < 10) return json(res, 400, { error: 'draft_too_short' });
    try {
      const reference = typeof body.reference === 'string' ? body.reference.slice(0, 12000) : '';
      const { value } = await runTask(llm, draftTask(text, languages.get(code)!, catalogs.get(code)!, reference), config.aiTimeoutMs);
      return value ? json(res, 200, { spec: value }) : json(res, 502, { error: 'draft_failed' });
    } catch {
      return json(res, 502, { error: 'draft_failed' });
    }
  }
  // The activity library and ready events, for the event builder.
  if (url.pathname === '/api/library') {
    const body: LibraryResponse = { activities: catalog.activities, recipes: catalog.recipes, languages: langCodes };
    return json(res, 200, body);
  }
  // Operations screen: every room this server is running (newest first). No keys or answers.
  if (url.pathname === '/api/rooms') {
    const rooms: RoomSummary[] = sessions
      .all()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 60)
      .map((s) => ({
        roomId: s.id,
        gameId: s.meta.id,
        title: s.meta.title,
        icon: s.meta.icon,
        module: s.meta.module,
        phase: s.phase,
        players: s.players.length,
        connected: s.players.filter((p) => p.connected).length,
        turnName: s.turn ? (s.players.find((p) => p.id === s.turn!.playerId)?.name ?? null) : null,
        aiStatus: s.aiStatus,
        voice: !!s.voiceSecret,
        createdAt: s.createdAt,
      }));
    return json(res, 200, rooms);
  }
  // Report download for the host: /api/rooms/ABCD/report.csv?key=<hostKey>
  const m = url.pathname.match(/^\/api\/rooms\/([A-Z]{4})\/report\.csv$/i);
  if (m) {
    const s = sessions.get(m[1]);
    if (!s || s.hostKey !== url.searchParams.get('key')) return json(res, 404, { error: 'not_found' });
    const target = s instanceof ShowSession ? s.reportSession() : s; // a custom event: its current block
    const csv = target instanceof TalkSession ? target.reportCsv() : null;
    if (!csv) return json(res, 404, { error: 'no_report' });
    res.writeHead(200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="report-${s.id}.csv"`,
    });
    return res.end('﻿' + csv); // BOM so Excel reads UTF-8
  }
  res.writeHead(404).end();
});
broadcast = attachWs({ server, sessions, defaultGameId: config.game, joinUrl, createShow });

server.listen(config.port, () => {
  console.log(`[server] ${config.appName} on :${config.port}  lang=${lang.code} llm=${llm.name}`);
  console.log(`[server] events: ${catalog.games.map((g) => `${g.id} (${g.type})`).join(', ')}`);
  console.log(`[server] laptop: http://localhost:${config.webPort}/#/host   phones join via ${baseUrl()}`);
});
