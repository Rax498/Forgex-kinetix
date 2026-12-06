# AI host engine: build plan (4 Dec 2026, direction updated 5 Dec)

This is the only current plan. `forgex-build-plan.md` and `forgex-full-plan.md` are old.
Status: 6 Dec. Direction: a general AI host for live rooms (Part 4). The frontline-training pitch in Part 3 was not taken up; its engine work stays. Part 1 is the quest, the engine's first event.
**[test]** = unknown until tried.

# Part 1: Concept

## 1.1 Product
One AI host that runs live group experiences, in a web app. The laptop is the shared screen and voice;
each player uses their own phone. Pitch: venues and college clubs can't easily get a skilled host
(a hypothesis, not yet tested). Quest first, then mystery.

The product is the engine, not one game: it can host many events and games. The D&D-style quest is the
first example. Selling point: a live host that can speak Indian languages (English first; the code
lets us switch languages later, see 2.1 #6). App name not decided: keep it in one setting (`APP_NAME`).
"ForgeX" is the event's name.

## 1.2 Who does what
| From | What |
|------|------|
| Files | world, 4 scenes and goals, heroes, powers, items, secret goals, rules |
| AI | narration, character voices, rulings, 3 suggested ideas, callbacks |
| Code | dice, numbers, items, hearts, tide, turns, timers, secrets, score, win or lose |
| Players | what their heroes try |

## 1.3 Game flow
1. Laptop hosts; players scan the QR code (3-5), enter a name, pick a hero.
2. Phones show secret goals. The group gives one idea ("something your village fears").
3. Short rules explanation, then the opening scene.
4. Four scenes. Each player takes one turn per scene.
5. End: best-moment vote, secret goals revealed, recap, champion.

## 1.4 A turn
1. Host sets the situation. The phone shows the goal, 3 ideas, a text box, power button.
2. Player speaks at the laptop (Speak button) or types on the phone. First one counts.
3. Screen shows "Asha tries..." for 5 s: Cancel, or one other player taps Help. The AI call runs meanwhile.
4. The ruling arrives: impossible, no roll, or roll (ability, difficulty, dangerous or not).
   A Help tap is used up only if there is a roll.
5. Code rolls if needed and applies results; host narrates; screen shows dice, hearts and tide.

30 s to act, then the hero hesitates. An impossible action gets one retry. No imaginary items.

## 1.5 Rules
| Rule | Value |
|------|-------|
| Roll | d20, +3 for the hero's strong ability, +2 if helped |
| Needed | easy 6, medium 10, hard 14 |
| Abilities | warrior: strength; trickster: agility; healer: spirit; seer: wits |
| Hearts | 3; lost only on a failed dangerous action (helper loses one too) |
| Zero hearts | still take turns; no power until healed |
| Tide limit | players + 4 |
| Tide rises | failed roll +1; unmet scene goal +1 |
| Scene goal | 2 successful rolls; any action that would advance the goal must be rolled |
| Help | one helper per roll; each player helps once per scene |
| Final scene | ends as soon as the goal is met; not met after everyone's turn = loss |
| Lose | tide reaches the limit, or the final goal is unmet |
| Win | final goal met first |
| Score | secret goal 5, successful roll 2, voted best moment 3 |
| Champion | only if the group wins; ties share it |

**Why the numbers changed:** simulation with the old values won only about 20-30% of full games. New values
win about 53-85% (3-5 players, with or without help) and about 70% in the demo. This assumes every roll is
medium, half use a strong ability and no powers are used. Harder rulings lower it. Playtest.

**Powers, once per game, not a turn.** Warrior: stop a friend losing a heart. Trickster: roll twice, keep the
better. Healer: restore a heart. Seer: get one true clue from the scene file.

**Secret goals, all checkable by code:** warrior ends with 2+ hearts; trickster still holds the key at the end
(a group vote may take it; the gate can also be forced without the key); seer finds the hidden shrine; healer: nobody at zero hearts at the end.

**Characters:** the same host voices them, up to 3 exchanges. An exchange counts as the player's turn.

## 1.6 Scope
| Order | What |
|-------|------|
| Must | 2 scenes, typed actions, dice, tide, Bedrock narration, one working Hey Koala call |
| Next | Speak at laptop, hearts, powers, help, secrets, score, full 4 scenes |
| Then | one hand-written mystery: 4 suspects, private clues, typed questions, vote, reveal |
| If time | midway twist, AI-built world, memory across sessions |

Demo: 3 players, 2 scenes, about 7 minutes (unmeasured), Skip button, one seat offered to a judge.
English first. One Indian language next, chosen after test 2.6 #7; it should need only a language
file and world translations, not code changes.

## 1.7 World sketch
| Scene | Goal | Items and clues |
|-------|------|-----------------|
| 1 Village | warn the villagers | watchtower bell; temple key in the fisherman's hut (given when searched or at scene end) |
| 2 Forest | find the way to the sea cave | hidden shrine (a flag when found); ferryman |
| 3 Sea cave | learn why the spirit is angry | carving that explains the gate |
| 4 Spirit's gate | close the gate | with the key: medium rolls; forced without it: hard rolls |

Seer clue: one line written for each scene.

# Part 2: Code approach

## 2.1 Principles
1. The server holds the only game state. Browsers show views and send intents.
2. The AI returns data; code validates it and decides.
3. Every outside service has a mock, so the game runs with no network services.
4. Build one thin full path first, then add rules.
5. Don't build for imagined games. Keep each job in its own file; the mystery shows what to generalise.
6. Language is one session setting (`lang`, default `en`). Everything that depends on it comes from one
   language file per language: speech-to-text and text-to-speech config, the "reply in this language" line
   for the AI, the browser speech code and the screen text. No English text in code or prompts outside
   `languages/en.json`. World text has one file per language: `worlds/<world>/<lang>.yaml`.
7. Look is a setting of each event: `theme:` in `games/<id>/game.yaml` names a theme from
   `apps/web/src/themes.css` (daisyUI). Screens use theme colours only, so a new theme needs no screen changes.

## 2.2 Stack and folders
TypeScript, npm workspaces, Node, `ws`, `zod`, React with Vite, Tailwind + daisyUI,
`@anthropic-ai/sdk` (Claude via OpenRouter; `@anthropic-ai/bedrock-sdk` if Bedrock is needed), `@heykoalaai/client`.
State in memory; one log file per game (`data/logs/<room>.jsonl`); no database.
```
packages/shared/     types and schemas (agreed first)
languages/en.json    voice config, AI language line, screen text (one file per language)
apps/server/src/
  engine/            rooms, runner, timers, views, log
  rules/             dice, effects, tide, score (pure functions)
  blocks/            pick-hero, narrate, action-turn, group-choice, vote, reveal
  ai/                context, bedrock, guard, mock
  voice/             webcall, config-webhook, tools, mock
  transport/         http, websocket
apps/web/src/        host/  player/  ui.tsx  themes.css
games/dm-quest/      game.yaml (rules, numbers, theme)
worlds/village/      en.yaml (heroes, items, lore, scenes)
tools/               bots/  prompt-tests/
```

## 2.3 Core shapes
```ts
type Phase = 'lobby'|'setup'|'narrating'|'acting'|'window'|'resolving'|'voting'|'ended';
type Intent =
 | { type:'join'|'resume'|'pickHero'|'start'|'skip'|'cancel'|'help'|'usePower'|'giveIdea'|'vote' ; /* fields */ }
 | { type:'act'; turnId:string; text:string; via:'voice'|'text' };
type Ruling =
 | { kind:'impossible'; narration:string }
 | { kind:'auto'; narration:string; effects:Effect[] }
 | { kind:'roll'; ability:Ability; difficulty:'easy'|'medium'|'hard'; dangerous:boolean;
     onSuccess:Outcome; onFailure:Outcome };
type Outcome = { narration:string; effects:Effect[] };
```
Effects (fixed list): give_item, take_item, set_flag, npc_attitude, reveal_lore. Hearts and tide are changed
only by the rules code. Unknown ids are rejected; at most 3 effects.

- Every turn has a `turnId`. Late or repeated actions and AI replies are ignored.
- One AI call returns both outcomes; it starts during the 5 s window and is discarded on Cancel.
- Invalid or slow AI: one retry, then a stored safe line.
- A view is built per recipient. Secret goals reach only their owner.

## 2.4 AI context, in order
Locked rules; host persona; scene file and relevant lore; state; facts and summary; player words as quoted data;
task and schema. Narration: 2-3 sentences. The ruling prompt includes the scene goal and requires a roll for any action that would advance it. At scene end, save a short summary and new facts.

## 2.5 Voice
Server calls `POST https://worker.heykoala.ai/webCall` (with `metadata`: room id, `lang`) -> laptop joins
with the token (`@heykoalaai/client`) -> agent fetches config from our
webhook (reply within 10 s) -> agent calls our tool `resolve_action(words)` -> tool returns the result and the
next player's situation -> agent speaks it. The engine knows whose turn it is; the agent does not decide.

Config: speech-to-text and text-to-speech come from the language file for `lang`. English: Sarvam `saaras:v3`
`en-IN` and Sarvam `bulbul:v3` `en-IN`, speaker `shubh` (Sarvam so that Indian languages are a config change).
Text-to-speech has one fixed language per call, so `lang` is chosen before the call starts.
`max_call_duration`, `max_silence_seconds` and `background_sound` are not in the guide: ask the organisers.
Raise VAD `activation_threshold` to 0.6-0.7 if the laptop speaker echo triggers it.
`call_event_webhook` (`room_finished`, `participant_left`) shows when to offer "Reconnect voice".
Security: API key on the server only; secret header on tools and secret in the webhook address; no secret goals
in the agent prompt.

**Fallback:** browser speech and text, then "Reconnect voice" with the current summary.

## 2.6 Test call: do this before building voice **[test]**
**Results 5 Dec night:** `/webCall` gives a token; the agent fetches our config webhook by POST right away (before the browser joins); call events arrive with our `metadata`. Built: `apps/server/src/voice/heykoala.ts` (Sarvam STT/TTS from the language file, tool `submit_answer`), laptop panel `apps/web/src/host/VoicePanel.tsx`. Still to test with a real voice: 2-5, 7.
Needs a public HTTPS address before deployment: use a tunnel (cloudflared or ngrok). Also needs a tiny
browser page that joins with the LiveKit token.

1. ~~Server address~~ Answered: `worker.heykoala.ai/webCall`; the SDK joins with the token only.
2. Does a tool call work, and does the agent repeat the result faithfully?
3. Does the tool wait about 5 s plus AI time without timing out?
4. Time from end of speech to spoken result.
5. Can typed actions or timeouts make the agent speak? SDK 0.2.0 has no text method (only start, end,
   mute), so plan on browser speech for these. SDK also gives `status` (show listening/thinking/speaking),
   `transcript` (live captions; final user text as a backup action source), and must start from a click.
6. ~~Can `llm_config` use Bedrock?~~ Answered: no (only `openai/gpt-5.4-mini`, `gemini-3.1-flash-lite`).
   Rulings use Bedrock through our tool, as planned.
7. Voices, maximum call length, credit cost. Later: which Indian language codes and speakers work with
   `saaras:v3` and `bulbul:v3` (the guide shows only `en-IN`), whether `"unknown"` handles mixed speech,
   and whether Bedrock narrates well in that language.

If 5 fails: browser speech reads typed and timeout results.
If 2 or 3 fails: rethink voice before building more; ask the organisers.

## 2.7 Build order
| # | Task | Done when |
|---|------|-----------|
| 0 | Test call (2.6), one Bedrock call | answers written down |
| 1 | Shared types, world files | bad files rejected |
| 2 | Rules functions | unit tests for every row in 1.5 |
| 3 | Engine, runner, mock AI | bots finish 2 scenes; timeout and double input tested |
| 4 | Views, WebSocket, basic screens | two real phones play; no secret leaks |
| 5 | Deploy with HTTPS | phones on mobile data play |
| 6 | Bedrock, context, guard | real turns; bad output falls back |
| 7 | Voice and tool | spoken action gives spoken result |
| 8 | Full quest rules | full game completes |
| 9 | Prompt tests, polish, backup video | cases below pass 5 times |
| 10 | Mystery | culprit never leaks |

Task 0 runs while 1 is being written. Commit after each task. Never move on with a failing check.

Prompt tests: goal-advancing actions always get a roll; narration matches the roll; imaginary item; "I kill the king"; contradiction; instructions hidden
in speech; secret leak; mixed language; abusive input.

## 2.8 Saturday
The venue closes at 8pm, but work continues afterwards; times below are targets, not a cut-off.

| By | Reach |
|----|-------|
| 11:30 | task 0, 1 (talks run until about 11:00 or later) |
| 14:00 | 2, 3 |
| 16:00 | 4, 5, 6 |
| 18:00 | 7 |
| 19:30 | 8 |
| 20:30 | 9; features frozen; run recorded |

This is tight. If behind at 18:00, ship the "Must" row only. Mystery needs time after 20:30 or is described only.

## 2.9 Split (names to be decided)
A: tasks 1-5, 8. B: tasks 0, 6, 7, world files, 9. Agree `packages/shared` together first.

## 2.10 Tonight
- Install a tunnel tool and try it once.
- Check the world sketch (1.7).
- Play one scene on paper with a dice app.

## 2.11 Before the public repo
Ignore `.env`, `.agents/`, `.claude/`, `skills-lock.json`, the organisers' API PDF and game logs.

# Part 3: Direction, pitch and build (proposed 5 Dec evening; pitch 6 Dec afternoon)

This part replaces 2.7-2.10 and the earlier Part 3. Part 1 (the quest) stays as the engine's first
event and the "fun mode"; the product we pitch is in 3.3.

## 3.1 Where we are
Built, tested and pushed (`Rax498/Forgex-kinetix`, branch `master`):
- Engine: rooms, players join by QR on phones, turns, timers, per-person views, one log per session.
- Quest event: hero pick, 2 scenes, typed actions, d20 rolls, tide, win or loss.
- AI: Claude Opus 5.5 through OpenRouter (`LLM=openrouter`): ~4-7 s per ruling; a 2-scene game ~30 s.
  `bedrock` written, untested; `mock` for tests. Code: `apps/server/src/ai/claude.ts`.
- Screens: daisyUI; theme per event (`theme:` in `game.yaml`, `apps/web/src/themes.css`).
- Tunnel: `ngrok http 5173`, then `PUBLIC_URL=` in `.env`; phones on mobile data work.
- Keys: OpenRouter works (`npx tsx tools/ai-check.ts`); Hey Koala works (`npx tsx tools/heykoala-check.ts`).
- Checks: `npm run typecheck`, `npm test` (11 tests), `npx tsx tools/bots/play.ts`.

## 3.2 Why we changed direction
ForgeX is about starting a company. The organisers asked "who is going to play it?" and said
"sell painkillers". A group game or team-building is a vitamin: nobody is hurt without it.
We keep the engine (live group session, phones, turns, AI host, voice) and point it at a problem
people must solve and already pay for.

## 3.3 The product
**One line:** A live AI trainer for frontline teams, in their own language.

**The pain (to confirm in 3.9).** Companies with frontline staff (warehouses, factories, retail
stores, hospitals, security, delivery) must train people again and again: safety, SOPs, onboarding,
customer handling. Today:
1. Trainers are costly and cannot reach every site and every shift.
2. Training is in English or Hindi; many workers think in Kannada, Tamil, Marathi...
3. Sessions are lectures or click-through videos; nobody knows who understood. When an
   accident or a complaint happens, the company has no proof the person was trained.

**What we do.** 
1. The manager pastes an SOP or a few rules (or picks a ready pack) and chooses the language.
2. The AI turns it into a 10-15 minute live group session: short explanations and real-life
   scenarios ("Smoke is coming from the battery charging area. Ravi, what do you do?").
3. Workers stand around one screen and join on their phones. Each gets a scenario in turn and
   answers by voice or text. The AI checks the answer against the SOP, praises or corrects,
   asks a follow-up, and the group learns from each answer.
4. At the end the manager gets a report: attendance, each person's answers and result,
   weak points, who needs a re-train. This is the proof of training.

**Who pays:** the operations, HR or training head of a company with many frontline sites.
Start with Karnataka: warehouses, factories and retail chains near Mangaluru and Bengaluru.
**Model (hypothesis to test):** a monthly fee per site, or per trained worker.

**Why it is not "ChatGPT with voice":**
| ChatGPT with voice, WhatsApp bots | Us |
|---|---|
| One person, one chat | A whole shift trained together in one session |
| Open chat, no structure | A structured session: turns for everyone, time limits, scenarios |
| Answers from anywhere | Answers checked against the company's own SOP only |
| No record | Per-person result and a report the manager can act on |
| English first | Spoken Indian languages (Sarvam speech through Hey Koala) |
The AI model is a commodity. We sell running the session and the record of it.

**Event tools:** Claude (OpenRouter) builds the session, checks answers and writes the report;
Hey Koala is the host's voice and ears (Sarvam STT and TTS, Indian languages).

## 3.4 The demo (3 minutes, inside the pitch)
1. Manager screen: paste a 6-line "Warehouse fire safety" SOP, language English (then Kannada
   if 3.6 B4 works). Press Create. The QR shows while the AI builds the session (~10 s).
2. 3 judges scan the QR and join as workers.
3. The AI host speaks: a 20-second briefing, then a scenario to judge 1. They answer by voice.
   The AI says what was right, what was missing, and why. Next judge, next scenario.
4. End: the manager report appears: attendance, results per person, weak point, re-train list.
5. Last 20 seconds: "the same engine also runs team games" (the quest, shown for a moment).

Backup: a recorded video of the same run (3.6 B5), in case the network fails.

## 3.5 Design changes
The design in the old Part 3 stays: AI tasks (`AiTask`, `runTask`), a session base class, one folder
per event, `preparing -> lobby -> play -> ended`, `aiStatus`. Changes:
- The second event type is **`talk`** (general: any field; the organiser gives material, the AI writes situations and scores answers). Example: `games/fire-safety/`. Not quiz night.
- Training reuses the turn system of the quest, without dice and tide.

| Task | Input | Output | Fallback |
|------|-------|--------|----------|
| `buildTraining` | SOP text, language, players | title, 2-line briefing, 4-6 scenarios each with `expected` points from the SOP | the ready pack file |
| `checkAnswer` | scenario, expected points, the worker's words | `correct / partly / wrong`, points covered, 2-sentence feedback, follow-up question | "Let's look at the SOP together" + expected points |
| `buildReport` | all answers and results | summary, weak points, re-train list | a table built by code |

Scoring by code: correct 2, partly 1, wrong 0. Pass mark: 70% of points (set in `game.yaml`).
Players 2-12. Each player gets at least one scenario; with more scenarios than players, turns go round.
The report is a screen on the laptop plus a downloadable CSV (name, answers, result, score).

## 3.6 Build split and timeline
**Status 5 Dec night: A1, A2, A3, B1, B2, B3 done** (event picker, End game, AI badge, talk event with AI-built session, answer checks, report + CSV, Speak button on laptop and phones). Next: B4 Hey Koala, B5 backup video, H interviews and slides.
Two sessions; each owns its files. Branch, check, merge to `master` often.
Before each commit: `npm run typecheck`, `npm test`, bot tool. Never commit `.env`.

| Step | Owner | Task | Done when |
|------|-------|------|-----------|
| A1 | A (server) | Shared contract: `kind: 'quest'|'training'` views, intents `createRoom {gameId, prompt?, lang?}`, `endGame`, `actFor`, `GET /api/games` | typecheck passes; B pulls |
| A2 | A | AI task layer; session base; move the quest into `events/quest/` | quest bots win and lose; End game works |
| A3 | A | Training event: the three tasks above, ready pack, session, views, CSV | bots finish a training; report and CSV correct |
| B1 | B (screens) | Setup screen (event, SOP or theme, language), preparing screen, End game, AI offline badge | host can create, end, start again |
| B2 | B | Training screens: host (scenario, whose turn, feedback), phone (your scenario, answer box), report | 3 real phones finish a training |
| B3 | B | Voice: Speak button (browser speech) -> `actFor` | a spoken answer is checked |
| B4 | B | Hey Koala: host voice and listening (2.5, 2.6), English then Kannada | spoken answer gives a spoken reply |
| B5 | B | Recorded backup video of the full demo | video saved |
| H | You | Interviews (3.9), slides (3.7), rehearse twice | 3+ interviews; pitch under 7 min |

| When | Reach |
|------|-------|
| Tonight | A1, A2, B1; start A3, B2; you: write interview notes, draft slides |
| Tomorrow 10:00 | A3, B2, B3 done; you: 3+ interviews done |
| Tomorrow 12:00 | B4 (or decide to demo with browser voice); slides final |
| Tomorrow 13:00 | Feature freeze; B5 backup video; rehearse twice |

If behind at 12:00: demo in English with the Speak button, show Kannada as a short pre-recorded clip.

## 3.7 Pitch: slides (7 minutes)
1. **Title.** "A live AI trainer for frontline teams, in their own language." (Name: `APP_NAME`.)
2. **Problem.** One person's story: a warehouse supervisor with 40 workers in 3 shifts, a fire
   drill due, a trainer who comes once a quarter, and no proof who understood. The three pains of 3.3.
3. **Why today's options fail.** Human trainer (costly, rare), e-learning videos (English, nobody
   watches), ChatGPT or WhatsApp bots (one person, no structure, no record).
