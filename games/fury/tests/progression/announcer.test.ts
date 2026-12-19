import assert from 'node:assert/strict';
import test from 'node:test';
import { LEGACY_MAX_DT } from '../../../../packages/host/src/index';
import { STEP } from '../../src/sim/tuning';
import { stepContacts } from '../../src/sim/combat/contact';
import { startRampage } from '../../src/sim/combat/slay';
import { WAVES } from '../../src/sim/content/realms';
import { furySim } from '../../src/sim/def';
import { stepGadgets } from '../../src/sim/gear/gadgets';
import { mutatorsAt } from '../../src/sim/gear/mutators';
import { perkDef } from '../../src/sim/gear/perks';
import { gradeLevel } from '../../src/sim/gear/rank';
import type { FuryEvent } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { Banner } from '../../src/view/banner';
import type { Card } from '../../src/view/controls/headline';
import { directCombat } from '../../src/view/director';
import { Offal } from '../../src/view/offal/burst';
import { Blows } from '../../src/view/players/impact';
import type { Show } from '../../src/view/show';
import { announceLevel, directShow } from '../../src/view/showrunner';
import { Stunts } from '../../src/view/stunts';
import { marchingSheep } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { playFury } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';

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
    loadout: { pop: quiet, popping: () => false },
    cues: { play: (id: string) => cues.push(id) },
    extras: { play: quiet, after: quiet },
    popups: { show: quiet, award: quiet },
    arena: {
      doom: { down: false },
      tag: quiet,
      radar: { clock: quiet },
      props: { smash: () => [] },
      crowd: { splash: quiet, rave: quiet, cheer: quiet },
    },
    cast: {
      blows: new Blows(),
      where: () => null,
      take: () => null,
      atMuzzle: () => false,
    },
    pads: { splash: quiet },
    pony: { burst: quiet, flourish: quiet },
    ink: { impact: quiet, flash: quiet, lunge: quiet, shock: quiet },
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

void test('Wedding Crasher leaves first-wave lessons and new hires readable on the first rampage frame', (t) => {
  letteringCanvas(t);
  const layout = standsLayout(320, 568);
  const seed = 11;
  const { checkpoint } = furySim.create({ seed, perks: ['vows'] }, []);
  function opening(level: number) {
    const resume = { ...checkpoint, stop: level - 1 };
    const s = furySim.create({ seed, resume }, []);
    const { show, cues } = audience();
    const banner = new Banner();
    t.after(() => banner.view.destroy({ children: true, context: true }));
    show.banner = banner;
    announceLevel(show, s, true);
    const events: FuryEvent[] = [];
    while (s.phase === 'intro') furySim.step(s, [], events);
    assert.equal(s.step, 66);
    banner.update(s, layout, s.time);
    for (const event of events) directShow(show, s, event);
    banner.update(s, layout, 1 / 60);
    assert.deepEqual(cues, ['rampage-ignite', 'rampage-fanfare', 'proc-vows']);
    return posterLines(banner.view.children).map((line) =>
      line.text.replaceAll('\n', ' '),
    );
  }
  const hats = ['TIN HATS', 'KICK IT OR FIRE A BASTARD THROUGH IT'];
  const aim = 'CLEAN KICKS AIM THE CREW.';
  assert.deepEqual([7, 10, 14, 15, 16, 22, 28, 34, 8].map(opening), [
    ['PILE DRIVER', 'KICK ON THE GOLD ARROW. FLATTEN THE QUEUE.'],
    ['FALLING FRIDGE', 'ON PAYROLL. NAIL A KICK TO AIM IT.'],
    hats,
    hats,
    ['SHEEP CANNON', aim],
    ['PLAGUE OF FROGS', aim],
    ['CURLY COIL', aim],
    ['COLD KNUCKLE SANDWICH', aim],
    ['RAMPAGE!', 'KICK TO TRAMPLE • BOSSES BITE BACK'],
  ]);
});

