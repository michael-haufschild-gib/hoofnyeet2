import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury, choosePerk, rerollPerks } from '../../src/sim/sim';
import { nextBribe } from '../../src/sim/gear/loot';
import {
  GADGETS,
  PERK_IDS,
  type PerkId,
  perkLevel,
} from '../../src/sim/types/perk-ids';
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