4. **Solution.** Paste SOP -> live group session in their language -> report. One picture.
5. **Live demo** (3.4).
6. **How it works.** Claude builds and checks against the SOP only; code runs turns and scores;
   Hey Koala with Sarvam speaks and listens in Indian languages; phones only need a browser.
7. **Market and model.** Who buys first (3.3), price hypothesis, first 10 customers: Karnataka
   warehouses, factories, retail chains. Later: more languages, certificates, LMS export.
8. **Proof and ask.** What the interviews said (3.9), what we built in 2 days, what we need next
   (pilot sites, introductions).

## 3.8 Questions to prepare
| Question | Answer |
|----------|--------|
| Isn't this ChatGPT? | Table in 3.3: group session, structure, SOP-only checking, per-person record, Indian languages. |
| Why a group, not one person on a phone? | Frontline teams train together at shift start; one session trains 10 people; people learn from each other's answers; the supervisor stays in charge. |
| What if the AI is wrong? | It checks only against the SOP the company gave; code scores; the manager sees every answer in the report. |
| Noisy shop floor? | Noise cancellation in Hey Koala (krisp); typing on the phone always works. |
| Privacy? | We store answers as text for the report, no audio; data stays per company. |
| Why will companies pay? | Training is required and costly today; we cut trainer time and give proof. (Use interview quotes.) |

