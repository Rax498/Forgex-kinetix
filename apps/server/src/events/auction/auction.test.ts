// Bots run auctions against the mock AI. Timers are driven by host Skip (hammer down), not by waiting.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { AuctionContentSchema, AuctionGameSchema } from '@app/shared';
import { createMockLlm } from '../../ai/mock';
import { loadFile, loadLanguage } from '../../content/load';
import { GameError } from '../../engine/session';
import { AuctionSession, parseLots } from './session';

const game = loadFile(AuctionGameSchema, 'games/mock-auction/game.yaml');
const content = loadFile(AuctionContentSchema, 'games/mock-auction/en.yaml');
const lang = loadLanguage('en');

const made: AuctionSession[] = [];
after(() => made.forEach((s) => s.stop()));

async function makeAuction(material?: string) {
  const s = new AuctionSession('AUCT', game, content, {
    appName: 'Test',
    lang,
    llm: createMockLlm(0),
    aiTimeoutMs: 1000,
    onChange: () => {},
    record: () => {},
  });
  made.push(s);
  await s.prepare(material);
  return s;
}
const bid = (s: AuctionSession, playerId: string, amount?: number) => s.handlePlayer(playerId, { type: 'bid', lotId: s.lotId, amount });
const code = (c: string) => (e: GameError) => e.code === c;

test('auction: needs two teams; the first lot opens at its base price', async () => {
  const s = await makeAuction();
  assert.equal(s.phase, 'lobby');
  assert.equal(s.lots.length, game.lots);
  const a = s.join('Asha');
  assert.throws(() => s.start(), code('need_two_teams'));
  s.join('Ravi');
  s.start();
  assert.equal(s.phase, 'bidding');
  const v = s.playerView(a.id);
  assert.equal(v.lot!.name, content.lots[0].name);
  assert.equal(v.nextBid, content.lots[0].base);
  assert.equal(v.blocked, null);
  assert.ok(v.clock!.msLeft > 0);
});

test('auction: bids raise the price, the highest bidder cannot bid again, the hammer sells', async () => {
  const s = await makeAuction();
  const [a, b] = [s.join('Asha'), s.join('Ravi')];
  s.start();
  const base = content.lots[0].base;
  bid(s, a.id);
  assert.deepEqual(s.bid, { amount: base, teamId: a.id });
  assert.throws(() => bid(s, a.id), code('already_highest'));
  assert.equal(s.playerView(a.id).blocked, 'highest');
  assert.throws(() => bid(s, b.id, base), code('bid_too_low'));
  bid(s, b.id); // base + increment
  bid(s, a.id, base + 5); // a jump bid
  assert.throws(() => bid(s, b.id, game.purse + 1), code('not_enough_purse'));
  s.skip(); // hammer down
  assert.equal(s.phase, 'sold');
  assert.equal(a.purse, game.purse - (base + 5));
  assert.deepEqual(a.squad.map((x) => x.name), [content.lots[0].name]);
  assert.equal(b.purse, game.purse);
  assert.deepEqual(s.lastSale, { name: content.lots[0].name, teamName: 'Asha', price: base + 5 });
  // A bid for the lot that just closed is ignored.
  s.handlePlayer(b.id, { type: 'bid', lotId: s.lotId });
  assert.equal(b.squad.length, 0);
});

test('auction: a spoken bid with a number bids that amount; without one it is the next bid', async () => {
  const s = await makeAuction();
  const [a, b] = [s.join('Asha'), s.join('Ravi')];
  s.start();
  await s.act(a.id, s.lotId, 'bid');
  assert.equal(s.bid!.amount, content.lots[0].base);
  await s.act(b.id, s.lotId, 'I bid 7 crore');
  assert.deepEqual(s.bid, { amount: 7, teamId: b.id });
});

test('auction: no bids -> unsold; a full squad cannot bid; it ends with a summary', async () => {
  const s = await makeAuction();
  const [a, b] = [s.join('Asha'), s.join('Ravi')];
  s.start();
  const advance = () => (s as unknown as { nextLot(): void }).nextLot(); // skip the "Sold!" pause
  s.skip();
  assert.equal(s.lastSale!.teamName, null); // unsold
  advance();
  for (let i = 0; i < game.squadSize; i++) {
    bid(s, a.id);
    s.skip();
    advance();
  }
  assert.equal(a.squad.length, game.squadSize);
  assert.equal(s.playerView(a.id).blocked, 'squad_full');
  assert.throws(() => bid(s, a.id), code('squad_full'));
  for (let i = 0; i < 40 && s.phase === 'bidding'; i++) {
    if (b.squad.length < game.squadSize) bid(s, b.id);
    s.skip();
    advance();
  }
  for (let i = 0; i < 20 && s.phase !== 'ended'; i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(s.phase, 'ended');
  assert.equal(s.result, 'done');
  assert.ok(s.summary);
  assert.equal(s.hostView('x').teams.length, 2);
});

test('auction: the organiser can paste their own list', async () => {
  assert.deepEqual(parseLots('1. Asha Rao, Batter, 3\nKiran - Bowler - 2 crore\nDev', 1), [
    { name: 'Asha Rao', role: 'Batter', base: 3 },
    { name: 'Kiran', role: 'Bowler', base: 2 },
    { name: 'Dev', role: '-', base: 1 },
  ]);
  assert.equal(parseLots('only one line', 1), null);
  const s = await makeAuction('Asha Rao, Batter, 3\nKiran, Bowler, 2');
  assert.deepEqual(s.lots.map((l) => l.name), ['Asha Rao', 'Kiran']);
});
