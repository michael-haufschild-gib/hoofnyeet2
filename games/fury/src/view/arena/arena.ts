import type { Container, Texture } from 'pixi.js';
import { WorldAtmosphere } from '../fx/world-atmosphere';
import type { RealmId } from '../../sim/content/realms';
import type { Venue } from '../../sim/content/venues';
import type { FuryArt } from '../art';
import type { Layout } from '../stage';
import { Crowd } from './crowd';
import { DoomSun } from './doom';
import { Evidence } from './evidence';
import { Flyby } from './flyby';
import { GoreRain, type RainHost } from './gore-rain';
import { Ground } from './ground';
import { Litter } from './litter';
import { Milepost } from './milepost';
import { Omens } from './omens';
import type { SceneryHost } from './parallax';
import { Props } from './props';
import { Radar } from './radar';
import { Plague } from './rain';
import { SafetySign, safetyStop } from './sign';

/** What a fan looks like after standing in the gore rain. */
const RAINED_ON = 0xc81e2e;

/** World units of spare track drawn past each edge, for shake and zoom. */
const MARGIN = 260;

// Keep the sky at full detail until power saving. Critical heat drops the weather draw.
const WEATHER_DETAIL = [1, 1, 0.7, 0] as const;

/** Layers the arena draws into, back to front. */
export interface ArenaLayers {
  /** Screen-space filters can sample beyond the playable area. */
  scene: Container;
  /** Screen space, behind the world. */
  air: Container;
  back: Container;
  terrain: Container;
  decor: Container;
}

/**
 * Everything the fight stands on and in front of: the weather, the crowd
 * behind its fence, the track and the clutter along it.
 */
export class Arena {
  readonly crowd: Crowd;
  readonly props: Props;
  readonly plague: Plague;
  /** Blood and organs out of a clear sky, when the level is seen that way. */
  readonly rain: GoreRain;
  /** Called with the world x of every organ that hits the track. */
  onSplat: (x: number) => void = () => {};
  readonly doom: DoomSun;
  readonly omens: Omens;
  readonly flyby: Flyby;
  readonly radar: Radar;
  readonly milepost = new Milepost();
  readonly sign = new SafetySign();
  private readonly litter = new Litter();
  readonly evidence = new Evidence();
  private readonly ground: Ground;
  private readonly scene: Container;
  private readonly sky = new WorldAtmosphere();
  private readonly host: SceneryHost;
  private reduced = false;
  /** The world the arena is dressed as. */
  realm: RealmId = 'farm';
  private readonly knocks: { at: number; x: number; dir: number }[] = [];
  private clock = 0;
  /** Distance the track has rolled under the pony, in world units. */
  scroll = 0;
  /** Units per second the track is rolling, while the pony travels. */
  speed = 0;

  constructor(
    layers: ArenaLayers,
    art: FuryArt,
    host: SceneryHost & RainHost,
    roll: () => number,
  ) {
    this.host = host;
    this.doom = new DoomSun(host.renderer);
    this.ground = new Ground(host, art);
    this.scene = layers.scene;
    this.crowd = new Crowd(art);
    this.props = new Props(art, roll);
    this.plague = new Plague(art, roll);
    this.plague.onLand = (x) => {
      this.crowd.knock(x, x < 0 ? -1 : 1);
      this.crowd.splash(x, 0x7ed321, 0.12);
    };
    this.omens = new Omens(art);
    this.flyby = new Flyby(art, roll);
    this.radar = new Radar(art, roll);
    this.rain = new GoreRain(art, host, roll);
    this.rain.onLand = (x, texture) => {
      const tall = (30 * texture.height) / Math.max(1, texture.width);
      this.leave(texture, x, 30, tall);
      this.crowd.splash(x, RAINED_ON, 0.14);
      this.onSplat(x);
    };
    this.crowd.view.y = this.ground.view.y;
    layers.air.addChild(
      this.sky.view,
      this.doom.view,
      this.rain.code,
      this.flyby.view,
      this.sign.view,
    );
    layers.back.addChild(
      this.crowd.view,
      this.radar.view,
      this.milepost.view,
      this.omens.view,
      this.plague.view,
    );
    layers.terrain.addChild(this.ground.view);
    layers.decor.addChild(
      this.props.view,
      this.litter.view,
      this.evidence.view,
      this.rain.view,
    );
  }

