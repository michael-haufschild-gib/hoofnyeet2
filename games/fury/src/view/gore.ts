import {
  Container,
  isMobile,
  type PointData,
  type Sprite,
  type Texture,
} from 'pixi.js';
import * as physics from '../../../../packages/physics/src/index';
import type {
  GpuScope,
  RenderHost,
} from '../../../../packages/render/src/index';
import { STEP } from '../sim/tuning';
import type { Side } from '../sim/types/types';
import { GIBS, type FuryArt } from './art';
import { Offal } from './offal/burst';
import { StainStrip } from './offal/stains';
import { flingBit, flungActor, flyToGlass, partDroplets } from './players/fall';
import type { Bit, Corpse, Exit, Remains } from './players/fall';
import type { Flung } from './pony/tumble';
import { CONTACT_LANE } from './pony/strike';
import { GoreWorld } from './pony/ragdoll';
import { particleInSight, type Layout } from './stage';
import { flyOutfield } from './riders/outfield';
import { blanch } from './shaders/blanch';

const GRAVITY = 2300;
const MAX_BITS = 320;
/** Seconds a flung body tumbles in the physics world, the last FADE of them fading. */
const TUMBLE_LIFE = 3.4;
const FADE = 0.5;
/** Physics steps a flung body hangs where it was hit: 0.05 s, as the hold. */
const HOLD_STEPS = 3;
/** What the dead pony's stumps bleed. */
const PONY_BLOOD = 0xc81e2e;

/** What the gore draws its stains with: the page's render host, whose level scope keeps the stain canvas and the blanched blood. */
type GoreHost = Pick<RenderHost, 'renderer' | 'passes' | 'scope'>;

/** The label of a dead attacker's sprite once its body is flung into the physics world. */
export const TUMBLING = 'tumbling';

/**
 * Droplets, giblets, flying bodies and the stains they leave behind. Once
 * Rapier has loaded (when the level is built, never on the title), flung
 * bodies tumble in a GoreWorld, each labelled TUMBLING, and the dead pony
 * falls apart in it. Until then they fly as pictures. The session keeps
 * any load failure and tries again next level.
 */
export class Gore {
  /** Spacing between organ gags belongs to one attempt. */
  offal = new Offal();
  /** Behind the belly and its guard, ahead of a rebounding target. */
  readonly backspray = new Container({ label: 'flight spray', zIndex: 6.25 });
  /** A fresh spray bursts in front of the victim and under the boot. */
  readonly heelSpray = new Container({
    label: 'heel spray',
    zIndex: CONTACT_LANE + 0.25,
  });
  private readonly bits: Bit[] = [];
  private readonly spare: Bit[] = [];
  private readonly corpses: Corpse[] = [];
  private physics: physics.PhysicsLoader | null = null;
  private tumble: GoreWorld | null = null;
  private readonly layer: Container;
  private readonly art: FuryArt;
  private readonly scope: GpuScope;
  private readonly roll: () => number;
  readonly stains: StainStrip;
  private readonly drop: Texture;
  /** 1 on Earth; less where bodies should take their time coming down. */
  gravity = 1;
  /** World units of sky above the ground, which is where bodies fly to. */
  private sky = 320;
  /** Called when a body hits the camera, in world units. */
  onSmack: (x: number, y: number, blood: number) => void = () => {};

  constructor(
    layer: Container,
    floor: Container,
    art: FuryArt,
    host: GoreHost,
    roll: () => number,
  ) {
    this.layer = layer;
    this.art = art;
    this.roll = roll;
    this.scope = host.scope('level').child('gore');
    this.drop = blanch(host, this.scope, art.common('carnage/droplet'));
    const splat = blanch(host, this.scope, art.common('carnage/splat'));
    this.stains = new StainStrip(host, this.scope, splat);
    floor.addChild(this.stains.view);
  }

  /** Share the already loaded engine across worlds and retries. */
  prepare(loader: physics.PhysicsLoader) {
    this.physics = loader;
  }

