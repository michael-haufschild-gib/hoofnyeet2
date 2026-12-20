import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury, choosePerk, rerollPerks } from '../../src/sim/sim';
import { nextBribe } from '../../src/sim/gear/loot';
import { gradeLevel } from '../../src/sim/gear/rank';
import { directShow } from '../../src/view/showrunner';
import {
  GADGETS,
  PERK_IDS,
  type PerkId,
  perkLevel,
} from '../../src/sim/types/perk-ids';
import { announcerStage } from '../support/announcer';
import { stepOnce } from '../support/fury-bot';

function remaining(...unclaimed: PerkId[]) {
  const perks = [...PERK_IDS, ...GADGETS, ...GADGETS];
  for (const id of unclaimed) {
    const i = perks.indexOf(id);
    if (i < 0) assert.fail('No more copies of ' + id);
    perks.splice(i, 1);
  }
  return perks;
}

function clear(stop: number, perks: PerkId[], seed = 1000) {
  const resume = createFury({ seed, perks }).checkpoint;
  resume.stop = stop;
  const s = createFury({ seed, resume });
  s.phase = 'clear';
  for (let i = 0; i < 414; i++) stepOnce(s);
  s.tally.coins = 40950;
  return s;
}

function verdict(before: number, earned: number, left: PerkId[] = []) {
  const seed = 11;
  const resume = createFury({ seed, perks: remaining(...left) }).checkpoint;
  resume.stop = 85;
  resume.tally.coins = before;
  resume.tally.hurts = 4;
  resume.tally.recent = ['LLRR.LL'];
  const s = createFury({ seed, resume });
  s.phase = 'clear';
  s.tally.coins += earned;
  s.tally.whiffs += 30;
  const call = () => {
    const { show, cards } = announcerStage();
    gradeLevel(s);
    const rank = s.events.find((ev) => ev.type === 'rank');
    assert.equal(rank?.grade, 'B');
    directShow(show, s, rank);
    assert.equal(cards.length, 1);
    return cards[0]?.sub;
  };
  return { s, call };
}

void test('the sold-out shop salutes each new 10K balance including the final grade payment once', () => {
  const club = '100K COIN CLUB! • 20 FOR STYLE';
  const crossing = verdict(99980, 0, ['tailwind']);
  assert.equal(crossing.call(), club);
  assert.equal(crossing.s.tally.coins, 100000);
  assert.equal(verdict(98000, 2200).call(), club);
  assert.equal(verdict(108000, 2000).call(), '110K COIN CLUB! • 20 FOR STYLE');
  const regular = 'NO BRUISES. NO ALIBI. • 20 FOR STYLE';
  assert.equal(verdict(99979, 0).call(), regular);
  assert.equal(verdict(100000, 300).call(), regular);
  assert.equal(verdict(99980, 0, ['vows']).call(), regular);
});

void test('overtime judges rotate through this fight’s scoring moves using their book numbers', () => {
  const paid = verdict(40000, 80);
  paid.s.meter.scored = ['LLRR.RR', 'LRRL.LRL'];
  assert.equal(paid.call(), 'POWER #09. GUILTY! • 20 FOR STYLE');
  const next = verdict(40100, 80);
  next.s.stop++;
  next.s.meter.scored = ['LLRR.RR', 'LRRL.LRL'];
  assert.equal(next.call(), 'POWER #02. BAN IT. • 20 FOR STYLE');
});

void test('a previous POWER receipt leaves the judges free to salute this fight’s tricks and perfects', () => {
  const tricks = verdict(40000, 80);
  tricks.s.tally.hurts++;
  tricks.s.checkpoint.tally.tricks = 100;
  tricks.s.tally.tricks = 103;
  assert.equal(tricks.call(), '3 TRICKS. SHOW-OFF. • 20 FOR STYLE');
  const kicks = verdict(40000, 80);
  kicks.s.tally.hurts++;
  kicks.s.checkpoint.tally.hits = 70;
  kicks.s.checkpoint.tally.perfects = 60;
  kicks.s.tally.hits = 90;
  kicks.s.tally.perfects = 67;
  assert.equal(kicks.call(), '7 PERFECT KICKS! • 20 FOR STYLE');
});