## 3.9 Interviews (you, tonight and tomorrow morning)
Talk to 3-5 people who manage teams or training: the organisers, Pace Wisdom staff, other founders
who know factories, stores, hospitals or warehouses. Write down their words.
1. "How do you train new and frontline staff today? Who does it, how often, what does it cost?"
2. "What is hard about it? Language? Reaching every shift? Knowing who understood?"
3. "If a tool ran a 15-minute group session in the workers' language and gave you a report, would
   you try it? What would you pay?"
If nobody feels pain at question 2, say so in the pitch and adjust the customer, not the engine.

## 3.10 Rules for both sessions
- Read this plan first. Keep code simple and working; no extra layers.
- Claude through OpenRouter is the AI; the mock is only for tests and offline work.
- New text: `languages/en.json`. New look: a theme in `themes.css`. New event: a folder in `games/`.
- Change this plan when a decision changes, in small edits.

# Part 4: One host that runs a whole event (branch `demo`, 6 Dec; approved)

Branch `demo` starts from `live-auction` (its look and its template picker). `master`, `placement-gd`
and `live-auction` are left as they are.

## 4.1 The idea
**An event = a host persona + a voice + a timed running order of tools.** The host is one AI with one
personality. Each tool is something it knows how to run with a room. During the event the host keeps
time and, when the event drifts, proposes a change; the organiser approves; code applies it.
Templates are ready-made events (one click, or "Customise" to open them in the builder).

