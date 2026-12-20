import assert from 'node:assert/strict';
import test from 'node:test';
import { random, signal } from '../../../../packages/core/src/index';
import { FakePlatform } from '../../../../packages/testkit/src/index';
import { demolitionPads, furyControls, type PadBox } from '../../src/controls';
import { furyRunInput } from '../../src/input';
import { localPowerGame, powerFor } from '../../src/local-power';
import { FACTORY_KEYS } from '../../src/save/keyboard';
import { furySim } from '../../src/sim/def';
import { powerAvailable } from '../../src/sim/types/footwork';
import { CastView } from '../../src/view/cast';
import { Pads } from '../../src/view/pads';
import { fitLayout } from '../../src/view/stage';
import { lessonWave, marchingSheep, playButtons } from '../combat/entrants';
import { knockoutScreen, knockoutStage } from '../interval/knockout';
import { letteringCanvas } from '../support/lettering';

const phone = {
  ...knockoutScreen(390, 844),
  safe: { top: 47, bottom: 34, left: 0, right: 0 },
};
const wide = {
  ...knockoutScreen(844, 390),
  safe: { top: 0, bottom: 21, left: 47, right: 24 },
};

function box({ x, y, w, h }: PadBox) {
  return [x, y, w, h];
}

void test('early fights restore a full bottom SPECIAL and keep both outside kicks clear of the stage and phone insets', () => {
  const { L, R, S, P } = furyControls(phone, 'mobile', false).pads;
  assert.deepEqual(box(L), [8, 599, 183, 109]);
  assert.deepEqual(box(R), [199, 599, 183, 109]);
  assert.deepEqual(box(S), [8, 716, 374, 86]);
  assert.equal(P.w * P.h, 0);
  for (const v of [
    phone,
    wide,
    knockoutScreen(320, 568),
    knockoutScreen(1280, 720),
  ]) {
    const { pads, ...field } = fitLayout(v, 'mobile', false);
    assert.deepEqual({ ...field, pads: furyControls(v).pads }, fitLayout(v));
    const desktop = furyControls(v, 'desktop', false).pads;
    assert.equal(pads.L.w, pads.R.w);
    assert.ok(pads.L.y >= field.ground);
    assert.equal(2 * pads.S.x + pads.S.w, v.width + v.safe.left - v.safe.right);
    if (field.portrait) {
      assert.equal(pads.L.x, pads.S.x);
      assert.equal(pads.R.x + pads.R.w, pads.S.x + pads.S.w);
    } else {
      assert.ok(pads.L.x + pads.L.w < pads.S.x);
      assert.ok(pads.S.x + pads.S.w < pads.R.x);
    }
    for (const id of ['L', 'R', 'S'] as const) {
      const live = pads[id];
      assert.ok(live.w >= 44 && live.h >= 44);
      assert.equal(desktop[id].w, Math.round(live.w * 0.9));
      assert.equal(desktop[id].h, Math.round(live.h * 0.9));
    }
  }
});

void test('one live hit map follows the first POWER lesson, rotation and both demolition pedals without rebinding', () => {
  let stop = 0;
  let yard = false;
  for (const device of ['mobile', 'desktop'] as const) {
    const map = furyRunInput(
      () => yard,
      device,
      undefined,
      () => powerAvailable(stop),
    );
    const zones = [...(map.zones ?? [])];
    for (const next of [0, 14, 18, 19, 30, 18]) {
      stop = next;
      for (const view of [phone, wide]) {
        const { pads } = furyControls(view, device, stop >= 19);
        for (const action of ['sDown', 'L', 'R', 'P'] as const) {
          const live = zones.find(
            (z) => z.action === action && z.mousePrimary && z.rect(view)[2] > 0,
          );
          if (action === 'P' && stop < 19) {
            assert.equal(live, undefined);
            continue;
          }
          assert.deepEqual(
            live?.rect(view),
            box(pads[action === 'sDown' ? 'S' : action]),
          );
        }
        yard = true;
        const pedals = demolitionPads(furyControls(view, device));
        for (const leg of ['L', 'R'] as const)
          assert.deepEqual(
            zones.find((z) => z.action === leg)?.rect(view),
            box(pedals[leg]),
          );
        const mid = (pedals.L.x + pedals.L.w + pedals.R.x) / 2;
        const y = pedals.L.y + pedals.L.h * 0.75;
        const hidden = zones.find((zone) => {
          const [x, top, w, h] = zone.rect(view);
          return (
            zone.mousePrimary &&
            x <= mid &&
            mid < x + w &&
            top <= y &&
            y < top + h
          );
        });
        assert.equal(hidden, undefined);
        yard = false;
      }
    }
  }
});

