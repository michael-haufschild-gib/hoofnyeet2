import { GUESTS } from '../../src/sim/gear/tourists';
import { circuitLength } from '../../src/sim/content/worlds';
import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import sharp from 'sharp';
import {
  channelAt,
  POSE_STRIDE,
  skinAttachment,
  slotAt,
} from '../../../../packages/rig/src/index';
import { REALMS, standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import type { ActorId } from '../../src/sim/content/roster';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { CAST_PAGES, PARTS } from '../../src/view/players/directory';
import { Player } from '../../src/view/players/player';
import { booking, performer } from '../../src/view/players/roles';
import { marchingSheep } from '../combat/entrants';
import { isPaintedSprite, theatre } from '../support/theatre';
import { costumePath } from '../../src/view/players/program';

before(() => bookRoadshow());

void test('every regular, thrown round, touring resident and carried partner has a moving part in the show', () => {
  const route = standardRoute();
  const absent = new Set<ActorId>();
  function expectActor(actor: ActorId) {
    if (!performer(actor) || !PARTS.has(actor)) absent.add(actor);
  }
  for (const realm of REALMS) {
    for (const group of Object.values(realm.cast))
      for (const actor of group) expectActor(actor);
    expectActor(realm.shot);
    for (const guest of GUESTS[realm.id]) expectActor(guest);
  }
  const span = circuitLength(route);
  for (let i = span; i < span * 3; i++) {
    const { resident } = venueAt(route, i);
    if (!resident) throw new Error('Missing resident at stop ' + i);
    expectActor(resident.actor);
    if (resident.partner) expectActor(resident.partner);
  }
  assert.deepEqual([...absent], []);
});

const flight = [
  ['eggatha', 'flurry'],
  ['porkchop', 'left'],
  ['stork', 'wing'],
  ['hotcakes', 'flap'],
  ['honcho', 'wing'],
  ['beef', 'feather'],
  ['quack', 'wing'],
  ['heartPilot', 'starboard'],
  ['pelican', 'wing'],
  ['nurse', 'flit'],
  ['looAngel', 'wing'],
  ['snooze', 'nearWing'],
  ['eggParcel', 'wing'],
  ['stuffedHen', 'wing'],
  ['bellyFlop', 'wing'],
] as const;

void test('a wing reverses through a full stroke without snapping between 60 Hz frames', (t) => {
  const art = new FuryArt();
  t.after(() => art.dispose());
  for (const [actor, bone] of flight) {
    const { rig, plan } = booking(actor);
    const { cycle } = plan;
    if (!('period' in cycle)) throw new Error(actor);
    const player = new Player(actor, art);
    const channel = channelAt(rig, bone, 'rotate');
    const turn = (phase: number) => {
      player.flail(phase);
      return player.pose.local[channel] ?? 0;
    };
    const step = 1 / (60 * cycle.period);
    let change = 0;
    let high = turn(0),
      low = high;
    // Include the wrap and the frames on either side of each reversal.
    for (let frame = 0; frame < 120; frame++) {
      const phase = 1 + frame / 120;
      const angle = turn(phase);
      high = Math.max(high, angle);
      low = Math.min(low, angle);
      const before = angle - turn(phase - step);
      const after = turn(phase + step) - angle;
      change = Math.max(change, Math.abs(after - before));
    }
    player.view.destroy();
    assert.ok(high - low > Math.PI / 3, actor + ' folded its wing');
    assert.ok(change < Math.PI / 8, actor + ' snapped its wing');
  }
});

for (const [actor, first, second, u, v, travel] of [
  ['sheep', 'hock', 'back', 0, 23, 32],
  ['pickle', 'shoe', 'boot', -12, 30, 40],
] as const) {
  void test(`the running ${actor} rolls through landing and push-off without stopping at the loop seam`, (t) => {
    const art = new FuryArt();
    const runner = new Player(actor, art);
    t.after(() => {
      runner.view.destroy({ children: true });
      art.dispose();
    });
    const { rig } = booking(actor);
    for (const [leg, plant] of [
      [first, 1],
      [second, 1.5],
    ] as const) {
      const i = (rig.slotBone[slotAt(rig, leg)] ?? -1) * POSE_STRIDE;
      // Follow a painted point on the sole through the whole step.
      const sole = (phase: number) => {
        runner.flail(phase);
        const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] =
          runner.pose.world.subarray(i, i + POSE_STRIDE);
        return { x: x + u * a + v * c, y: y + u * b + v * d };
      };
      assert.ok(
        (sole(plant).x - sole(plant + 0.5).x) * runner.facing > travel,
        leg + ' shortened its step',
      );
      for (const edge of [plant, plant + 0.5]) {
        const a = sole(edge - 0.01);
        const b = sole(edge);
        const c = sole(edge + 0.01);
        const change = Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y);
        assert.ok(change < 0.16, leg + ' stalled at ' + edge + ' by ' + change);
      }
    }
  });
}

