import { Polluter } from '../scenery/climate/polluter';
import { Container, Graphics, Matrix, Sprite, type Texture } from 'pixi.js';
import { createScope } from '../../../../../packages/core/src/index';
import {
  POSE_STRIDE,
  skinAttachment,
  type Pose,
  type Rig,
  type Skin,
} from '../../../../../packages/rig/src/index';
import { RigView } from '../../../../../packages/rig-pixi/src/index';
import { Cowcatcher } from './rampart';
import { openingHelmet } from '../../sim/combat/carry';
import { isSolarBoss, type BossActor } from '../../sim/content/bosses';
import { bossAmmo } from '../../sim/content/realms';
import { actorDef } from '../../sim/content/roster';
import type { Enemy, FuryState, Side } from '../../sim/types/types';
import { SUN_LAP } from '../arena/doom';
import type { FuryArt } from '../art';
import { stagePin } from '../openers/first/cameo';
import { Grinder } from '../openers/grinder';
import { openingAct } from '../openers/playbill';
import { SunDisc } from '../fx/sun';
import { seatRound, type HatSpot } from '../gear/tinhats';
import { TINNED } from '../players/motion';
import { Player } from '../players/player';
import { HeadlinerPerformance, type HeadlinerHit } from './performance';
import { BarrelFuse } from './fuse';

/** One loose piece, centred in the actor’s axes in the pose it last wore. */
export interface HeadlinerPart {
  texture: Texture;
  x: number;
  y: number;
  width: number;
  height: number;
  flip: Side;
  rotation: number;
}

function cel(parts: readonly Texture[], frame: string) {
  const texture = parts[Number(frame)];
  if (!texture) throw new RangeError('Missing puppet cell ' + frame);
  return texture;
}

function offset(rig: Rig, name: string) {
  const index = rig.boneIndex.get(name);
  if (index === undefined) throw new RangeError('Missing jaw ' + name);
  return index * POSE_STRIDE;
}

function gum(w: Float64Array, axis: number, down: number) {
  return (w[axis + 4] ?? 0) - 84 * (w[axis] ?? 0) + down * (w[axis + 2] ?? 0);
}

// Eyes, dentures and handheld props share atlas pages with the costume.
// Keep them legible against the dead guest's green silhouette.
const GUEST_COAT: Readonly<Record<BossActor, readonly string[]>> = {
  baler: ['axle', 'jack', 'hopper', 'mill', 'wheel'],
  jaws: ['tongue', 'lower', 'upper'],
  piano: ['case', 'lid', 'hand'],
  officeGoose: ['seat', 'farFoot', 'belly', 'web', 'wig'],
  mothership: ['pump', 'pants', 'udder', 'saucer'],
  reaper: ['flipper', 'cloak', 'buoy'],
  lobster: ['porcelain', 'ermine', 'pincer', 'crown'],
  turkey: ['neck', 'port', 'breast', 'hat', 'starboard'],
  boar: ['far', 'tail', 'thigh', 'claw'],
  diva: ['skirt', 'farArm', 'pearls', 'sleeve'],
  appendix: ['lid', 'bowl', 'cape', 'mitre'],
  cuckoo: ['far', 'clock', 'wing', 'bells'],
  sun: ['slap', 'hat', 'fist'],
  organCart: ['caster', 'tub', 'blinders', 'drive', 'crank'],
  floss: ['cassock', 'mitre', 'reel'],
  popcorn: ['far', 'tub', 'straw', 'brim', 'near'],
  frostbite: ['blade', 'foot', 'ice'],
  blender: ['jar', 'brass', 'lid', 'hose'],
  toasterBoss: ['chair', 'halo', 'lever', 'hand'],
  shitbeard: ['wig', 'china', 'match'],
  maitre: ['heel', 'skate', 'tails', 'sleeve'],
  widow: ['far', 'lid', 'veil', 'grill', 'mitt'],
  dove: ['gown', 'wing', 'plumes'],
  rites: ['tomb', 'coils', 'tail'],
  blueSun: ['salute', 'veil', 'coffin', 'knuckles'],
  rent: ['gown', 'lock'],
  sugar: ['twirl', 'heel', 'spat', 'apple', 'pluck'],
  claw: ['booth', 'pants', 'chute', 'grip'],
  postmaster: ['uniform', 'pouch', 'stamp'],
  ray: ['wrist', 'iron', 'elbow', 'shade'],
  exorcyst: ['reach', 'bellows', 'clutch'],
  codfish: ['fan', 'pinkie', 'ring', 'long', 'index', 'glove', 'thumb'],
  chef: ['bib', 'toque'],
  granny: ['frock', 'chin', 'purse'],
  forceps: ['tails', 'alto', 'bass', 'shush', 'hush'],
  sphincter: ['flex', 'shorts', 'sling'],
  brenda: ['fan', 'brood', 'crown', 'fling'],
};