  /** The physics world once Rapier has loaded, made for this world's gravity at first use. */
  world(): GoreWorld | null {
    if (this.tumble !== null || this.physics === null) return this.tumble;
    this.tumble = new GoreWorld(
      this.physics,
      GRAVITY * this.gravity,
      physics.bodyBudget(isMobile.any ? 'mobile' : 'desktop', 0),
      (x, y, side) => this.spray(x, y, PONY_BLOOD, 1, side * 0.6, 0.55),
    );
    return this.tumble;
  }

  private between(low: number, high: number) {
    return low + this.roll() * (high - low);
  }

  /** Leaves a puddle on the ground at a world position. */
  stain(x: number, depth: number, color: number, size: number) {
    const stamp = this.stains.place(x, depth, color);
    if (!stamp) return;
    stamp.scale.set(
      size * this.between(0.7, 1.2),
      size * this.between(0.5, 0.9),
    );
    stamp.rotation = this.between(-0.15, 0.15);
  }

  private spawn(texture: Texture, x: number, y: number, color: number): Bit {
    // A single Vortex can exceed MAX_BITS before the next draw. The
    // oldest still leaves first, but lends its sprite to the newest.
    const spare =
      this.bits.length === MAX_BITS ? this.bits.shift() : this.spare.pop();
    const floor = this.between(0, 30);
    const bit = flingBit(this.layer, texture, x, y, color, floor, spare);
    this.bits.push(bit);
    return bit;
  }

  /** Sprays droplets from a point; `dir` leans them and `power` scales speed. */
  spray(
    x: number,
    y: number,
    color: number,
    count: number,
    dir: number,
    power = 1,
  ) {
    for (let i = 0; i < count; i += 1) {
      const bit = this.spawn(this.drop, x, y, color);
      const angle = this.between(-2.7, -0.4);
      const speed = this.between(260, 980) * power;
      bit.vx = Math.cos(angle) * speed * 0.8 + dir * this.between(120, 620);
      bit.vy = Math.sin(angle) * speed;
      bit.sprite.tint = color;
      bit.sprite.scale.set(this.between(0.18, 0.5));
    }
  }

  /** Throws a few organs out of a point. */
  giblets(x: number, y: number, color: number, count: number, dir: number) {
    for (let i = 0; i < count; i += 1) {
      const name =
        GIBS[Math.floor(this.roll() * GIBS.length)] ?? 'carnage/brain';
      const bit = this.spawn(this.art.common(name), x, y, color);
      bit.gib = true;
      bit.vx = dir * this.between(80, 700) + this.between(-220, 220);
      bit.vy = -this.between(420, 1150);
      bit.spin = this.between(-14, 14);
      const size = this.between(24, 40);
      bit.sprite.scale.set(size / Math.max(1, bit.sprite.texture.height));
    }
  }

  /** A sweep lifts the ivory without taking the rest of the gore. */
  liftTeeth() {
    const loose: Sprite[] = [];
    const tooth = this.art.common('carnage/tooth');
    const teeth = this.art.common('sprites/teeth');
    for (let i = this.bits.length - 1; i >= 0 && loose.length < 9; i--) {
      const sprite = this.bits[i]?.sprite;
      if (
        !sprite?.visible ||
        (sprite.texture !== tooth && sprite.texture !== teeth)
      )
        continue;
      this.bits.splice(i, 1);
      loose.push(sprite);
    }
    return loose;
  }

  /** Sends a dead attacker's sprite on its way out; a flung one tumbles as a body once physics has loaded. */
  corpse(remains: Remains, exit: Exit, side: Side, power: number) {
    const sprite = this.layer.addChild(flungActor(remains));
    const drive = exit === 'drive';
    const vx = side * (drive ? 1500 : this.between(700, 1200) * power);
    const vy = drive ? -90 : -this.between(520, 980) * power;
    const spin = side * this.between(9, 20);
    const world = exit === 'fling' ? this.world() : null;
    const w = Math.max(8, remains.width * 0.6);
    const h = Math.max(8, remains.height * 0.8);
    const { x, y } = remains;
    const flung = world?.fling(
      { x, y, w, h, vx: vx * 0.6, vy, spin },
      remains.struck ? 0 : HOLD_STEPS,
    );
    if (flung !== undefined) sprite.label = TUMBLING;
    const body: Corpse = {
      sprite,
      margin: Math.max(remains.height, remains.width) * 1.5 + 24,
      angle: sprite.rotation,
      player: remains.player,
      exit: flung === undefined ? exit : 'tumble',
      flung: flung ?? null,
      vx,
      vy,
      spin,
      hold: remains.struck ? 0 : 0.05,
      age: 0,
      blood: remains.blood,
      base: Math.abs(sprite.scale.y),
    };
    this.corpses.push(body);
    return body;
  }