function pageInk(page: (typeof CAST_PAGES)[number][0]) {
  return sharp('public/arcade/cast/' + page + '.webp')
    .extractChannel(3)
    .raw()
    .toBuffer();
}

function inkAt(
  actor: ActorId,
  player: Player,
  offset: number,
  pixels: Uint8Array,
  x: number,
  y: number,
  slots: Iterable<number> = player.pose.order,
) {
  const { pose } = player;
  const { rig, skin } = booking(actor);
  for (const i of slots) {
    const piece = skinAttachment(rig, skin, i, pose.attachment[i] ?? -1);
    if (piece?.type !== 'region') continue;
    const at = (rig.slotBone[i] ?? -1) * POSE_STRIDE;
    const [a = 0, b = 0, c = 0, d = 0, tx = 0, ty = 0] = pose.world.subarray(
      at,
      at + POSE_STRIDE,
    );
    const det = a * d - b * c;
    const dx = x - tx,
      dy = y - ty;
    const u = Math.floor(
      144 * (piece.pivot[0] + (dx * d - dy * c) / (det * piece.w)),
    );
    const v = Math.floor(
      144 * (piece.pivot[1] + (dy * a - dx * b) / (det * piece.h)),
    );
    if (u < 0 || v < 0 || u >= 144 || v >= 144) continue;
    const col = Number(piece.frame);
    // Props beyond the four cells are cut from other rectangles, not the next actor’s row.
    if (col >= 4) continue;
    const row = offset / 4;
    const alpha = pixels[u + col * 144 + (v + row * 144) * 576] ?? 0;
    if (alpha > 180) return true;
  }
  return false;
}

void test('the conductors keep each baton sleeve set in the jacket throughout the approach', async (t) => {
  const art = new FuryArt();
  t.after(() => art.dispose());
  for (const [actor, jacket, sleeves] of [
    ['vibrato', 'tails', ['count']],
    ['ramMaestro', 'coat', ['baton', 'knuckle']],
  ] as const) {
    const parts = PARTS.get(actor);
    if (!parts) throw new Error(actor);
    const pixels = await pageInk(parts.page);
    const player = new Player(actor, art);
    const { rig } = booking(actor);
    const e = marchingSheep(createFury({ seed: 10 }), 0, 1);
    e.actor = actor;
    for (const name of sleeves) {
      const sleeve = slotAt(rig, name);
      const at = (rig.slotBone[sleeve] ?? -1) * POSE_STRIDE;
      for (let frame = 0; frame < 120; frame++) {
        player.update(e, 550 - frame * 4, frame / 60);
        const x = player.pose.world[at + 4] ?? 0;
        const y = player.pose.world[at + 5] ?? 0;
        for (const slot of [sleeve, slotAt(rig, jacket)]) {
          assert.equal(
            inkAt(actor, player, parts.offset, pixels, x, y, [slot]),
            true,
            actor + ' ' + name + ' frame ' + frame,
          );
        }
      }
    }
    player.view.destroy();
  }
});

void test('as the chef sinks, the lip covers the hat and stays aligned with the mill on both axes', async (t) => {
  const art = theatre(t, 576, 432);
  await art.load(costumePath('dome'));
  const player = new Player('grinder', art);
  t.after(() => player.view.destroy());
  const e = marchingSheep(createFury({ seed: 1 }), 0, 1);
  e.actor = 'grinder';
  player.update(e, 400, 0);
  const sprite = (name: string) => {
    const child = player.view
      .getChildByLabel(name, true)
      ?.children.find(isPaintedSprite);
    if (!child) throw new Error('Missing ' + name);
    return child;
  };
  const mill = sprite('mill'),
    rim = sprite('rim'),
    cap = sprite('toque');
  assert.equal(rim.texture.source, mill.texture.source);
  assert.ok((cap.parent?.zIndex ?? 0) < (rim.parent?.zIndex ?? 0));
  const { frame } = rim.texture;
  const body = mill.texture.frame;
  for (let step = 0; step <= 80; step++) {
    player.update(e, 400 - step * 4, step / 60);
    for (const [x, y] of [
      [0, 0],
      [frame.width, 0],
      [0, frame.height],
    ] as const) {
      const point = mill.toGlobal({
        x: x + frame.x - body.x - mill.anchor.x * body.width,
        y: y + frame.y - body.y - mill.anchor.y * body.height,
      });
      const edge = rim.toGlobal({
        x: x - rim.anchor.x * frame.width,
        y: y - rim.anchor.y * frame.height,
      });
      assert.ok(Math.hypot(point.x - edge.x, point.y - edge.y) < 0.001);
    }
  }
});

