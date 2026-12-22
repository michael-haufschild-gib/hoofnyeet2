import assert from 'node:assert/strict';
import { specialCost } from '../../src/sim/types/special';
import test, { type TestContext } from 'node:test';
import { createFury } from '../../src/sim/sim';
import { announceLevel, directShow } from '../../src/view/showrunner';
import { wound } from '../../src/sim/combat/blast';
import { STEP } from '../../src/sim/tuning';
import { directCombat } from '../../src/view/director';
import { bossAt } from '../../src/sim/content/realms';
import { FuryArt } from '../../src/view/art';
import { Banner } from '../../src/view/banner';
import type { Card } from '../../src/view/controls/headline';
import { billWave } from '../../src/view/controls/billing';
import type { Show } from '../../src/view/show';
import { marchingSheep, playButtons } from '../combat/entrants';
import {
  armedLead,
  bossBout,
  bossLaunch,
  firstExchange,
} from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';
import { standsLayout } from './stand-fixture';

function opening(t: TestContext, stop: number, battle = bossBout) {
  const { s, host } = battle(stop);
  const art = new FuryArt();
  const banner = new Banner();
  t.after(() => {
    banner.view.destroy({ children: true, context: true });
    art.dispose();
  });
  const cards: Card[] = [];
  const quiet = () => {};
  const cues: string[] = [];
  const show = {
    art,
    banner: { show: (card: Card) => cards.push(card) },
    stunts: { liftChorus: quiet },
    arena: { doom: { down: false } },
    cues: { play: (id: string) => cues.push(id) },
    clanged: 0,
    cast: { where: () => null },
  } as unknown as Show;
  billWave(show, s, { type: 'wave', wave: s.wave, boss: true });
  const [card] = cards;
  if (!card) throw new Error('Boss missed its opening');
  banner.show(card);
  function block(shot: ReturnType<typeof bossLaunch>) {
    while (s.time < shot.at + 0.3) stepOnce(s);
    playButtons(s, shot.side === 1 ? 'R' : 'L');
    assert.equal(host.hp, host.maxHp);
    assert.equal(s.enemies.includes(shot), false);
  }
  return { card, banner, s, host, block, show, cues, cards };
}

void test('the first volley leaves names on the gauges and gives every act its own short challenge', (t) => {
  letteringCanvas(t);
  const titles = new Set<string>();
  for (let stop = 0; stop < 36; stop++) {
    const { s, card } = opening(t, stop);
    const boss = bossAt(s.route, s.stop);
    assert.notEqual(card.title, boss.name.toUpperCase());
    assert.ok(card.title.length <= 18, card.title);
    assert.ok(card.sub && card.sub.length <= 23, card.sub);
    assert.equal(
      card.billing,
      s.enemies.filter((e) => e.kind === 'boss').length,
    );
    titles.add(card.title);
  }
  assert.equal(titles.size, 36);
});

void test('the pie instruction clears on a plain interception even though the Jawbreaker has every tooth left', (t) => {
  letteringCanvas(t);
  const { s, host, banner, block } = opening(t, 1);
  const shot = bossLaunch(s, host);
  const portrait = standsLayout(320, 568);
  banner.update(s, portrait, 0.8);
  const text = () =>
    posterLines(banner.view.children).map((line) =>
      line.text.replaceAll('\n', ' '),
    );
  assert.equal(shot.actor, 'cake');
  assert.deepEqual(text(), ['OPEN WIDE!', 'KICK THE PIE BACK']);
  banner.update(s, standsLayout(568, 320), 0);
  assert.deepEqual(text(), ['OPEN WIDE!', 'KICK THE PIE BACK']);
  block(shot);
  banner.update(s, portrait, 1 / 60);
  assert.equal(banner.introducing, false);
  assert.deepEqual(text(), []);
});

void test('the staged second toast keeps the challenge live after the first toast is gone', (t) => {
  letteringCanvas(t);
  const { s, host, banner, block } = opening(t, 17, armedLead);
  const shot = bossLaunch(s, host);
  block(shot);
  assert.equal(s.enemies.find((e) => e.owner === host.uid)?.actor, 'burntSoul');
  banner.update(s, standsLayout(320, 568), 1);
  assert.equal(banner.introducing, true);
  assert.equal(posterLines(banner.view.children)[0]?.text, 'BURNT OFFERING');
});

void test('a special on a shallow stage leaves the first shot clear of the instruction during Assquake', (t) => {
  letteringCanvas(t);
  const { s, host, banner } = opening(t, 1);
  const shot = bossLaunch(s, host);
  const layout = standsLayout(568, 320);
  banner.update(s, layout, 0.6);
  assert.equal(banner.speaking, true);
  s.tally.hits = specialCost(s.stop);
  s.tally.drawnSpecial = 'quake';
  playButtons(s, 'S');
  assert.equal(s.enemies.includes(shot), true);
  assert.equal(s.meter.special?.id, 'quake');
  banner.update(s, layout, 1 / 60);
  assert.equal(banner.speaking, false);
});