  private landBit(bit: Bit) {
    const sprite = bit.sprite;
    sprite.y = bit.floor;
    if (!bit.gib) {
      if (this.roll() < 0.3) this.stain(sprite.x, bit.floor, bit.color, 0.3);
      bit.life = 0;
      return;
    }
    if (Math.abs(bit.vy) > 240) this.stain(sprite.x, bit.floor, bit.color, 0.4);
    bit.vy = Math.abs(bit.vy) < 150 ? 0 : -bit.vy * 0.42;
    bit.vx *= 0.62;
    bit.spin *= 0.5;
    bit.life = Math.min(bit.life, 2.6);
  }

  private stepBit(bit: Bit, dt: number, layout: Layout) {
    const sprite = bit.sprite;
    bit.life -= dt;
    const resting = bit.gib && bit.vy === 0 && sprite.y >= bit.floor;
    if (!resting) {
      bit.vy += GRAVITY * this.gravity * dt;
      sprite.x += bit.vx * dt;
      sprite.y += bit.vy * dt;
      sprite.rotation = bit.gib
        ? sprite.rotation + bit.spin * dt
        : Math.atan2(bit.vy, bit.vx) - Math.PI / 2;
      if (sprite.y >= bit.floor && bit.vy > 0) this.landBit(bit);
    }
    // Hidden droplets can still stain the track or fall back into view.
    const size = Math.max(sprite.width, sprite.height);
    sprite.visible = particleInSight(layout, sprite.x, sprite.y, size);
    sprite.alpha = Math.min(1, bit.life * 2.5);
  }

  private stepLens(corpse: Corpse, dt: number, span: number) {
    if (!flyToGlass(corpse, dt, span, this.sky)) return false;
    this.onSmack(corpse.sprite.x, corpse.sprite.y, corpse.blood);
    return true;
  }

