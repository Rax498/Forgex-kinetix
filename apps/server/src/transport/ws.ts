// WebSocket: browsers send intents, the server sends back views.
import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { IntentSchema, type Intent, type ServerMessage } from '@app/shared';
import { GameError, type Room } from '../engine/room';
import type { Rooms } from '../engine/rooms';
import { hostView, playerView } from '../engine/views';

interface Client {
  ws: WebSocket;
  roomId?: string;
  role?: 'host' | 'player';
  playerId?: string;
}

export function attachWs(server: Server, rooms: Rooms, joinUrl: (roomId: string) => string) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const clients = new Set<Client>();

  const send = (c: Client, msg: ServerMessage) => {
    if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(msg));
  };

  const sendError = (c: Client, err: unknown) => {
    if (err instanceof GameError) return send(c, { type: 'error', code: err.code });
    console.error('[ws]', err);
    send(c, { type: 'error', code: 'server_error' });
  };

  function broadcast(room: Room) {
    for (const c of clients) {
      if (c.roomId !== room.id) continue;
      try {
        if (c.role === 'host') send(c, { type: 'view', view: hostView(room, joinUrl(room.id)) });
        else if (c.role === 'player' && c.playerId) send(c, { type: 'view', view: playerView(room, c.playerId) });
      } catch (err) {
        sendError(c, err);
      }
    }
  }

  function roomOf(id: string | undefined): Room {
    const room = id ? rooms.get(id) : undefined;
    if (!room) throw new GameError('room_not_found');
    return room;
  }

  function handle(c: Client, intent: Intent) {
    switch (intent.type) {
      case 'createRoom': {
        const room = rooms.create();
        Object.assign(c, { roomId: room.id, role: 'host', playerId: undefined });
        send(c, { type: 'roomCreated', roomId: room.id, hostKey: room.hostKey });
        return broadcast(room);
      }
      case 'hostResume': {
        const room = roomOf(intent.roomId);
        if (room.hostKey !== intent.hostKey) throw new GameError('room_not_found');
        Object.assign(c, { roomId: room.id, role: 'host', playerId: undefined });
        return broadcast(room);
      }
      case 'join': {
        const room = roomOf(intent.roomId);
        const p = room.join(intent.name);
        Object.assign(c, { roomId: room.id, role: 'player', playerId: p.id });
        send(c, { type: 'joined', roomId: room.id, playerId: p.id });
        return broadcast(room);
      }
      case 'resume': {
        const room = roomOf(intent.roomId);
        room.player(intent.playerId);
        Object.assign(c, { roomId: room.id, role: 'player', playerId: intent.playerId });
        room.setConnected(intent.playerId, true);
        return broadcast(room);
      }
    }

    const room = roomOf(c.roomId);
    if (c.role === 'host') {
      if (intent.type === 'start') return room.start();
      if (intent.type === 'skip') return room.skip();
    }
    if (c.role === 'player' && c.playerId) {
      if (intent.type === 'pickHero') return room.pickHero(c.playerId, intent.hero);
      if (intent.type === 'act') {
        room.act(c.playerId, intent.turnId, intent.text, intent.via).catch((err) => sendError(c, err));
        return;
      }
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
        if (!stillHere) rooms.get(c.roomId!)?.setConnected(c.playerId, false);
      }
    });
  });

  return broadcast;
}
