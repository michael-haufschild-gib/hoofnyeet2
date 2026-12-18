import { Container, Matrix } from 'pixi.js';
import { createScope } from '../../../../packages/core/src/index';
import {
  compileRig,
  composeSkin,
  createPose,
  IDENTITY_AFFINE,
  type Pose,
  POSE_STRIDE,
  type Rig,
  type RigEvent,
  solveSocket,
  solveWorld,
} from '../../../../packages/rig/src/index';
import { RigView } from '../../../../packages/rig-pixi/src/index';
import { coatAt } from '../content/coats';
import { PONY, PONY_FRAMES, type PonyCoat } from '../rigs/pony';
import {
  type PonyKick,
  ponyPoseLayer,
  type PonyPoseInput,
} from '../rigs/pony-layer';
import { rampage } from '../sim/combat/slay';
import { hatsWorn } from '../sim/gear/rank';
import type { FuryState } from '../sim/types/types';
import type { FuryArt } from './art';
import { Flies } from './gear/flies';
import { Flight } from './gear/flight';
import { HatTower, hatPath } from './gear/hats';
import { type CoatPainter, PonyArt } from './pony/coats';
import { extraTargets, kickStrength, poseExtras } from './pony/extras';
import { PonyMoves } from './pony/moves';
import { Aura } from './shaders/aura';

/** What a gone pony's moves raise. */
const NO_EVENTS: readonly RigEvent[] = [];

/** A flourish the pony performs on top of its usual pose. */
export type Flourish = 'spin' | 'dance';

/** Seconds between the kicks of the dance flourish's jig. */
const JIG = Math.PI / 19;
/**
 * Seconds the dance flourish faces one way before it turns to the other: at
 * most three turns a second, eased like any turn, so the jig never strobes.
 */
const DANCE_TURN = 1 / 3;
/** How see-through the pony stands while hits bounce off it: steady, never blinking. */
const MERCY_ALPHA = 0.7;
/** How far above the body's middle the flies circle, px. */
const FLIES_ABOVE = 27;
/** From the hats socket to the middle of the lowest hat, and from one hat to the next, px. */
const HAT_LIFT = 26;
const HAT_STEP = 15;
/** How much the burst's pop grows the pony for each unit of rampage swagger the rig's layer takes. */
const SWAGGER_GROWTH = 0.2;

let compiled: Rig | null = null;

/** The pony rig, compiled once and shared by every PonyView. */
function ponyRig(): Rig {
  if (compiled !== null) return compiled;
  const made = compileRig(PONY, PONY_FRAMES);
  if (!made.ok)
    throw new Error(
      `[AGENT FIX]: games/fury/src/rigs/pony.ts does not compile: ${JSON.stringify(made.error)}`,
    );
  compiled = made.value;
  return compiled;
}

/** The dance flourish's latest kick by `time`: one every JIG seconds. */
function jigKick(time: number): PonyKick {
  return { at: time - (time % JIG), grade: 'good', y: 0 };
}

/** The way the dance flourish faces at `time`: 1 or -1, turning every DANCE_TURN. */
function danceSide(time: number) {
  return Math.floor(time / DANCE_TURN) % 2 === 0 ? 1 : -1;
}

/** How far through the grid's current beat `time` is, from 0 to 1. */
export function beatPhase(s: FuryState, time: number) {
  const beats = (time - s.grid.zero) / s.grid.beat;
  return beats - Math.floor(beats);
}

/**
 * The double-barrelled pony, drawn by its rig (games/fury/src/rigs/pony.ts)
 * with @kiln/rig-pixi#RigView: the stance and act PonyMoves plays, the live
 * layer of games/fury/src/rigs/pony-layer.ts over them (kicks from the tick
 * they land on, the flinch, the swagger, the face), then the whirl, the
 * jetpack and the stains. The coat is a skin of pictures baked once through
 * the palette pass when a painter is given; the hats ride the head socket;
 * wings and jetpack follow the body bone.
 */
