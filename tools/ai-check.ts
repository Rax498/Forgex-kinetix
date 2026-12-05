// Real AI calls with the provider from .env (LLM=), using the same tasks and checks as the app.
// Usage:
//   npx tsx tools/ai-check.ts quest ["what the player says"]
//   npx tsx tools/ai-check.ts talk  ["an answer to the first situation"]
//   npx tsx tools/ai-check.ts gd    [language code, e.g. kn] ["a turn"]   (group discussion: topic, rounds, two turns)
import { QuestGameSchema, TalkContentSchema, TalkGameSchema, WorldSchema } from '@app/shared';
import { createLlm, runTask, type AiTask } from '../apps/server/src/ai';
import { config } from '../apps/server/src/config';
import { contentFile, loadFile, loadLanguage } from '../apps/server/src/content/load';
import { ruleTask } from '../apps/server/src/events/quest/ai';
import { buildPackTask, checkAnswerTask } from '../apps/server/src/events/talk/ai';

const [mode = 'quest', arg] = process.argv.slice(2);
const langCode = mode === 'gd' && arg ? arg : config.lang;
const lang = loadLanguage(langCode);
const llm = createLlm(config.llm);
console.log(`provider: ${llm.name}  effort: ${config.aiEffort}\n`);

async function timed<T>(task: AiTask<T>, timeoutMs = config.aiTimeoutMs) {
  const t0 = Date.now();
  const { value, source } = await runTask(llm, { ...task, fallback: undefined }, timeoutMs);
  console.log(`${task.name}: ${source} in ${Date.now() - t0} ms`);
  return value;
}

try {
  if (mode === 'quest') {
    const game = loadFile(QuestGameSchema, 'games/dm-quest/game.yaml');
    const world = loadFile(WorldSchema, contentFile(`worlds/${game.world}`, langCode));
    const s = world.scenes[0];
    const words = arg ?? 'I climb the watchtower and ring the bell as hard as I can';
    console.log(`player: "${words}"`);
    const ruling = await timed(
      ruleTask(
        {
          languageLine: lang.aiLanguageLine,
          worldTitle: world.title,
          scene: { title: s.title, goal: s.goal, situation: s.situation },
          actor: { name: 'Asha', hero: 'warrior', heroName: world.heroes.warrior.name, strongAbility: 'strength', items: [] },
          party: [{ name: 'Asha', heroName: world.heroes.warrior.name }],
          progress: { successes: 0, needed: game.rules.goalSuccesses, tide: 0, tideLimit: 5, finalScene: false },
          flags: [],
          words,
          known: { items: Object.keys(world.items), flags: Object.keys(world.flags), npcs: Object.keys(world.npcs), lore: Object.keys(world.lore) },
        },
        lang,
        lang.lines.safe,
      ),
    );
    console.log(JSON.stringify(ruling, null, 2));
  } else if (mode === 'talk') {
    const game = loadFile(TalkGameSchema, 'games/fire-safety/game.yaml');
    const content = loadFile(TalkContentSchema, contentFile('games/fire-safety', langCode));
    const pack = await timed(buildPackTask(content.material, game.prompts, lang, content.fallback), 90_000);
    console.log(JSON.stringify(pack, null, 2));
    const first = pack.prompts[0];
    for (const answer of [arg ?? first.expected.join(', '), 'I would wait for someone else to deal with it']) {
      console.log(`\nanswer: "${answer}"`);
      const check = await timed(
        checkAnswerTask({ prompt: first.text, expected: first.expected, answer, name: 'Asha', lang, uncheckedLine: '' }),
      );
      console.log(JSON.stringify(check, null, 2));
    }
  } else if (mode === 'gd') {
    const game = loadFile(TalkGameSchema, 'games/placement-gd/game.yaml');
    const content = loadFile(TalkContentSchema, contentFile('games/placement-gd', langCode));
    console.log(`language: ${lang.voice.name}`);
    const pack = await timed(buildPackTask(content.material, game.prompts, lang, content.fallback, 'discussion'), 90_000);
    console.log(JSON.stringify(pack, null, 2));
    const round = pack.prompts[0];
    // One reasoned turn and one off-topic turn. (English turns also show that mixed-language speech is judged.)
    const strong =
      process.argv[4] ??
      'I think companies should hire for skills, because a person who can already do the job adds value from day one. Many good programmers are self-taught.';
    for (const answer of [strong, 'Umm, I like cricket a lot.']) {
      console.log(`
turn: "${answer}"`);
      const check = await timed(
        checkAnswerTask({
          prompt: round.text,
          expected: round.expected,
          answer,
          name: 'Asha',
          lang,
          uncheckedLine: '',
          discussion: { topic: pack.title, earlier: [] },
        }),
      );
      console.log(JSON.stringify(check, null, 2));
    }
  } else {
    console.error('mode must be quest, talk or gd');
    process.exit(1);
  }
} catch (err) {
  console.error('FAILED:', (err as Error).message);
  process.exit(1);
}
