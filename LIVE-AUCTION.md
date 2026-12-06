# Kinetix: the `live-auction` branch

Kinetix is an AI voice host for live group rooms. People join a room from their phones with a
four-letter code, a laptop shows the shared screen, and the AI runs the session: it asks, listens,
judges, keeps score and writes the report. No human host is needed.

This branch is the most complete one. It contains everything in `master` and `placement-gd`, and adds:

- a **mock player auction** run by an AI auctioneer;
- a **Host API** (`/api/v1`) so another app can create and watch rooms;
- an **embed script** (`kinetix-sdk.js`) to put a room inside another site.

## What each branch has

| | `master` | `placement-gd` | `live-auction` |
|---|---|---|---|
| Fire safety check, quest game | Yes | Yes | Yes |
| Group discussion, debate night, event quiz, scrim briefing | No | Yes | Yes |
| Kannada | No | Yes | Yes |
| Host modules and the live rooms screen (`#/ops`) | No | Yes | Yes |
| Mock auction | No | No | Yes |
| Host API and embed script | No | No | Yes |

`master` on GitHub also has two later commits (a different UI look and demo fixes) that are not in
this branch. Merging the two will conflict in the UI files.

## Room types

Each room type is a folder in `games/`. The organiser can run the built-in example or paste their own
material when creating the room.

| Room | Module | Kind | What the AI does |
|---|---|---|---|
| `fire-safety` | Learning | Spoken check | Asks each person a safety situation, judges the spoken answer, marks pass or re-train |
| `placement-gd` | Learning | Group discussion | Moderates three rounds on a topic and scores each student |
| `debate-night` | Social | Group discussion | Moderates a casual debate |
| `dm-quest` | Social | Quest game | Narrates a story; the team wins or loses together |
| `event-quiz` | Event | Spoken check | Quizzes the audience on the event's content |
| `scrim-briefing` | Gaming | Spoken check | Checks that players know the tournament rules before a match |
| `mock-auction` | Gaming | Auction | Calls each lot, takes bids against a clock, announces sales |

## The auction

Each person who joins is one team owner.

- **Settings** (`games/mock-auction/game.yaml`): up to 6 teams, a purse of 40 crore each, bids rise
  by 1 crore, a squad holds 4 players, 12 lots, and a 10-second bid clock.
- **Flow:** the auctioneer calls a lot at its base price. Any bid restarts the clock. When the clock
  runs out the lot is sold to the highest bidder, or goes unsold if nobody bid.
- **Rules enforced by code:** at least two teams to start; the highest bidder cannot bid against
  themselves; a bid must be at least the next valid amount and within the team's purse; a team with a
  full squad cannot bid.
- **Bidding:** tap **Bid** on the phone. A spoken or typed bid also works: a number in the words is
  the amount ("six crore"), and without a number it is the next valid bid.
- **Own list:** paste one lot per line as `name, role, base price`. Role and price are optional. At
  least two lines are needed, otherwise the example list is used.
- **Where AI is used:** the AI writes the auctioneer's call for every lot before the room opens, and
  the closing summary. Bids, clocks and purses are plain code, so no AI call sits between a bid and
  the clock.
- **End:** the host screen shows every team's squad, money spent and the summary.

The example list uses real cricketers' names. Swap in your own list for a public demo.

## Run it

Needs Node.js and a `.env` file in the project root (copy `.env.example`).

```
npm install
npm run dev
```

- Laptop (host): `http://localhost:5173`, then **Host a session**.
- Phones: open the join link or scan the QR code on the host screen, and enter a name.
- All live rooms: `http://localhost:5173/#/ops`.

Phones on another network need a public address. Start a tunnel to port 5173 and put its address in
`.env` as `PUBLIC_URL`, then restart:

```
cloudflared tunnel --url http://localhost:5173
```

### Settings in `.env`

| Name | Meaning | Default |
|---|---|---|
| `APP_NAME` | Name shown in the app bar | `Kinetix` |
| `APP_LANG` | `en` or `kn` (one language per run) | `en` |
| `LLM` | `openrouter`, `bedrock` or `mock` (no AI; for tests and offline) | `openrouter` |
| `OPENROUTER_API_KEY` | Key for the AI | none |
| `OPENROUTER_MODEL` | AI model | `anthropic/claude-opus-5.5` |
| `AI_EFFORT` | `low`, `medium` or `high`; lower is faster | `low` |
| `PUBLIC_URL` | Public https address of the app (the tunnel) | none |
| `HEYKOALA_API_KEY` | Key for Hey Koala voice | none |
| `API_KEY` | If set, other apps must send it to create rooms | none |
| `PORT`, `WEB_PORT` | Server and web ports | `3001`, `5173` |

