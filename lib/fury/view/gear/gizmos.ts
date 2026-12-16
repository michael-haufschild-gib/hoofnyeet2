import { Container, Sprite, type Texture } from 'pixi.js';
import { Plasma } from '../../../game/effects/shaders/plasma';
import type { GadgetId } from '../../perks';
import type { FuryEvent, FuryState } from '../../types';
import type { Theatre } from '../supers/weapon';
import { Acts, pictureOf } from './acts';

type Fired = Extract<FuryEvent, { type: 'gadget' }>;

const CLOUD = '/art/sprites/bean-propulsion-cloud.webp';
const GLOVE = '/art/sprites/glove.webp';
const GOOSE = '/art/sprites/goose.webp';
const FRIDGE = '/arcade/gear/fridge.webp';
const WEATHER = '/arcade/weather.webp';
const GAS = 0x9aa05a;

interface Bolt {
  ray: Plasma;
  left: number;
  to: { x: number; y: number };
}

/**
 * The machines a run has bolted on, doing their thing: gas rolling down the
 * lane, sheep fired out of a cannon, gloves, lightning, a goose and whatever
 * is currently falling out of the sky.
 */
export class Gizmos {
  readonly view = new Container();
  private readonly acts = new Acts(this.view);
  private readonly on: Theatre;
  private readonly clouds = new Map<number, Sprite>();
  private readonly bolts: Bolt[] = [];
  private clock = 0;
  private readonly stagers: Record<GadgetId, (ev: Fired) => void> = {
    beans: (ev) => this.beans(ev),
    sheepish: (ev) => this.sheep(ev),
    cod: (ev) => this.glove(ev),
    coil: (ev) => this.zap(ev),
    honk: (ev) => this.goose(ev),
    fridge: (ev) => this.fridge(ev),
    frog: (ev) => this.frog(ev),
  };

  constructor(on: Theatre) {
    this.on = on;
    for (let index = 0; index < 2; index += 1) {
      const ray = new Plasma();
      this.view.addChild(ray.view);
      this.bolts.push({ ray, left: 0, to: { x: 0, y: 0 } });
    }
  }

  private beans(ev: Fired) {
    const { gore, sound, roll } = this.on;
    gore.spray(-ev.side * 40, -45, GAS, 14, -ev.side);
    sound.play('squish', 1, 0.5 + roll() * 0.15, 2);
    sound.play('gas-spring', 0.7, 1, 1);
  }

  private sheep(ev: Fired) {
    const { gore, art, sound, roll } = this.on;
    const remains = {
      texture: art.actor('sheep'),
      x: ev.side * 60,
      y: -62,
      width: 80,
      height: 68,
      flip: ev.side,
      blood: 0xc81e2e,
    };
    gore.corpse(remains, 'drive', ev.side, 1);
    gore.spray(ev.side * 50, -60, 0xffffff, 8, ev.side);
    sound.play('sheep', 0.9, 1.2 + roll() * 0.3, 2);
    sound.play('explosion', 0.4, 1.7, 1);
  }

  private glove(ev: Fired) {
    const { art, sound, gore } = this.on;
    const glove = pictureOf(art.get(GLOVE), 74);
    glove.scale.x *= ev.side;
    const from = ev.side * 50;
    this.acts.play(0.3, glove, (k) => {
      glove.position.set(from + (ev.x - from) * Math.sin(k * Math.PI), -72);
    });
    gore.spray(ev.x, -70, 0xffffff, 6, ev.side);
    sound.play('boing', 0.8, 1.3, 1);
    sound.play('kick', 0.8, 0.8, 1);
  }

  private zap(ev: Fired) {
    const { sound, gore, roll } = this.on;
    const bolt = [...this.bolts].sort((a, b) => a.left - b.left)[0];
    if (!bolt) return;
    bolt.left = 0.24;
    bolt.to = { x: ev.x, y: -64 };
    gore.spray(ev.x, -64, 0xbdf4ff, 10, 0);
    sound.play('retina-zap', 0.7, 1.1 + roll() * 0.4, 1);
  }

