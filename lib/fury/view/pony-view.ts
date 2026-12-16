import { Container, Sprite, type Filter, type Texture } from 'pixi.js';
import { LEG_HIPS, LEG_SIZE } from '../../game/art/geometry';
import { ponyPalette } from '../../game/effects/shaders/pony-palette';
import { coatAt } from '../gear/coats';
import { hatsWorn } from '../gear/rank';
import { furious } from '../slay';
import type { FuryState } from '../types';
import type { FaceId, FuryArt } from './art';
import { Flies } from './gear/flies';
import { Flight } from './gear/flight';
import { HatTower, hatPath } from './gear/hats';
import { Aura } from './shaders/aura';

/** A flourish the pony performs on top of its usual pose. */
export type Flourish = 'spin' | 'dance';

/** Height of the body's centre above the hooves when standing. */
const BODY_Y = -57;
/** Seconds a kick pose takes to settle back to standing. */
const KICK_TIME = 0.3;

const ORDER = [
  'tail',
  'backLeg1',
  'frontLeg1',
  'torso',
  'backLeg2',
  'frontLeg2',
  'head',
] as const;

type PartKey = (typeof ORDER)[number];

/** What a busy level leaves a coat looking like. */
const GORE = 0xc0283a;

/** Blends one colour `k` of the way to another. */
function blend(from: number, to: number, k: number) {
  const channel = (shift: number) => {
    const a = (from >> shift) & 255;
    const b = (to >> shift) & 255;
    return Math.round(a + (b - a) * k) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

function easeOut(k: number) {
  return 1 - (1 - k) * (1 - k) * (1 - k);
}

/** How far through the grid's current beat `time` is, from 0 to 1. */
export function beatPhase(s: FuryState, time: number) {
  const beats = (time - s.grid.zero) / s.grid.beat;
  return beats - Math.floor(beats);
}

/** Strength of the last kick's pose, 1 at impact and easing to 0. */
function kickPower(s: FuryState, time: number) {
  const since = time - s.pony.lastKick.at;
  if (since < 0 || since > KICK_TIME) return 0;
  if (since < 0.07) return 1;
  return 1 - easeOut((since - 0.07) / (KICK_TIME - 0.07));
}

/** The double-barrelled pony: seven sprites posed procedurally every frame. */
export class PonyView {
  readonly view = new Container();
  private readonly rig = new Container();
  private readonly parts = new Map<PartKey, Sprite>();
  private facing = 1;
  private readonly art: FuryArt;
  /** Seconds of flinch left after a hit. */
  private flinch = 0;
  private gone = false;
  /** True while the level calls for sunglasses whatever the pony is doing. */
  cool = false;
  /** 0..1: how much of this level's blood the pony is wearing by now. */
  soak = 0;
  private wet = 0;
  private readonly aura = new Aura();
  private readonly hats: HatTower;
  private readonly flight: Flight;
  private readonly flies = new Flies();
  private lit = false;
  private coat = 'buttercup';
  private dye: Filter | null = null;
  /** 0..1: how far the pony has eased into its rampage swagger. */
  private swagger = 0;
  private flare = 0;
  private act: { kind: Flourish; left: number; span: number } = {
    kind: 'spin',
    left: 0,
    span: 1,
  };

  constructor(art: FuryArt) {
    this.art = art;
    this.hats = new HatTower(art);
    this.flight = new Flight(art);
    this.rig.addChild(this.flight.farWing);
    for (const key of ORDER) {
      const leg = key.includes('Leg');
      const sprite = new Sprite(this.texture(key));
      sprite.anchor.set(0.5, leg ? LEG_SIZE.anchorY : 0.5);
      if (key.endsWith('Leg1')) sprite.tint = 0xc6bca5;
      this.parts.set(key, sprite);
      this.rig.addChild(sprite);
    }
    const { nearWing, jetpack } = this.flight;
    this.rig.addChild(jetpack, nearWing, this.hats.view);
    this.view.addChild(this.rig, this.flies.view);
  }

  /** The hats as loose pictures, for when the head under them is gone. */
  looseHats() {
    return Array.from({ length: this.hats.count }, (_, index) => ({
      texture: this.art.get(hatPath(index)),
      x: 40 * Math.sign(this.facing || 1),
      y: -140 - index * 15,
      width: 44,
      height: 40,
      flip: 1,
      blood: 0xffd23f,
    }));
  }

  private texture(key: PartKey): Texture {
    if (key.includes('Leg')) return this.art.common('sprites/straightLeg');
    if (key === 'tail') return this.art.common('sprites/tail');
    if (key === 'torso') return this.art.common('sprites/torso');
    return this.art.common('sprites/head');
  }

  private place(key: PartKey, x: number, y: number, w: number, h: number) {
    const sprite = this.parts.get(key);
    if (!sprite) return undefined;
    sprite.position.set(x, y);
    sprite.width = w;
    sprite.height = h;
    return sprite;
  }

  /** Starts the flinch that follows a hit. */
  hurt() {
    this.flinch = 0.45;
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

  private face(s: FuryState, time: number, kick: number): FaceId | null {
    if (this.flinch > 0) return 'singed';
    if (furious(s)) return 'shades';
    const whiffed = s.pony.lastKick.grade === 'whiff';
    if (whiffed && time - s.pony.lastKick.at < 0.5) return 'wail';
    if (this.cool) return 'shades';
    if (kick > 0 && s.pony.lastKick.grade === 'perfect') return 'grin';
    if (s.pony.hearts === 1) return 'spring';
    return null;
  }

  private poseHead(s: FuryState, time: number, kick: number) {
    const face = this.face(s, time, kick);
    const head = this.place('head', 47, -27 - kick * 4, face ? 86 : 71, 87);
    if (!head) return;
    const angry = !face && kick > 0;
    if (face) head.texture = this.art.face(face);
    else if (angry) head.texture = this.art.common('sprites/offended-head');
    else head.texture = this.art.common('sprites/head');
    if (angry) head.height = 66;
    head.rotation = -kick * 0.25 + Math.sin(time * 2.1) * 0.03;
    this.hats.view.position.set(head.x - 6, head.y - 30);
    this.hats.view.rotation = head.rotation;
  }

  private poseLegs(kick: number, high: number, time: number) {
    const reach = 1.5 - high * 0.45;
    LEG_HIPS.forEach((hip, index) => {
      const leg = this.place(
        hip.key,
        hip.x,
        hip.y,
        LEG_SIZE.width,
        LEG_SIZE.height,
      );
      if (!leg) return;
      const back = index < 2;
      const shuffle = Math.sin(time * 5 + index * 1.7) * 0.04;
      const lag = back && index === 1 ? Math.max(0, kick - 0.08) : kick;
      leg.rotation = back ? lag * reach + shuffle : -kick * 0.55 + shuffle;
      leg.height = LEG_SIZE.height * (back ? 1 + lag * 0.28 : 1);
    });
  }

  private turn(s: FuryState, time: number, dt: number, dancing: boolean) {
    const kicking = s.pony.aim === -1 ? 1 : -1;
    const target = s.phase === 'travel' ? 1 : kicking;
    this.facing += (target - this.facing) * Math.min(1, dt * 30);
    const jig = Math.sin(time * 38) < 0 ? -1 : 1;
    const facing = dancing ? jig : this.facing;
    const turn = Math.max(0.25, Math.abs(facing)) * Math.sign(facing || 1);
    this.view.scale.set(turn, 1);
  }

  private poseBody(kick: number, high: number, pulse: number) {
    const pop = Math.max(0, Math.min(1, this.flare) - 0.5) * 0.24;
    const big = 1 + this.swagger * 0.2 + pop;
    const reel = this.flinch > 0 ? -0.3 * (this.flinch / 0.45) : 0;
    const whirl = this.act.kind === 'spin' && this.act.left > 0;
    const spun = whirl ? (1 - this.act.left / this.act.span) * Math.PI * 4 : 0;
    const lift = this.flight.lift;
    this.rig.rotation = kick * (0.5 + high * 0.35) + reel + spun - lift * 0.14;
    this.rig.position.set(
      -kick * 14,
      (BODY_Y - kick * 16) * big + pulse * 3 - lift * 46,
    );
    this.rig.scale.set((1 + pulse * 0.03) * big, (1 - pulse * 0.05) * big);
  }

  /** Stains the coat a little redder with every kill, and less when hosed. */
  private stain(dt: number) {
    this.wet += (this.soak - this.wet) * Math.min(1, dt * 1.5);
    const k = Math.min(1, this.wet) * 0.5;
    for (const [key, part] of this.parts)
      part.tint = key.endsWith('Leg1')
        ? blend(0xc6bca5, 0x8a1422, k)
        : blend(0xffffff, GORE, k);
  }

  /** Repaints the pony when the level calls for a different coat. */
  private repaint(stop: number) {
    const coat = coatAt(stop);
    if (coat === this.coat) return;
    this.coat = coat;
    this.dye?.destroy();
    this.dye = coat === 'buttercup' ? null : ponyPalette(coat);
    if (this.dye) this.dye.resolution = 'inherit';
    for (const part of this.parts.values())
      part.filters = this.dye ? [this.dye] : [];
  }

  /** Feeds the aura: embers for banked rage, plasma for a rampage. */
  private glow(s: FuryState, time: number, dt: number, zoom: number) {
    const raging = furious(s) ? 1 : 0;
    this.swagger += (raging - this.swagger) * Math.min(1, dt * 5);
    this.flare = Math.max(0, this.flare - dt * 2.4);
    const heat = Math.max(s.fury.rage, s.tape.length / 10);
    this.aura.update(time, heat, this.swagger, this.flare, zoom);
    if (this.aura.live === this.lit) return;
    this.lit = this.aura.live;
    this.view.filters = this.lit ? [this.aura.filter] : [];
  }

  /** Poses the rig for this frame. `zoom` is screen pixels per world unit. */
  update(s: FuryState, time: number, dt: number, zoom: number) {
    if (this.gone) return;
    this.flinch = Math.max(0, this.flinch - dt);
    this.act.left = Math.max(0, this.act.left - dt);
    const dancing = this.act.kind === 'dance' && this.act.left > 0;
    const kick = dancing ? Math.abs(Math.sin(time * 19)) : kickPower(s, time);
    const high = Math.min(1, s.pony.lastKick.y / 160);
    this.turn(s, time, dt, dancing);
    this.poseBody(kick, high, Math.exp(-beatPhase(s, time) * 5));
    const tail = this.place('tail', -63, -1, 43, 65);
    if (tail) tail.rotation = Math.sin(time * 3.1) * 0.18 - kick * 0.9;
    this.place('torso', 0, 0, 108, 75);
    this.poseLegs(kick, high, time);
    this.poseHead(s, time, kick);
    this.repaint(s.stop);
    this.stain(dt);
    this.flies.update(time, (this.wet - 0.55) / 0.4);
    this.hats.wear(hatsWorn(s.tally.style));
    this.hats.update(time, dt, kick);
    this.flight.update(time, dt, this.swagger, s.phase === 'travel');
    this.glow(s, time, dt, zoom);
    const blink = time < s.pony.invuln && !furious(s);
    const mercy = blink && Math.floor(time * 16) % 2 === 0;
    this.view.alpha = mercy ? 0.45 : 1;
  }
}
