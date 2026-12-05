// Wires everything together. Swap providers in .env, not here.
import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { createLlm } from './ai';
import { config } from './config';
import { loadContent } from './content/load';
import { Room } from './engine/room';
import { Rooms } from './engine/rooms';
import { recordEvent } from './store/log';
import { attachWs } from './transport/ws';

const content = loadContent(config.game, config.lang);
const llm = createLlm(config.llm, content.lang);
const theme = config.theme || content.game.theme;

function lanAddress(): string {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return 'localhost';
}
const baseUrl = config.publicUrl || `http://${lanAddress()}:${config.webPort}`;
const joinUrl = (roomId: string) => `${baseUrl}/#/play/${roomId}`;

let broadcast: (room: Room) => void = () => {};
const rooms = new Rooms(
  (id) =>
    new Room(id, {
      ...content,
      appName: config.appName,
      theme,
      llm,
      aiTimeoutMs: config.aiTimeoutMs,
      onChange: (room) => broadcast(room),
      record: recordEvent,
    }),
);

const server = http.createServer((req, res) => {
  if (req.url === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, app: config.appName, theme, llm: llm.name, lang: config.lang, game: config.game }));
    return;
  }
  res.writeHead(404).end();
});
broadcast = attachWs(server, rooms, joinUrl);

server.listen(config.port, () => {
  console.log(`[server] ${config.appName} on :${config.port}  game=${config.game} lang=${config.lang} llm=${llm.name}`);
  console.log(`[server] laptop: http://localhost:${config.webPort}/#/host   phones join via ${baseUrl}`);
});