void test('holding the locked trigger never steals a gold SPECIAL and a fresh trigger pairs after level 20 opens', () => {
  const s = lessonWave(19);
  marchingSheep(s, 1, 1);
  const keys = signal({ ...FACTORY_KEYS, P: [{ code: 'KeyQ', label: 'Q' }] });
  const input = furyRunInput(
    () => false,
    'desktop',
    keys,
    () => powerAvailable(s.stop),
  );
  const page = new FakePlatform();
  page.input.bind(input);
  const heard: unknown[] = [];
  page.input.onAction((action, stamp) => {
    heard.push([action, stamp]);
    if (action === 'sDown' && s.stop === 18) playButtons(s, action);
  });
  assert.equal(input.keys?.KeyQ, 'P');
  page.press('P', 1, 'keydown');
  page.input.samplePad([6], 5);
  page.input.samplePad([0, 6], 10);
  assert.equal(s.meter.special?.startTick, 1);
  assert.equal(s.meter.special?.footwork, undefined);
  assert.equal(s.footwork, undefined);
  s.stop = 19;
  page.input.samplePad([6], 13);
  page.input.samplePad([0, 6], 18);
  page.input.samplePad([], 24);
  page.input.samplePad([6], 28);
  page.input.samplePad([], 34);
  page.input.samplePad([6], 70);
  page.input.samplePad([0, 6], 103);
  assert.deepEqual(heard, [
    ['sDown', 10],
    ['sUp', 13],
    ['sDown', 18],
    ['sUp', 24],
    [{ key: 'P', held: 'S' }, 28],
    ['P', 70],
    [{ key: 'S', held: 'P' }, 103],
  ]);
});

void test('even the local POWER shortcut follows the live lesson lock on the keyboard, controller and stage', () => {
  const kit = {};
  let stop = 18;
  const game = localPowerGame(
    {
      input: furyRunInput(
        () => false,
        'desktop',
        undefined,
        () => powerAvailable(stop),
      ),
      sim: furySim,
      settle: (save) => save,
    },
    kit,
    null,
    'localhost',
  );
  powerFor(kit)?.toggle();
  const { input } = new FakePlatform();
  input.bind(game.input);
  const heard: unknown[] = [];
  input.onAction((action) => heard.push(action));
  const key = game.input.keys?.KeyE;
  if (!key) assert.fail('Missing local binding');
  assert.equal(key, '__furyOneTap');
  input.press(key, 1);
  input.samplePad([6], 4);
  assert.deepEqual(heard, []);
  stop = 19;
  input.samplePad([], 8);
  input.samplePad([6], 14);
  assert.deepEqual(heard, ['__furyOneTap']);
});

void test('the Pixi key appears once on the first earned level and survives a phone rotation in the same session', async (t) => {
  letteringCanvas(t);
  const { stage, art } = await knockoutStage(t, false);
  const cast = new CastView(stage.actors, stage.floor, art);
  const keys = new Pads(art, random(11));
  stage.screen.addChild(keys.view);
  stage.floor.addChild(keys.marks);
  const s = lessonWave(19);
  const power = () => keys.view.getChildByLabel('power key');
  const draw = () => {
    const layout = stage.controls(s);
    keys.update(s, layout, cast, 0, ['P']);
    const { S } = layout.pads;
    const bank = keys.view.children.find((c) => c.x === S.x && c.y === S.y);
    assert.equal(bank?.visible, true);
    return layout;
  };
  stage.resize(phone);
  s.stop = 15;
  s.phase = 'demolition';
  assert.deepEqual(stage.controls(s).pads, furyControls(phone).pads);
  s.stop = 18;
  s.phase = 'wave';
  const before = draw();
  assert.equal(before.pads.S.w, 374);
  assert.equal(power()?.visible ?? false, false);
  assert.equal(draw(), before);
  s.stop = 19;
  const after = draw();
  assert.equal(after.pads.S.w, 183);
  const key = power();
  assert.equal(key?.visible, true);
  assert.equal(key?.x, after.pads.P.x);
  assert.equal(draw(), after);
  stage.resize(wide);
  const turned = draw();
  assert.equal(power(), key);
  assert.deepEqual(turned.pads, furyControls(wide).pads);
  assert.equal(key?.x, turned.pads.P.x);
  assert.equal(key?.y, turned.pads.P.y);
});
