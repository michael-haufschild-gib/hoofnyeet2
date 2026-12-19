import assert from 'node:assert/strict';
import test from 'node:test';
import { stepContacts } from '../../src/sim/combat/contact';
import { startRampage } from '../../src/sim/combat/slay';
import { furySim } from '../../src/sim/def';
import { stepGadgets } from '../../src/sim/gear/gadgets';
import { mutatorsAt } from '../../src/sim/gear/mutators';
import { perkDef } from '../../src/sim/gear/perks';
import { gradeLevel } from '../../src/sim/gear/rank';
import type { FuryEvent } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import type { Card } from '../../src/view/banner';
import { directCombat } from '../../src/view/director';
import { Offal } from '../../src/view/offal/burst';
import { Blows } from '../../src/view/players/impact';
import type { Show } from '../../src/view/show';
import { announceLevel, directShow } from '../../src/view/showrunner';
import { marchingSheep } from '../combat/entrants';

/** Collect just the calls the two directors make to the banner and speaker. */
function audience() {
  const cards: Card[] = [];
  const cues: string[] = [];
  const record = (card: Card) => cards.push(card);
  const quiet = () => {};
  const show = {
    art: new FuryArt(),
    stage: {
      layout: { span: 290, cx: 195, ground: 455, zoom: 0.7 },
      shake: quiet,
      zoomPunch: quiet,
    },
    roll: () => 0.2,
    kills: 0,
    banner: { show: record, queue: record },
    cues: { play: (id: string) => cues.push(id) },
    extras: { play: quiet, after: quiet },
    popups: { show: quiet, award: quiet },
    arena: {
      tag: quiet,
      radar: { clock: quiet },
      props: { smash: () => [] },
      crowd: { splash: quiet, rave: quiet },
    },
    cast: { blows: new Blows(), where: () => null, take: () => null },
    pads: { splash: quiet },
    pony: { burst: quiet },
    ink: { impact: quiet, flash: quiet },
    gore: { spray: quiet, giblets: quiet, stain: quiet, offal: new Offal() },
  } as unknown as Show;
  return { show, cards, cues };
}

