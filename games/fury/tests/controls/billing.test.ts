import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bossAt } from '../../src/sim/content/realms';
import { FuryArt } from '../../src/view/art';
import { Banner, type Card } from '../../src/view/banner';
import { billWave } from '../../src/view/controls/billing';
import type { Show } from '../../src/view/show';
import { playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';
import { standsLayout } from './stand-fixture';

function opening(t: TestContext, stop: number) {
  const { s, host } = bossBout(stop);
  const art = new FuryArt();
  const banner = new Banner();
  t.after(() => {
    banner.view.destroy({ children: true, context: true });
    art.dispose();
  });
  const cards: Card[] = [];
  const quiet = () => {};
  const show = {
    art,
    banner: { show: (card: Card) => cards.push(card) },
    stunts: { liftChorus: quiet },
    arena: { doom: { down: false } },
    cues: { play: quiet },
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
  return { card, banner, s, host, block };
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

void test('the second toast keeps the challenge live after the first toast is gone', (t) => {
  letteringCanvas(t);
  const { s, host, banner, block } = opening(t, 17);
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
  s.tally.hits = 5;
  playButtons(s, 'S');
  assert.equal(s.enemies.includes(shot), true);
  assert.equal(s.meter.special?.id, 'quake');
  banner.update(s, layout, 1 / 60);
  assert.equal(banner.speaking, false);
});
