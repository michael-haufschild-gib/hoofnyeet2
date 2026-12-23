import { Container, Graphics, Matrix, type Texture } from 'pixi.js';
import {
  type CapsPort,
  createScope,
} from '../../../../packages/core/src/index';
import {
  compileRig,
  composeSkin,
  createPose,
  POSE_STRIDE,
  type Rig,
  type RigEvent,
} from '../../../../packages/rig/src/index';
import { RigView } from '../../../../packages/rig-pixi/src/index';
import { coatAt } from '../content/coats';
import { PONY, PONY_BODY_Y, PONY_FRAMES } from '../rigs/pony';
import { ponyGround } from '../rigs/pony-ground';
import { ponyPoseLayer, type PonyPoseInput } from '../rigs/pony-layer';
import { rampage } from '../sim/combat/slay';
import type { FootMark } from '../sim/types/footwork';
import { STEP } from '../sim/tuning';
import type { FuryEvent, FuryState, Side } from '../sim/types/types';
import type { FuryArt } from './art';
import { Flies } from './gear/flies';
import { Flight } from './gear/flight';
import { HatTower } from './gear/hats';
import { PonyOutfit } from './outfit/wardrobe';
import { Backfire } from './pony/backfire';
import { type CoatPainter, PonyArt } from './pony/coats';
import { extraTargets, jigKick, kickStrength, poseExtras } from './pony/extras';
import { duckBelowPress } from './pony/duck';
import { PonyMoves } from './pony/moves';
import { PonyPortrait } from './pony/portrait';
import { Somersault } from './pony/somersault';
import { PonySpatter } from './pony/spatter';
import {
  CONTACT_LANE,
  CONTACT_TIME,
  PONY_LANE,
  HoofMark,
  StrikingHoof,
  winningDelay,
} from './pony/strike';
import { Aura } from './shaders/aura';
import type { FuryStage } from './stage';

/** What a gone pony's moves raise. */
const NO_EVENTS: readonly RigEvent[] = [];

/** A flourish the pony performs on top of its usual pose. */
export type Flourish = 'spin' | 'dance';

type Hurt = Extract<FuryEvent, { type: 'hurt' }>;
type Pin = Readonly<{ x: number; y: number }>;
type Jig = ReturnType<typeof jigKick>;
/** How far above the body's middle the flies circle, px. */
const FLIES_ABOVE = 27;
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

/** How far through the grid's current beat `time` is, from 0 to 1. */
export function beatPhase(s: FuryState, time: number) {
  const beats = (time - s.grid.zero) / s.grid.beat;
  return beats - Math.floor(beats);
}

/**
 * The double-barrelled pony, drawn by its rig (games/fury/src/rigs/pony.ts)
 * with @kiln/rig-pixi#RigView: the stance, act, upper body, special and
 * independent kicks of PonyMoves, with the flinch, swagger and dance
 * of games/fury/src/rigs/pony-layer.ts laid over them, then the whirl, the
 * jetpack and the stains. The coat is a skin of pictures baked once through
 * the palette pass when a painter is given; the hats ride the head socket;
 * wings and jetpack follow the body bone.
 */
export class PonyView {
  readonly view: Aura;
  /** Ground contact draws below the actors, outside the aura. */
  readonly shadow = new Graphics({ label: 'pony:shadow' })
    .ellipse(0, 0, 68, 12)
    .fill({ color: 0x281322, alpha: 0.08 })
    .ellipse(0, 0, 59, 9)
    .fill({ color: 0x21101a, alpha: 0.12 })
    .ellipse(0, 0, 48, 6)
    .fill({ color: 0x160b15, alpha: 0.15 });
  /** The pony rig, shared and read-only. */
  readonly rig = ponyRig();
  /** This frame's solved pose in the pony's own axes. */
  readonly pose = createPose(this.rig);
  private readonly drawn: RigView;
  private readonly portrait: PonyPortrait;
  private readonly spatter: PonySpatter;
  private readonly moves = new PonyMoves(this.rig);
  private readonly jump = new Somersault(this.rig);
  private readonly duck = duckBelowPress(this.rig);
  private readonly gag: Backfire;
  readonly outfit: PonyOutfit;
  private readonly feet: Record<Side, StrikingHoof>;
  private readonly marks = { [-1]: new HoofMark(), 1: new HoofMark() };
  private facing: Side = 1;
  private readonly layer = ponyPoseLayer(this.rig);
  private readonly solve = ponyGround(this.rig);
  private readonly extras = extraTargets(this.rig);
  private readonly body = (this.rig.boneIndex.get('body') ?? 0) * POSE_STRIDE;
  private readonly back = new Container({ label: 'pony:back' });
  private readonly front = new Container({ label: 'pony:front' });
  private readonly matrix = new Matrix();
  private hitSide: Side = 1;
  private hitAt: number | null = null;
  private gone = false;
  /** True while the level calls for sunglasses whatever the pony is doing. */
  cool = false;
  /** Reduced motion keeps the ordinary idle through the count and music. */
  motion: CapsPort['motion'] = 'full';
  private wet = 0;
  private readonly hats: HatTower;
  private readonly flight: Flight;
  private readonly flies = new Flies();
  /** The same leg textures dress the demolition double between fights. */
  readonly pictures: PonyArt;
  private flare = 0;
  private act: { kind: Flourish; startTick: number; span: number } | null =
    null;