**Who decides what (the rule for every feature below):**
| Who | Decides |
|---|---|
| Code | turns, timers, scores, groups, the clock of the event, which changes are possible |
| AI | content from the organiser's prompt, judging answers, feedback, the host's spoken words |
| Organiser | the running order, the persona and voice, and every change during the event (Approve) |
| Voice (Hey Koala) | nothing: it hears and speaks |

## 4.2 Words used on screen
| Word | Meaning | In code |
|---|---|---|
| Tool | One thing the host can run with a room | an engine: `talk` (check, discussion), `poll`, `auction`, `quest` (story) |
| Block | One tool in the event: its prompt, settings and planned minutes | `ShowBlock` |
| Persona | Host name and way of speaking; used in every AI call and the voice agent | `persona` |
| Voice | Language and speaker of the host for this event | `voice: { lang, speaker }` |
| Breakout | A block run in parallel groups (e.g. 60 students -> 10 GDs of 6) | `breakout: { size }` |
| Console | The organiser's screen: running order, clock, groups, Approve buttons | `#/host` during a show |

## 4.3 What we build, by priority
**Must (the demo depends on it)**
1. **Tool library** (`GET /api/tools`, page `#/tools`): each tool with what the AI does, what code does,
   its settings and the templates that use it. Tools not built yet are shown as "Planned". A card
   "Add your own tool" shows the 3 steps for a developer (a folder in `apps/server/src/events/`,
   one entry in `tools.ts`, one screen pair).
