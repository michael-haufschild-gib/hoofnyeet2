import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FOOTWORK } from '../../src/sim/footwork';
import { commandShow, type CommandStrike } from '../../src/sim/types/command';
import { OfficeShow } from '../../src/view/footwork/office/show';
import { ClinicShow } from '../../src/view/footwork/clinic/show';
import { TableShow } from '../../src/view/footwork/table/show';
import { Litter } from '../../src/view/arena/litter';
import { ScoredGuest } from '../../src/view/footwork/scored';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

async function rehearsal(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 335, 366);
  await art.prepareActors(['sheep']);
  const rack = new Litter().view;
  t.after(() => rack.destroy({ children: true, context: true }));
  const guest = new ScoredGuest(rack, 1, 'flock');
  const body = rack.getChildByLabel('flock');
  if (!body) throw new Error('Missing sheep');
  const sheep = art.actor('sheep');
  return (strike: CommandStrike, index: number) => {
    guest.clear();
    guest.book(0, strike, index, sheep);
    guest.mark(strike.tick, 320, 580, 320 / 600, 1);
    guest.carry(0, 0, 45, 0);
    return {
      x: body.x,
      lo: body.x - body.width / 2,
      hi: body.x + body.width / 2,
    };
  };
}

void test('the four simultaneous CAPTCHA guests use two unique seats on each side of Buttercup', async (t) => {
  const contact = await rehearsal(t);
  const shot = commandShow('LLXLL.RX').strikes[1];
  if (!shot) throw new Error('Missing CAPTCHA shot');
  const xs = [0, 1, 2, 3].map((i) => contact(shot, i).x);
  assert.deepEqual(xs.map(Math.sign), [-1, 1, -1, 1]);
  assert.equal(new Set(xs).size, 4);
});

function obstructed(sheep: { hi: number; lo: number }[]) {
  return sheep.some((s, i) => s.hi > 300 || s.lo < (sheep[i - 1]?.hi ?? -300));
}

void test('every bounded rehearsal in portrait has room for all sheep, including the four brought in from a single lane', async (t) => {
  const contact = await rehearsal(t);
  const marks = new Set<string>();
  const failures: string[] = [];
  for (const figure of FOOTWORK) {
    for (const strike of commandShow(figure.code).strikes) {
      if (strike.count === 'all') continue;
      const sheep = Array.from({ length: strike.count }, (_, i) =>
        contact(strike, i),
      ).sort((a, b) => a.x - b.x);
      if (obstructed(sheep)) failures.push(figure.code + '@' + strike.tick);
      marks.add(figure.code);
    }
  }
  assert.deepEqual(failures, []);
  assert.equal(marks.size, 48);
});

function drawing(show: OfficeShow | ClinicShow | TableShow, label: string) {
  const node = show.view.getChildByLabel(label, true);
  if (!node || !('context' in node))
    throw new Error('Missing score art ' + label);
  const context = node.context;
  if (!context || typeof context !== 'object' || !('destroyed' in context))
    throw new Error('Missing context ' + label);
  return context;
}
void test('a family shares identical cuts but disposing a second troupe cannot destroy their drawing contexts', (t) => {
  shaderCanvas(t);
  const art = theatre(t);
  const office = new OfficeShow(art);
  const clinic = new ClinicShow(art);
  const table = new TableShow(art);
  const foil = drawing(office, 'contact 1');
  const spark = drawing(clinic, 'chip 1');
  const thread = drawing(table, 'cheese thread 1');
  assert.equal(drawing(office, 'contact 6'), foil);
  assert.notEqual(drawing(clinic, 'contact 1'), foil);
  assert.equal(drawing(clinic, 'chip 7'), spark);
  assert.equal(drawing(table, 'cheese thread 4'), thread);
  office.view.destroy({ children: true, context: true });
  assert.equal(foil.destroyed, true);
  assert.equal(spark.destroyed, false);
  assert.equal(thread.destroyed, false);
  clinic.view.destroy({ children: true, context: true });
  table.view.destroy({ children: true, context: true });
  assert.equal(spark.destroyed, true);
  assert.equal(thread.destroyed, true);
});
