import { GUESTS } from '../../src/sim/gear/tourists';
import { circuitLength } from '../../src/sim/content/worlds';
import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import sharp from 'sharp';
import { skinAttachment } from '../../../../packages/rig/src/index';
import { REALMS, standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import type { ActorId } from '../../src/sim/content/roster';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { CAST_PAGES, PARTS } from '../../src/view/players/directory';
import { Player } from '../../src/view/players/player';
import { booking, performer } from '../../src/view/players/roles';
import { marchingSheep } from '../combat/entrants';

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

function inkAt(
  actor: ActorId,
  player: Player,
  offset: number,
  pixels: Uint8Array,
  x: number,
  y: number,
) {
  const { pose } = player;
  const { rig, skin } = booking(actor);
  for (const i of pose.order) {
    const piece = skinAttachment(rig, skin, i, pose.attachment[i] ?? -1);
    if (piece?.type !== 'region') continue;
    const at = (rig.slotBone[i] ?? -1) * 6;
    const [a = 0, b = 0, c = 0, d = 0, tx = 0, ty = 0] = pose.world.subarray(
      at,
      at + 6,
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
    const row = offset / 4;
    const alpha = pixels[u + col * 144 + (v + row * 144) * 576] ?? 0;
    if (alpha > 180) return true;
  }
  return false;
}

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
    const raw = await sharp('public/arcade/cast/' + page + '.webp')
      .extractChannel(3)
      .raw()
      .toBuffer();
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
    const alpha = await sharp('public/arcade/cast/' + parts.page + '.webp')
      .extractChannel(3)
      .raw()
      .toBuffer();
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
