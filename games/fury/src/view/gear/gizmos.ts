import { Container, type Sprite, type PointData } from 'pixi.js';
import type { CastView } from '../cast';
import { LongArm } from './arms';
import { Catering } from './catering';
import { departure, Ewe, trajectory } from './broadside';
import { type Discharge, Sight } from './sight';
import { Plasma } from '../fx/plasma';
import type { GadgetId } from '../../sim/types/perk-ids';
import type { FuryState, Missile } from '../../sim/types/types';
import type { Theatre } from '../supers/weapon';
import type { PonyOutfit } from '../outfit/wardrobe';
import { laneDepth, laneRise } from '../players/runway';
import { Acts, pictureOf } from './acts';

const CLOUD = '/art/sprites/bean-propulsion-cloud.webp';
const WEATHER = '/arcade/weather.webp';
const GAS = 0x9aa05a;

interface Bolt {
  ray: Plasma;
  left: number;
  to: Sight;
}

interface Puff {
  cloud: Sprite;
  from: PointData;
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
  private readonly clouds = new Map<number, Puff>();
  private readonly cast: CastView;
  private catering?: Catering;
  private glove?: LongArm;
  private goose?: LongArm;
  private readonly flock: Ewe[] = [];
  private readonly rolling = new Set<number>();
  private dispersed = false;
  private readonly bolts: Bolt[] = [];
  private readonly outfit: PonyOutfit;
  private readonly from = { x: 0, y: 0 };
  private clock = 0;
  private volleyAt = -1;
  private readonly stagers: Record<
    GadgetId,
    (ev: Discharge, time: number) => void
  > = {
    beans: (ev) => this.blast(ev, 'beans'),
    sheepish: (ev) => this.blast(ev, 'sheepish'),
    cod: (ev) => {
      this.glove ??= this.stretch('cod');
      this.glove.fire(ev, this.on, this.cast);
    },
    coil: (ev) => this.zap(ev),
    honk: (ev) => {
      this.goose ??= this.stretch('honk');
      this.goose.fire(ev, this.on, this.cast);
    },
    fridge: (ev, time) => {
      this.catering ??= new Catering(this.on, this.cast);
      this.catering.stage(ev, time);
    },
    frog: (ev) => this.frog(ev),
  };

  constructor(on: Theatre, outfit: PonyOutfit, cast: CastView) {
    this.cast = cast;
    this.on = on;
    this.outfit = outfit;
    for (let index = 0; index < 2; index += 1) {
      const ray = new Plasma();
      ray.view.visible = false;
      this.view.addChild(ray.view);
      this.bolts.push({ ray, left: 0, to: new Sight() });
    }
  }

  private stretch(id: 'cod' | 'honk') {
    const arm = new LongArm(this.on, id);
    this.view.addChild(arm.view);
    return arm;
  }

  private blast(ev: Discharge, id: 'beans' | 'sheepish') {
    const { gore, cues, roll } = this.on;
    if (this.outfit.muzzle(id, this.view, this.from)) {
      gore.spray(
        this.from.x,
        this.from.y,
        id === 'beans' ? GAS : 0xffffff,
        10,
        ev.side,
      );
    }
    if (id === 'beans') {
      cues.play('beans-squish', roll());
      cues.play('beans-gas');
    } else {
      cues.play('sheep-bleat', roll());
      cues.play('sheep-pop');
    }
  }

  private zap(ev: Discharge) {
    const { gore } = this.on;
    const [a, b] = this.bolts;
    if (!a || !b) return;
    const bolt = a.left <= b.left ? a : b;
    bolt.left = 0.24;
    bolt.to.mark(ev, this.cast, this.view, this.on.stage.layout.span);
    gore.spray(bolt.to.x, bolt.to.y, 0xbdf4ff, 10, 0);
  }

