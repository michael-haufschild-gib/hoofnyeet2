import { Container, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { RealmId } from '../../sim/content/realms';
import type { Side } from '../../sim/types/types';
import { fenceRecoil } from './stands/seating';
import type { FuryArt } from '../art';
import { Placards } from './placards';
import { AudienceFaces, seatVariation, Spectator } from './stands/acting';
import { TRACKSIDE } from './supporters';

/** The crowd stands a row back, so it is drawn this much smaller. */
const DEPTH = 0.78;
/** Distance between fans, in the crowd's own units. */
const SPACING = 128;
const RAIL = 1024;
const GRAVITY = 2600;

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
  /** How far stray bodies can hit fans beyond the screen. */
  half: number;
  /** World units visible either side of the pony, including camera movement. */
  edge: number;
  scroll: number;
  /** How far through the current beat the music is, 0..1. */
  phase: number;
}

/** Spectators behind the fence. Stray bodies leave a gap in the chorus. */
export class Crowd {
  readonly view = new Container();
  private readonly seats: Sprite[] = [];
  private readonly rails: Sprite[] = [];
  private readonly flyers: Flyer[] = [];
  private readonly fans = new Map<number, Spectator>();
  private readonly stands = new Container();
  private readonly fence = new Container();
  private readonly air = new Container();
  private readonly faces = new AudienceFaces();
  private readonly placards = new Placards();
  private readonly art: FuryArt;
  private realm: RealmId = 'farm';
  private rail = Texture.EMPTY;
  private rattle = -9;
  private struck = 0;
  private frenzy = 0;
  private first = 0;
  private scroll = 0;
  private clock = 0;
  private edge = 0;
  private fall = -9;
  private strain = 0;
  private bow = 0;
  private readonly whipped: Record<Side, number> = { [-1]: -9, 1: -9 };

  constructor(art: FuryArt) {
    this.art = art;
    this.view.scale.set(DEPTH);
    this.view.addChild(
      this.stands,
      this.faces.view,
      this.placards.view,
      this.fence,
      this.air,
    );
  }

  /** Seats a new world's crowd behind a new fence. */
  setRealm(id: RealmId) {
    this.realm = id;
    this.fans.clear();
    this.frenzy = 0;
    this.rattle = -9;
    this.fall = -9;
    this.strain = 0;
    this.bow = 0;
    this.whipped[-1] = -9;
    this.whipped[1] = -9;
    // A resize can leave seats outside the next frame's loop. The previous
    // world's actor sheet is only kept alive through the sky transition.
    for (const seat of this.seats) {
      seat.visible = false;
      seat.texture = Texture.EMPTY;
    }
    for (const flyer of this.flyers) {
      flyer.sprite.visible = false;
      flyer.sprite.texture = Texture.EMPTY;
    }
    this.faces.clear();
    this.placards.setRealm(id);
    this.rail = this.art.rail(id);
    for (const sprite of this.rails) sprite.texture = this.rail;
  }

  private fan(cell: number) {
    const known = this.fans.get(cell);
    if (known) return known;
    const crowd = TRACKSIDE[this.realm].crowd;
    const who = crowd[Math.floor(seatVariation(cell) * crowd.length)];
    const fan = new Spectator(
      this.art,
      cell,
      who ?? { fan: 'cowFan' },
      this.realm === 'morgue',
    );
    this.fans.set(cell, fan);
    return fan;
  }

  /** Starts a wave that spreads out from a world position. */
  cheer(x: number) {
    const at = x / DEPTH + this.scroll;
    for (let i = 0; i < this.seats.length; i++) {
      if (!this.seats[i]?.visible) continue;
      const cell = this.first + i;
      this.fan(cell).cheer(this.clock, at - cell * SPACING);
    }
  }

  /** Sends the whole stand wild for a while. */
  rave(seconds: number) {
    this.frenzy = Math.max(this.frenzy, seconds);
  }

  /** The fans pull back against the loaded fence just before it gives way. */
  brace(amount: number) {
    this.bow = amount;
  }

  /** Even an empty stand catches the crack of the hoof. */
  whip(time: number, side: Side) {
    this.whipped[side] = time;
    this.cheer(166 * side);
  }

  /** Assquake takes the floor away. The audience catches on a moment later. */
  uproot(time: number) {
    this.fall = time;
    this.ring(this.scroll);
  }