function outsideBank(
  layout: ReturnType<typeof standsLayout>,
  bounds: { minX: number; maxX: number },
  away: number,
) {
  assert.ok(
    away > 0
      ? bounds.minX > layout.cx + layout.zoom * 90
      : bounds.maxX < layout.cx - layout.zoom * 90,
  );
  assert.ok(bounds.minX >= 0 && bounds.maxX <= layout.width);
}

void test('a juggled pig leaves the challenge and its return cue together outside the live arc', (t) => {
  letteringCanvas(t);
  for (const stop of [1, 3, 19]) {
    const { s, host, banner } = opening(t, stop);
    const pig = marchingSheep(s, s.time + 0.4, -1);
    pig.actor = 'piggy';
    pig.kind = 'pinata';
    pig.flips = 3;
    pig.path = {
      type: 'arc',
      at: s.time - 0.4,
      span: 0.8,
      from: -92,
      to: 92,
      apex: 250,
    };
    const away = host.side === -1 || stop === 19 ? 1 : -1;
    const layouts = [
      standsLayout(320, 568),
      standsLayout(568, 320),
      standsLayout(1280, 720),
    ];
    for (const layout of layouts) {
      banner.update(s, layout, 0.05);
      const stamp = banner.view.getChildByLabel('challenge');
      if (!stamp || !stamp.visible) throw new Error('Missing boss stamp');
      const bounds = stamp.getBounds();
      outsideBank(layout, bounds, away);
      assert.ok(bounds.minY > layout.board.numbersY + 10 * layout.ui);
    }
    firstExchange(s, host);
    for (const layout of layouts) {
      banner.update(s, layout, 0.6);
      const lines = posterLines(banner.view.children);
      assert.equal(lines.length, 2);
      for (const line of lines) {
        const bounds = line.getBounds();
        outsideBank(layout, bounds, away);
        assert.ok(
          bounds.height >= 11,
          line.text + ' at ' + layout.width + ' only ' + bounds.height,
        );
      }
    }
  }
});

void test('a tall phone keeps a full title above the bank even when the last catch lands', (t) => {
  letteringCanvas(t);
  const { s, host, banner } = opening(t, 1);
  const bank = marchingSheep(s, s.time + 0.4, 1);
  bank.actor = 'brunnhilde';
  bank.kind = 'pinata';
  const layout = standsLayout(390, 844);
  banner.update(s, layout, 0.15);
  const stamp = banner.view.getChildByLabel('challenge');
  if (!stamp || !stamp.visible) throw new Error('Missing boss stamp');
  assert.equal(stamp.x, layout.cx);
  assert.ok(stamp.getBounds().minY > layout.board.bottom);
  s.enemies.splice(s.enemies.indexOf(bank), 1);
  bossLaunch(s, host);
  banner.update(s, layout, 0.6);
  const titles = posterLines(banner.view.children);
  assert.equal(titles.length, 2);
  for (const line of titles) {
    assert.equal(line.x, layout.cx);
    assert.ok(line.getBounds().maxY < layout.ground - 400 * layout.zoom);
  }
});

void test('Turkey calls the wheel and its staged broccoli while Piano keeps its heckler’s tomato', (t) => {
  letteringCanvas(t);
  assert.equal(opening(t, 7).card.sub, '3 KICKS TO REVERSE');
  assert.equal(opening(t, 7, armedLead).card.sub, 'RETURN THE BROCCOLI');
  assert.equal(opening(t, 2).card.sub, 'RETURN THE TOMATO');
});

void test('both bosses take a tin hat once, bounce the next blast and lose their last point on an actual return each', () => {
  const { s, host } = bossBout(27);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing partner');
  const second = bossLaunch(s, guest);
  const first = s.enemies.find(
    (e) => e.owner === host.uid && e.kind === 'shot',
  );
  if (!first) assert.fail('missing opening round');
  for (const e of [host, guest]) {
    assert.equal(wound(s, e, e.hp + 3, 'blast', 'good'), false);
    assert.equal(wound(s, e, 3, 'gadget', 'good'), false);
    assert.equal(e.hp, 1);
    assert.equal(e.hard, true);
  }
  assert.deepEqual(
    s.events.map((e) => e.type === 'clang' && !!e.shell),
    [true, false, true, false],
  );
  for (const shot of [first, second]) {
    while (s.time + STEP < shot.at) stepOnce(s);
    const kill = playButtons(s, shot.side === 1 ? 'R' : 'L').find(
      (e) => e.type === 'kill' && e.uid === shot.owner,
    );
    if (kill?.type !== 'kill') assert.fail('missing counter');
    assert.equal(kill.cause, 'return');
  }
  assert.equal(s.tally.bosses, 2);
  assert.equal(s.phase, 'clear');
});