Values in `.env` win over shell variables, and are only read when the app starts.

## Voice

- **Hey Koala** is the host's ears and voice. Click **Start voice** on the host screen. Hey Koala
  listens to the room, sends each spoken answer to our server, and speaks back the exact reply our
  server gives. Speech-to-text and text-to-speech are Sarvam (`saaras:v3`, `bulbul:v3`), set per
  language in `languages/<code>.json`. It needs `HEYKOALA_API_KEY` and an https `PUBLIC_URL`.
- **Without Start voice**, the host screen reads aloud with the browser's built-in voice, and phones
  can use the browser's microphone button. A spoken answer on a phone is sent as soon as the person
  stops speaking.
- **In the auction**, bidding is by phone tap and the auctioneer speaks through the browser voice.
  Moving the auctioneer to Hey Koala is the next step.

## Host API

For another app that wants AI-hosted rooms without using our screens. Base path: `/api/v1`.

| Call | What it does |
|---|---|
| `GET /events` | Lists the room types this server can host |
| `POST /rooms` with `{ "event": "mock-auction", "material": "" }` | Creates a room; returns `roomId`, `hostKey`, `joinUrl`, `hostUrl` |
| `GET /rooms/<id>` | The room's live state: players, current turn or lot, and the report at the end |
| `POST /rooms/<id>/start` | Starts the room |
| `POST /rooms/<id>/end` | Ends the room |

- Calls on a room need that room's host key, in the header `x-host-key` (or `?key=`).
- If `API_KEY` is set, `GET /events` and `POST /rooms` need the header `x-api-key`.
- Browsers may call the API from any site.

```
curl -X POST http://localhost:3001/api/v1/rooms \
  -H "content-type: application/json" \
  -d '{"event":"mock-auction"}'
```

## Embed script

`kinetix-sdk.js` is served by the web app. It wraps the API and mounts our screens in an iframe.

```html
<script src="https://YOUR-KINETIX-SERVER/kinetix-sdk.js"></script>
<script>
  const kinetix = Kinetix({ baseUrl: 'https://YOUR-KINETIX-SERVER' });
  const room = await kinetix.createRoom({ event: 'mock-auction' });
  kinetix.mountHost(document.querySelector('#stage'), room);   // the shared screen
  kinetix.mountPlayer(document.querySelector('#seat'), room);  // one participant's seat
  await kinetix.start(room);
  const { phase, state } = await kinetix.getRoom(room);        // poll for live state
</script>
```

If you use an API key, create rooms from your own server: a key in browser code is visible to everyone.

## Where the code is

| Path | What is there |
|---|---|
| `apps/server/src/events/auction/` | Auction rules, clock, AI tasks and tests |
| `apps/server/src/events/talk/`, `quest/` | Spoken checks, discussions and the quest game |
| `apps/server/src/api/v1.ts` | Host API |
| `apps/server/src/voice/heykoala.ts` | Hey Koala voice |
| `apps/server/src/ai/` | AI providers, with a timeout, one retry and a fallback |
| `apps/web/src/host/` | Laptop screens: setup, lobby, room tables, report, live rooms |
| `apps/web/src/player/` | Phone screens |
| `apps/web/public/kinetix-sdk.js` | Embed script |
| `packages/shared/` | Types and message schemas shared by server and web |
| `games/<id>/` | Room types and their example content |
| `languages/<code>.json` | Every text, voice setting and AI language line for a language |
| `data/logs/<ROOM>.jsonl` | One log file per room: every line said, answer, check and AI call |

## Check that it works

| Command | What it checks |
|---|---|
| `npm test` | 29 automated tests (rules, API, voice config) with a mock AI |
| `npm run typecheck` | Types in server and web |
| `npx tsx tools/ai-check.ts talk` | A real AI call with the key in `.env` |
| `npx tsx tools/heykoala-check.ts` | The Hey Koala key |
| `npx tsx tools/bots/play.ts mock-auction 4` | A full room played by bots (the app must be running) |

If the AI key has no credit, rooms still run but every answer comes back as "I could not check that
answer just now" and scores stay at 0. The host screen shows the AI as offline.

## Status

**Works:** all seven room types run end to end with real AI; English and Kannada; reports with CSV
download; the Host API and the embed script; 29 tests pass.

**Not done yet:**

- Hey Koala voice has been connected (a call starts and the agent fetches its config) but has not
  been tested with real speakers in a room.
- The auctioneer does not speak through Hey Koala yet.
- Kannada has not been reviewed by a native speaker.
- Rooms are kept in memory: restarting the server ends all live rooms.
