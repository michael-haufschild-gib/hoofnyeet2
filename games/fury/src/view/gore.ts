import {
  Container,
  RenderTexture,
  Sprite,
  Texture,
  type Renderer,
} from 'pixi.js';
import type { Side } from '../sim/types/types';
import type { CommonArt, FuryArt } from './art';
import type { Remains } from './cast';
import { blanch } from './shaders/blanch';

const GRAVITY = 2300;
const MAX_BITS = 320;
/** Half the width of the stained ground strip, in world units. */
const STRIP = 900;
/** Texels per world unit in the stain texture. */
const DENSITY = 1.1;

const GIBS: readonly CommonArt[] = [
  'carnage/brain',
  'carnage/heart',
  'carnage/tooth',
  'carnage/sausage',
  'carnage/skin',
  'sprites/bone',
  'sprites/eye',
  'sprites/teeth',
];

interface Bit {
  sprite: Sprite;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  /** Ground height for this bit, so a pile has some depth. */
  floor: number;
  gib: boolean;
  color: number;
}

/** How a dead attacker leaves the stage. */
export type Exit = 'fling' | 'drive' | 'lens' | 'pop';

interface Corpse {
  sprite: Sprite;
  exit: Exit;
  vx: number;
  vy: number;
  spin: number;
  /** Seconds the body hangs at the point of impact before it leaves. */
  hold: number;
  age: number;
  blood: number;
  base: number;
}

/** Droplets, giblets, flying bodies and the stains they leave behind. */
export class Gore {
  private readonly bits: Bit[] = [];
  private readonly corpses: Corpse[] = [];
  private readonly layer: Container;
  private readonly art: FuryArt;
  private readonly renderer: Renderer;
  private readonly roll: () => number;
  private readonly stains: RenderTexture;
  private readonly strip: Sprite;
  private readonly stamp = new Sprite();
  private drop: Texture = Texture.WHITE;
  private splat: Texture = Texture.WHITE;
  /** 1 on Earth; less where bodies should take their time coming down. */
  gravity = 1;
  /** World units of sky above the ground, which is where bodies fly to. */
  sky = 320;
  /** Called when a body hits the camera, in world units. */
  onSmack: (x: number, y: number, blood: number) => void = () => {};

  constructor(
    layer: Container,
    floor: Container,
    art: FuryArt,
    renderer: Renderer,
    roll: () => number,
  ) {
    this.layer = layer;
    this.art = art;
    this.renderer = renderer;
    this.roll = roll;
    this.stains = RenderTexture.create({
      width: STRIP * 2 * DENSITY,
      height: 150 * DENSITY,
    });
    this.strip = new Sprite(this.stains);
    this.strip.position.set(-STRIP, -14);
    this.strip.scale.set(1 / DENSITY);
    this.strip.alpha = 0.88;
    floor.addChild(this.strip);
    this.stamp.anchor.set(0.5);
    this.drop = blanch(renderer, art.common('carnage/droplet'));
    this.splat = blanch(renderer, art.common('carnage/splat'));
  }

  private between(low: number, high: number) {
    return low + this.roll() * (high - low);
  }

  /** Leaves a puddle on the ground at a world position. */
  stain(x: number, depth: number, color: number, size: number) {
    if (Math.abs(x) > STRIP - 40) return;
    const stamp = this.stamp;
    stamp.texture = this.splat;
    stamp.tint = color;
    stamp.alpha = 0.8;
    stamp.scale.set(
      size * this.between(0.7, 1.2),
      size * this.between(0.5, 0.9),
    );
    stamp.rotation = this.between(-0.15, 0.15);
    stamp.position.set((x + STRIP) * DENSITY, (depth + 14) * DENSITY);
    this.renderer.render({
      container: stamp,
      target: this.stains,
      clear: false,
    });
  }