  /** The stand, passing flights and sky share one device preference across the trip. */
  set motion(value: Crowd['motion']) {
    this.crowd.motion = value;
    this.flyby.motion = value;
    this.reduced = value === 'reduced';
  }

  /** Rebuilds the arena for a world. Its pictures must already be loaded. */
  setRealm({ id, level }: Venue, seed: number, stop: number) {
    this.realm = id;
    this.scroll = 0;
    this.speed = 0;
    this.doom.venue = level;
    this.ground.setRealm(id, level);
    this.crowd.setRealm(id, seed, stop);
    this.props.setRealm(id);
    this.litter.clear();
    this.evidence.clear();
    this.flyby.book(id, level, seed, stop);
    this.plague.clear();
    this.rain.clear();
    this.sign.reset(safetyStop(seed, stop));
    this.milepost.clear();
    this.prepareSky(id);
  }

  /** Warm the destination without switching the painting or the weather over the departing crowd. */
  prepareSky(id: RealmId) {
    this.sky.prepare(this.host.renderer, id);
  }

  /** Only the first banquet sends a leg sprinting down the table on departure. */
  depart(venue: Venue, was: number) {
    // A turn can open the wing beyond the judges after the post is planted.
    const road = venue.level === 8 ? 'duck' : 'stand';
    this.milepost.raise(venue.title, was, 400 + this.scroll, road);
  }

  /** Has forensics tag the spot where somebody died, if they are free. */
  tag(x: number, depth: number) {
    if (Math.abs(x) <= 44) return;
    this.evidence.mark(x + this.scroll, depth);
    this.ground.jolt(x);
  }

  /** Leaves a picture lying on the track at a world position. */
  leave(texture: Texture, x: number, width: number, height: number) {
    return this.litter.drop(texture, x + this.scroll, width, height);
  }

  /** Knocks a fan out of the stand a moment from now, as a body arrives. */
  knockLater(x: number, dir: number, delay: number) {
    const at = this.clock + delay;
    this.doom.watch(at, dir);
    this.knocks.push({ at, x, dir });
  }

  private deliver() {
    for (let i = this.knocks.length - 1; i >= 0; i -= 1) {
      const knock = this.knocks[i];
      if (!knock || knock.at > this.clock) continue;
      this.crowd.knock(knock.x, knock.dir);
      this.knocks.splice(i, 1);
    }
  }

  /** Advances the scenery. `phase` is how far through the beat the music is. */
  update(time: number, dt: number, layout: Layout, phase: number) {
    this.clock = time;
    this.scroll += this.speed * dt;
    const half = layout.span + MARGIN;
    this.deliver();
    // A punch only zooms in. Budget for 22 units of shake plus rotation.
    const edge = layout.span + 64;
    this.ground.fit(layout, this.scene.filters?.[0]?.enabled === true);
    this.ground.update(edge, this.scroll, dt);
    this.crowd.update({
      time,
      dt,
      half,
      edge,
      scroll: this.scroll,
      phase,
      hanging: layout.roof > 0,
    });
    this.props.update(time, dt, this.scroll, edge);
    this.litter.update(this.scroll, dt);
    this.evidence.update(this.scroll, dt, layout.roof > 0);
    this.plague.update(dt, layout.span, layout.ground / layout.zoom);
    this.rain.update(dt, layout);
    this.flyby.update(dt, time, layout);
    this.omens.update(time, dt, this.scroll);
    this.sign.update(time, this.scroll, layout);
    const lift = this.milepost.update(dt, this.scroll, layout);
    this.radar.update(time, dt, this.scroll, lift);
    this.doom.update(time, dt, layout);
    this.sky.update(
      this.realm,
      time,
      layout.width,
      layout.ground,
      this.scroll,
      this.reduced,
      WEATHER_DETAIL[this.host.quality.get()],
    );
  }

  /** Frees the printed track and the weather shader. */
  dispose() {
    this.ground.dispose();
    this.sky.dispose();
    this.rain.dispose();
  }
}