2. **Event builder** (Host a session -> "Build your own"): event name; persona (name + style, with ready
   choices such as "Upbeat MC", "Calm trainer", "Strict GD moderator"); voice (language, speaker);
   blocks: add from the library, remove, move up or down (up to 6), a prompt per block, settings
   (questions or rounds, seconds per turn), planned minutes. Saved in the browser ("My events").
   Every template except the quest gets "Customise". One ready recipe: "College Fest Night".
3. **Show session** (`events/show/session.ts`): runs the blocks in order with the same people. Each
   block is a normal session of its tool (the tools are not changed). Between blocks the console
   shows that block's result and "Next: ...". At the end: a leaderboard over all blocks.
4. **Persona and voice per event:** `Session.ai()` puts the persona before every AI task's
   instructions; the Hey Koala agent gets the persona name and the event's language and speaker
   (both language files are loaded at start; `APP_LANG` becomes the default only).
5. **Event clock and changes:** each block has planned minutes. Code tracks behind/ahead. When a block
   ends more than 2 minutes off plan, code works out the possible changes (fewer questions or rounds
   in the next blocks, shorter turns, drop a block marked optional, or add a bonus round if early);
   the console shows them; the host says the approved change in persona. Organiser also has
   Extend +2 min, Skip block, and Move block buttons at any time.