  /** Sprays the fans near a world position. */
  splash(x: number, color: number, amount: number) {
    const at = x / DEPTH + this.scroll;
    const from = Math.floor((at - 190) / SPACING);
    const to = Math.ceil((at + 190) / SPACING);
    for (let cell = from; cell <= to; cell += 1) {
      const dx = cell * SPACING - at;
      const reach = 1 - Math.abs(dx) / 190;
      if (reach <= 0) continue;
      const away = Math.sign(dx) || Math.sign(x) || 1;
      this.fan(cell).splash(this.clock, away, color, amount * reach);
    }
    if (amount > 0.15) this.ring(at);
  }

  /** Blows every fan in view out of the stand. */
  flatten() {
    this.seats.forEach((seat, index) => {
      if (seat.visible) this.knock(seat.x * DEPTH, index % 2 === 0 ? 1 : -1);
    });
    this.ring(this.scroll);
  }

  private take(texture: Texture) {
    for (const flyer of this.flyers) {
      if (flyer.sprite.visible) continue;
      flyer.sprite.texture = texture;
      flyer.sprite.visible = true;
      return flyer;
    }
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    this.air.addChild(sprite);
    const flyer = { sprite, vx: 0, vy: 0, spin: 0 };
    this.flyers.push(flyer);
    return flyer;
  }

  // Rain can knock a spectator out after the crowd's update. A recycled
  // sprite needs its new visibility on launch, before the next physics step.
  private track(sprite: Sprite) {
    const radius = (sprite.width + sprite.height) * 0.5;
    sprite.renderable = Math.abs(sprite.x) < this.edge + radius;
  }

  private launch(seat: Sprite, cell: number, dir: number) {
    const flyer = this.take(seat.texture);
    const sprite = flyer.sprite;
    const half = seat.height * 0.5;
    sprite.scale.copyFrom(seat.scale);
    sprite.position.set(
      seat.x + half * Math.sin(seat.rotation),
      seat.y - half * Math.cos(seat.rotation),
    );
    sprite.rotation = seat.rotation;
    sprite.tint = seat.tint;
    this.track(sprite);
    flyer.vx = dir * (260 + seatVariation(cell + this.clock) * 500);
    flyer.vy = -(900 + seatVariation(cell * 3 + this.clock) * 600);
    flyer.spin = dir * (8 + seatVariation(cell * 7) * 10);
    if (this.realm === 'morgue') {
      const loop = this.take(this.art.cutout('spacing', 3));
      loop.sprite.scale.set(0.26);
      loop.sprite.position.set(sprite.x, sprite.y - 15);
      loop.sprite.rotation = seat.rotation;
      loop.sprite.tint = 0xffffff;
      this.track(loop.sprite);
      loop.vx = -flyer.vx * 0.18;
      loop.vy = flyer.vy * 0.84;
      loop.spin = -flyer.spin * 1.1;
    }
    if (seat.tint === 0xffffff || seatVariation(cell + 8) < 0.48) return;
    const tooth = this.take(this.art.common('carnage/tooth'));
    tooth.sprite.scale.set(24 / tooth.sprite.texture.height);
    tooth.sprite.position.set(sprite.x, sprite.y - 12);
    tooth.sprite.rotation = seat.rotation;
    tooth.sprite.tint = 0xffffff;
    this.track(tooth.sprite);
    tooth.vx = -flyer.vx * 0.45;
    tooth.vy = -720;
    tooth.spin = -flyer.spin * 1.4;
  }

  /** Knocks the fan nearest a world position out of the stand. */
  knock(x: number, dir: number) {
    const cell = Math.round((x / DEPTH + this.scroll) / SPACING);
    const seat = this.seats[cell - this.first];
    if (!seat?.visible) return false;
    const fan = this.fan(cell);
    if (fan.out > 0) return false;
    // A body can hit an offscreen seat hard enough to send it back into view.
    if (!seat.renderable) fan.pose(seat, this.clock, 0, 0, this.frenzy);
    this.launch(seat, cell, dir);
    seat.visible = false;
    this.faces.drop(seat);
    this.placards.drop(cell);
    fan.out = 4;
    this.fans.get(cell - 1)?.flinch(this.clock, -1, 0.74);
    this.fans.get(cell + 1)?.flinch(this.clock, 1, 0.74);
    this.ring(cell * SPACING);
    return true;
  }

  private seat(sprite: Sprite, cell: number, frame: CrowdFrame) {
    const fan = this.fan(cell);
    sprite.visible = fan.out < 0.35 && fan.picture.width > 1;
    if (!sprite.visible) return;
    sprite.texture = fan.picture;
    sprite.x = cell * SPACING - this.scroll;
    sprite.renderable = Math.abs(sprite.x) <= this.edge + fan.reach;
    if (!sprite.renderable) return;
    fan.pose(sprite, frame.time, frame.dt, frame.phase, this.frenzy);
    const down = this.unseat(sprite, fan, cell);
    this.faces.watch(this.art, fan, sprite, this.edge, down);
    if (fan.out === 0 && fan.sign)
      this.placards.hold(cell, sprite, fan.shield, frame.dt);
  }

