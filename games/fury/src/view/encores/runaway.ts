import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';
import { costumePath } from '../players/program';
import { laneDepth, laneRise } from '../players/runway';
import { Encore } from './duet';

const STOP = 0.7;
const CROSSING = 173;
const SLEEPER = 82;
const LOOK_AHEAD = 57;

class Conductor {
  private readonly skull = new Container({ label: 'conductor' });
  private readonly jaw: Sprite;
  private readonly teeth = new Graphics().ellipse(19, 2, 20, 11).fill(0x2d0f14);
  private readonly bell: Sprite;

  constructor(art: FuryArt, loco: Container) {
    const page = costumePath('runaway');
    // The black line between the teeth is level with the back hinge.
    const cap = pictureOf(art.frame(page, 144, 144, 144, 111), 60);
    cap.anchor.set(0.31, 0.99);
    this.jaw = pictureOf(art.frame(page, 187, 253, 72, 35), 19);
    this.jaw.label = 'chatter';
    this.jaw.anchor.set(0, 0.02);
    this.skull.addChild(this.teeth, this.jaw, cap);
    loco.addChild(this.skull);
    this.bell = stuntProp(art, 'runaway', loco, 6, 55, 'ticket punch');
    this.bell.anchor.set(0.09, 0.65);
  }

  /** Flying off the footplate on the last clang, still holding the bell. @hot */
  pose(t: number, tap: number, phase: number, tilt: number) {
    const ring = Math.cos(41 * t + phase);
    const shout = Math.max(tap, 0.5 + 0.5 * ring);
    const ejected = ease.linear((t - STOP) / 0.3);
    const high = 4 * ejected * (1 - ejected);
    const back = -129 + 165 * ejected;
    const top = -71 - 6 * shout - 5 * Math.sin(phase + 27 * t) - 82 * high;
    this.skull.position.set(back, top);
    // Brace against the descent until the brakes throw the driver free.
    const brace = Math.max(0, tilt) * (1 - ejected);
    this.skull.rotation =
      0.15 * ring + 5.2 * ejected - 0.24 * tap - 0.48 * brace;
    this.jaw.rotation = 0.09 + 0.48 * shout + 0.14 * high;
    this.teeth.rotation = 0.5 * this.jaw.rotation;
    this.teeth.scale.y = 0.43 + 0.56 * shout;
    this.bell.position.set(back - 16 + 30 * ejected, top + 11 + 19 * high);
    this.bell.rotation = 0.49 + 0.37 * ring - 0.36 * tap - 2.81 * ejected;
  }
}

class Tracks {
  private readonly rails: Sprite[] = [];
  private readonly sign: Sprite;
  private readonly stake = new Graphics()
    .roundRect(-3, -52, 6, 55, 3)
    .fill(0x62291d);

  constructor(art: FuryArt, layer: Container) {
    for (let i = 0; i < 6; i++)
      this.rails.push(stuntProp(art, 'runaway', layer, 8, 98, 'sleeper'));
    layer.addChild(this.stake);
    this.sign = stuntProp(art, 'runaway', layer, 11, 70, 'crossing');
  }

  /** Throw down sleepers in front of the wheels, then peel them up behind the train. @hot */
  pose(t: number, x: number, rise: number, span: number, reach: number) {
    const roll = ease.outQuad((x - 102) / 108);
    // Enter on a steep hump behind the saddle. On phones the nose runs
    // out of room sooner, so the cab is still coming down when it wrecks.
    const crest = 162 * (1 - ease.smoothstep((x - 156) / 170));
    const slope = (crest - rise) / x;
    const tilt = Math.atan(slope);
    // Cut off the sleepers where the slope would drive them through the track.
    const length = x + (LOOK_AHEAD * roll) / (1 + 6 * Math.max(0, slope));
    const scale = 1.075 / Math.cos(tilt);
    for (let i = 0; i < this.rails.length; i++) {
      const rail = this.rails[i];
      if (!rail) continue;
      const start = i * SLEEPER;
      const width = Math.min(length - start, SLEEPER);
      rail.visible = width > 6;
      if (!rail.visible) continue;
      const along = start + width * 0.5;
      const delay = (length - along) * 0.00037;
      const jump = ease.linear((t - STOP - delay) / 0.155);
      rail.position.set(
        along + 52 * jump,
        -rise + 2 + slope * (along - x) - 295 * jump * (1 - jump),
      );
      rail.rotation = tilt - 0.046 - jump * 2.72;
      rail.alpha = ease.smoothstep(width / 27) * (1 - ease.inQuad(jump));
      rail.setSize(width * scale, 74);
    }
    const depth = laneDepth(span, CROSSING);
    const hit = ease.linear((reach - CROSSING + 14) / 146);
    const ground = -laneRise(depth);
    this.stake.position.set(CROSSING - depth, ground);
    this.stake.rotation = 1.89 * hit;
    this.stake.scale.y = ease.outBack(t / 0.1);
    this.stake.alpha = 1 - ease.outQuad(hit * 3);
    this.sign.position.set(
      CROSSING - depth + 149 * hit,
      ground - 74 * this.stake.scale.y - 138 * 4 * hit * (1 - hit),
    );
    this.sign.rotation = -0.16 + 10 * hit;
    this.sign.scale.set(0.5 * ease.outBack(t / 0.085));
    this.sign.alpha = 1 - ease.inCubic(hit);
    return tilt;
  }
}

