import { dmath } from '../../../../packages/core/src/index';
import {
  type Attachment,
  compileRig,
  composeSkin,
  type PhysicsDef,
  type RegionAttachment,
  type RigDef,
} from '../../../../packages/rig/src/index';
import { coatAt } from '../content/coats';
import HULLS from '../rigs/pony.hulls.gen.json';
import { PONY, PONY_FRAMES } from '../rigs/pony';
import type { FuryState } from '../sim/types/types';
import { STEP } from '../sim/tuning';
import { PONY_BITS } from './art';
import { pictureOf } from './gear/acts';
import { STEP_TICKS } from './pony/moves';
import {
  dressDead,
  GORE_PX_PER_METRE,
  type PonyBody,
  type PonyRagdoll,
} from './pony/ragdoll';
import type { Show } from './show';

const RED = 0xc81e2e;
const BANDWAGON = '/arcade/bandwagon.webp';
/** The bones a dead pony can lose. */
const LIMBS = [
  'head',
  'tail',
  'frontLeg1',
  'frontLeg2',
  'backLeg1',
  'backLeg2',
];

/** A pony's picture whose hull becomes a body, the slot it fills, its joint's limits and its density. */
interface Part {
  readonly picture: keyof typeof HULLS;
  readonly slot: string;
  readonly limits?: readonly [number, number];
  readonly density: number;
}

/** A leg hangs straight down from its hip at a quarter turn, and swings nearly as far either way. */
const LEG: Omit<Part, 'slot'> = {
  picture: 'sprites/straightLeg',
  limits: [Math.PI / 2 - 1.45, Math.PI / 2 + 1.45],
  density: 1.2,
};

/** The bones that become bodies. The torso's picture rides 'body', the bone every other part hangs from. */
const PARTS: Readonly<Record<string, Part>> = {
  body: { picture: 'sprites/torso', slot: 'torso', density: 1 },
  head: {
    picture: 'sprites/head',
    slot: 'head',
    limits: [-0.9, 0.7],
    density: 0.8,
  },
  tail: {
    picture: 'sprites/tail',
    slot: 'tail',
    limits: [-1.1, 1.1],
    density: 0.5,
  },
  backLeg1: { ...LEG, slot: 'backLeg1' },
  backLeg2: { ...LEG, slot: 'backLeg2' },
  frontLeg1: { ...LEG, slot: 'frontLeg1' },
  frontLeg2: { ...LEG, slot: 'frontLeg2' },
};

/** The bodies one dead pony takes in the gore's world. */
const DOLL_BODIES = Object.keys(PARTS).length;
/** The slot on 'body' that holds the torso's hull; it draws nothing. */
const HULL_SLOT = 'hull';

/** The region the pony's slot `slot` shows at setup in the art as drawn. */
function regionOf(slot: string): RegionAttachment {
  const name = PONY.slots.find((s) => s.name === slot)?.attachment ?? '';
  const shown = PONY.skins.default?.[slot]?.[name];
  if (shown?.type === 'region') return shown;
  throw new RangeError(
    `[AGENT FIX]: the pony's slot '${slot}' shows no region at setup; give PARTS in games/fury/src/view/deaths.ts a slot that does.`,
  );
}

/** A hull in 0..1 of a picture, as points in the axes of the bone that region `a` sits on. */
function hullOn(a: RegionAttachment, uv: readonly (readonly number[])[]) {
  const cos = dmath.cos(a.rotation);
  const sin = dmath.sin(a.rotation);
  return uv.flatMap(([u = 0, v = 0]) => {
    const x = (u - a.pivot[0]) * a.w;
    const y = (v - a.pivot[1]) * a.h;
    return [a.x + cos * x - sin * y, a.y + sin * x + cos * y];
  });
}

/** Each part's hull, in its bone's axes, from games/fury/src/rigs/pony.hulls.gen.json (tooling/assets/hulls.mjs). */
const HULL_POINTS: Readonly<Record<string, readonly number[]>> =
  Object.fromEntries(
    Object.entries(PARTS).map(([bone, part]) => [
      bone,
      hullOn(regionOf(part.slot), HULLS[part.picture].hull),
    ]),
  );

