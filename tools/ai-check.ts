// One real AI ruling with the provider from .env (LLM=), using the same context and guard as the game.
// Prints latency and the ruling. Usage: npx tsx tools/ai-check.ts ["what the player says"]
import { config } from '../apps/server/src/config';
import { createLlm } from '../apps/server/src/ai';
import { checkRuling } from '../apps/server/src/ai/guard';
import type { RulingContext } from '../apps/server/src/ai/types';
import { loadContent } from '../apps/server/src/content/load';

const { world, game, lang } = loadContent(config.game, config.lang);
const scene = world.scenes[0];
const words = process.argv[2] ?? 'I climb the watchtower and ring the bell as hard as I can';

const ctx: RulingContext = {
  languageLine: lang.aiLanguageLine,
  worldTitle: world.title,
  scene: { title: scene.title, goal: scene.goal, situation: scene.situation },
  actor: { name: 'Asha', hero: 'warrior', heroName: world.heroes.warrior.name, strongAbility: game.heroes.warrior.ability, items: [] },
  party: [
    { name: 'Asha', heroName: world.heroes.warrior.name },
    { name: 'Ravi', heroName: world.heroes.seer.name },
  ],
  progress: { successes: 0, needed: game.rules.goalSuccesses, tide: 0, tideLimit: 6, finalScene: false },
  flags: [],
  words,
  known: {
    items: Object.keys(world.items),
    flags: Object.keys(world.flags),
    npcs: Object.keys(world.npcs),
    lore: Object.keys(world.lore),
  },
};

const llm = createLlm(config.llm, lang);
console.log(`provider: ${llm.name}  effort: ${config.aiEffort}  timeout: ${config.aiTimeoutMs} ms`);
console.log(`player: "${words}"\n`);

const t0 = Date.now();
try {
  const raw = await llm.rule(ctx);
  const ms = Date.now() - t0;
  const ruling = checkRuling(raw, ctx);
  console.log(JSON.stringify(raw, null, 2));
  console.log(`\n${ruling ? 'VALID' : 'REJECTED BY GUARD'} ruling in ${ms} ms`);
} catch (err) {
  console.error(`FAILED after ${Date.now() - t0} ms:`, (err as Error).message);
  process.exit(1);
}