  /**
   * The pony in `art`'s pictures. Its coats are baked with `painter`, the
   * page's render host; without one (the pose trace) every coat shows the
   * art as drawn.
   */
  constructor(art: FuryArt, painter?: CoatPainter, stage?: FuryStage) {
    const scope = createScope('pony');
    this.view = new Aura(painter ?? null, scope);
    this.pictures = new PonyArt(art, painter ?? null);
    this.drawn = new RigView(this.rig, this.pictures.frame, scope);
    this.portrait = new PonyPortrait(this.rig, this.drawn.view, this.pictures);
    this.spatter = new PonySpatter(art);
    this.feet = {
      [-1]: new StrikingHoof(-1, this.rig, this.pose, this.drawn.view, scope),
      1: new StrikingHoof(1, this.rig, this.pose, this.drawn.view, scope),
    };
    this.outfit = new PonyOutfit(this.rig, this.drawn.view, art);
    this.view.once('destroyed', () => scope.dispose());
    const drawn = this.drawn.view;
    this.gag = new Backfire(this.rig, drawn, art, stage?.world ?? drawn);
    this.hats = new HatTower(art, stage, painter);
    this.flight = new Flight(art);
    this.back.addChild(this.flight.farWing);
    this.front.addChild(this.flight.jetpack, this.flight.nearWing);
    this.drawn.socket('hats').addChild(this.hats.view);
    this.view.addChild(this.back, this.drawn.view, this.front, this.flies.view);
  }

  /** The hats as loose pictures, from where they sit, for when the head under them is gone. */
  looseHats() {
    return this.hats.loose(this.drawn.view, this.facing);
  }

  /** The torso centre in world units, for props rotating around the pony. */
  get bodyX() {
    return this.facing * (this.pose.world[this.body + 4] ?? 0);
  }

  /** Height of the torso centre relative to the lane, negative above the ground. */
  get bodyY() {
    return this.pose.world[this.body + 5] ?? PONY_BODY_Y;
  }

  /** Give the stage its rehearsal clock. A null mark hands the pony back to the bags. */
  perform(mark: FootMark | null, age: number) {
    this.moves.attacks.command.perform(mark, age);
  }

  /** Preserve contact in the opposite lane. Return true on the first buck of a twerk. */
  kick(s: FuryState, ev: Extract<FuryEvent, { type: 'kick' | 'super' }>) {
    this.marks[ev.side].interrupt(s.time, s.time - winningDelay(s));
    this.moves.attacks.kick(s, ev);
    this.portrait.buck(s.time);
    return this.gag.kick(s, ev);
  }

  /** A sideshow win gets its own little victory dance, even between two hoof taps. */
  celebrate(
    s: FuryState,
    ev: Extract<FuryEvent, { type: 'jackpot' | 'flip' }>,
  ) {
    this.portrait.take.win(s, ev);
  }

  /** The painted eye follows the solved head, including the instant mirror on a tap. */
  get eye() {
    return this.gone ? null : this.portrait.eye;
  }

  /** The planted heel on the impact clock, including a late first draw and the slowed knockout. */
  heelAt(side: Side, time: number): Pin | undefined {
    const mark = this.marks[side];
    return mark.heldAt(time) ? mark : undefined;
  }

  /** The original hip of this lane's hind leg, in the rig's own axes. */
  hip(side: Side): Pin {
    return this.feet[side === this.facing ? 1 : -1].hip;
  }

