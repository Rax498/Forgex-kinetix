# Custom events: how Kinetix fits together

Kinetix is one AI host that runs live rooms. People join on their phones with a 4-letter code; a laptop is
the shared screen and the host's voice. The organiser builds an **event**; the host runs it.

## The words

| Word | What it is | Who sets it |
|---|---|---|
| **Event** | The whole session: a name, a host persona, a language, event details and a running order of activities | Organiser (builder, or "Describe your event") |
| **Persona** | The host's name and way of speaking. Used in every AI call and by the voice. Changes tone only | Organiser |
| **Language** | The host's language for this event: English, Kannada or Hindi. Speech, spoken lines, phone screens and AI replies follow it | Organiser, per event (builder only) |
| **Event details** | Reference text for the AI: schedule, venue, rules, FAQ, speakers, prizes. Pasted or loaded from a `.txt`/`.md` file. The host uses it in every activity and must not invent event facts. A quiz with an empty prompt is written from it | Organiser |
| **Activity** | What the room does; one block of the running order, with its own prompt and settings | Organiser |
| **Host tool** | An ability the host uses in a part | Organiser adds or removes any of them on any part ("Host tools"); nothing is locked |
| **Example** (template) | A ready-made one-activity event in `games/<id>/`. Only an example: run it, or press Customise to turn it into your own event | Developers |
| **Ready event** (recipe) | A ready multi-activity event in `recipes/<id>.yaml`; opens in the builder | Developers |

### Activities (what the room does)
| Activity | How the room works | Host tools it uses |
|---|---|---|
| Open floor | Just the host, no theme: anyone talks to it from their phone at any time; it replies in its persona | open chat |
| Quiz / spoken check | A question or situation per person, or the fastest to buzz; the AI judges the answer | turns or **buzzer**, timer, AI judge, scoreboard, report |
| Group discussion | One topic; everyone speaks each round; the AI moderates and scores | turns, timer, AI judge, scoreboard, report |
| Auction | Each person is a team owner bidding from the phone | bid clock, scoreboard |
| Story game (Dungeon Master) | People say what their hero tries; dice decide | **world builder**, turns, timer, dice, AI judge, scoreboard |

**No tool is locked.** Every part can use any host tools: turns, turn timer, buzzer, AI judge, scoreboard, coin toss,
dice, poll, world builder, report (bid clock: auction only). A starting point (quiz, GD, story, auction, open host) only
pre-selects tools. If a part's tools match its starting point, the tested built-in engine runs it ("Built-in engine");
any other set runs on the **flexible host** ("Flexible host"): the AI host uses exactly the chosen tools as it goes
(gives turns, starts timers, opens buzzers and polls, tosses coins, rolls dice, gives points, ends the part), and code
checks every tool action. On the laptop, Coin toss and Dice also have buttons.

Always on in every activity: **persona**, **voice**, **event clock** (shows behind/ahead of plan and suggests
changes the organiser approves). The **event planner** drafts a whole event from one paragraph.

### Who decides what
| Who | Decides |
|---|---|
| Code | turns, timers, scores, buzz order, bids, dice, the event clock, which changes are possible |
| AI | content from the prompts and event details, judging answers, feedback, the host's words, drafts |
| Organiser | the event, and every change during it (Apply) |
| Voice (Hey Koala) | nothing: it hears and speaks |

## Example to test: "Techfest Day" (about 15 minutes, 2-4 phones)

1. `npm run dev`, open `http://localhost:5173`, press **Create event**. The builder opens.
2. **Event name:** `Techfest Day`. **Host language:** English, Kannada or Hindi.
3. **Host persona:** press **Riya · Fest MC** (or write your own name and style).
4. **Event details for the AI:** paste:
   ```
   Techfest 2026 at Sahyadri College
   1. The hackathon starts at 10 am in the main auditorium and runs for 24 hours.
   2. Teams have 2 to 4 members; register at the help desk near Gate 2.
   3. Lunch is served at 1 pm in the open-air canteen; bring your fest ID card.
   4. The robo-race final is at 4 pm on the basketball court.
   5. First prize for the hackathon is 50,000 rupees; results are announced at 6 pm.
   ```
5. **Add activities** from the right-hand list:
   - **Quiz / spoken check:** leave the prompt empty (it is written from the event details), Questions 4,
     in **Host tools** click **Buzzer** (Turns switches off), 4 minutes.
   - **Group discussion:** prompt `Should hackathons allow AI coding assistants?`, Rounds 1, 5 minutes; in **Host tools**
     click **Turn timer** to switch it off (no time limit: you press Skip to move on).
   - **Story game:** prompt `A robot lab where the robo-race robots have escaped the night before the final`,
     Scenes 1, 5 minutes, tick **Optional**.
6. Press **Create event**. While the AI prepares (10-30 s), scan the QR code with 2-4 phones and join.
7. Press **Start**. Check:
   - the host introduces itself as Riya and lists the 3 parts;
   - the quiz asks about the fest (times, places, prizes) and phones show a big **BUZZ** button;
   - between parts the laptop shows the part's result and **Start next part**;
   - the story game is set in the robot lab, not the village;
   - the end shows the leaderboard and how the time went.
8. Try the controls: **+2 min**, **End this part**, move or drop a part that has not started.

Shortcut: write one paragraph in **Describe your event** (with the event details filled in) and press
**Draft with AI**; it fills in everything above for you to edit.

Ready events to compare: **College Fest Night**, **Placement Day** (uses event details).

## Empty prompts
An empty prompt never brings in an example's content: a quiz is written from the event details (the builder asks
for one or the other), a discussion gets a fresh topic the AI picks for your event, the open floor has no theme.
Only the auction (example player list) and the story game with the world builder off (village story) use ready content.

## For developers
- Event schema: `ShowSpecSchema` in `packages/shared/src/show.ts`. Runner: `apps/server/src/events/show/session.ts`.
- Activities: `apps/server/src/events/activities.ts`; host tools shown on screen: `apps/web/src/host/libraryData.ts`.
- Persona and event details are added to every AI call in `Session.ai()` (`apps/server/src/engine/session.ts`).
- Other apps can create events: `POST /api/v1/rooms` with `{ "show": { ...ShowSpec } }`.
- Check: `npm run typecheck`, `npm test`, `npx tsx tools/bots/play.ts recipe:placement-day 3`.