/** A dropped ticket, a finished exit and a full stage teardown all own the same props.
 * Pixi detaches children before emitting destroyed. Only its recursive pass may free them.
 */
class BossBody extends Container {
  override destroy() {
    super.destroy({ children: true, context: true });
  }
}

/** The gap between the two independently hinged gums expands in both axes. */
class Gullet {
  readonly view = new Graphics()
    .roundRect(-82, -50, 164, 100, 31)
    .fill(0x631032)
    .ellipse(0, -3, 67, 40)
    .fill(0x340c29);
  private readonly m = new Matrix();
  private readonly u: number;
  private readonly l: number;

  constructor(rig: Rig) {
    this.u = offset(rig, 'upper');
    this.l = offset(rig, 'lower');
  }

  /** Keep the dark lining tucked inside both candy rims through the snap. @hot */
  close(w: Float64Array) {
    const u = this.u,
      l = this.l;
    const tx = gum(w, u, -21),
      ty = gum(w, u + 1, -21);
    const bx = gum(w, l, 18),
      by = gum(w, l + 1, 18);
    this.m.set(
      ((w[u] ?? 0) + (w[l] ?? 0)) * 0.5,
      ((w[u + 1] ?? 0) + (w[l + 1] ?? 0)) * 0.5,
      (bx - tx) / 100,
      (by - ty) / 100,
      (tx + bx) * 0.5,
      (ty + by) * 0.5,
    );
    this.view.setFromMatrix(this.m);
  }
}

function loosen(
  rig: Rig,
  skin: Skin,
  p: Pose,
  textures: readonly Texture[],
  s: number,
): HeadlinerPart | null {
  const image = skinAttachment(rig, skin, s, p.attachment[s] ?? -1);
  if (image?.type !== 'region') return null;
  const o = (rig.slotBone[s] ?? 0) * POSE_STRIDE;
  const w = p.world;
  const a = w[o] ?? 1,
    b = w[o + 1] ?? 0,
    c = w[o + 2] ?? 0,
    d = w[o + 3] ?? 1;
  const flip = a * d - b * c < 0 ? -1 : 1;
  const x = image.w * (0.5 - image.pivot[0]);
  const y = image.h * (0.5 - image.pivot[1]);
  return {
    texture: cel(textures, image.frame),
    x: (w[o + 4] ?? 0) + x * a + y * c,
    y: (w[o + 5] ?? 0) + x * b + y * d,
    width: image.w * Math.hypot(a, b),
    height: image.h * Math.hypot(c, d),
    flip,
    rotation: Math.atan2(flip * b, flip * a),
  };
}

/** An unbroken plate feeds the same tin helmet from the barrel to the live round. */
export function armouredRound(s: FuryState, e: Enemy) {
  return (
    openingHelmet(s.stop, e) ||
    (s.rampart?.stage === 'load' && s.rampart.owner === e.uid)
  );
}

/**
 * One boss. Place view at (sample.x, -sample.y). All its pins and loose
 * pieces are relative to that point. A wound never delays a live lunge.
 */