void test('the skillet tips its spatula under the egg, lets it fly free and catches it on the blade', async (t) => {
  const art = theatre(t, 576, 432);
  const actor = 'breakfastPan';
  const parts = PARTS.get(actor);
  if (!parts) throw new Error(actor);
  await art.load(costumePath(parts.page));
  const player = new Player(actor, art);
  t.after(() => player.view.destroy());
  const pixels = await pageInk(parts.page);
  const white = slotAt(booking(actor).rig, 'white');
  for (const phase of [0.17, 0.3, 0.55, 0.87]) {
    player.flail(phase);
    const blade = player.view
      .getChildByLabel('spatula', true)
      ?.children.find(isPaintedSprite);
    if (!blade) throw new Error('No spatula');
    const tip = blade.toGlobal({
      x: 86 - 144 * blade.anchor.x,
      y: 30 - 144 * blade.anchor.y,
    });
    const hit = inkAt(actor, player, parts.offset, pixels, tip.x, tip.y, [
      white,
    ]);
    assert.equal(hit, phase !== 0.55, 'at ' + phase);
  }
});

function checkRole(
  art: FuryArt,
  actor: ActorId,
  offset: number,
  raw: Uint8Array,
) {
  const player = new Player(actor, art);
  const e = marchingSheep(createFury({ seed: 10 }), 0, 1);
  e.actor = actor;
  const first = player.pose.local.slice();
  const root = player.view.children[0];
  for (let frame = 0; frame < 20; frame++) {
    player.update(e, 315 - frame * 12, frame / 20);
    if (frame === 0) first.set(player.pose.local);
    const { x, y } = player.contact;
    for (const [dx, dy] of [
      [0, 0],
      [-2, 0],
      [0, 2],
      [2, 0],
      [0, -2],
    ] as const) {
      assert.equal(
        inkAt(actor, player, offset, raw, x + dx, y + dy),
        true,
        actor + ' frame ' + frame,
      );
    }
  }
  const changed = first.filter(
    (v, i) => Math.abs(v - (player.pose.local[i] ?? 0)) > 0.005,
  );
  assert.ok(changed.length >= 3, actor + ' bends its joints');
  player.view.destroy();
  assert.equal(root?.destroyed, true, actor);
}

void test('each puppet bends on approach and presents solid ink to the hoof through its stride', async (t) => {
  const art = new FuryArt();
  t.after(() => art.dispose());
  assert.equal(PARTS.size, CAST_PAGES.length * 3);
  for (const [page, ...actors] of CAST_PAGES) {
    const raw = await pageInk(page);
    for (const [row, actor] of actors.entries()) {
      assert.deepEqual(PARTS.get(actor), { page, offset: row * 4 });
      assert.equal(performer(actor)?.id, actor.toLowerCase());
      checkRole(art, actor, row * 4, raw);
    }
  }
});

void test('a thrown prop presents solid ink to the hoof throughout the full flailing cycle', async (t) => {
  const art = new FuryArt();
  t.after(() => art.dispose());
  const shots = new Set(REALMS.map((realm) => realm.shot));
  assert.equal(shots.size, 11);
  for (const actor of shots) {
    const parts = PARTS.get(actor);
    if (!parts) throw new Error('Missing prop ' + actor);
    const alpha = await pageInk(parts.page);
    const player = new Player(actor, art);
    for (let frame = 0; frame < 120; frame++) {
      player.flail(frame / 120);
      const { x, y } = player.contact;
      assert.equal(
        inkAt(actor, player, parts.offset, alpha, x, y),
        true,
        actor + ' frame ' + frame,
      );
    }
    player.view.destroy();
  }
});
