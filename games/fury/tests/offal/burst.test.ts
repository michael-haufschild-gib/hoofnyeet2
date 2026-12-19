import assert from 'node:assert/strict';
import test from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { stateHash } from '../../../../packages/core/src/index';
import type { ActorId } from '../../src/sim/content/roster';
import { furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import type { SpecialId } from '../../src/sim/types/special';
import type { FuryEvent, Side } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import type { Remains } from '../../src/view/players/fall';
import { Acts, type pictureOf } from '../../src/view/gear/acts';
import { Litter } from '../../src/view/arena/litter';
import { Offal } from '../../src/view/offal/burst';
import { fitLayout } from '../../src/view/stage';
import { marchingSheep } from '../combat/entrants';

type Kill = Extract<FuryEvent, { type: 'kill' }>;

function image(label: string, width = 104, height = 104) {
  return bitmapTexture(new FakeBitmap(width, height), label);
}

/** Known-size pictures stand in for the loaded bitmaps in a headless Pixi scene. */
class Shelf extends FuryArt {
  missing = false;
  override get(path: string) {
    if (this.missing && path.startsWith('/arcade/')) return super.get(path);
    return image(path);
  }
  override frame(path: string, x: number, y: number, w: number, h: number) {
    return image(path + '#' + (x / w + 3 * (y / h)), w, h);
  }
  override stunt(prop: SpecialId | 'corn' | 'clod' | 'link') {
    return image(prop, 160, 160);
  }
}

function setup(side: Side = 1, wide = false) {
  const layer = new Litter().view;
  const art = new Shelf();
  const extras = new Acts(layer);
  const layout = fitLayout({
    width: wide ? 568 : 390,
    height: wide ? 320 : 844,
    safe: { top: 0, left: 0, right: 0, bottom: 0 },
    dpr: 3,
  });
  const show = { art, stage: { layout }, extras };
  const body: Remains = {
    texture: image('actor'),
    width: 100,
    height: 108,
    x: 123 * side,
    y: -59,
    blood: 0xc81e2e,
    flip: -side,
  };
  const s = createFury({ seed: 62 });
  const offal = new Offal();
  function hit(options: Partial<Kill> = {}) {
    const ev: Kill = {
      type: 'kill',
      actor: 'sheep',
      cause: 'rampage',
      grade: 'perfect',
      kind: 'grunt',
      uid: 9,
      side,
      x: 108 * side,
      y: 0,
      points: 200,
      chain: 1,
      ...options,
    };
    return offal.book(show, s, ev, body.x)?.(body) ?? null;
  }
  function special(id: SpecialId) {
    s.meter.special = { id, startTick: s.step, atHit: 10, caught: [9] };
    return hit({ cause: 'special', grade: 'good' });
  }
  return { extras, layer, hit, special, s, art, body, layout };
}

function visible(layer: Litter['view']) {
  return layer.children.filter(
    (child): child is ReturnType<typeof pictureOf> =>
      'texture' in child && child.visible,
  );
}

function prop(layer: Litter['view'], label: string) {
  const sprite = visible(layer).find((view) => view.texture.label === label);
  if (!sprite) assert.fail('missing visible ' + label);
  return sprite;
}

void test('a real Rampage drive keeps the airborne organ on the launched side and starts the local burst at the point of contact', () => {
  for (const side of [-1, 1] as const) {
    const { s, extras, hit, layer, body } = setup(side);
    s.phase = 'wave';
    s.meter.until = 9;
    const victim = marchingSheep(s, 0, side);
    victim.actor = 'flexPig';
    const out: FuryEvent[] = [];
    furySim.step(s, [side < 0 ? 'L' : 'R'], out);
    const ev = out.find((event) => event.type === 'kill');
    if (!ev) assert.fail('missing fatal kick');
    assert.equal(ev.cause, 'rampage');
    assert.equal(s.missiles[0]?.uid, ev.uid);
    const before = stateHash(s);
    const result = hit(ev);
    assert.equal(result?.cue, 'kill-squish');
    const slug = result?.slug;
    if (!slug) assert.fail('drive lost its body');
    assert.deepEqual(
      [slug.x, slug.y, slug.blood, slug.flip],
      [body.x, body.y, body.blood, side],
    );
    assert.equal(slug.texture.label, '/art/carnage/brain.webp');
    assert.deepEqual(visible(layer), []);
    extras.update(0.035);
    const heart = prop(layer, '/art/carnage/heart.webp');
    assert.equal(heart.x, body.x);
    assert.equal(heart.y, body.y);
    extras.update(0.397);
    const pig = prop(layer, '/arcade/blood-drive.webp#5');
    assert.ok(Math.abs(heart.x - pig.x) < 44);
    assert.ok(heart.y < pig.y && pig.height < 48);
    assert.equal(stateHash(s), before);
  }
});

void test('only powered direct blows use offal, leaving indirect kills and protected or offstage victims alone', () => {
  const { layer, hit, s, body } = setup();
  const causes = [
    'kick',
    'super',
    'trick',
    'drive',
    'blast',
    'gas',
    'perk',
    'return',
    'gadget',
  ] as const;
  for (const cause of causes) assert.equal(hit({ cause }), null, cause);
  for (const kind of ['boss', 'bomber', 'vip', 'shot', 'pinata'] as const)
    assert.equal(hit({ kind }), null, kind);
  assert.equal(hit({ backfire: 'tnt' }), null);
  assert.equal(hit({ actor: 'skeleton' }), null);
  body.x = 321;
  assert.equal(hit(), null);
  body.x = 123;
  s.mods.cleave = true;
  assert.equal(hit({ cause: 'kick', grade: 'good' }), null);
  assert.equal(layer.children.length, 0);
  s.mods.damage = 2;
  const result = hit({ actor: 'peacock', cause: 'kick', grade: 'good' });
  assert.deepEqual(result, { cue: 'scissor-shave', slug: null });
});

void test('a final Tooth Fairy kick can pull the skeleton from a dodger without inventing a missile', () => {
  const { hit, s, layer, extras } = setup();
  s.mods.teeth = true;
  const event = { cause: 'kick', actor: 'buck', kind: 'dodger' } as const;
  assert.deepEqual(hit(event), { cue: 'jaws-plink', slug: null });
  extras.update(0.103);
  assert.equal(prop(layer, '/arcade/dentition.webp#1').scale.x < 0, true);
  extras.update(0.195);
  const skin = prop(layer, '/arcade/dentition.webp#2');
  const bones = prop(layer, '/arcade/dentition.webp#3');
  assert.ok(bones.y < skin.y - 120);
  assert.equal(hit(event), null);
});

void test('a spent line drive still sends a chunk but a non-launching special leaves only the local gag', () => {
  const { s, hit } = setup();
  s.mods.cleave = true;
  assert.equal(s.missiles.length, 0);
  assert.equal(
    hit({ actor: 'nurse', cause: 'kick' })?.slug?.texture.label,
    '/art/carnage/heart.webp',
  );
  assert.deepEqual(setup().special('quake'), { cue: 'judges', slug: null });
});

void test('a body riding an Assquake fence spills its own heart and never launches a second projectile', () => {
  const { s, hit, extras, layer } = setup();
  s.phase = 'wave';
  s.tally.hits = 10;
  s.tally.drawnSpecial = 'quake';
  const target = marchingSheep(s, 0.55, 1);
  const out: FuryEvent[] = [];
  furySim.step(s, ['S'], out);
  for (let i = 0; i < 100 && !s.missiles.length; i++) furySim.step(s, [], out);
  assert.equal(s.missiles[0]?.uid, target.uid);
  const kill = out.find((ev) => ev.type === 'kill');
  if (!kill) assert.fail('Assquake missed');
  assert.deepEqual(hit(kill), { cue: 'judges', slug: null });
  extras.update(0.16);
  assert.ok(prop(layer, '/art/carnage/heart.webp').y < -80);
});

const ROLES = [
  ['palePig', 'kill-squish', '/arcade/blood-drive.webp#5'],
  ['glutton', 'kill-rupture', '/arcade/blood-drive.webp#2'],
  ['tailor', 'scissor-rip', '/arcade/haberdashery.webp#3'],
  ['copier', 'scissor-rip', '/arcade/haberdashery.webp#5'],
  ['buck', 'jaws-plink', '/arcade/dentition.webp#3'],
  ['peacock', 'scissor-shave', '/arcade/birdbrain.webp#4'],
  ['bass', 'proc-wig', 'actor'],
] as const;

void test('the victim supplies its own transformation frames and clearing the level destroys every timed sprite', () => {
  for (const [actor, cue, label] of ROLES) {
    const { hit, layer, extras } = setup();
    assert.equal(hit({ actor })?.cue, cue, actor);
    const children = [...layer.children];
    extras.update(0.295);
    assert.equal(prop(layer, label).visible, true);
    extras.clear();
    assert.equal(layer.children.length, 0);
    assert.equal(
      children.every((child) => child.destroyed),
      true,
    );
    extras.update(1);
    assert.equal(layer.children.length, 0);
  }
  const { art, hit, layer, extras } = setup();
  art.missing = true;
  hit({ actor: 'buck' });
  extras.update(0.18);
  assert.equal(
    visible(layer).every((sprite) => sprite.texture.label?.startsWith('/art/')),
    true,
  );
  assert.ok(visible(layer).length >= 2);
});

const MOVES = [
  ['quake', 'judges', 'clod'],
  ['dung', 'jaws-chomp', 'corn'],
  ['copter', 'mend', 'link'],
] as const;

void test('each charged attack uses its own prop once and channels the visible burst away from the pony on either side', () => {
  for (const side of [-1, 1] as const) {
    for (const [id, cue, name] of MOVES) {
      const { layer, extras, special, s, hit } = setup(side);
      assert.deepEqual(special(id), { cue, slug: null });
      extras.update(0.21);
      const hero = prop(layer, name);
      assert.ok(hero.x * side > 138);
      assert.ok(hero.y < -116);
      s.step += 200;
      assert.equal(hit({ cause: 'special', grade: 'good', uid: 10 }), null);
      extras.update(0.6);
      assert.equal(layer.children.length, 0);
    }
  }
});

function sequence(levelStep: number, stop: number) {
  const { layer, hit, s, extras } = setup();
  s.stop = stop;
  s.levelStep = levelStep;
  const chosen: [number, string][] = [];
  for (let i = 0; i < 95; i++) {
    s.step = levelStep + i * 36;
    const result = hit({ uid: i + 1 });
    if (result) chosen.push([i, result.cue]);
    assert.equal(hit({ uid: i + 501 }), null);
    extras.update(0.3);
    assert.ok(layer.children.length <= 8);
  }
  return chosen;
}

void test('a returning Dung Fu pushes the kernel in the opposite direction and the bite lines up at 30 and 120 Hz', () => {
  function bite(hz: number, returning: boolean) {
    const { s, hit, layer, extras } = setup();
    s.meter.special = { id: 'dung', startTick: 0, atHit: 10, caught: [9] };
    s.step = returning ? 83 : 31;
    hit({ cause: 'special', grade: 'good' });
    for (let i = 0; i < hz / 3; i++) extras.update(1 / hz);
    const corn = prop(layer, 'corn');
    const teeth = prop(layer, '/art/sprites/teeth.webp');
    return [corn.x - teeth.x, corn.y - teeth.y].map((v) => Math.round(v));
  }
  const [dx, dy] = bite(30, false);
  if (dx === undefined || dy === undefined) assert.fail('missing bite');
  assert.ok(dx > 0 && dx < 20 && dy < 0 && dy > -30);
  assert.deepEqual(bite(120, false), [dx, dy]);
  assert.deepEqual(bite(120, true), [-dx, dy]);
});

void test('dense Rampage alternates organs with a gap of five to seven blows, with the same cadence across checkpoint resets', () => {
  const first = sequence(0, 0);
  assert.deepEqual(sequence(2417, 0), first);
  assert.deepEqual(
    new Set(first.map(([, cue]) => cue)),
    new Set(['sun-bone', 'kill-rupture']),
  );
  assert.ok(first.length >= 14 && first.length <= 19);
  let last = -5;
  let prior = '';
  for (const [blow, cue] of first) {
    assert.ok(blow - last >= 5 && blow - last <= 7);
    assert.notEqual(cue, prior);
    prior = cue;
    last = blow;
  }
  const late = sequence(0, 19);
  assert.equal(
    late.some(([, cue]) => cue === 'proc-wig'),
    true,
  );
});

function exercise(actor: ActorId, move: SpecialId | null, wide: boolean) {
  const { layout, layer, body, extras, hit, special } = setup(1, wide);
  body.x = wide ? 123 : 268;
  const result = move ? special(move) : hit({ actor });
  if (!result) assert.fail('no offal at the visible edge');
  const pieces = [...layer.children];
  assert.ok(pieces.length <= 8);
  let peak = 0;
  for (let frame = 0; frame < 25; frame++) {
    extras.update(1 / 30);
    for (const sprite of visible(layer)) {
      peak = Math.max(peak, -sprite.y);
      assert.ok(
        sprite.x > 100 && sprite.x < layout.span,
        actor + ' x ' + sprite.x,
      );
      assert.ok(
        layout.ground + sprite.y * layout.zoom >= layout.board.bottom,
        actor,
      );
      assert.ok(sprite.scale.y > 0 && Math.abs(sprite.scale.x) > 0);
    }
  }
  assert.equal(layer.children.length, 0);
  assert.equal(
    pieces.every((child) => child.destroyed),
    true,
  );
  return peak;
}

void test('portrait edge and short landscape animations at 30 Hz keep the payoff in play and free every sprite', () => {
  for (const wide of [true, false]) {
    for (const [actor] of ROLES)
      assert.ok(exercise(actor, null, wide) > 90, actor);
    for (const [id] of MOVES) assert.ok(exercise('sheep', id, wide) > 90, id);
    assert.ok(exercise('sheep', null, wide) > 90);
  }
});
