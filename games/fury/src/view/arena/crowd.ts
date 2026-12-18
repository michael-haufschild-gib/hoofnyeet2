import { Container, Sprite, Texture } from 'pixi.js';
import type { RealmId } from '../../sim/content/realms';
import type { FuryArt } from '../art';
import { stained } from './litter';
import { bringsSign, Placards } from './placards';
import { TRACKSIDE } from './supporters';

/** The crowd stands a row back, so it is drawn this much smaller. */
const DEPTH = 0.78;
/** Distance between fans, in the crowd's own units. */
const SPACING = 128;
const RAIL = 1024;
const GRAVITY = 2600;

interface Fan {
  blood: number;
  color: number;
  /** Seconds until a fan knocked out of its seat climbs back. */
  out: number;
}

interface Flyer {
  sprite: Sprite;
  vx: number;
  vy: number;
  spin: number;
}

/** What the crowd does this frame. */
export interface CrowdFrame {
  time: number;
  dt: number;
  /** World units visible either side of the pony. */
  half: number;
  scroll: number;
  /** How far through the current beat the music is, 0..1. */
  phase: number;
}

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Spectators behind the fence. They bob to the music, do the wave for a good
 * kick, wear whatever sprays over them and get knocked flying by stray bodies.
 */
export class Crowd {
  readonly view = new Container();
  private readonly seats: Sprite[] = [];
  private readonly rails: Sprite[] = [];
  private readonly flyers: Flyer[] = [];
  private readonly fans = new Map<number, Fan>();
  private readonly stands = new Container();
  private readonly fence = new Container();
  private readonly air = new Container();
  private readonly placards = new Placards();
  private readonly art: FuryArt;
  private realm: RealmId = 'farm';
  private wave = { at: -9, x: 0 };
  private frenzy = 0;
  private first = 0;
  private scroll = 0;
  private clock = 0;

  constructor(art: FuryArt) {
    this.art = art;
    this.view.scale.set(DEPTH);
    this.view.addChild(this.stands, this.placards.view, this.fence, this.air);
  }

  /** Seats a new world's crowd behind a new fence. */
  setRealm(id: RealmId) {
    this.realm = id;
    this.fans.clear();
    // A resize can leave seats outside the next frame's loop. The previous
    // world's actor sheet is only kept alive through the sky transition.
    for (const seat of this.seats) {
      seat.visible = false;
      seat.texture = Texture.EMPTY;
    }
    for (const flyer of this.flyers) flyer.sprite.destroy();
    this.flyers.length = 0;
    this.placards.begin();
    this.placards.end();
    const rail = this.art.rail(id);
    for (const sprite of this.rails) sprite.texture = rail;
  }

  private fan(cell: number) {
    let fan = this.fans.get(cell);
    if (!fan) {
      fan = { blood: 0, color: 0xffffff, out: 0 };
      this.fans.set(cell, fan);
    }
    return fan;
  }

  private texture(cell: number) {
    const crowd = TRACKSIDE[this.realm].crowd;
    const who = crowd[Math.floor(hash(cell) * crowd.length)] ?? crowd[0];
    if (!who) return this.art.fan('cowFan');
    return 'fan' in who ? this.art.fan(who.fan) : this.art.actor(who.actor);
  }

  /** Starts a wave that spreads out from a world position. */
  cheer(x: number) {
    this.wave = { at: this.clock, x: x / DEPTH + this.scroll };
  }

  /** Sends the whole stand wild for a while. */
  rave(seconds: number) {
    this.frenzy = Math.max(this.frenzy, seconds);
  }

  /** Sprays the fans near a world position. */
  splash(x: number, color: number, amount: number) {
    const at = x / DEPTH + this.scroll;
    const from = Math.floor((at - 190) / SPACING);
    const to = Math.ceil((at + 190) / SPACING);
    for (let cell = from; cell <= to; cell += 1) {
      const reach = 1 - Math.abs(cell * SPACING - at) / 190;
      if (reach <= 0) continue;
      const fan = this.fan(cell);
      fan.blood = Math.min(0.85, fan.blood + amount * reach);
      fan.color = color;
    }
  }

  /** Blows every fan in view out of the stand. */
  flatten() {
    this.seats.forEach((seat, index) => {
      if (seat.visible) this.knock(seat.x * DEPTH, index % 2 === 0 ? 1 : -1);
    });
  }