void test('a single remaining ticket costs no coins even across twelve bribes and still banks the last perk', () => {
  const s = clear(55, remaining('vows'));
  assert.deepEqual(s.offer, ['vows']);
  for (let i = 0; i < 12; i++) assert.equal(rerollPerks(s), false);
  assert.equal(s.tally.coins, 40950);
  assert.equal(s.rerolls, 0);
  assert.equal(nextBribe(s), null);
  assert.deepEqual(s.events.at(-1), { type: 'reroll', paid: false });
  choosePerk(s, 0);
  assert.equal(s.phase, 'travel');
  assert.equal(s.perks.at(-1), 'vows');
});

void test('a shop with only Second Wind left goes straight to travel in overtime', () => {
  const s = clear(55, remaining('tailwind'), 1042);
  assert.deepEqual(s.offer, []);
  assert.equal(s.phase, 'travel');
});

void test('the last sun retires overtime saves and healing but keeps the extra hit from Udder', () => {
  const expired: PerkId[] = [
    'helmet',
    'defib',
    'lifering',
    'tailwind',
    'cupid',
  ];
  for (const perk of expired) {
    assert.deepEqual(
      clear(34, remaining(perk, 'udder')).offer.sort(),
      [perk, 'udder'].sort(),
    );
    assert.deepEqual(clear(35, remaining(perk, 'udder')).offer, ['udder']);
  }
});

void test('paying for one new prize keeps the other three tickets in place and ends further bribes', () => {
  const s = clear(50, remaining('honk', 'beater', 'aftershock', 'wig', 'vows'));
  const first = s.offer;
  assert.equal(first.length, 4);
  assert.equal(rerollPerks(s), true);
  assert.equal(s.tally.coins, 40940);
  assert.equal(s.offer.filter((id) => !first.includes(id)).length, 1);
  assert.deepEqual(s.offer.slice(1), first.slice(1));
  assert.equal(nextBribe(s), null);
  assert.equal(rerollPerks(s), false);
  assert.equal(s.tally.coins, 40940);
});

void test('Season Ticket needs four choices at the next shop, accounting for the overtime cutoff', () => {
  const left: PerkId[] = ['discount', 'vows', 'honk', 'lucky'];
  assert.equal(clear(44, remaining(...left)).offer.includes('discount'), false);
  const withRoom = clear(44, remaining(...left, 'wig'));
  const all = [...withRoom.offer];
  assert.equal(rerollPerks(withRoom), true);
  assert.equal([...all, ...withRoom.offer].includes('discount'), true);
  const sunset = clear(34, remaining(...left, 'defib'));
  const before = [...sunset.offer];
  assert.equal(rerollPerks(sunset), true);
  assert.equal([...before, ...sunset.offer].includes('discount'), false);
});

void test('a free hire accounts for one rank without crowding a paid upgrade off the tray', () => {
  const capped = clear(8, remaining('fridge', 'long'));
  assert.deepEqual(capped.offer, ['long']);
  const room = clear(8, remaining('fridge', 'fridge'));
  assert.deepEqual(room.offer, ['fridge']);
  choosePerk(room, 0);
  for (let i = 0; i < 216; i++) stepOnce(room);
  assert.equal(room.stop, 9);
  assert.equal(perkLevel(room.perks, 'fridge'), 3);
});

void test('the first Farm prizes lead a full deck with every perk appearing once before the last partial row', () => {
  const s = clear(0, [], 11);
  assert.deepEqual(s.offer, ['pinball', 'rubber', 'frog']);
  const seen = new Set(s.offer);
  s.tally.coins = 1000000;
  for (let paid = 1; paid <= 15; paid++) {
    const count = Math.min(3, 47 - seen.size);
    assert.equal(rerollPerks(s), true);
    assert.equal(s.rerolls, paid);
    assert.equal(s.offer.filter((id) => !seen.has(id)).length, count);
    for (const id of s.offer) seen.add(id);
  }
  assert.equal(seen.size, 47);
  assert.equal(nextBribe(s), null);
  assert.equal(s.tally.coins, 672330);
});