/** The pony with a hull body on every part, in a skin of hulls of its own. */
function bodyDef(): RigDef {
  const hulls: Record<string, Record<string, Attachment>> = {};
  const bodies: Record<string, PhysicsDef> = {};
  for (const [bone, part] of Object.entries(PARTS)) {
    const hull = 'hull:' + bone;
    const points = HULL_POINTS[bone] ?? [];
    hulls[bone === 'body' ? HULL_SLOT : bone] = {
      [hull]: { type: 'hull', points },
    };
    const limits = part.limits === undefined ? {} : { limits: part.limits };
    bodies[bone] = { shape: 'hull', hull, density: part.density, ...limits };
  }
  const slots = [
    ...PONY.slots,
    { name: HULL_SLOT, bone: 'body', attachment: null },
  ];
  return {
    ...PONY,
    id: 'pony-ragdoll',
    slots,
    skins: { ...PONY.skins, hulls },
    physics: bodies,
  };
}

/** Kg of bone `bone`'s body, as Rapier weighs its hull, and its spin lever (inertia over mass, px²). */
function heft(bone: string) {
  const hull = HULL_POINTS[bone] ?? [];
  let twice = 0;
  for (let i = 0; i + 1 < hull.length; i += 2) {
    const j = (i + 2) % hull.length;
    twice +=
      (hull[i] ?? 0) * (hull[j + 1] ?? 0) - (hull[j] ?? 0) * (hull[i + 1] ?? 0);
  }
  const px = Math.abs(twice) / 2;
  const kg =
    ((PARTS[bone]?.density ?? 1) * px) /
    (GORE_PX_PER_METRE * GORE_PX_PER_METRE);
  return { kg, lever: px / 6 };
}

let built: PonyBody | null = null;

/** The pony as hull bodies, compiled once, at the first death. */
export function ponyBody(): PonyBody {
  if (built !== null) return built;
  const made = compileRig(bodyDef(), PONY_FRAMES);
  if (!made.ok)
    throw new Error(
      `[AGENT FIX]: the pony's ragdoll rig does not compile: ${JSON.stringify(made.error)}`,
    );
  built = { rig: made.value, heft };
  return built;
}

/**
 * The pony as a ragdoll in the gore's physics world, in its coat, knocked
 * up and away from its killer; null while physics has not loaded.
 */
function fallApart(show: Show, s: FuryState): PonyRagdoll | null {
  const world = show.gore.world();
  if (world === null || !world.room(DOLL_BODIES)) return null;
  const { rig, pose, view: placed } = show.pony;
  const worn = placed.getChildByLabel(rig.id);
  if (worn === null)
    throw new RangeError(
      `[AGENT FIX]: PonyView's view holds no RigView labelled '${rig.id}'; the dead pony wears the textures of games/fury/src/view/pony-view.ts#PonyView's own RigView.`,
    );
  const skin = composeSkin(rig, [coatAt(s.stop)]);
  const { view, look, scope } = dressDead(worn, rig, pose, skin);
  view.view.zIndex = placed.zIndex;
  placed.parent?.addChild(view.view);
  const killer = s.enemies.find((e) => e.actor === s.killer);
  const away = -Math.sign(killer?.x ?? 0) || (show.roll() < 0.5 ? -1 : 1);
  const [a, d] = [placed.scale.x, placed.scale.y];
  const root = { a, b: 0, c: 0, d, tx: placed.x, ty: placed.y };
  const dying = { rig, pose, root, body: ponyBody(), view, look, scope };
  return world.ragdoll(dying, [away * 260, -460]);
}