  /** Plant a shoe at this point on the victim. Keep the original tick's time as it deforms. */
  strike(
    side: Side,
    x: number,
    y: number,
    at: number,
    victim?: Container,
    plantedAt = at,
  ) {
    this.marks[side].strike(x, y, at, plantedAt);
    this.gag.plant(at);
    this.gag.spit.follow(side, x, y, at, victim);
  }

  /** Starts the stagger and flinch on the tick of a hit, away from the attacker. */
  hurt(s: FuryState, ev: Hurt, face?: Texture, pin?: Pin) {
    this.hitSide = ev.side;
    this.hitAt = s.time;
    this.spatter.sting(this.view, pin);
    this.gag.spit.catch(s, ev, face);
  }

  /** Launch away from the actual blow even when its flock fills both lanes. */
  deathKnock(): readonly [number, number] {
    return [-this.hitSide * 260, -460];
  }

  /** Sets the aura off like a flashbulb: a trick, or a rampage starting. */
  burst(amount: number) {
    this.flare = Math.max(this.flare, amount);
  }

  /** A hitch may consume several frames of a flourish before its first draw. */
  flourish(kind: Flourish, seconds: number, startTick: number) {
    this.act = { kind, startTick, span: seconds };
  }

  /** Hides the pony once it has been turned into giblets. */
  vanish(gone: boolean) {
    this.gone = gone;
    this.gag.clear();
    this.view.visible = !gone;
    this.shadow.visible = !gone;
  }

  /** Only distance above the track lightens the shadow. Swagger grows the contact patch with the pony. */
  private ground() {
    const big = 1 + this.flight.swagger * SWAGGER_GROWTH;
    const rise = PONY_BODY_Y * big - this.bodyY;
    const lift = Math.min(1, Math.max(0, rise / 88));
    this.shadow.position.set(this.bodyX, 1);
    this.shadow.scale.set(big * (1 - 0.32 * lift), big * (1 - 0.45 * lift));
    this.shadow.alpha = 1 - 0.61 * lift;
  }

  /** Dresses the pony in the coat the level calls for. */
  private repaint(stop: number) {
    const coat = coatAt(stop);
    if (!this.pictures.wear(coat)) return;
    this.drawn.skin(composeSkin(this.rig, [coat]));
    this.portrait.dress(coat);
    this.spatter.dress(this.drawn.view);
    this.outfit.button(this.portrait.fringe);
    this.feet[-1].dress();
    this.feet[1].dress();
  }

  /** Lets a burst die down and the coat soak up the level's blood. */
  private heat(s: FuryState, dt: number) {
    this.flare = Math.max(0, this.flare - dt * 2.4);
    const kills = s.tally.kills - s.checkpoint.tally.kills;
    const soak = Math.min(1, kills / 50);
    if (kills <= 0) this.wet = 0;
    else this.wet += (soak - this.wet) * Math.min(1, dt * 1.5);
  }

  /** Only the dance needs a procedural kick. Every real punch has its own track. */
  private input(s: FuryState, time: number, jig: Jig): PonyPoseInput {
    const pop = Math.max(0, Math.min(1, this.flare) - 0.5) * 0.24;
    const expressive = !!s.meter.special || this.moves.attacks.command.active;
    return {
      time,
      kick: jig,
      gather:
        !expressive && s.pony.queued[s.pony.aim]
          ? Math.min(1, 0.32 + (time - s.pony.aimedAt) * 10)
          : 0,
      hitAt: this.hitAt,
      hitSide: this.localHit(),
      rampage: !expressive && rampage(s),
      swagger: this.flight.swagger + pop / SWAGGER_GROWTH,
      cool: !expressive && this.cool,
      lastHeart: !expressive && s.pony.maxHearts > 1 && s.pony.hearts === 1,
    };
  }

  private seated(s: FuryState) {
    return this.moves.attacks.seated && s.meter.detonationTick === undefined;
  }

