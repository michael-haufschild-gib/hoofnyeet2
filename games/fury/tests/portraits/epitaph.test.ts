import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { slay } from '../../src/sim/combat/slay';
import { plusOneAt } from '../../src/sim/content/realms';
import { Banner } from '../../src/view/banner';
import { epitaph } from '../../src/view/headliners/epitaph';
import { fitLayout } from '../../src/view/stage';
import { bossBout } from '../combat/late-cast';
import { rehearseClimax } from '../convoy/press-stage';
import { knockoutScreen } from '../interval/knockout';
import { letteringCanvas, posterLines } from '../support/lettering';

function close(t: TestContext, level: number, last: 'lead' | 'guest') {
  const { s, host } = bossBout(level - 1);
  const { advance, cards, purse } = rehearseClimax(t, s, 290);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
  if (!guest) assert.fail('Expected a double bill');
  advance(90);
  const finisher = last === 'lead' ? host : guest;
  slay(s, last === 'lead' ? guest : host, 'special', 'perfect');
  advance(1);
  assert.equal(s.phase, 'boss');
  slay(s, finisher, 'special', 'perfect');
  advance(1);
  assert.equal(s.phase, 'clear');
  assert.equal(purse.last, finisher.actor);
  const verdict = cards.filter((card) => card.title === 'YEETED!');
  assert.equal(verdict.length, 1);
  const card = verdict[0];
  if (!card?.sub) assert.fail('Missing verdict');
  assert.equal(card.span, KNOCKOUT_CUES.rank);
  return { card, s };
}

void test('the last lethal hit gives each long double a short exit and a different joke on its next guest appearance', (t) => {
  letteringCanvas(t);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const phone = knockoutScreen(568, 320);
  phone.safe = { left: 44, right: 44, top: 0, bottom: 21 };
  const landscape = fitLayout(phone);
  const portrait = fitLayout(knockoutScreen(320, 568));
  const check = (level: number, last: 'lead' | 'guest', joke: string) => {
    const { card, s } = close(t, level, last);
    const line = 'DOUBLE! • ' + joke;
    assert.equal(card.sub, line);
    banner.show(card);
    banner.update(s, landscape, KNOCKOUT_CUES.verdict - 0.02);
    assert.deepEqual(posterLines(banner.view.children), []);
    for (const layout of [landscape, portrait]) {
      banner.update(s, layout, layout === landscape ? 0.2 : 0);
      const [ink] = posterLines(banner.view.children);
      if (!ink) assert.fail('Missing epitaph');
      assert.equal(ink.text, line);
      assert.ok(ink.height >= 12);
      assert.ok(ink.width <= layout.sky.right - layout.sky.left + 0.01);
    }
  };
  for (const [level, lead, guest] of [
    [13, 'FREE GUTS! BYO BAG', 'BAG’S GOT A PULSE'],
    [14, '9/10 DENTISTS FLED', '#10’S IN THE CORN'],
    [15, 'MANDATORY REFILLS', 'HE POPPED BACK'],
    [19, 'ALL HANDS. NO CREW', 'STILL SHORT-HANDED'],
    [28, 'SENT IN 12 PIECES', 'HEAD SHIPS FREE'],
    [32, 'KISS THE LEFTOVERS', 'CHEF’S ON THE MENU'],
    [34, 'BOUNCING BABY HEAD', 'STILL BOUNCING!'],
  ] as const) {
    check(level, 'lead', lead);
    check(level + 1, 'guest', guest);
  }
  check(25, 'lead', 'STAINS COST EXTRA');
  assert.equal(close(t, 26, 'guest').card.sub, 'EMISSIONS CUT IN HALF');
  assert.equal(close(t, 100, 'lead').card.sub, 'YOU OWN THE SUN');
});

void test('a visiting landlord outside Shellac Falls gets the deposit joke while a solo keeps the full receipt', () => {
  const guest = plusOneAt(['farm', 'carnival', 'candy', 'office'], 9);
  assert.equal(guest?.actor, 'rent');
  assert.equal(epitaph('rent', guest?.actor), 'DOUBLE! • WHAT DEPOSIT?');
  assert.equal(epitaph('rent', undefined), 'DEPOSIT WITHHELD FOR STAINS');
});

void test('the return tour gives both kill orders distinct verdicts from the funeral through the buffet and the morgue', (t) => {
  letteringCanvas(t);
  for (const [level, lead, guest] of [
    [37, 'FREE GUTS! BYO BAG', 'CLOCKED OUT PERMANENTLY'],
    [38, '9/10 DENTISTS FLED', 'BAG’S GOT A PULSE'],
    [39, 'MANDATORY REFILLS', '#10’S IN THE CORN'],
    [40, 'TOE TAGS ON EVERY TOE', 'HE POPPED BACK'],
  ] as const) {
    assert.equal(close(t, level, 'lead').card.sub, 'DOUBLE! • ' + lead);
    assert.equal(close(t, level, 'guest').card.sub, 'DOUBLE! • ' + guest);
  }
});