/** The classic: the pony simply stops being in one piece. */
function giblets(show: Show, s: FuryState) {
  show.gore.spray(0, -70, RED, 60, 0);
  show.gore.giblets(0, -70, RED, 12, 0);
  show.gore.stain(0, 12, RED, 2.2);
  const head = {
    texture: show.art.common('sprites/ghost-head'),
    x: 0,
    y: -90,
    width: 70,
    height: 75,
    flip: 1,
    blood: 0x9fe8ff,
  };
  show.gore.corpse(head, 'lens', 1, 1);
  const doll = fallApart(show, s);
  for (const limb of LIMBS) doll?.cut(limb, 620, 700);
  doll?.push(0, -650);
  const bits = doll === null ? PONY_BITS : [];
  bits.forEach((bit, index) => {
    const remains = {
      texture: show.art.get('/art/sprites/' + bit.name + '.webp'),
      x: (index - 3.5) * 9,
      y: -70,
      width: bit.width,
      height: bit.height,
      flip: 1,
      blood: RED,
    };
    const power = 0.6 + (index % 3) * 0.2;
    show.gore.corpse(remains, 'fling', index % 2 === 0 ? 1 : -1, power);
  });
  show.cues.play('death-boom');
}

/** It is over, so the fat lady sings, landing on the pony, which bursts. */
function encore(show: Show, s: FuryState) {
  const diva = pictureOf(show.art.frame(BANDWAGON, 4, 4, 368, 368), 320);
  const size = diva.scale.x;
  const doll = fallApart(show, s);
  show.extras.play(1.6, diva, (k) => {
    const drop = Math.min(1, k * 6);
    const sing = k > 0.17 ? Math.sin(k * 70) * 0.04 : 0;
    diva.position.set(doll?.at[0] ?? 0, -700 + drop * drop * 520);
    diva.scale.set(size * (1 + sing), size * (1 - sing));
  });
  doll?.later(16, () => {
    doll.push(0, 1800);
    doll.cut('head', 250, 900);
    doll.cut('frontLeg1', 700, 100);
    doll.cut('backLeg2', 700, 100);
    show.gore.giblets(doll.at[0], -40, RED, 8, 0);
  });
  for (let i = 0; i < 7; i += 1) {
    const note = pictureOf(show.art.frame(BANDWAGON, 236, 378, 64, 60), 44);
    const angle = (i / 7) * Math.PI * 2;
    show.extras.play(1.5, note, (k) => {
      const out = Math.max(0, k - 0.15) * 420;
      note.position.set(
        Math.cos(angle) * out,
        -180 + Math.sin(angle) * out * 0.6,
      );
      note.rotation = Math.sin(k * 12 + i) * 0.4;
      note.alpha = k < 0.15 ? 0 : Math.min(1, (1 - k) * 3);
    });
  }
  show.gore.spray(0, -70, RED, 50, 0);
  show.gore.stain(0, 12, RED, 2.2);
  show.cues.play('encore-diva');
  show.cues.play('encore-glass');
}

/** Compressed into a tidy cube of hay and regret. */
function baled(show: Show) {
  const cube = pictureOf(show.art.get('/art/sprites/cube.webp'), 118);
  show.extras.play(1.6, cube, (k) => {
    const hop = Math.abs(Math.sin(k * Math.PI * 3)) * (1 - k) * 90;
    cube.position.set(0, -56 - hop);
    cube.rotation = Math.sin(k * 19) * (1 - k) * 0.25;
  });
  show.gore.spray(0, -60, 0xc9a26a, 30, 0);
  show.gore.spray(0, -60, RED, 26, 0);
  show.cues.play('baled');
  show.cues.play('baled-wet');
}