  /** Knocks the fan nearest a world position out of the stand. */
  knock(x: number, dir: number) {
    const cell = Math.round((x / DEPTH + this.scroll) / SPACING);
    const fan = this.fan(cell);
    const seat = this.seats[cell - this.first];
    if (fan.out > 0 || !seat?.visible) return false;
    fan.out = 4;
    const sprite = new Sprite(seat.texture);
    sprite.anchor.set(0.5);
    sprite.setSize(seat.width, seat.height);
    sprite.position.set(seat.x, seat.y - seat.height / 2);
    sprite.tint = seat.tint;
    this.air.addChild(sprite);
    this.flyers.push({
      sprite,
      vx: dir * (260 + hash(cell + this.clock) * 500),
      vy: -(900 + hash(cell * 3 + this.clock) * 600),
      spin: dir * (8 + hash(cell * 7) * 10),
    });
    return true;
  }

  private hop(cell: number, x: number) {
    const t =
      (this.clock - this.wave.at - Math.abs(x - this.wave.x) / 2400) / 0.5;
    const wave = t > 0 && t < 1 ? Math.sin(Math.PI * t) * 34 : 0;
    const wild =
      this.frenzy > 0
        ? Math.abs(Math.sin(this.clock * 11 + cell * 1.7)) * 24
        : 0;
    return Math.max(wave, wild);
  }

  private seat(sprite: Sprite, cell: number, phase: number) {
    const fan = this.fans.get(cell);
    const out = fan?.out ?? 0;
    const texture = this.texture(cell);
    sprite.visible = out < 0.35 && texture.width > 1;
    if (!sprite.visible) return;
    sprite.texture = texture;
    const x = cell * SPACING;
    const tall = 76 + hash(cell + 9) * 22;
    const climb = out > 0 ? 1 - out / 0.35 : 1;
    const sway = Math.sin(this.clock * 3.2 + cell * 2.1);
    const bob = 2 - 2 * Math.cos((phase + hash(cell + 3)) * Math.PI * 2);
    sprite.setSize((tall * texture.width) / texture.height, tall * climb);
    sprite.position.set(x - this.scroll, -12 - bob - this.hop(cell, x));
    sprite.rotation = sway * 0.05;
    sprite.tint =
      fan && fan.blood > 0 ? stained(fan.color, fan.blood) : 0xffffff;
    if (out === 0 && bringsSign(cell)) this.placards.hold(cell, sprite);
  }

  private layFence(half: number) {
    const count = Math.ceil((half * 2) / RAIL) + 2;
    const rail = this.art.rail(this.realm);
    while (this.rails.length < count) {
      const sprite = new Sprite(rail);
      this.rails.push(sprite);
      this.fence.addChild(sprite);
    }
    const shift = ((this.scroll % RAIL) + RAIL) % RAIL;
    const first = -Math.ceil(half / RAIL) - 1;
    this.rails.forEach((sprite, index) => {
      sprite.visible = index < count;
      if (sprite.texture.width <= 1) sprite.texture = rail;
      sprite.setSize(RAIL + 1, 64);
      sprite.position.set((first + index) * RAIL - shift + RAIL, -59);
    });
  }

  private fly(dt: number) {
    for (let i = this.flyers.length - 1; i >= 0; i -= 1) {
      const flyer = this.flyers[i];
      if (!flyer) continue;
      flyer.vy += GRAVITY * dt;
      flyer.sprite.x += flyer.vx * dt;
      flyer.sprite.y += flyer.vy * dt;
      flyer.sprite.rotation += flyer.spin * dt;
      if (flyer.sprite.y < 500) continue;
      flyer.sprite.destroy();
      this.flyers.splice(i, 1);
    }
  }

  /** Poses every visible fan for this frame. */
  update(frame: CrowdFrame) {
    this.clock = frame.time;
    this.scroll = frame.scroll / DEPTH;
    this.frenzy = Math.max(0, this.frenzy - frame.dt);
    const half = frame.half / DEPTH + SPACING;
    this.first = Math.floor((this.scroll - half) / SPACING);
    const count = Math.ceil((half * 2) / SPACING) + 1;
    while (this.seats.length < count) {
      const sprite = new Sprite();
      sprite.anchor.set(0.5, 1);
      this.seats.push(sprite);
      this.stands.addChild(sprite);
    }
    this.placards.begin();
    this.seats.forEach((sprite, index) => {
      if (index < count) this.seat(sprite, this.first + index, frame.phase);
      else sprite.visible = false;
    });
    this.placards.end();
    for (const fan of this.fans.values())
      fan.out = Math.max(0, fan.out - frame.dt);
    this.layFence(half);
    this.fly(frame.dt);
  }
}