**Next (if Must is done)**
6. **Breakouts for discussion blocks:** one join code for everyone. At a breakout block, code splits
   people into groups of `size` (a group under 3 joins another), creates one room per group and moves
   each phone to its group automatically. The console shows every group live; one combined report.
   Voice: the laptop speaks only to the main room; each group is run on its phones (screen text and
   phone microphone). A group can open its own shared screen on any laptop with a group link.
7. **Live poll tool:** the whole room votes at once; AI writes questions from the prompt; code counts.
8. **Announce to all rooms** from the console (shown on every screen and read by the host).

**Describe only, in the pitch:** late joiners added to the next block, dropouts skipped and small
groups merged automatically, backup blocks when the AI is offline, Q&A queue and buzzer tools,
more than one stage.

## 4.4 Rules kept
- A tool's own session is not changed to fit a show; the show copies people in and reads its log.
- **Story quest is a tool too.** In a show there is no hero-picking lobby, so code gives heroes in join order at the
  block start. Only 4 heroes exist, so a quest block takes at most 4 people (today `maxPlayers: 5` lets a 5th person
  join who can never pick a hero: fix to 4). Its story comes from `worlds/village/` only; the prompt is not used yet.
  Next: the AI writes a short world (4 scenes, goals, items) from the organiser's prompt, checked by `WorldSchema`.