void test('two shells on one beat or a few ticks apart ring just once, leaving the Sun its own headline', (t) => {
  letteringCanvas(t);
  for (const delay of [0, 9, 63]) {
    const { show, s, host, cues, card, cards } = opening(t, 24);
    cues.length = 0;
    const guest = s.enemies[1];
    if (!guest) assert.fail('missing partner');
    firstExchange(s, guest);
    for (const e of [host, guest]) {
      wound(s, e, e.hp, 'blast', 'good');
      wound(s, e, 1, 'blast', 'good');
      for (const ev of s.events.splice(0)) {
        if (ev.type === 'clang') directCombat(show, s, ev);
      }
      for (let i = 0; i < delay; i++) stepOnce(s);
    }
    assert.deepEqual(cues, delay >= 60 ? ['clang', 'clang'] : ['clang']);
    assert.deepEqual(cards, [card]);
  }
  const { s, host, show, cards } = opening(t, 23);
  bossLaunch(s, host);
  wound(s, host, host.hp, 'blast', 'good');
  for (const ev of s.events) directCombat(show, s, ev);
  assert.deepEqual(
    cards.map((card) => card.title),
    ['IT HAD A BROTHER', 'HARD BOILED!'],
  );
});

function helmetLessons(t: TestContext, stop: number) {
  letteringCanvas(t);
  const { s, show, cards } = opening(t, stop);
  s.phase = 'wave';
  for (const wave of [0, 1])
    billWave(show, s, { type: 'wave', wave, boss: false });
  return { s, show, cards };
}

void test('the first wave of the third tour teaches the matching helmet and leaves the second bill to the normal wave', (t) => {
  const { cards } = helmetLessons(t, 24);
  assert.deepEqual(
    cards.slice(1).map((card) => [card.title, card.sub]),
    [
      ['TIN HATS!', '×2? KICK TWICE!'],
      ['WAVE 2/2', undefined],
    ],
  );
});

void test('a resumed level leaves both flips and the mushroom clear before finishing its rule notice', (t) => {
  letteringCanvas(t);
  const seed = 8699;
  const resume = { ...createFury({ seed }).checkpoint, stop: 31 };
  const s = createFury({ seed, resume });
  while (s.phase === 'intro') playButtons(s);
  const short = standsLayout(568, 320);
  const tall = standsLayout(320, 568);
  for (const underway of [false, true]) {
    const banner = new Banner();
    t.after(() => banner.view.destroy({ children: true }));
    announceLevel({ banner } as Show, s, true);
    const title = () => posterLines(banner.view.children)[0]?.text;
    banner.update(s, tall, 1.4);
    assert.equal(title(), 'LEVEL 32');
    if (underway) {
      banner.update(s, tall, 0.24);
      assert.equal(title(), 'MADNESS ×9');
    } else {
      banner.show({ title: 'WOODCHIPPER', move: 'auto' });
    }
    for (const screen of [tall, short, tall]) {
      banner.update(s, screen, 0.9, true);
      assert.equal(banner.speaking, false);
      assert.equal(banner.room(s), 'wave');
    }
    banner.update(s, tall, STEP);
    assert.equal(title(), 'MADNESS ×9');
    banner.update(s, tall, 1.72);
    assert.equal(banner.speaking, false);
  }
});

void test('the first braced helmet lesson yields to a flip once its instruction has been readable', (t) => {
  letteringCanvas(t);
  const seed = 8699;
  const resume = { ...createFury({ seed }).checkpoint, stop: 24 };
  const s = createFury({ seed, resume });
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const show = { banner } as Show;
  while (s.phase === 'intro') {
    for (const ev of playButtons(s))
      if (ev.type === 'wave') directShow(show, s, ev);
  }
  const layout = standsLayout(1280, 720);
  banner.update(s, layout, 1.6);
  assert.equal(posterLines(banner.view.children)[1]?.text, '×2? KICK TWICE!');
  banner.update(s, layout, STEP, true);
  assert.equal(banner.speaking, false);
  banner.update(s, layout, STEP);
  assert.equal(banner.speaking, false);
});

void test('the first heavy wave teaches the count on one side and leaves the next wave undisturbed', (t) => {
  const { s, show, cards } = helmetLessons(t, 30);
  assert.deepEqual(
    cards.slice(1).map((card) => [card.title, card.lesson]),
    [
      ['STACKED TIN!', '×3? TAP THAT SIDE 3 TIMES!'],
      ['WAVE 2/2', undefined],
    ],
  );
  s.checkpoint.tries = 1;
  billWave(show, s, { type: 'wave', wave: 0, boss: false });
  assert.equal(cards.at(-1)?.title, 'WAVE 1/2');
});