export class PonyView {
  readonly view = new Container({ label: 'pony' });
  /** The pony rig, shared and read-only. */
  readonly rig: Rig;
  /** This frame's solved pose, in the pony's own axes before its facing (view.scale.x). */
  readonly pose: Pose;
  private readonly drawn: RigView;
  private readonly moves: PonyMoves;
  private readonly layer: ReturnType<typeof ponyPoseLayer>;
  private readonly extras: ReturnType<typeof extraTargets>;
  private readonly body: number;
  private readonly back = new Container({ label: 'pony:back' });
  private readonly front = new Container({ label: 'pony:front' });
  private readonly matrix = new Matrix();
  private readonly socket = new Float64Array(POSE_STRIDE);
  private readonly art: FuryArt;
  private facing = 1;
  /** A hit told by hurt() that the next update stamps with the sim's time. */
  private struck = false;
  private hitAt: number | null = null;
  private gone = false;
  /** True while the level calls for sunglasses whatever the pony is doing. */
  cool = false;
  /** 0..1: how much of this level's blood the pony is wearing by now. */
  soak = 0;
  private wet = 0;
  private readonly aura: Aura;
  private readonly hats: HatTower;
  private readonly flight: Flight;
  private readonly flies = new Flies();
  private lit = false;
  private coat: PonyCoat | null = null;
  /** 0..1: how far the pony has eased into its rampage swagger. */
  private swagger = 0;
  private flare = 0;
  private act: { kind: Flourish; left: number; span: number } = {
    kind: 'spin',
    left: 0,
    span: 1,
  };

  /**
   * The pony in `art`'s pictures. Its coats are baked with `painter`, the
   * page's render host; without one (the pose trace) every coat shows the
   * art as drawn.
   */
  constructor(art: FuryArt, painter?: CoatPainter) {
    this.art = art;
    this.rig = ponyRig();
    this.pose = createPose(this.rig);
    const scope = createScope('pony');
    this.aura = new Aura(painter ?? null, scope);
    const pictures = new PonyArt(art, painter ?? null);
    this.drawn = new RigView(this.rig, pictures.frame, scope);
    this.view.once('destroyed', () => scope.dispose());
    this.moves = new PonyMoves(this.rig);
    this.layer = ponyPoseLayer(this.rig);
    this.extras = extraTargets(this.rig);
    this.body = (this.rig.boneIndex.get('body') ?? 0) * POSE_STRIDE;
    this.hats = new HatTower(art);
    this.flight = new Flight(art);
    this.back.addChild(this.flight.farWing);
    this.front.addChild(this.flight.jetpack, this.flight.nearWing);
    this.drawn.socket('hats').addChild(this.hats.view);
    this.view.addChild(this.back, this.drawn.view, this.front, this.flies.view);
  }

  /** The hats as loose pictures, from where they sit, for when the head under them is gone. */
  looseHats() {
    solveSocket(this.rig, this.pose, 'hats', this.socket);
    const side = Math.sign(this.facing || 1);
    const x = (this.socket[4] ?? 0) * side;
    const y = (this.socket[5] ?? 0) - HAT_LIFT;
    return Array.from({ length: this.hats.count }, (_, index) => ({
      texture: this.art.get(hatPath(index)),
      x,
      y: y - index * HAT_STEP,
      width: 44,
      height: 40,
      flip: 1,
      blood: 0xffd23f,
    }));
  }

  /** Starts the stagger and flinch that follow a hit. */
  hurt() {
    this.struck = true;
  }

  /** Sets the aura off like a flashbulb: a trick, or a rampage starting. */
  burst(amount: number) {
    this.flare = Math.max(this.flare, amount);
  }

  /** Plays a flourish for `seconds`: a whirl, or a furious little jig. */
  flourish(kind: Flourish, seconds: number) {
    this.act = { kind, left: seconds, span: seconds };
  }

  /** Hides the pony once it has been turned into giblets. */
  vanish(gone: boolean) {
    this.gone = gone;
    this.view.visible = !gone;
  }

  /** Eases the facing towards the side the pony kicks, the way of travel, or the dance's turn. */
  private turn(s: FuryState, time: number, dt: number, dancing: boolean) {
    const kicking = s.pony.aim === -1 ? 1 : -1;
    const target = s.phase === 'travel' ? 1 : kicking;
    const side = dancing ? danceSide(time) : target;
    this.facing += (side - this.facing) * Math.min(1, dt * 30);
    const facing = this.facing;
    const turn = Math.max(0.25, Math.abs(facing)) * Math.sign(facing || 1);
    this.view.scale.set(turn, 1);
  }

  /** Dresses the pony in the coat the level calls for. */
  private repaint(stop: number) {
    const coat = coatAt(stop);
    if (coat === this.coat) return;
    this.coat = coat;
    this.drawn.skin(composeSkin(this.rig, [coat]));
  }