  private goose(ev: Fired) {
    const { art, sound } = this.on;
    const goose = pictureOf(art.get(GOOSE), 84);
    goose.scale.x *= ev.side;
    this.acts.play(0.45, goose, (k) => {
      const lunge = Math.sin(Math.min(1, k * 1.4) * Math.PI);
      goose.position.set(ev.side * 30 + (ev.x - ev.side * 30) * lunge, -50);
      goose.rotation = ev.side * lunge * 0.5;
    });
    sound.play('goose', 1, 1, 3);
    sound.play('honk', 0.7, 1.3, 2);
  }

  /** Something falls from the top of the sky and lands after `delay`. */
  private drop(texture: Texture, ev: Fired, size: number, landed: () => void) {
    const sprite = pictureOf(texture, size);
    const spin = (this.on.roll() - 0.5) * 7;
    const pose = (k: number) => {
      sprite.position.set(ev.x, -760 + k * k * (760 - size * 0.45));
      sprite.rotation = spin * (1 - k);
    };
    this.acts.play(Math.max(0.05, ev.delay), sprite, pose, landed);
  }

  private fridge(ev: Fired) {
    const { art, arena, sound } = this.on;
    const texture = art.get(FRIDGE);
    sound.play('wind', 0.5, 2, 1);
    this.drop(texture, ev, 120, () => {
      arena.leave(texture, ev.x, 100, 100).rotation = 0.5;
      sound.play('metalcrash', 0.9, 0.7, 2);
    });
  }

  private frog(ev: Fired) {
    const { art, arena, gore, sound, roll } = this.on;
    const texture = art.frame(WEATHER, 516, 242, 238, 236);
    this.drop(texture, ev, 64, () => {
      arena.leave(texture, ev.x, 44, 22);
      gore.spray(ev.x, -20, 0x7ed321, 12, 0);
      sound.play('squish', 0.7, 1.3 + roll() * 0.4, 1);
    });
  }

  /** Stages one firing of a machine. */
  fire(ev: Fired) {
    this.stagers[ev.id](ev);
  }

  private puff(uid: number) {
    const cloud = pictureOf(this.on.art.get(CLOUD), 120);
    cloud.alpha = 0.9;
    this.view.addChild(cloud);
    this.clouds.set(uid, cloud);
    return cloud;
  }

  /** Leaves a wisp behind a rolling cloud. */
  private wisp(x: number, y: number) {
    const wisp = pictureOf(this.on.art.get(CLOUD), 60);
    wisp.position.set(x, y);
    wisp.tint = 0xd8f0a8;
    const base = wisp.scale.x;
    this.acts.play(0.5, wisp, (k) => {
      wisp.alpha = 0.55 * (1 - k);
      wisp.scale.set(base * (1 + k));
    });
  }

  private rollClouds(s: FuryState, dt: number) {
    const live = new Set<number>();
    for (const missile of s.missiles) {
      if (missile.kind !== 'gas') continue;
      live.add(missile.uid);
      const cloud = this.clouds.get(missile.uid) ?? this.puff(missile.uid);
      const bob = Math.sin(this.clock * 9 + missile.uid) * 6;
      cloud.position.set(missile.side * missile.d, -56 + bob);
      cloud.rotation += dt * 2.6 * missile.side;
      if (this.on.roll() < dt * 16) this.wisp(cloud.x, cloud.y);
    }
    for (const [uid, cloud] of this.clouds) {
      if (live.has(uid)) continue;
      this.clouds.delete(uid);
      const base = cloud.scale.x;
      this.acts.play(0.35, cloud, (k) => {
        cloud.alpha = 0.9 * (1 - k);
        cloud.scale.set(base * (1 + k * 0.7));
      });
    }
  }

  /** Moves whatever the machines have in the air this frame. */
  update(s: FuryState, dt: number) {
    this.clock += dt;
    this.acts.update(dt);
    this.rollClouds(s, dt);
    for (const bolt of this.bolts) {
      bolt.left = Math.max(0, bolt.left - dt);
      const live = bolt.left > 0;
      const from = { x: 0, y: -104 };
      bolt.ray.draw(
        from,
        bolt.to,
        live ? 46 : 0,
        this.clock,
        live ? 1 : 0,
        1,
        1,
      );
    }
  }

  /** Clears the air between levels. */
  clear() {
    this.acts.clear();
    for (const cloud of this.clouds.values()) cloud.destroy();
    this.clouds.clear();
    for (const bolt of this.bolts) bolt.left = 0;
  }
}
