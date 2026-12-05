# AI Dungeon Master: build plan (4 Dec 2026)

This is the only current plan. `forgex-build-plan.md` and `forgex-full-plan.md` are old.
Status: design agreed on 4 Dec. Names for the A/B split are still open.
**[test]** = unknown until tried.

# Part 1: Concept

## 1.1 Product
One AI host that runs live group experiences, in a web app. The laptop is the shared screen and voice;
each player uses their own phone. Pitch: venues and college clubs can't easily get a skilled host
(a hypothesis, not yet tested). Quest first, then mystery.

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
English first.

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

## 2.2 Stack and folders
TypeScript, npm workspaces, Node, `ws`, `zod`, React with Vite, AWS SDK (Bedrock), LiveKit client.
State in memory; one log file per game; no database.
```
packages/shared/     types and schemas (agreed first)
apps/server/src/
  engine/            rooms, runner, timers, views, log
  rules/             dice, effects, tide, score (pure functions)
  blocks/            pick-hero, narrate, action-turn, group-choice, vote, reveal
  ai/                context, bedrock, guard, mock
  voice/             webcall, config-webhook, tools, mock
  transport/         http, websocket
apps/web/src/        host/  player/
games/dm-quest/      game.yaml, prompts/
worlds/village/      lore, characters, items, scenes (yaml)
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
Server calls `POST /webCall` -> laptop joins with the token (LiveKit) -> agent fetches config from our
webhook (reply within 10 s) -> agent calls our tool `resolve_action(words)` -> tool returns the result and the
next player's situation -> agent speaks it. The engine knows whose turn it is; the agent does not decide.

Config: longer `max_call_duration` and `max_silence_seconds`, `background_sound` false.
Security: API key on the server only; secret header on tools and secret in the webhook address; no secret goals
in the agent prompt.

**Fallback:** browser speech and text, then "Reconnect voice" with the current summary.

## 2.6 Test call: do this before building voice **[test]**
Needs a public HTTPS address before deployment: use a tunnel (cloudflared or ngrok). Also needs a tiny
browser page that joins with the LiveKit token.

1. Server address for `/webCall`, and the LiveKit address to join (the guide gives neither).
2. Does a tool call work, and does the agent repeat the result faithfully?
3. Does the tool wait about 5 s plus AI time without timing out?
4. Time from end of speech to spoken result.
5. Can typed actions or timeouts make the agent speak? (LiveKit text input may work.)
6. Can `llm_config` use Bedrock? Rulings use Bedrock through our tool either way.
7. Languages, voices, maximum call length, credit cost.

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