- The AI never changes the running order itself; every change goes through Approve.
- Scores: a block's points add to the person's total. Auction and poll add 0.
- Text in `languages/<code>.json`; before commit: `npm run typecheck`, `npm test`.
- **[test]** which Sarvam `bulbul:v3` speakers work for `en-IN` and `kn-IN` (only `aditya` is used today).

## 4.5 Order
**Status 6 Dec:** 1-4 built and checked (34 tests; real-AI bot runs of `recipe:placement-day` and
`recipe:college-fest`; templates unchanged). Voice per event is language only (speaker not chosen yet).
The clock proposes changes when a block ends; when early it only shows "ahead" (no bonus round yet).
Also taken from `master`: `PUBLIC_URL=auto` (ngrok address), voice opens with the current line, Create re-enables.

| # | Task | Done when |
|---|---|---|
| 1 | Shared types: `ShowSpec` (persona, voice, blocks, minutes, optional, breakout), tools list | typecheck |
| 2 | Show session, persona in AI calls, per-event language and speaker, `/api/tools`, `createRoom {show}` + tests | a 3-block show runs to the end with the mock AI |
| 3 | Builder and tool library screens; between-blocks and final screens | built in the browser, run with 2 phones |
| 4 | Event clock, change options, Approve / Extend / Skip / Move + tests | a late block gives options; Approve changes the next block |
| 5 | Breakouts (Next 6) | 7 bots split into groups of 3-4 and both groups finish |
| 6 | Poll, Announce (Next 7, 8) | |
| 7 | Demo script (4.6), README, backup video | rehearsed twice |

## 4.6 Demo (3 minutes)
1. Tool library: "this is what our host can do".
2. Builder: "Placement Day", persona "Meera, strict but kind GD moderator", voice English;
   blocks: briefing check (3 min) -> GD in breakouts of 3 (8 min) -> quiz (3 min). Create; judges scan.
3. Run one check turn; then the GD splits the judges into groups on their phones; the console shows
   both groups live. Show the clock "4 min behind" and approve "quiz: 3 questions -> 2".
4. Final leaderboard and the combined report. "One coordinator, any number of students. The same
   host runs fest nights and auctions: same engine, different tools."