  /** Samples, layers and solves this frame's pose, draws it, and moves what follows the body. */
  private place(s: FuryState, time: number, jig: Jig, resting: boolean) {
    const spin =
      this.act?.kind === 'spin' && s.meter.detonationTick === undefined
        ? (((s.step - this.act.startTick) * STEP) / this.act.span) * Math.PI * 4
        : 0;
    this.moves.sample(this.pose);
    this.gag.pose(s, this.pose, time);
    const input = this.input(s, time, jig);
    this.layer(this.rig, this.pose, input);
    this.jump.pose(s, this.pose, this.facing);
    this.extras.countIn(this.pose, s, this.motion);
    this.portrait.take.stage(s, this.pose, time);
    this.portrait.keepTime(s, this.pose, this.moves, this.motion, !!this.act);
    // The face clock and physics trail must agree on the first gallop.
    const acting =
      this.act || this.moves.act || this.moves.attacks.command.active;
    if (resting && !acting && !this.pose.orderChanged) return;
    poseExtras(this.extras, this.pose, { spin, lift: this.flight.lift });
    this.moves.attacks.command.grip(this.pose, this.facing);
    this.solve(this.pose, this.duck(s, this.pose) || this.seated(s));
    this.plant(time - winningDelay(s));
    this.drawn.apply(this.pose);
    this.spatter.pose(this.wet, time - s.pony.lastKick.at);
    this.portrait.draw(s, this.pose, time, this.facing, this.flight.lift);
    this.gag.spit.draw(this.pose, time, this.facing);
    this.alignFlight();
    return input.kick?.at ?? s.pony.lastKick.at;
  }

  private alignFlight() {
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

  /** Read the incoming blow in the same axes as the neck and stagger tracks. */
  private localHit(): Side {
    return this.hitSide === this.facing ? 1 : -1;
  }

  /** Hips always face the last tap, including a miss. The cross kick belongs to the other hind foot. */
  private plant(time: number) {
    const face = this.facing;
    const rear = this.marks[face === 1 ? -1 : 1];
    const far = this.marks[face];
    // A held counter can land on the far side after the player has turned away.
    const split = rear.plantedAt - far.plantedAt <= CONTACT_TIME + 1e-7;
    const a = this.feet[-1].apply(this.pose, time, rear, face, split);
    const b = this.feet[1].apply(this.pose, time, far, face, split);
    if (!a) this.gag.whip(this.pose, this.feet[-1]);
    // The routine holds centre stage under the guard badge until a real heel lands.
    const stage = this.moves.attacks.command.active ? CONTACT_LANE : PONY_LANE;
    const hit = this.spatter.reel(time, this.hitAt, this.localHit());
    this.view.zIndex = a || b || hit ? CONTACT_LANE + 1 : stage;
  }

  private turn(s: FuryState, time: number, jig: Jig, press: Side | null) {
    const lead = this.moves.attacks.command.lead(s, press);
    if (s.phase === 'travel') this.facing = 1;
    else if (lead !== null) this.facing = lead === 1 ? -1 : 1;
    else this.facing = jig?.facing ?? this.portrait.take.watch(s, time);
    this.view.scale.x = this.facing;
  }

  /** A cool edge shows protection, including the brief cover against bosses during rampage. */
  private glow(s: FuryState, time: number, zoom: number) {
    const lift = 1 - this.flight.salute;
    const heat = Math.max(s.meter.rage, s.tape.length / 10) * lift;
    const mercy = s.pony.invuln - time;
    this.view.update(time, heat, this.flight.swagger, this.flare, zoom, mercy);
  }

  /** The move events (PonyCue names) the last update's ticks raised, in order; none once the pony is gone. */
  get heard(): readonly RigEvent[] {
    return this.gone ? NO_EVENTS : this.moves.events;
  }

  /** Poses the pony for this frame at sim time `time`. `zoom` is screen pixels per world unit. */
  update(
    s: FuryState,
    time: number,
    dt: number,
    zoom: number,
    press: Side | null = null,
    resting = false,
  ) {
    if (this.gone) return;
    if (this.act && (s.step - this.act.startTick) * STEP >= this.act.span)
      this.act = null;
    const jig =
      this.act?.kind === 'dance' ? jigKick(s, this.act.startTick, press) : null;
    this.turn(s, time, jig, press);
    this.moves.update(s, this.hitAt, this.localHit());
    this.repaint(s.stop);
    this.heat(s, dt);
    this.flight.update(time, dt, s);
    const stroke = this.place(s, time, jig, resting);
    if (stroke === undefined) return this.hats.update(s, time, dt, 0);
    const kick = kickStrength(time, stroke);
    this.ground();
    this.outfit.pose(s, this.pose, time, kick, this.gag.swivelAmount);
    this.hats.view.y = this.outfit.hatLift;
    this.hats.wear(s);
    this.hats.update(s, time, dt, kick);
    const w = this.pose.world;
    const fliesAt = (w[this.body + 5] ?? 0) - FLIES_ABOVE;
    const amount = (this.wet - 0.55) / 0.4;
    this.flies.update(time, amount, w[this.body + 4] ?? 0, fliesAt);
    this.glow(s, time, zoom);
  }
}