void test('the Jawbreaker lifts the last Riverdance clear during its leap and leaves new tricks intact', (t) => {
  const seed = 11;
  const resume = { ...furySim.create({ seed }, []).checkpoint, stop: 1 };
  const s = furySim.create({ seed, resume }, []);
  // Eight alternating hoof strikes finish the last wave on a Riverdance.
  s.phase = 'wave';
  s.wave = WAVES - 1;
  for (let i = 0; i < 8; i++) marchingSheep(s, 0.3 + i, i % 2 ? -1 : 1);
  const events = playFury(s, () => s.phase === 'lull' && s.wave === WAVES, 30);
  const trick = events.filter((ev) => ev.type === 'trick').at(-1);
  assert.equal(trick?.id, 'riverdance');
  const start = s.time;
  const { show, cues } = audience();
  const stunts = new Stunts(show.art.common('sprites/straightLeg'));
  show.stunts = stunts;
  t.after(() => stunts.clear());
  const layout = standsLayout(568, 320);
  show.stage.layout = layout;
  const chorus = stunts.view.children;
  const visible = (view = layout) =>
    chorus.filter((leg) => view.ground + view.zoom * (leg.y + leg.height) > 0);
  directShow(show, s, trick);
  const wave = playFury(s, () => s.phase === 'boss', 30).find(
    (ev) => ev.type === 'wave',
  );
  assert.ok(wave?.boss);
  stunts.update(s.time - start);
  const positions = chorus.map((leg) => leg.y);
  assert.equal(visible().length, 5);
  directShow(show, s, wave);
  stunts.update(0);
  assert.deepEqual(
    chorus.map((leg) => leg.y),
    positions,
  );
  assert.deepEqual(cues, [
    'riverdance-gallop',
    'riverdance-applause',
    'boss-roll',
  ]);
  stunts.update(0.1);
  assert.ok(chorus[0] && positions[0] && chorus[0].y < positions[0]);
  stunts.update(0.12);
  assert.equal(visible().length, 0);
  assert.equal(visible(standsLayout(390, 844)).length, 0);
  stunts.riverdance(layout.span);
  stunts.update(0.7);
  assert.equal(visible().length, 8);
  stunts.update(0.81);
  assert.equal(chorus.length, 0);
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

void test('the last Riverdance heel clears a live spin through an irregular frame and both moves keep their own first tick', (t) => {
  const { show, cues } = audience();
  const stunts = new Stunts(show.art.common('sprites/straightLeg'));
  show.stunts = stunts;
  t.after(() => stunts.clear());
  const s = furySim.create({ seed: 11 }, []);
  s.phase = 'wave';
  const frame = (ticks: number, id?: 'riverdance' | 'nado') => {
    s.step += ticks;
    if (id) directShow(show, s, { type: 'trick', id, side: 1 });
    const dt = Math.min(LEGACY_MAX_DT, ticks * STEP);
    stunts.update(dt, dt, s);
  };
  frame(0);
  frame(10, 'riverdance');
  const first = stunts.view.children[0];
  if (!first) throw new Error('Missing chorus');
  assert.equal(Math.round(first.y), -860);
  const irregular = [10, 8, 4, 9, 5, 8, 7, 5, 8, 7, 9];
  for (const ticks of [...irregular, ...irregular]) frame(ticks);
  assert.equal(stunts.view.children.length, 8);
  assert.equal(Math.round(first.alpha * 100), 63);
  const y = first.y;
  frame(0);
  assert.equal(first.y, y);
  frame(10);
  frame(8, 'nado');
  assert.equal(stunts.view.children.length, 9);
  frame(3);
  assert.equal(stunts.view.children.length, 1);
  assert.equal(first.destroyed, true);
  frame(91);
  assert.equal(stunts.view.children.length, 1);
  frame(2);
  assert.equal(stunts.view.children.length, 0);
  assert.deepEqual(cues, [
    'riverdance-gallop',
    'riverdance-applause',
    'nado-wind',
    'nado-suck',
  ]);
});
