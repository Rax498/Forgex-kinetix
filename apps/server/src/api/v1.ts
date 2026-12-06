// Host API (v1): lets another app start and watch AI-hosted rooms without using our screens.
//   GET  /api/v1/events                      the room types this server can host
//   POST /api/v1/rooms {event, material?}    create a room; returns roomId, hostKey, joinUrl, hostUrl
//   POST /api/v1/rooms {show: {...}}         create a custom event (persona, language, blocks); see ShowSpecSchema
//   GET  /api/v1/rooms/<id>                  the room's live state (needs the room's host key)
//   POST /api/v1/rooms/<id>/start | /end     start or end the room (needs the room's host key)
// If API_KEY is set in .env, creating rooms and listing events need the header "x-api-key".
// The host key goes in the header "x-host-key" (or ?key=). Browsers may call it from any site (CORS).
import type http from 'node:http';
import { ShowSpecSchema, type ShowSpec } from '@app/shared';
import { config } from '../config';
import { GameError, type Session } from '../engine/session';
import type { Sessions } from '../engine/sessions';
import type { EventCatalog } from '../events';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-api-key, x-host-key',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json', ...CORS });
  res.end(JSON.stringify(body));
}

export function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw.length < 60_000 ? (raw += c) : undefined));
    req.on('end', () => {
      try {
        const body = raw ? JSON.parse(raw) : {};
        resolve(body && typeof body === 'object' ? body : {});
      } catch {
        resolve({});
      }
    });
  });
}

/** Handles /api/v1/*. Returns false if the URL is not an API route. */
export async function handleApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
  deps: {
    sessions: Sessions;
    catalog: EventCatalog;
    baseUrl: () => string;
    joinUrl: (roomId: string) => string;
    createShow: (spec: ShowSpec) => Session;
  },
): Promise<boolean> {
  if (!url.pathname.startsWith('/api/v1/')) return false;
  const { sessions, catalog } = deps;
  if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end(), true;

  const path = url.pathname.slice('/api/v1'.length);
  const keyOk = !config.apiKey || req.headers['x-api-key'] === config.apiKey;
  const links = (s: Session) => ({ joinUrl: deps.joinUrl(s.id), hostUrl: `${deps.baseUrl()}/#/host/${s.id}/${s.hostKey}` });

  if (path === '/events' && req.method === 'GET') {
    if (!keyOk) return json(res, 401, { error: 'bad_api_key' }), true;
    return json(res, 200, catalog.games), true;
  }

  if (path === '/rooms' && req.method === 'POST') {
    if (!keyOk) return json(res, 401, { error: 'bad_api_key' }), true;
    const body = await readJson(req);
    if (body.show !== undefined) {
      const spec = ShowSpecSchema.safeParse(body.show);
      if (!spec.success) return json(res, 400, { error: 'bad_show', issues: spec.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }), true;
      let s: Session;
      try {
        s = deps.createShow(spec.data);
      } catch {
        return json(res, 400, { error: 'bad_show' }), true;
      }
      s.prepare().catch((err) => console.error('[api] prepare failed:', (err as Error).message));
      return json(res, 201, { roomId: s.id, hostKey: s.hostKey, event: 'custom', phase: s.phase, ...links(s) }), true;
    }
    const event = String(body.event ?? '');
    if (!catalog.games.some((g) => g.id === event)) return json(res, 400, { error: 'unknown_event', events: catalog.games.map((g) => g.id) }), true;
    const material = typeof body.material === 'string' ? body.material.slice(0, 4000) : undefined;
    const s = sessions.create(event);
    // The AI prepares the room in the background; people can already join.
    s.prepare(material).catch((err) => console.error('[api] prepare failed:', (err as Error).message));
    return json(res, 201, { roomId: s.id, hostKey: s.hostKey, event, phase: s.phase, ...links(s) }), true;
  }

  const m = path.match(/^\/rooms\/([A-Z]{4})(\/start|\/end)?$/i);
  if (!m) return json(res, 404, { error: 'not_found' }), true;
  const s = sessions.get(m[1]);
  const hostKey = req.headers['x-host-key'] ?? url.searchParams.get('key');
  if (!s || s.hostKey !== hostKey) return json(res, 404, { error: 'room_not_found' }), true;

  try {
    if (m[2] && req.method === 'POST') {
      if (m[2] === '/start') s.start();
      else s.stop();
      return json(res, 200, { roomId: s.id, phase: s.phase }), true;
    }
    if (!m[2] && req.method === 'GET') {
      // The same state our own host screen gets: players, the current turn or lot, and the report at the end.
      return json(res, 200, { roomId: s.id, event: s.meta.id, phase: s.phase, result: s.result, ...links(s), state: s.hostView(deps.joinUrl(s.id)) }), true;
    }
  } catch (err) {
    if (err instanceof GameError) return json(res, 409, { error: err.code }), true;
    throw err;
  }
  return json(res, 405, { error: 'method_not_allowed' }), true;
}