  private spawn(texture: Texture, x: number, y: number, color: number): Bit {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    this.layer.addChild(sprite);
    const bit = {
      sprite,
      vx: 0,
      vy: 0,
      spin: 0,
      life: 4,
      floor: this.between(0, 30),
      gib: false,
      color,
    };
    this.bits.push(bit);
    if (this.bits.length > MAX_BITS) this.bits.shift()?.sprite.destroy();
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

  /** Sends a dead attacker's sprite on its way out. */
  corpse(remains: Remains, exit: Exit, side: Side, power: number) {
    const sprite = new Sprite(remains.texture);
    sprite.anchor.set(0.5);
    sprite.position.set(remains.x, remains.y);
    sprite.width = remains.width * remains.flip;
    sprite.height = remains.height;
    this.layer.addChild(sprite);
    const drive = exit === 'drive';
    this.corpses.push({
      sprite,
      exit,
      vx: side * (drive ? 1500 : this.between(700, 1200) * power),
      vy: drive ? -90 : -this.between(520, 980) * power,
      spin: side * this.between(9, 20),
      hold: 0.05,
      age: 0,
      blood: remains.blood,
      base: Math.abs(sprite.scale.y),
    });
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

  private stepBit(bit: Bit, dt: number) {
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
    sprite.alpha = Math.min(1, bit.life * 2.5);
  }

  private stepLens(corpse: Corpse, dt: number) {
    const sprite = corpse.sprite;
    const k = Math.min(1, corpse.age / 0.3);
    // It leaves the fight at its own size and only swells once it is clear.
    const late = Math.max(0, (k - 0.35) / 0.65);
    const grow = corpse.base * (1 + late * late * 3.6);
    sprite.scale.set(Math.sign(sprite.scale.x) * grow, grow);
    sprite.alpha = 1 - 0.6 * late * late;
    sprite.x += (sprite.x * 0.5 - sprite.x) * Math.min(1, dt * 7);
    sprite.y += (-this.sky * 0.66 - sprite.y) * Math.min(1, dt * 16);
    sprite.rotation += corpse.spin * dt * 0.5;
    if (k < 1) return false;
    this.onSmack(sprite.x, sprite.y, corpse.blood);
    return true;
  }

  /** Moves one body; true once it has left and can be destroyed. */
  private stepCorpse(corpse: Corpse, dt: number) {
    const sprite = corpse.sprite;
    if (corpse.hold > 0) {
      corpse.hold -= dt;
      sprite.tint = 0xffd0d0;
      return false;
    }
    sprite.tint = 0xffffff;
    corpse.age += dt;
    if (corpse.exit === 'lens') return this.stepLens(corpse, dt);
    const pull = corpse.exit === 'drive' ? 500 : GRAVITY * 0.8;
    corpse.vy += pull * this.gravity * dt;
    sprite.x += corpse.vx * dt;
    sprite.y += corpse.vy * dt;
    sprite.rotation += corpse.spin * dt;
    if (this.roll() < dt * 26)
      this.spray(
        sprite.x,
        sprite.y,
        corpse.blood,
        1,
        Math.sign(corpse.vx) * -0.3,
      );
    return Math.abs(sprite.x) > 1400 || sprite.y > 260 || corpse.age > 2.4;
  }

  /** Advances every particle and body by `dt` seconds. */
  update(dt: number) {
    for (let i = this.bits.length - 1; i >= 0; i -= 1) {
      const bit = this.bits[i];
      if (!bit) continue;
      this.stepBit(bit, dt);
      if (bit.life > 0) continue;
      bit.sprite.destroy();
      this.bits.splice(i, 1);
    }
    for (let i = this.corpses.length - 1; i >= 0; i -= 1) {
      const corpse = this.corpses[i];
      if (!corpse || !this.stepCorpse(corpse, dt)) continue;
      corpse.sprite.destroy();
      this.corpses.splice(i, 1);
    }
  }

  /** Leaves the mess `dx` world units behind, as the track rolls on. */
  slide(dx: number) {
    if (dx === 0) return;
    this.strip.x -= dx;
    for (const bit of this.bits) bit.sprite.x -= dx;
  }

  /** Scrubs the floor and clears the air, for a change of world. */
  wipe() {
    for (const bit of this.bits.splice(0)) bit.sprite.destroy();
    for (const corpse of this.corpses.splice(0)) corpse.sprite.destroy();
    this.strip.x = -STRIP;
    this.renderer.render({
      container: new Container(),
      target: this.stains,
      clear: true,
    });
  }

  /** Frees the stain texture and the baked gore. */
  dispose() {
    this.stains.destroy(true);
    this.drop.destroy(true);
    this.splat.destroy(true);
  }
}