  /** Keep real bounces, then splat on the spot where the last one dies out. */
  private stepTumble(corpse: Corpse, flung: Flung, dt: number) {
    if (flung.state === 'held') return false;
    if (flung.state === 'frozen') return true;
    const sprite = corpse.sprite;
    const [x0 = 0, y0 = 0, a0 = 0, x1 = 0, y1 = 0, a1 = 0] = flung.at;
    const k = this.tumble?.alpha ?? 0;
    sprite.position.set(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
    sprite.rotation = corpse.angle + a0 + (a1 - a0) * k;
    if (flung.still >= 4) {
      this.stain(sprite.x, 6, corpse.blood, 0.89);
      this.spray(sprite.x, sprite.y, corpse.blood, 7, 0, 0.41);
      this.giblets(sprite.x, sprite.y, corpse.blood, 1, 0);
      return true;
    }
    sprite.alpha = Math.min(1, (TUMBLE_LIFE - corpse.age) / FADE);
    if (Math.abs(y1 - y0) > 8) this.trail(corpse, x1 - x0, dt);
    return corpse.age > TUMBLE_LIFE;
  }

  /** Drips blood behind a flying body, leaning against `way`, its way of travel. */
  private trail(corpse: Corpse, way: number, dt: number) {
    const { x, y } = corpse.sprite;
    if (this.roll() < dt * 26)
      this.spray(x, y, corpse.blood, 1, Math.sign(way) * -0.3);
  }

  /** Moves one body; true once it has left and can be destroyed. */
  private stepCorpse(corpse: Corpse, dt: number, span: number) {
    const sprite = corpse.sprite;
    if (corpse.hold > 0) {
      corpse.hold -= dt;
      sprite.tint = 0xffd0d0;
      return false;
    }
    sprite.tint = 0xffffff;
    corpse.age += dt;
    if (corpse.exit !== 'lens' && Math.abs(sprite.x) > span + corpse.margin)
      return true;
    // One startled scramble winds down as it tumbles. No walking on its side.
    if (corpse.age <= 0.58 && !corpse.flung?.still)
      corpse.player?.tumble(corpse.age, corpse.exit === 'drive');
    if (corpse.flung !== null) return this.stepTumble(corpse, corpse.flung, dt);
    if (corpse.exit === 'lens') return this.stepLens(corpse, dt, span);
    if (corpse.drive) {
      const landed = flyOutfield(corpse, corpse.drive, dt, span);
      this.trail(corpse, corpse.vx, dt);
      return landed;
    }
    const pull = corpse.exit === 'drive' ? 500 : GRAVITY * 0.8;
    corpse.vy += pull * this.gravity * dt;
    sprite.x += corpse.vx * dt;
    sprite.y += corpse.vy * dt;
    sprite.rotation += corpse.spin * dt;
    this.trail(corpse, corpse.vx, dt);
    return sprite.y > 260 || corpse.age > 2.4;
  }

  // The pool lends its oldest sprite first. Keep that order without shifting
  // later survivors again for every drop that lands in the same frame.
  private compactBits(gap: number, end: number) {
    for (let i = gap + 1; i < end; i += 1) {
      const bit = this.bits[i];
      if (bit && bit.life > 0) this.bits[gap++] = bit;
    }
    this.bits.length = gap;
  }

  /** Advances every particle and body by `dt` seconds, and the physics world a step for every STEP_TICKS sim ticks in them. */
  update(dt: number, layout: Layout) {
    this.sky = layout.ground / layout.zoom;
    this.tumble?.advance(Math.round(dt / STEP));
    // Newest first fixes the order of stain rolls and spare sprite reuse.
    let end = this.bits.length;
    let gap = end;
    for (let i = end - 1; i >= 0; i -= 1) {
      const bit = this.bits[i];
      if (!bit) continue;
      this.stepBit(bit, dt, layout);
      if (bit.life > 0) continue;
      if (i === end - 1) end = i;
      gap = i;
      this.park(bit);
    }
    if (gap < this.bits.length) this.compactBits(gap, end);
    this.flyingBodies(dt, layout.span);
  }

  /** A flying body can still shed drops that must pass behind the moving eye. */
  get airborne() {
    return this.bits.length > 0 || this.corpses.length > 0;
  }

  /** A droplet can clear the heel and cross the face later in its flight. */
  partSpray(
    eye: PointData | null,
    jumpY?: number,
    left?: PointData,
    right?: PointData,
  ) {
    if (!eye) return;
    const { bits, backspray, heelSpray } = this;
    partDroplets(bits, backspray, heelSpray, eye, jumpY, left, right);
  }

  private flyingBodies(dt: number, span: number) {
    for (let i = this.corpses.length - 1; i >= 0; i -= 1) {
      const corpse = this.corpses[i];
      if (!corpse || !this.stepCorpse(corpse, dt, span)) continue;
      if (corpse.flung) this.tumble?.drop(corpse.flung);
      if (corpse.catch) corpse.catch(corpse);
      else corpse.sprite.destroy();
      this.corpses.splice(i, 1);
    }
  }

  /** Leaves the mess `dx` world units behind, as the track rolls on. */
  slide(dx: number) {
    if (dx === 0) return;
    this.stains.view.x -= dx;
    for (const bit of this.bits) bit.sprite.x -= dx;
  }

  private park(bit: Bit) {
    bit.sprite.removeFromParent();
    this.spare.push(bit);
  }

  private clearBits(travel = false) {
    for (const bit of this.bits) this.park(bit);
    this.bits.length = 0;
    if (travel) return;
    for (const bit of this.spare) bit.sprite.destroy();
    this.spare.length = 0;
  }

  /** Scrubs the floor and clears the air, for a change of world, whose gravity the next physics world takes. */
  wipe(mode: 'travel' | 'reset' = 'reset') {
    this.offal = new Offal();
    this.clearBits(mode === 'travel');
    for (const corpse of this.corpses.splice(0)) corpse.sprite.destroy();
    this.tumble?.free();
    this.tumble = null;
    this.stains.wipe();
  }

  /** Frees the stain texture, the baked gore and the physics world. */
  dispose() {
    this.clearBits();
    this.tumble?.free();
    this.tumble = null;
    this.stains.dispose();
    this.scope.dispose();
  }
}
