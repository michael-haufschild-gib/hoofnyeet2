import type { BossBout } from '../../sim/types/fight';
import type { mountBout } from '../openers/bout/fight';
import { bookedBosses } from '../openers/booking';
import { Gullet } from '../openers/first/gullet';
import { Polluter } from '../scenery/climate/polluter';
import { Container, Sprite, type Texture } from 'pixi.js';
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
import { Wardrobe } from './wardrobe';
import { Grinder } from '../openers/grinder';
import { openingAct, openingAlarm } from '../openers/playbill';
import { reserveEgg } from '../openers/second/victim';
import { SunDisc } from '../fx/sun';
import { seatRound, type HatSpot } from '../gear/tinhats';
import { TINNED } from '../players/motion';
import { Player } from '../players/player';
import { HeadlinerPerformance, type HeadlinerHit } from './performance';
import { BarrelFuse } from './fuse';
import { mountedClaim } from './claim';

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

/** A dropped ticket, a finished exit and a full stage teardown all own the same props.
 * Pixi detaches children before emitting destroyed. Only its recursive pass may free them.
 */
class BossBody extends Container {
  override destroy() {
    super.destroy({ children: true, context: true });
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
  readonly costume: Wardrobe;
  readonly mounted;
  private readonly pictures: readonly Texture[];
  private readonly shot: Container;
  private readonly brother?: Sprite;
  private readonly projectile: Player | null;
  readonly actor: BossActor;
  /** The neutral face plus room to bank, independent of live recoil and idle motion. */
  readonly flightHeight: number;
  readonly climate: Polluter | null;
  private readonly disc: SunDisc | null;
  private readonly child: SunDisc | null;
  private readonly gullet: Gullet | null;
  private readonly opening;
  private readonly alarm;
  private readonly scale: number;
  private cold = 0;
  /** Give a parked wheel room behind the axle before the first shove. */
  axle = 0;
  private barrier?: Cowcatcher;
  private bout?: ReturnType<typeof mountBout>;
  private hinge?: Container;

  constructor(
    actor: BossActor,
    parts: readonly Texture[],
    shot: Texture | Player,
    art: FuryArt,
    role: 'principal' | 'guest' | 'climate' = 'principal',
    stop = -1,
  ) {
    this.performance = new HeadlinerPerformance(actor, role === 'guest');
    const face = { x: 0, y: 0 };
    this.performance.aim(face);
    this.flightHeight = Math.max(actorDef(actor).h * 0.6, 16 - face.y);
    this.fuse = new BarrelFuse(art);
    const { rig, skin } = this.performance;
    this.pictures = parts;
    const scope = createScope('headliner');
    this.puppet = new RigView(rig, (frame) => cel(parts, frame), scope);
    this.puppet.skin(skin);
    const { view } = this.puppet;
    this.climate = role === 'climate' ? new Polluter(art, view) : null;
    // Take the painted children now. Captives and flying bits ride the same joints.
    this.costume = new Wardrobe(actor, view, role === 'guest', this.climate);
    this.opening = openingAct(actor, view, art, !!this.climate);
    this.alarm = openingAlarm(actor, view, art);
    if (role === 'principal')
      this.mounted = mountedClaim(art, view, actor, stop);
    this.grinder?.engage(art, role === 'principal');
    this.view.once('destroyed', () => scope.dispose());
    this.actor = actor;
    this.disc = isSolarBoss(actor) ? new SunDisc(actor === 'blueSun') : null;
    this.child = actor === 'sun' ? new SunDisc() : null;
    this.gullet = actor === 'jaws' ? new Gullet(rig) : null;
    this.projectile = shot instanceof Player ? shot : null;
    this.shot =
      shot instanceof Player
        ? shot.view
        : (this.child?.view ?? new Sprite({ texture: shot, anchor: 0.5 }));
    this.shot.visible = false;
    this.shot.label = 'loaded';
    this.brother = reserveEgg(actor, view, this.shot);
    const height =
      shot instanceof Player ? 100 : (this.child?.view.texture ?? shot).height;
    this.scale = this.performance.shotHeight / height;
    this.mount();
  }

  /** Reserve the real body and the borrowed masks together before either is visible. */
  fight(art: FuryArt, bout: BossBout, left?: Texture, right?: Texture) {
    const face = this.gullet?.view ?? this.disc?.view;
    const rig = this.puppet.view;
    const body = face ? this.view.addChildAt(new Container(), 0) : rig;
    if (face) body.addChild(face, rig);
    this.hinge = body;
    this.bout = bookedBosses().mountBout(
      bout.kind,
      art,
      this.view,
      body,
      this.actor,
      left,
      right,
    );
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
    this.view.addChild(
      this.puppet.view,
      this.costume,
      this.shot,
      this.fuse.view,
    );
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
    if (!this.hinge) return;
    this.hinge.updateLocalTransform();
    this.hinge.localTransform.apply(out, out);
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
    const { loaded, shotHeight, coffin } = this.performance;
    const rise = coffin?.helmet ?? loaded;
    if (!rise || !loaded) return 0;
    layer.toLocal(this.muzzle, this.view, cap);
    cap.side = side;
    cap.tall = shotHeight * this.view.scale.y * loaded;
    cap.lean = this.view.rotation;
    cap.alpha = this.view.alpha;
    cap.lane = this.view.zIndex;
    seatRound(cap, bossAmmo(this.actor), loaded);
    // The helmet rises at the original cue, already sitting on a full-sized egg.
    cap.tall = shotHeight * this.view.scale.y * rise;
    return rise;
  }

  /** The loaded shot’s centre. */
  get muzzle() {
    return this.performance.muzzle;
  }

  /** Keep the windup on the same cloth as the resting colour through every pose. @hot */
  tint(colour: number) {
    this.costume.dye(colour);
  }

  /** Drop the hand-held round exactly when its free counterpart takes over. */
  fire(time: number) {
    this.performance.fire(time);
    this.climate?.fire(time);
    this.fuse.view.visible = false;
    this.shot.visible = false;
    if (this.brother) this.brother.visible = false;
  }

  /** Direct hits and perfect returns knock different amounts out of the pose. */
  hit(time: number, kind: HeadlinerHit) {
    this.performance.hit(time, kind);
    this.costume.impact = time;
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

  private placeWeapon(s: FuryState, e: Enemy, time: number, span: number) {
    if (!this.bout) return;
    const d = this.performance.distance;
    this.bout.pose(s, e, time, d, this.contact, span);
    if (e.bout?.kind === 'wheel')
      this.axle = bookedBosses().wheelShift(s, e, time, d);
  }

  /** Draw the frame at the caller’s render time, including the live projectile before release. @hot */
  update(s: FuryState, e: Enemy, time: number, span = 390) {
    const demonstration = this.performance.update(s, e, time);
    this.cold = s.stop >= SUN_LAP ? 1 : 0;
    this.draw(time);
    this.opening.update(demonstration, time - e.born);
    this.performance.claim?.pin(this.puppet.view, time);
    this.mounted?.pose(time, demonstration);
    this.placeWeapon(s, e, time, span);
    this.fuse.update(s, e, this.performance, time);
    const { loaded, coffin } = this.performance;
    this.alarm?.play(e, time, loaded, this.costume.impact);
    const egg = this.brother;
    if (egg && coffin) {
      const { rise, shove } = coffin;
      egg.visible = rise > 0;
      if (egg.visible) {
        egg.position.set(18 + 6 * shove, -24 * rise * (1 - shove));
        // A mirrored wrist passes the same upright face into the live shot.
        egg.scale.set(-e.side * this.scale * rise, this.scale * rise);
        egg.rotation =
          e.side * (egg.parent?.rotation ?? 0) +
          0.64 * shove -
          0.9 * (1 - rise);
      }
    }
    this.shot.visible = loaded > 0;
    if (!this.shot.visible) return;
    this.shot.tint = armouredRound(s, e) ? TINNED : 0xffffff;
    this.projectile?.flail(time * 2.2);
    this.shot.position.set(this.muzzle.x, this.muzzle.y);
    const scale = this.scale * loaded;
    const face = this.projectile?.facing ?? this.performance.shotFace;
    this.shot.scale.set(face === e.side ? -scale : scale, scale);
  }

  /** Announce the winning blow before the existing knockout takes over. */
  finalHit(time: number) {
    if (this.bout && 'serve' in this.bout) this.bout.serve(time);
  }

  /** Carry a detached death pose through the hit before flinging its parts. */
  finish(time: number, age = 0) {
    this.costume.settle();
    this.liftGate();
    this.performance.finish(time);
    this.fuse.view.visible = false;
    if (!(this.opening instanceof Grinder)) this.opening.update(1, time);
    this.shot.visible = false;
    if (this.brother) this.brother.visible = false;
    this.draw(time);
    this.performance.claim?.pin(this.puppet.view, time);
    this.mounted?.pose(time, 1, age);
    this.bout?.finish(time, age);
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