## 4.7 Tool ideas (brainstorm 6 Dec; none built)
Tools are grouped by how the host manages the room. The library page shows these groups.
| Shape | Tool | AI does | Code does | Reuses | Good for |
|---|---|---|---|---|---|
| One by one | Mock interview | asks, follows up once, scores on a rubric | turns, timer, report | talk | placement cells |
| One by one | Role-play | plays a customer or a manager; the person handles it | turns, rubric score | talk | placements, sales training |
| One by one | Just a Minute | judges hesitation, repetition, going off topic | 60 s clock, challenges, points | talk | college fests |
| One by one | Pitch round | scores a 60 s pitch on a rubric; the room votes too | clock, votes, ranking | talk + poll | ForgeX-style events, clubs |
| Everyone at once | Live poll | writes questions from the prompt | counts votes | new | icebreakers, decisions |
| Everyone at once | Buzzer quiz | writes questions, judges the spoken answer | first buzz wins the turn, scores | talk + poll | fests, quiz clubs |
| Everyone at once | Audience Q&A | merges duplicates, flags off-topic, ranks | queue, upvotes | new | talks, conferences (big events) |
| Everyone at once | Word cloud and pulse | groups answers into themes, sums up the room | collects, counts | poll | workshops, feedback |
| Teams | Team quiz battle | questions and rulings | teams, rounds, scores | talk | fests, classrooms |
| Teams | Clue hunt | writes clues from the venue or topic, judges answers | stages, hints, timer | talk | fests, onboarding |
| Story | Story quest | narrates, rules on actions | dice, tide, win or lose | quest | game nights |
| Story | Story chain | keeps one shared story coherent, line by line | turns, vote for the best line | talk | icebreakers |
| Story | Murder mystery | voices suspects, answers questions in role | private clues, vote, reveal | quest | game nights |
| Event ops | Check-in | greets, checks one rule per team | attendance list | talk | scrims, workshops |
| Event ops | Team maker | names the teams | balanced or random groups | breakouts | any big event |
| Event ops | Lucky draw | builds suspense, announces | random winner, no repeats | new | fests |
| Event ops | Announcer | says announcements in persona | schedule, sends to all rooms | console | multi-room events |

Build first after the Must list: **Buzzer quiz** (crowd energy, mostly reuse), **Audience Q&A** (the big-event
painkiller), **Mock interview** (the placement buyer), **Lucky draw** (very small).

## 4.8 Activities and host tools (6 Dec, approved)
The word "tool" was used for whole activities, which confused everyone. From now on:
| Word | Meaning | Examples |
|---|---|---|
| Activity | What the room does; a block of the running order | Quiz / spoken check, Group discussion, Auction, Story game |
| Host tool | An ability the host uses inside activities | turns, timer, AI judge, scoreboard, buzzer, dice, bid clock, world builder, report, voice |

Built in this step:
1. **Rename** in code and on screen: tool -> activity (`ACTIVITY_IDS`, `block.activity`, `GET /api/library`,
   page `#/library`). The library page has two parts: Activities (each shows the host tools it uses) and
   Host tools (ready or planned).
2. **Buzzer** (host tool, quiz/check activity): `mode: buzzer`. The question goes to everyone; the first to
   buzz on their phone answers; the AI judges; a wrong answer re-opens the buzzers for the others; nobody
   buzzes in time = the host reads the answer. Template `buzzer-quiz`.
3. **World builder** (host tool, story activity): when the organiser gives a story prompt, the AI writes the
   world (title, intro, hero names, items, characters, scenes with goals and ideas) and code checks it
   with `WorldSchema`; hero powers stay the code's. Empty prompt = the village. Template renamed
   **Dungeon Master**.
4. **Describe your event**: the organiser writes one paragraph; the AI drafts the event (persona,
   activities, prompts, minutes, buzzer on or off) into the builder; the organiser edits, then creates.
   AI suggests, organiser decides. `POST /api/draft`.

**Status 6 Dec evening:** 4.8 items 1-4 built and checked: 42 tests; real-AI runs of the buzzer quiz, Dungeon Master
with a custom world, `recipe:college-fest` (buzzer quiz -> auction -> AI-built world) and an AI draft from one
paragraph (~9 s). Template "The Angry Sea Spirit" is now **Dungeon Master**; the app name is **Kinetix**.

## 4.9 No locked tools (6 Dec, asked by the team)
- Every part of a custom event can use any host tools: turns, timer, buzzer, AI judge, scoreboard, coin toss, dice,
  poll, world builder, report. Nothing is locked. Starting points (quiz, GD, story, auction, open) only pre-select tools.
- The **flexible host** (`events/open/`) runs a part with exactly the chosen tools: the AI replies and asks for tool
  actions (`turn`, `timer`, `buzzer`, `points`, `toss`, `dice`, `poll`, `end`); code checks each action against the
  chosen tools and runs it; results (buzz, time up, toss, dice, poll) go back to the host.
- If a part's tools match a starting point's built-in engine, that engine runs it (tested, predictable). The builder
  shows "Built-in engine" or "Flexible host" on each part.
- The bid clock exists only in the auction engine.