export class Headliner {
  readonly view: Container = new BossBody({ label: 'headliner' });
  private readonly performance: HeadlinerPerformance;
  private readonly fuse: BarrelFuse;
  private readonly puppet: RigView;
  private readonly costume: readonly Container[];
  private readonly pictures: readonly Texture[];
  private readonly shot: Container;
  private readonly projectile: Player | null;
  readonly actor: BossActor;
  readonly climate: Polluter | null;
  private readonly disc: SunDisc | null;
  private readonly child: SunDisc | null;
  private readonly gullet: Gullet | null;
  private readonly opening;
  private readonly scale: number;
  private cold = 0;
  private barrier?: Cowcatcher;

  constructor(
    actor: BossActor,
    parts: readonly Texture[],
    shot: Texture | Player,
    art: FuryArt,
    role: 'principal' | 'guest' | 'climate' = 'principal',
  ) {
    this.performance = new HeadlinerPerformance(actor);
    this.fuse = new BarrelFuse(art);
    const { rig, skin } = this.performance;
    this.pictures = parts;
    const scope = createScope('headliner');
    this.puppet = new RigView(rig, (frame) => cel(parts, frame), scope);
    this.puppet.skin(skin);
    this.climate =
      role === 'climate' ? new Polluter(art, this.puppet.view) : null;
    // Take the painted children now. Captives and flying bits ride the same joints.
    this.costume = this.wardrobe(actor, role === 'guest');
    this.opening = openingAct(actor, this.puppet.view, art, !!this.climate);
    this.grinder?.engage(art, role === 'principal');
    this.view.once('destroyed', () => scope.dispose());
    this.actor = actor;
    this.disc = isSolarBoss(actor) ? new SunDisc() : null;
    this.child = actor === 'sun' ? new SunDisc() : null;
    this.gullet = actor === 'jaws' ? new Gullet(rig) : null;
    this.projectile = shot instanceof Player ? shot : null;
    this.shot =
      shot instanceof Player
        ? shot.view
        : (this.child?.view ?? new Sprite(shot));
    if (this.shot instanceof Sprite) this.shot.anchor.set(0.5);
    this.shot.visible = false;
    this.shot.label = 'loaded';
    const height =
      shot instanceof Player ? 100 : (this.child?.view.texture ?? shot).height;
    this.scale = this.performance.shotHeight / height;
    this.mount();
  }

  private wardrobe(actor: BossActor, undead: boolean) {
    if (!undead) return [this.climate ?? this.puppet.view];
    const rig = this.puppet.view;
    return GUEST_COAT[actor].flatMap((joint) => stagePin(rig, joint).children);
  }

  /** Effects below the puppet, ammo above it. RigView owns the painted slots. */
  private mount() {
    if (this.climate) this.view.addChild(this.climate);
    if (this.gullet) this.view.addChild(this.gullet.view);
    if (this.disc) {
      this.disc.view.scale.set(
        this.actor === 'brenda' ? 124 : actorDef('sun').h,
      );
      this.view.addChild(this.disc.view);
    }
    this.view.addChild(this.puppet.view, this.shot, this.fuse.view);
  }

  /** The plough lives behind the moving round, so even a skimming pitch stays in view. */
  lowerGate(s: FuryState, e: Enemy, time: number, span: number, art: FuryArt) {
    if (!s.rampart) return this.liftGate();
    if (!this.barrier) {
      this.barrier = new Cowcatcher(
        this.view,
        e.side,
        this.climate ? art.cutout('paddock', 3) : art.actor(bossAmmo(e.actor)),
        s.stop,
      );
      this.view.addChildAt(
        this.barrier.view,
        this.view.getChildIndex(this.shot),
      );
    }
    this.barrier.pose(s, e, s.rampart, time, span, this.muzzle);
  }

  private liftGate() {
    this.barrier?.view.destroy({ children: true, context: true });
    this.barrier = undefined;
  }

  /** A point just inside the leading edge of the posed limb. */
  get contact() {
    return this.performance.contact;
  }

  /** A point on the presented face or mechanism in this actor's local coordinates. */
  aim(out: { x: number; y: number }) {
    this.performance.aim(out);
  }

  /** Progress of the first three beats. */
  get entrance() {
    return this.performance.entrance;
  }

  /** The Combine's feed slot follows both recoil and its mirrored pose. */
  get grinder() {
    return this.opening instanceof Grinder ? this.opening : null;
  }