  private unseat(body: Sprite, fan: Spectator, cell: number) {
    const lean = Math.sign(body.x);
    body.rotation += lean * this.strain * 0.38;
    body.y += this.strain * 6;
    const t = this.clock - this.fall;
    if (t < 0 || t > 1.2) return 0;
    const delay = Math.min(0.088, Math.abs(cell) * 0.019);
    const dive = ease.inQuad((t - 0.31 - delay) / 0.24);
    const drop = dive * (1 - ease.outBack((t - 0.78 - delay) / 0.3));
    const look = ease.outQuad((t - delay) / 0.18) * (1 - dive);
    fan.stare = Math.max(fan.stare, look);
    fan.gaze = -lean;
    body.y += drop * 218 - look * 36;
    body.rotation -= lean * (look * 0.46 + drop);
    return look;
  }

  private ring(at: number) {
    this.struck = at;
    this.rattle = this.clock;
  }

  private bend(at: number, impulse: number) {
    const bow = this.strain * 18 * Math.max(0, 1 - Math.abs(at) / RAIL);
    return (
      -59 + bow + impulse * Math.max(0, 1 - Math.abs(at - this.struck) / RAIL)
    );
  }

  private layFence() {
    const t = this.clock - this.fall;
    this.fence.y =
      -47 * ease.outQuad(t / 0.13) +
      112 * ease.inQuad((t - 0.13) / 0.24) -
      65 * ease.outBack((t - 0.77) / 0.28) +
      this.strain * 5;
    const first = Math.floor((this.scroll - this.edge) / RAIL);
    const count = Math.floor((this.scroll + this.edge) / RAIL) - first + 1;
    while (this.rails.length < count) {
      const sprite = new Sprite(this.rail);
      sprite.setSize(RAIL + 1, 64);
      this.rails.push(sprite);
      this.fence.addChild(sprite);
    }
    const age = this.clock - this.rattle;
    const damp = Math.max(0, 1 - age * 2.5);
    const impulse = Math.sin(age * 38) * damp * damp * 6;
    const split =
      ease.outCubic(t / 0.25) * (1 - ease.outBack((t - 0.75) / 0.34));
    // The loose ends part at the middle nail and crash beneath the audience.
    for (let i = 0; i < this.rails.length; i++) {
      const sprite = this.rails[i];
      if (!sprite) continue;
      sprite.visible = i < count;
      if (!sprite.visible) continue;
      const x = (first + i) * RAIL;
      const y = this.bend(x, impulse);
      const side = x < 0 ? -1 : 1;
      const tip =
        split * 0.39 - 0.19 * fenceRecoil(this.clock - this.whipped[side]);
      sprite.position.set(
        x - this.scroll + side * 127 * split,
        y + Math.abs(x) * Math.sin(tip),
      );
      sprite.skew.y = (this.bend(x + RAIL, impulse) - y) / RAIL + side * tip;
    }
  }

  private fly(dt: number) {
    for (const flyer of this.flyers) {
      const { sprite } = flyer;
      if (!sprite.visible) continue;
      flyer.vy += GRAVITY * dt;
      sprite.x += flyer.vx * dt;
      sprite.y += flyer.vy * dt;
      sprite.rotation += flyer.spin * dt;
      this.track(sprite);
      if (sprite.y < 500) continue;
      sprite.visible = false;
      sprite.texture = Texture.EMPTY;
    }
  }

  /** Poses every visible fan for this frame. */
  update(frame: CrowdFrame) {
    this.clock = frame.time;
    this.strain += (this.bow - this.strain) * Math.min(1, 15 * frame.dt);
    this.scroll = frame.scroll / DEPTH;
    this.edge = frame.edge / DEPTH;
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
    this.faces.begin();
    this.placards.begin();
    for (let i = 0; i < this.seats.length; i++) {
      const sprite = this.seats[i];
      if (!sprite) continue;
      if (i < count) this.seat(sprite, this.first + i, frame);
      else sprite.visible = false;
    }
    this.placards.end();
    this.faces.end();
    for (const fan of this.fans.values())
      fan.out = Math.max(0, fan.out - frame.dt);
    this.layFence();
    this.fly(frame.dt);
  }
}
