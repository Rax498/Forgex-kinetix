// WebSocket: browsers send intents, the server sends back views.
import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { IntentSchema, type Intent, type ServerMessage, type ShowSpec } from '@app/shared';
import { GameError, type Session } from '../engine/session';
import type { Sessions } from '../engine/sessions';

interface Client {
  ws: WebSocket;
  roomId?: string;
  role?: 'host' | 'player';
  playerId?: string;
}

export function attachWs(opts: {
  server: Server;
  sessions: Sessions;
  defaultGameId: string;
  joinUrl: (roomId: string) => string;
  /** Creates a custom event (a show) from the builder. */
  createShow: (spec: ShowSpec) => Session;
}) {
  const { sessions, joinUrl } = opts;
  const wss = new WebSocketServer({ server: opts.server, path: '/ws' });
  const clients = new Set<Client>();

  const send = (c: Client, msg: ServerMessage) => {
    if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(msg));
  };

  const sendError = (c: Client, err: unknown) => {
    if (err instanceof GameError) return send(c, { type: 'error', code: err.code });
    console.error('[ws]', err);
    send(c, { type: 'error', code: 'server_error' });
  };

  function broadcast(session: Session) {
    for (const c of clients) {
      if (c.roomId !== session.id) continue;
      try {
        if (c.role === 'host') send(c, { type: 'view', view: session.hostView(joinUrl(session.id)) });
        else if (c.role === 'player' && c.playerId) send(c, { type: 'view', view: session.playerView(c.playerId) });
      } catch (err) {
        sendError(c, err);
      }
    }
  }

  function sessionOf(id: string | undefined): Session {
    const s = id ? sessions.get(id) : undefined;
    if (!s) throw new GameError('room_not_found');
    return s;
  }

  /** Runs an async session call and reports failures to the client. */
  const run = (c: Client, p: Promise<void>) => p.catch((err) => sendError(c, err));

  function handle(c: Client, intent: Intent) {
    // ---- joining (no session yet) ----
    switch (intent.type) {
      case 'createRoom': {
        const s = intent.show ? opts.createShow(intent.show) : sessions.create(intent.gameId || opts.defaultGameId);
        Object.assign(c, { roomId: s.id, role: 'host', playerId: undefined });
        send(c, { type: 'roomCreated', roomId: s.id, hostKey: s.hostKey });
        broadcast(s);
        return run(c, s.prepare(intent.prompt));
      }
      case 'hostResume': {
        const s = sessionOf(intent.roomId);
        if (s.hostKey !== intent.hostKey) throw new GameError('room_not_found');
        Object.assign(c, { roomId: s.id, role: 'host', playerId: undefined });
        return broadcast(s);
      }
      case 'join': {
        const s = sessionOf(intent.roomId);
        const p = s.join(intent.name);
        Object.assign(c, { roomId: s.id, role: 'player', playerId: p.id });
        send(c, { type: 'joined', roomId: s.id, playerId: p.id });
        return broadcast(s);
      }
      case 'resume': {
        const s = sessionOf(intent.roomId);
        s.player(intent.playerId);
        Object.assign(c, { roomId: s.id, role: 'player', playerId: intent.playerId });
        s.setConnected(intent.playerId, true);
        return broadcast(s);
      }
    }

    // ---- inside a session ----
    const s = sessionOf(c.roomId);
    if (c.role === 'host') {
      switch (intent.type) {
        case 'start':
          return s.start();
        case 'skip':
          return s.skip();
        case 'endGame':
          return s.stop();
        case 'actFor':
          if (s.openFloor) return run(c, s.act('', 'open', intent.text, 'voice')); // Speak button on the open floor
          if (!s.turn) return;
          return run(c, s.act(s.turn.playerId, intent.turnId, intent.text, 'voice'));
        default:
          return s.handleHost(intent);
      }
    }
    if (c.role === 'player' && c.playerId) {
      if (intent.type === 'act') return run(c, s.act(c.playerId, intent.turnId, intent.text, intent.via));
      return s.handlePlayer(c.playerId, intent);
    }
    throw new GameError('bad_intent');
  }

  wss.on('connection', (ws) => {
    const c: Client = { ws };
    clients.add(c);

    ws.on('message', (data) => {
      let json: unknown;
      try {
        json = JSON.parse(String(data));
      } catch {
        return send(c, { type: 'error', code: 'bad_intent' });
      }
      const parsed = IntentSchema.safeParse(json);
      if (!parsed.success) return send(c, { type: 'error', code: 'bad_intent' });
      try {
        handle(c, parsed.data);
      } catch (err) {
        sendError(c, err);
      }
    });

    ws.on('close', () => {
      clients.delete(c);
      if (c.role === 'player' && c.playerId) {
        const stillHere = [...clients].some((o) => o.playerId === c.playerId);
        if (!stillHere) sessions.get(c.roomId!)?.setConnected(c.playerId, false);
      }
    });
  });

  return broadcast;
}