  private frog(ev: Discharge) {
    const { art, arena, gore, cues, roll, stage } = this.on;
    const texture = art.frame(WEATHER, 516, 242, 238, 236);
    const sprite = pictureOf(texture, 64);
    const spin = (roll() - 0.5) * 7;
    this.acts.play(
      Math.max(0.05, ev.delay),
      sprite,
      (k) => {
        const back = laneDepth(stage.layout.span, Math.abs(ev.x));
        sprite.position.set(
          ev.x - ev.side * back,
          -760 + k * k * (730 - laneRise(back)),
        );
        sprite.rotation = spin * (1 - k);
      },
      () => {
        const back = laneDepth(stage.layout.span, Math.abs(ev.x));
        const x = ev.x - ev.side * back;
        arena.leave(texture, x, 44, 22).y -= laneRise(back);
        gore.spray(x, -20 - laneRise(back), 0x7ed321, 12, 0);
        cues.play('frog', roll());
      },
    );
  }

  /** Show every target but give the volley one sound and one caption. */
  fire(ev: Discharge, time: number) {
    this.stagers[ev.id](ev, time);
    if (ev.id !== 'coil' && ev.id !== 'frog') return true;
    if (time === this.volleyAt) return false;
    this.volleyAt = time;
    if (ev.id === 'coil') this.on.cues.play('zap', this.on.roll());
    return true;
  }

  private puff(missile: Missile) {
    const cloud = pictureOf(this.on.art.get(CLOUD), 120);
    cloud.alpha = 0.9;
    this.view.addChild(cloud);
    const puff = { cloud, from: departure(this.outfit, this.view, missile) };
    this.clouds.set(missile.uid, puff);
    return puff;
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
    const { cloud, from } = this.clouds.get(missile.uid) ?? this.puff(missile);
    const bob = Math.sin(this.clock * 9 + missile.uid) * 6;
    const k = trajectory(cloud, from, missile, this.on.stage.layout.span, bob);
    cloud.scale.set((35 + 85 * k) / cloud.texture.orig.height);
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
    this.rolling.clear();
    let index = 0;
    for (const m of s.missiles) {
      if (m.kind === 'gas') this.rollGas(m, dt);
      if (m.cause !== 'gadget' || m.kind !== 'drive' || this.dispersed)
        continue;
      const ewe = (this.flock[index] ??= new Ewe(this.on.art, this.view));
      ewe.launch(this.outfit, this.view, m, this.on.stage.layout.span);
      index++;
    }
    for (; index < this.flock.length; index++) this.flock[index]?.park();
    this.fadeTrails();
  }

  private fadeTrails() {
    for (const [uid, { cloud }] of this.clouds) {
      if (this.rolling.has(uid)) continue;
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
    this.catering?.update(s, dt);
    if (s.phase === 'dead') {
      this.goose?.clear();
      this.glove?.clear();
    } else {
      this.goose?.update(this.outfit, this.cast, dt);
      this.glove?.update(this.outfit, this.cast, dt);
    }
    this.arcBolts(s.phase === 'dead', dt);
  }

  private arcBolts(stop: boolean, dt: number) {
    let wired = false;
    for (const bolt of this.bolts) {
      if (bolt.left <= 0) continue;
      bolt.left = stop ? 0 : Math.max(0, bolt.left - dt);
      if (bolt.left > 0)
        wired ||= this.outfit.muzzle('coil', this.view, this.from);
      if (!wired || bolt.left <= 0) {
        bolt.ray.view.visible = false;
        continue;
      }
      bolt.to.follow(this.cast, this.view);
      const power = Math.min(1, bolt.left / 0.085);
      bolt.ray.draw(this.from, bolt.to, 46, this.clock, power, 1, 1);
    }
  }

  /** Clears the air between levels. */
  clear() {
    this.volleyAt = -1;
    this.acts.clear();
    this.catering?.clear();
    this.goose?.clear();
    this.glove?.clear();
    for (const ewe of this.flock) ewe.park();
    for (const { cloud } of this.clouds.values()) cloud.destroy();
    this.clouds.clear();
    this.rolling.clear();
    this.dispersed = false;
    for (const bolt of this.bolts) {
      bolt.left = 0;
      bolt.ray.view.visible = false;
    }
  }
}