  /** Keep the helmet on the muzzle as the round emerges, including the second of a pair. */
  seatLoad(layer: Container, side: Side, cap: HatSpot) {
    const { loaded, shotHeight } = this.performance;
    if (!loaded) return 0;
    layer.toLocal(this.muzzle, this.view, cap);
    cap.side = side;
    cap.tall = shotHeight * this.view.scale.y * loaded;
    cap.lean = this.view.rotation;
    cap.alpha = this.view.alpha;
    cap.lane = this.view.zIndex;
    seatRound(cap, bossAmmo(this.actor), loaded);
    return loaded;
  }

  /** The loaded shot’s centre. */
  get muzzle() {
    return this.performance.muzzle;
  }

  /** Keep the windup on the same cloth as the resting colour through every pose. @hot */
  tint(colour: number) {
    for (const piece of this.costume) piece.tint = colour;
  }

  /** Drop the hand-held round exactly when its free counterpart takes over. */
  fire(time: number) {
    this.performance.fire(time);
    this.climate?.fire(time);
    this.fuse.view.visible = false;
    this.shot.visible = false;
  }

  /** Direct hits and perfect returns knock different amounts out of the pose. */
  hit(time: number, kind: HeadlinerHit) {
    this.performance.hit(time, kind);
    this.climate?.hit(time);
    this.grinder?.belt?.bite(time);
  }

  private draw(time: number) {
    const p = this.performance.pose;
    this.puppet.apply(p);
    this.gullet?.close(p.world);
    this.climate?.pose(this.performance, time);
    if (!this.disc) return;
    const w = p.world;
    const x = this.actor === 'brenda' ? 93 : 0;
    const y = this.actor === 'brenda' ? -219 : -201;
    const c = w[2] ?? 0;
    const d = w[3] ?? 1;
    this.disc.view.position.set(
      (w[4] ?? 0) + x * (w[0] ?? 1) + y * c,
      (w[5] ?? 0) + x * (w[1] ?? 0) + y * d,
    );
    this.disc.view.rotation = Math.atan2(-c, d);
    this.disc.update(time, this.cold);
    this.child?.update(time, this.cold);
  }

  /** Draw the frame at the caller’s render time, including the live projectile before release. @hot */
  update(s: FuryState, e: Enemy, time: number) {
    this.performance.update(s, e, time);
    this.cold = s.stop >= SUN_LAP ? 1 : 0;
    this.draw(time);
    this.opening.update(this.entrance, time - e.born);
    this.performance.claim?.pin(this.puppet.view, time);
    this.fuse.update(s, e, this.performance, time);
    const loaded = this.performance.loaded;
    this.shot.visible = loaded > 0;
    if (!this.shot.visible) return;
    this.shot.tint = armouredRound(s, e) ? TINNED : 0xffffff;
    this.projectile?.flail(time * 2.2);
    this.shot.position.set(this.muzzle.x, this.muzzle.y);
    const scale = this.scale * loaded;
    const face = this.projectile?.facing ?? this.performance.shotFace;
    this.shot.scale.set(face === e.side ? -scale : scale, scale);
  }

  /** Carry a detached death pose through the hit before flinging its parts. */
  finish(time: number, age = 0) {
    this.liftGate();
    this.performance.finish(time);
    this.fuse.view.visible = false;
    if (!(this.opening instanceof Grinder)) this.opening.update(1, time);
    this.shot.visible = false;
    this.draw(time);
    this.performance.claim?.pin(this.puppet.view, time);
    this.grinder?.reverse(age);
  }

  /** Painted parts in draw order. The shader and the ball are dealt with separately. */
  parts(): readonly HeadlinerPart[] {
    const { pose, rig, skin } = this.performance;
    const out: HeadlinerPart[] = [];
    for (const slot of pose.order) {
      const item = loosen(rig, skin, pose, this.pictures, slot);
      if (item) out.push(item);
    }
    return out;
  }

  /** Release the actor and its props. Textures belong to the art loader. */
  dispose() {
    this.view.destroy({ children: true });
  }
}