  /** Eases the swagger in and out with the rampage, lets a burst die down and the coat soak up the level's blood. */
  private heat(s: FuryState, dt: number) {
    const raging = rampage(s) ? 1 : 0;
    this.swagger += (raging - this.swagger) * Math.min(1, dt * 5);
    this.flare = Math.max(0, this.flare - dt * 2.4);
    this.wet += (this.soak - this.wet) * Math.min(1, dt * 1.5);
  }

  /** What the rig's live layer reads at `time`: a jig while dancing, else the last kick. */
  private input(s: FuryState, time: number, dancing: boolean): PonyPoseInput {
    const pop = Math.max(0, Math.min(1, this.flare) - 0.5) * 0.24;
    return {
      time,
      kick: dancing ? jigKick(time) : s.pony.lastKick,
      hitAt: this.hitAt,
      rampage: rampage(s),
      swagger: this.swagger + pop / SWAGGER_GROWTH,
      cool: this.cool,
      lastHeart: s.pony.hearts === 1,
    };
  }

  /** Samples, layers and solves this frame's pose, draws it, and moves what follows the body. */
  private place(s: FuryState, time: number, dancing: boolean) {
    const whirl = this.act.kind === 'spin' && this.act.left > 0;
    const spin = whirl ? (1 - this.act.left / this.act.span) * Math.PI * 4 : 0;
    const stain = Math.min(1, this.wet) * 0.5;
    this.moves.sample(this.pose);
    this.layer(this.rig, this.pose, this.input(s, time, dancing));
    poseExtras(this.extras, this.pose, { spin, lift: this.flight.lift, stain });
    solveWorld(this.rig, this.pose, IDENTITY_AFFINE);
    this.drawn.apply(this.pose);
    const w = this.pose.world;
    const o = this.body;
    this.matrix.set(
      w[o] ?? 1,
      w[o + 1] ?? 0,
      w[o + 2] ?? 0,
      w[o + 3] ?? 1,
      w[o + 4] ?? 0,
      w[o + 5] ?? 0,
    );
    this.back.setFromMatrix(this.matrix);
    this.front.setFromMatrix(this.matrix);
  }

  /** Feeds the aura: embers for banked rage, plasma for a rampage. */
  private glow(s: FuryState, time: number, zoom: number) {
    const heat = Math.max(s.meter.rage, s.tape.length / 10);
    this.aura.update(time, heat, this.swagger, this.flare, zoom);
    if (this.aura.live === this.lit) return;
    this.lit = this.aura.live;
    this.view.filters = this.lit ? [this.aura.filter] : [];
  }

  /** While hits bounce off, outside a rampage, the pony stands see-through, easing there and back. */
  private mercy(s: FuryState, time: number, dt: number) {
    const shielded = time < s.pony.invuln && !rampage(s);
    const target = shielded ? MERCY_ALPHA : 1;
    this.view.alpha += (target - this.view.alpha) * Math.min(1, dt * 12);
  }

  /** The move events (PonyCue names) the last update's ticks raised, in order; none once the pony is gone. */
  get heard(): readonly RigEvent[] {
    return this.gone ? NO_EVENTS : this.moves.events;
  }

  /** Poses the pony for this frame at sim time `time`. `zoom` is screen pixels per world unit. */
  update(s: FuryState, time: number, dt: number, zoom: number) {
    if (this.gone) return;
    if (this.struck) this.hitAt = time;
    this.struck = false;
    this.act.left = Math.max(0, this.act.left - dt);
    const dancing = this.act.kind === 'dance' && this.act.left > 0;
    this.moves.update(s, this.hitAt);
    this.turn(s, time, dt, dancing);
    this.repaint(s.stop);
    this.heat(s, dt);
    this.flight.update(time, dt, this.swagger, s.phase === 'travel');
    this.place(s, time, dancing);
    const kicked = dancing ? jigKick(time).at : s.pony.lastKick.at;
    const kick = kickStrength(time, kicked);
    this.hats.wear(hatsWorn(s.tally.style));
    this.hats.update(time, dt, kick);
    const w = this.pose.world;
    const fliesAt = (w[this.body + 5] ?? 0) - FLIES_ABOVE;
    this.flies.update(
      time,
      (this.wet - 0.55) / 0.4,
      w[this.body + 4] ?? 0,
      fliesAt,
    );
    this.glow(s, time, zoom);
    this.mercy(s, time, dt);
  }
}
