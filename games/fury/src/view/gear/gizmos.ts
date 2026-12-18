import { Container, Sprite, type Texture } from 'pixi.js';
import { Plasma } from '../fx/plasma';
import type { GadgetId } from '../../sim/types/perk-ids';
import type { FuryEvent, FuryState, Missile } from '../../sim/types/types';
import type { Theatre } from '../supers/weapon';
import type { PonyOutfit } from '../outfit/wardrobe';
import { laneDepth, laneRise } from '../players/runway';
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
  x: number;
  to: { x: number; y: number };
}

function aim(bolt: Bolt, span: number) {
  const depth = laneDepth(span, Math.abs(bolt.x));
  bolt.to.x = bolt.x - Math.sign(bolt.x) * depth;
  bolt.to.y = -64 - laneRise(depth);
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
  private readonly rolling = new Set<number>();
  private dispersed = false;
  private readonly bolts: Bolt[] = [];
  private readonly outfit: PonyOutfit;
  private readonly from = { x: 0, y: 0 };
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

  constructor(on: Theatre, outfit: PonyOutfit) {
    this.on = on;
    this.outfit = outfit;
    for (let index = 0; index < 2; index += 1) {
      const ray = new Plasma();
      ray.view.visible = false;
      this.view.addChild(ray.view);
      this.bolts.push({ ray, left: 0, x: 0, to: { x: 0, y: 0 } });
    }
  }

  private beans(ev: Fired) {
    const { gore, cues, roll } = this.on;
    gore.spray(-ev.side * 40, -45, GAS, 14, -ev.side);
    cues.play('beans-squish', roll());
    cues.play('beans-gas');
  }

  private sheep(ev: Fired) {
    const { gore, art, cues, roll } = this.on;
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
    cues.play('sheep-bleat', roll());
    cues.play('sheep-pop');
  }

  private glove(ev: Fired) {
    const { art, cues, gore } = this.on;
    const glove = pictureOf(art.get(GLOVE), 74);
    glove.scale.x *= ev.side;
    const from = ev.side * 50;
    this.acts.play(0.3, glove, (k) => {
      glove.position.set(from + (ev.x - from) * Math.sin(k * Math.PI), -72);
    });
    gore.spray(ev.x, -70, 0xffffff, 6, ev.side);
    cues.play('glove-boing');
    cues.play('glove-punch');
  }

  private zap(ev: Fired) {
    const { cues, gore, roll } = this.on;
    const [a, b] = this.bolts;
    if (!a || !b) return;
    const bolt = a.left <= b.left ? a : b;
    bolt.left = 0.24;
    bolt.x = ev.x;
    aim(bolt, this.on.stage.layout.span);
    gore.spray(bolt.to.x, bolt.to.y, 0xbdf4ff, 10, 0);
    cues.play('zap', roll());
  }

  private goose(ev: Fired) {
    const { art, cues } = this.on;
    const goose = pictureOf(art.get(GOOSE), 84);
    goose.scale.x *= ev.side;
    this.acts.play(0.45, goose, (k) => {
      const lunge = Math.sin(Math.min(1, k * 1.4) * Math.PI);
      goose.position.set(ev.side * 30 + (ev.x - ev.side * 30) * lunge, -50);
      goose.rotation = ev.side * lunge * 0.5;
    });
    cues.play('goose');
    cues.play('goose-honk');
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
    const { art, arena, cues } = this.on;
    const texture = art.get(FRIDGE);
    cues.play('fridge-fall');
    this.drop(texture, ev, 120, () => {
      arena.leave(texture, ev.x, 100, 100).rotation = 0.5;
      cues.play('fridge-land');
    });
  }

  private frog(ev: Fired) {
    const { art, arena, gore, cues, roll } = this.on;
    const texture = art.frame(WEATHER, 516, 242, 238, 236);
    this.drop(texture, ev, 64, () => {
      arena.leave(texture, ev.x, 44, 22);
      gore.spray(ev.x, -20, 0x7ed321, 12, 0);
      cues.play('frog', roll());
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

  private rollGas(missile: Missile, dt: number) {
    const cloud = this.clouds.get(missile.uid) ?? this.puff(missile.uid);
    const bob = Math.sin(this.clock * 9 + missile.uid) * 6;
    cloud.position.set(missile.side * missile.d, -56 + bob);
    if (this.dispersed) return;
    this.rolling.add(missile.uid);
    cloud.rotation += dt * 2.6 * missile.side;
    if (dt > 0 && this.on.roll() < dt * 16) this.wisp(cloud.x, cloud.y);
  }

  private rollClouds(s: FuryState, dt: number) {
    // A launch and death can fall between draws. Give the last cloud one exit,
    // then ignore the frozen missiles while the remaining smoke fades.
    if (this.dispersed && s.phase === 'dead') return;
    this.dispersed = s.phase === 'dead';
    const live = this.rolling;
    live.clear();
    for (const missile of s.missiles) {
      if (missile.kind !== 'gas') continue;
      this.rollGas(missile, dt);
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
    let wired = false;
    for (const bolt of this.bolts) {
      if (bolt.left <= 0) continue;
      bolt.left = s.phase === 'dead' ? 0 : Math.max(0, bolt.left - dt);
      if (bolt.left > 0) wired ||= this.outfit.coilTip(this.view, this.from);
      if (!wired || bolt.left <= 0) {
        bolt.ray.view.visible = false;
        continue;
      }
      aim(bolt, this.on.stage.layout.span);
      const power = Math.min(1, bolt.left / 0.085);
      bolt.ray.draw(this.from, bolt.to, 46, this.clock, power, 1, 1);
    }
  }

  /** Clears the air between levels. */
  clear() {
    this.acts.clear();
    for (const cloud of this.clouds.values()) cloud.destroy();
    this.clouds.clear();
    this.rolling.clear();
    this.dispersed = false;
    for (const bolt of this.bolts) {
      bolt.left = 0;
      bolt.ray.view.visible = false;
    }
  }
}