class BoneWagon {
  private readonly bin = new Container({ label: 'tender' });
  private readonly pair: { skull: Sprite; wheel: Sprite; lean: number }[] = [];

  constructor(art: FuryArt, train: Container) {
    train.addChild(this.bin);
    stuntProp(art, 'runaway', this.bin, 4, 101, 'bone bin');
    for (let i = 0; i < 2; i++) {
      const lean = i ? 1 : -1;
      const skull = stuntProp(art, 'runaway', this.bin, 5, 33, 'stowaway');
      skull.scale.x *= lean;
      this.bin.setChildIndex(skull, 0);
      const wheel = stuntProp(art, 'runaway', this.bin, 2, 29, 'caster');
      wheel.position.set(lean * 29, 30);
      this.pair.push({ skull, wheel, lean });
    }
  }

  /** The two skulls play whack-a-mole until the bin kicks them out. @hot */
  pose(
    x: number,
    tap: number,
    reach: number,
    crash: number,
    buck: number,
    rattle: number,
  ) {
    this.bin.alpha =
      ease.smoothstep((x - 164) / 58) * (1 - ease.inCubic(crash));
    this.bin.scale.set(1 - 0.64 * crash);
    this.bin.position.set(
      -211 + 76 * crash + Math.max(0, 286 - x) * buck,
      -28 - 14 * tap - 149 * buck,
    );
    this.bin.rotation = -0.07 * rattle + 6.11 * crash;
    for (let i = 0; i < this.pair.length; i++) {
      const p = this.pair[i];
      if (!p) continue;
      p.wheel.rotation = reach / 13;
      p.skull.position.set(
        p.lean * (17 + 73 * crash),
        -17 - 7 * p.lean * rattle - 15 * tap - 72 * buck,
      );
      p.skull.rotation = 0.27 * rattle + 8.1 * p.lean * crash;
    }
  }
}

class Engine {
  private readonly tracks: Tracks;
  private readonly train = new Container({ label: 'locomotive' });
  private readonly wagon: BoneWagon;
  private readonly pistons = new Container({ label: 'boiler' });
  private readonly brake = new Container({ label: 'brake' });
  private readonly driver: Conductor;
  private readonly bellows: Sprite;
  private readonly clouds: Sprite[] = [];
  private readonly wheel: Sprite;
  private readonly axle: Sprite;
  private readonly link: Sprite;
  private readonly plough: Sprite;
  private readonly sparks: Sprite;
  private readonly phase: number;

  constructor(art: FuryArt, layer: Container, side: Side) {
    this.phase = side === 1 ? 0 : 1.68;
    this.tracks = new Tracks(art, layer);
    layer.addChild(this.train);
    this.wagon = new BoneWagon(art, this.train);
    this.train.addChild(this.pistons);
    this.bellows = stuntProp(art, 'runaway', this.pistons, 3, 49, 'funnel');
    this.bellows.anchor.set(0.5, 0.95);
    this.bellows.position.set(-58, -63);
    for (let i = 0; i < 2; i++)
      this.clouds.push(
        stuntProp(art, 'runaway', this.pistons, 7, 82, 'hell smoke'),
      );
    stuntProp(art, 'runaway', this.pistons, 0, 127, 'firebox').position.set(
      -91,
      -42,
    );
    this.wheel = stuntProp(art, 'runaway', this.pistons, 2, 51, 'driver');
    this.axle = stuntProp(art, 'runaway', this.pistons, 2, 42, 'bogie');
    this.link = stuntProp(art, 'runaway', this.pistons, 9, 56, 'piston rod');
    // The two drilled centres in cell nine are (24, 70) and (111, 75).
    this.link.anchor.set(67.5 / 144, 72.5 / 144);
    this.link.width = 84.75;
    this.driver = new Conductor(art, this.pistons);
    this.train.addChild(this.brake);
    this.plough = stuntProp(art, 'runaway', this.brake, 1, 64, 'cowcatcher');
    this.plough.anchor.set(132 / 144, 113 / 144);
    this.sparks = stuntProp(
      art,
      'runaway',
      this.brake,
      10,
      104,
      'brake sparks',
    );
    this.sparks.anchor.set(0.47, 0.93);
  }

