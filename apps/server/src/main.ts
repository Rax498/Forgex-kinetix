// Wires everything together. Change providers and settings in .env, not here.
import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { createLlm } from './ai';
import { handleApi } from './api/v1';
import { config } from './config';
import { loadLanguage } from './content/load';
import type { RoomSummary } from '@app/shared';
import type { Session } from './engine/session';
import { Sessions } from './engine/sessions';
import { loadCatalog } from './events';
import { TalkSession } from './events/talk/session';
import { recordEvent } from './store/log';
import { attachWs } from './transport/ws';
import { handleVoice } from './voice/heykoala';

const lang = loadLanguage(config.lang);
const catalog = loadCatalog(config.lang);
const llm = createLlm(config.llm);
if (!catalog.games.some((g) => g.id === config.game)) throw new Error(`GAME=${config.game} not found in games/`);

function lanAddress(): string {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return 'localhost';
}
const baseUrl = config.publicUrl || `http://${lanAddress()}:${config.webPort}`;
const joinUrl = (roomId: string) => `${baseUrl}/#/play/${roomId}`;

let broadcast: (s: Session) => void = () => {};
const sessions = new Sessions((id, gameId) =>
  catalog.create(gameId, id, {
    appName: config.appName,
    lang,
    llm,
    aiTimeoutMs: config.aiTimeoutMs,
    theme: config.theme || undefined,
    onChange: (s) => broadcast(s),
    record: recordEvent,
  }),
);

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://local');
  if (url.pathname.startsWith('/api/voice/') && (await handleVoice(req, res, url, { sessions, lang }))) return;
  if (await handleApi(req, res, url, { sessions, catalog, baseUrl, joinUrl })) return;
  if (url.pathname === '/api/health') {
    const theme = config.theme || catalog.games.find((g) => g.id === config.game)?.theme;
    return json(res, 200, { ok: true, app: config.appName, theme, llm: llm.name, lang: lang.code, defaultGame: config.game });
  }
  if (url.pathname === '/api/games') {
    return json(res, 200, catalog.games);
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
    const csv = s instanceof TalkSession ? s.reportCsv() : null;
    if (!csv) return json(res, 404, { error: 'no_report' });
    res.writeHead(200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="report-${s.id}.csv"`,
    });
    return res.end('﻿' + csv); // BOM so Excel reads UTF-8
  }
  res.writeHead(404).end();
});
broadcast = attachWs({ server, sessions, defaultGameId: config.game, joinUrl });

server.listen(config.port, () => {
  console.log(`[server] ${config.appName} on :${config.port}  lang=${lang.code} llm=${llm.name}`);
  console.log(`[server] events: ${catalog.games.map((g) => `${g.id} (${g.type})`).join(', ')}`);
  console.log(`[server] laptop: http://localhost:${config.webPort}/#/host   phones join via ${baseUrl}`);
});