void test('the seventh level teaches the gold arrow on entry and leaves later waves to the regular count', () => {
  const { show, cards } = audience();
  const s = furySim.create({ seed: 7 }, []);
  s.stop = 6;
  directShow(show, s, { type: 'wave', wave: 0, boss: false });
  directShow(show, s, { type: 'wave', wave: 1, boss: false });
  assert.equal(cards[0]?.title, 'PILE DRIVER');
  assert.equal(cards[0]?.sub, 'KICK ON THE GOLD ARROW. FLATTEN THE QUEUE.');
  assert.match(cards[1]?.title ?? '', /^WAVE 2\//u);
  assert.equal(cards[1]?.minor, true);
});

void test('Curly Coil hits the farthest visible foe and leaves the one still entering alone', () => {
  const s = furySim.create({ seed: 7 }, []);
  s.phase = 'wave';
  const close = marchingSheep(s, 1, 1);
  const far = marchingSheep(s, 1.55, -1);
  const arriving = marchingSheep(s, 2, -1);
  s.gadgets.push({ id: 'coil', next: 0, level: 1 });
  stepGadgets(s);
  assert.deepEqual(
    s.enemies.map((e) => e.uid),
    [close.uid, arriving.uid],
  );
  assert.equal(s.events.find((e) => e.type === 'gadget')?.x, far.x);
  assert.equal(s.events.find((e) => e.type === 'gadget')?.target, far.uid);
  assert.match(perkDef('coil').blurb, /back row/);
});

void test('Bribed Judges add half to kills while a spared VIP still pays 500 points', () => {
  const s = furySim.create({ seed: 7, perks: ['jury'] }, []);
  const guest = marchingSheep(s, -1, 1);
  guest.kind = 'vip';
  stepContacts(s);
  assert.equal(s.tally.score, 500);
  assert.equal(s.mods.score, 1.5);
  assert.match(perkDef('jury').blurb, /kill/i);
});

void test('resuming level 25 gives all nine rules one short cue to check the pause menu', () => {
  const seed = 11;
  const resume = { ...furySim.create({ seed }, []).checkpoint, stop: 24 };
  const s = furySim.create({ seed, resume }, []);
  const { show, cards } = audience();
  announceLevel(show, s, true);
  const notice = cards.at(-1);
  assert.equal(notice?.title, 'MADNESS ×9');
  assert.equal(notice?.sub, "PAUSE TO SEE WHAT'S FUCKED");
  assert.equal(notice?.span, 1.7);
});

void test('Pocket Black Hole eats the mob when hit and leaves the boss and VIP on stage', () => {
  const s = furySim.create({ seed: 7, perks: ['blackhole'] }, []);
  const boss = marchingSheep(s, 1, 1);
  boss.kind = 'boss';
  const vip = marchingSheep(s, 1, -1);
  vip.kind = 'vip';
  marchingSheep(s, 2, -1);
  marchingSheep(s, -1, 1);
  stepContacts(s);
  assert.deepEqual(
    s.enemies.map((e) => e.kind),
    ['boss', 'vip'],
  );
  assert.match(perkDef('blackhole').blurb, /mob/i);
});

void test('Rampage tramples the mob but warns that a boss can still hurt the pony', () => {
  const s = furySim.create({ seed: 7 }, []);
  startRampage(s, 9);
  marchingSheep(s, -1, -1);
  const boss = marchingSheep(s, -1, 1);
  boss.kind = 'boss';
  stepContacts(s);
  assert.equal(s.tally.hurts, 1);
  assert.equal(s.events.find((e) => e.type === 'hurt')?.uid, boss.uid);
  const { show, cards } = audience();
  for (const e of s.events) if (e.type === 'rampage') directShow(show, s, e);
  assert.match(cards[0]?.sub ?? '', /BOSSES/);
});

void test('the announcer calls out each kicked VIP once by name after the Runner drains the tick', () => {
  for (const [actor, name] of [
    ['rescue', 'THE AMBULANCE'],
    ['smooch', 'THE LADY IN RED'],
    ['stork', 'THE STORK'],
  ] as const) {
    const s = furySim.create({ seed: 19 }, []);
    s.tally.score = 1700;
    const guest = marchingSheep(s, 0, 1);
    guest.kind = 'vip';
    guest.actor = actor;
    const events: FuryEvent[] = [];
    furySim.step(s, ['R'], events);
    assert.equal(s.tally.score, 1200);
    assert.deepEqual(s.events, []);
    const { show, cards, cues } = audience();
    for (const e of events)
      if (e.type === 'vip' || e.type === 'kill') directCombat(show, s, e);
    assert.deepEqual(
      cards.map((card) => card.title),
      ['YOU KICKED ' + name + '?!'],
    );
    assert.deepEqual(cues.slice(0, 2), ['scold-laugh', 'scold-glass']);
  }
});

void test('kicking the bridal bouquet snaps its jaws once while other shots keep their rebound', () => {
  for (const [actor, cue] of [
    ['bouquet', 'kill-bouquet'],
    ['panicEgg', 'kill-shot'],
  ] as const) {
    const s = furySim.create({ seed: 19 }, []);
    const shot = marchingSheep(s, 0, 1);
    shot.kind = 'shot';
    shot.actor = actor;
    const events: FuryEvent[] = [];
    furySim.step(s, ['R'], events);
    const { show, cues } = audience();
    for (const e of events) if (e.type === 'kill') directCombat(show, s, e);
    assert.deepEqual(cues, [cue]);
  }
});

void test('the judges announce the rank bonus actually paid with Coin Magnet and Powdered Wig', () => {
  for (const wig of [false, true]) {
    const s = furySim.create(
      { seed: 11, perks: wig ? ['magnet', 'wig'] : ['magnet'] },
      [],
    );
    gradeLevel(s);
    const { show, cards } = audience();
    for (const e of s.events) if (e.type === 'rank') directShow(show, s, e);
    assert.equal(s.tally.coins, wig ? 8 : 2);
    assert.equal(cards[0]?.sub?.split(' • ')[1], s.tally.coins + ' FOR STYLE');
  }
});

void test('rank C for an untouched masher blames the air even after taking damage on a previous level', () => {
  const s = furySim.create({ seed: 11 }, []);
  s.checkpoint.tally.hurts = 3;
  s.tally.hurts = 3;
  s.tally.whiffs = 137;
  gradeLevel(s);
  const { show, cards } = audience();
  for (const e of s.events) if (e.type === 'rank') directShow(show, s, e);
  assert.equal(s.rank, 'C');
  assert.equal(cards[0]?.sub, "UNHURT. AIR'S FUCKED. • 1 FOR STYLE");
});

void test('when a new rule replaces the lap opener at the same count, the announcer still warns about it', () => {
  const seed = 11;
  const resume = { ...furySim.create({ seed }, []).checkpoint, stop: 13 };
  const s = furySim.create({ seed, resume }, []);
  const before = mutatorsAt(seed, 12);
  assert.equal(before.length, 7);
  assert.equal(before.at(-1), 'dark');
  assert.equal(s.muts.length, 7);
  assert.equal(s.muts.at(-1), 'moon');
  const { show, cards } = audience();
  directShow(show, s, { type: 'phase', phase: 'intro' });
  assert.equal(cards.at(-1)?.title, 'LOW GRAVITY');
  assert.equal(cards.at(-1)?.sub, 'BODIES TAKE THEIR TIME');
});