  /** Smoke gets its own face on each exhaust stroke. @hot */
  private whistle(t: number, tap: number) {
    const puff = 4.17 * t;
    const swell = Math.sin(puff * 2 * Math.PI);
    this.bellows.rotation = 0.13 * swell - 0.38 * tap;
    this.bellows.height = 50 + 6 * swell + 17 * tap;
    for (let i = 0; i < this.clouds.length; i++) {
      const cloud = this.clouds[i];
      if (!cloud) continue;
      const age = (puff - i) * 0.5;
      const p = age - Math.floor(age);
      const breath = 4 * p * (1 - p);
      cloud.visible = age >= 0;
      cloud.position.set(-58 - 93 * p - 12 * tap, -97 - 114 * p);
      cloud.rotation = -0.52 * breath + 0.21 * i;
      cloud.scale.set(0.14 + 0.76 * p);
      cloud.alpha = 1 - ease.inQuad(p);
    }
  }

  /** The axle stays pinned to the same holes on both rotating wheels until the rod shears. @hot */
  private drive(reach: number, crash: number) {
    const turn = (reach - 102) / 22 + 9 * crash;
    const flight = 4 * crash * (1 - crash);
    this.wheel.position.set(-119 - 13 * crash, -6 - 111 * flight);
    this.axle.position.set(-68 + 86 * crash, -1 - 44 * flight);
    this.wheel.rotation = turn + crash * 9;
    this.axle.rotation = turn - 9 * crash;
    this.link.position.set(
      -93.5 + 11 * Math.cos(turn),
      -3.5 + 11 * Math.sin(turn) - 53 * flight,
    );
    this.link.rotation = 0.06 - 6.9 * crash;
  }

  /** Keep the red point on the impact line even as the cab folds over the brakes. @hot */
  pose(
    t: number,
    x: number,
    rise: number,
    tap: number,
    span: number,
    reach: number,
  ) {
    const tilt = this.tracks.pose(t, x, rise, span, reach);
    const size = Math.min(1, 0.48 + x / 375);
    const crash = ease.linear((t - STOP) / 0.3);
    const buck = 4 * crash * (1 - crash);
    const kick = Math.max(tap, buck);
    const rattle = Math.sin(this.phase + t * 64);
    this.train.position.set(x, -rise - 18 * size);
    this.train.rotation = tilt;
    this.train.scale.set(size);
    this.train.alpha = 1 - ease.inCubic((t - 0.9) / 0.1);
    this.wagon.pose(x, tap, reach, crash, buck, rattle);
    this.pistons.rotation = 0.02 * rattle - 0.29 * buck;
    this.pistons.y = -3 * rattle - 12 * kick - 26 * buck;
    this.pistons.x = 20 * crash;
    this.driver.pose(t, tap, this.phase, tilt);
    this.drive(reach, crash);
    this.whistle(t, tap);
    // Hinge the plough down the slope until its heel would leave the bogie.
    this.brake.rotation = -Math.min(0.74, Math.max(0, tilt));
    this.plough.rotation = 0.24 * kick;
    this.plough.height = 64 + 18 * kick;
    this.sparks.position.set(-22, 15);
    this.sparks.rotation = -0.29 + 0.23 * rattle;
    this.sparks.setSize(61 + 47 * kick, 54 + 39 * crash + 25 * tap);
    this.sparks.alpha = 0.51 + 0.48 * kick;
  }
}

/** A railway crossing with no barrier, two skeleton drivers and one catastrophic brake failure. */
export class PainTrain extends Encore {
  constructor(decor: Container, art: FuryArt) {
    super(decor, art, 'runaway', Engine);
  }
}