/** A headstone arrives early, lands on the pony, and the ghost leaves through the roof. */
function buried(show: Show, s: FuryState) {
  const grave = pictureOf(show.art.get('/art/sprites/grave.webp'), 130);
  const ghost = pictureOf(show.art.actor('ghost'), 110);
  const doll = fallApart(show, s);
  show.extras.play(1.6, grave, (k) => {
    const fall = Math.min(1, k * 7);
    grave.position.set(doll?.at[0] ?? 0, -760 + fall * fall * 700);
  });
  show.extras.play(1.6, ghost, (k) => {
    ghost.position.set(Math.sin(k * 9) * 26, -80 - k * 330);
    ghost.alpha = Math.min(1, k * 8) * (1 - k);
  });
  show.gore.spray(0, -30, RED, 34, 0);
  show.gore.stain(0, 12, RED, 1.8);
  doll?.later(14, () => {
    doll.push(0, 1500);
    doll.cut('tail', 500, 500);
    doll.cut('backLeg1', 600, 300);
    doll.cut('frontLeg2', 600, 300);
    show.gore.spray(doll.at[0], -20, RED, 30, 0, 1.3);
  });
  show.cues.play('buried');
  show.cues.play('buried-encore');
}

/** One stark frame of X-ray, then the skeleton gives up as well. */
function xrayed(show: Show) {
  const bones = pictureOf(show.art.actor('skeleton'), 122);
  const stand = bones.scale.y;
  show.extras.play(1.5, bones, (k) => {
    const drop = Math.max(0, (k - 0.35) / 0.2);
    bones.position.set(Math.sin(k * 90) * (1 - k) * 6, -60 + drop * 44);
    bones.scale.y = stand * Math.max(0.12, 1 - drop);
    bones.alpha = Math.min(1, (1 - k) * 4);
  });
  show.grade.impact(0.22);
  show.gore.giblets(0, -60, 0xf4ead2, 8, 0);
  show.cues.play('xray');
  show.cues.play('xray-bones');
}

/** Seconds the reaper takes to cross the screen. */
const REAP_S = 1.3;

/**
 * Takes the head off `doll` on the first physics step from `step` on at
 * which the reaper, `x(seconds)` across, has reached its torso; checked
 * on ticks, before each step, while the reaper is on its way.
 */
function reap(doll: PonyRagdoll, step: number, x: (seconds: number) => number) {
  const seconds = step * STEP_TICKS * STEP;
  doll.later(step, () => {
    if (x(seconds) >= doll.at[0]) doll.cut('head', 450, 700);
    else if (seconds < REAP_S) reap(doll, step + 1, x);
  });
}

/** Death turns up in person, which seems excessive for a pony, and takes its head as it passes. */
function reaped(show: Show, s: FuryState) {
  const reaper = pictureOf(show.art.actor('reaper'), 190);
  const span = show.stage.layout.span + 160;
  const across = (seconds: number) => -span + (seconds / REAP_S) * span * 2;
  const doll = fallApart(show, s);
  show.extras.play(REAP_S, reaper, (k) => {
    reaper.position.set(across(k * REAP_S), -110 - Math.sin(k * Math.PI) * 30);
    reaper.rotation = Math.sin(k * 14) * 0.08;
  });
  if (doll !== null) reap(doll, 1, across);
  show.gore.spray(0, -70, RED, 44, 1);
  show.gore.giblets(0, -70, RED, 8, 1);
  show.gore.stain(0, 12, RED, 2);
  show.cues.play('reaped');
  show.cues.play('reaped-shave');
}

/** The gags in the order a run's deaths get them; the cube and the X-ray leave no pony to tear up. */
const GAGS: readonly ((show: Show, s: FuryState) => void)[] = [
  giblets,
  baled,
  buried,
  xrayed,
  reaped,
  encore,
];

/** Kills the pony on screen. Each death in a run gets the next gag. */
export function stageDeath(show: Show, s: FuryState) {
  const gag = GAGS[Math.max(0, s.tally.deaths - 1) % GAGS.length] ?? giblets;
  show.pony.looseHats().forEach((hat, index) => {
    show.gore.corpse(hat, 'fling', index % 2 === 0 ? 1 : -1, 0.7);
  });
  show.pony.vanish(true);
  gag(show, s);
  show.gore.onSmack(0, -120, RED);
  show.grade.shock(0.5, 0.6, 1.5);
  show.grade.flash(0.7);
  show.stage.shake(1);
  show.stage.zoomPunch(0.12);
  show.cues.play('death');
}
