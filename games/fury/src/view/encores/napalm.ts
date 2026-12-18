import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { NAPALM, specialReach } from '../../sim/combat/special';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { laneDepth, laneRise } from '../players/runway';
import { Encore } from './duet';

const FALL = NAPALM[0][0];
const LAST = NAPALM[2][0];
const BAIL = LAST + 0.035;
const CHASE = 0.064;

function cockpit(t: number, span: number) {
  return 83 + Math.min(span * 0.34, 154) * ease.outQuad(t / 0.75);
}

function altitude(t: number) {
  return -105 - 47 * ease.outCubic(t / 0.18) + 12 * Math.sin(17 * t);
}

class Tub {
  private readonly hull = new Container({ label: 'bathtub' });
  private readonly tub = new Container({ label: 'ejector seat' });
  private readonly flier = new Container({ label: 'flying ace' });
  private readonly grin: Sprite;
  private readonly beak: Sprite;
  private readonly wing: Sprite;
  private readonly propeller: Sprite;
  private readonly screw: Sprite;
  private readonly fist: Sprite;
  private readonly tap: Sprite;
  private readonly bubbles: Sprite[] = [];
  private readonly phase: number;

  constructor(art: FuryArt, layer: Container, side: Side) {
    this.phase = side === 1 ? 0 : 1.75;
    layer.addChild(this.hull);
    this.wing = stuntProp(art, 'napalm', this.hull, 1, 157, 'aerofoil');
    this.wing.anchor.set(0.47, 0.76);
    this.wing.position.set(-4, 5);
    stuntProp(art, 'napalm', this.hull, 7, 62, 'suds').position.set(-1, -4);
    this.hull.addChild(this.flier);
    this.grin = stuntProp(art, 'napalm', this.flier, 5, 74, 'goggles');
    this.beak = stuntProp(art, 'napalm', this.flier, 4, 62, 'squawk');
    this.beak.position.set(6, 1);
    this.hull.addChild(this.tub);
    for (let i = 0; i < 4; i++)
      this.bubbles.push(stuntProp(art, 'napalm', this.tub, 7, 59, 'contrail'));
    this.tap = stuntProp(art, 'napalm', this.tub, 3, 81, 'afterburner');
    this.tap.anchor.set(0.39, 0.88);
    this.tap.position.set(-47, 0);
    this.tap.scale.x *= -1;
    this.propeller = stuntProp(art, 'napalm', this.tub, 2, 109, 'airscrew');
    this.screw = stuntProp(art, 'napalm', this.tub, 2, 94, 'prop wash');
    this.screw.alpha = 0.44;
    this.propeller.position.set(55, 0);
    this.screw.position.copyFrom(this.propeller.position);
    stuntProp(art, 'napalm', this.tub, 0, 121, 'shark').position.set(0, 10);
    this.fist = stuntProp(art, 'napalm', this.hull, 6, 44, 'haymaker');
    this.fist.anchor.set(0.09, 0.42);
  }

  /** The shower is plumbed straight into the exhaust. @hot */
  private foam(t: number, kick: number) {
    const phase = t * 8 + this.phase;
    this.tap.rotation = -0.45 + 0.11 * Math.sin(phase * 4) - 0.22 * kick;
    for (let i = 0; i < this.bubbles.length; i++) {
      const cloud = this.bubbles[i];
      if (!cloud) continue;
      const v = phase * 0.43 + i * 0.25;
      const p = v - Math.floor(v);
      cloud.position.set(
        -76 - 96 * p,
        -42 + 31 * p + Math.sin(11 * p + phase) * 9,
      );
      cloud.rotation = -p * 2;
      cloud.scale.set(0.17 + 0.3 * p + 0.14 * kick);
      cloud.alpha = 1 - ease.inQuad(p);
    }
  }

  /** The pilot hangs onto the wing and parachutes away on a bubble bath. @hot */
  pose(t: number, span: number, tap: number, shot: number) {
    const bail = ease.linear((t - BAIL) / (1 - BAIL));
    const leap = 4 * bail * (1 - bail);
    const swerve = Math.sin(t * 21 + this.phase);
    const effort = Math.max(tap, shot, leap);
    this.hull.position.set(
      cockpit(t, span) - 92 * ease.outQuad(bail),
      altitude(t) + 42 * ease.inQuad(bail) - 23 * leap,
    );
    this.hull.rotation = 0.13 * swerve - 0.19 * shot + 0.39 * leap;
    this.hull.alpha = 1 - ease.inCubic((t - 0.9) / 0.1);
    this.tub.position.set(251 * bail, 197 * ease.inQuad(bail));
    this.tub.rotation = 5.2 * bail;
    this.tap.height = 83 + 17 * effort;
    this.foam(t, effort);
    this.wing.rotation = 0.16 + 0.07 * swerve - 0.11 * shot - 0.41 * leap;
    this.wing.width = 155 + 24 * leap;
    this.flier.position.set(
      -8 + 4 * effort,
      -32 - 5 * shot + 3 * swerve + 5 * leap,
    );
    this.flier.rotation = -0.12 + 0.23 * swerve - 0.31 * tap - 0.63 * leap;
    this.grin.visible = effort < 0.29;
    this.beak.visible = !this.grin.visible;
    this.fist.position.set(-10 + 10 * tap, -5 - 4 * shot + 10 * leap);
    this.fist.rotation = 0.35 + 0.38 * swerve - 0.54 * effort - 0.77 * leap;
    this.fist.width = 41 + 19 * effort;
    // Two blades, quarter of a revolution apart, keep the hub in the same place under aliasing.
    const turn = 62 * t;
    this.propeller.rotation = 0.19 * Math.cos(turn);
    this.propeller.height = 43 + 65 * Math.abs(Math.sin(turn));
    this.screw.rotation = -0.17 * Math.sin(turn);
    this.screw.height = 45 + 58 * Math.abs(Math.cos(turn));
  }
}

class Salvo {
  private readonly chilli: Sprite;
  private readonly jet: Sprite;
  private readonly scream: Sprite;
  private readonly duck: Sprite;
  private readonly wake: Sprite;
  private readonly wing: Sprite;

  constructor(art: FuryArt, layer: Container) {
    this.scream = stuntProp(art, 'napalm', layer, 11, 154, 'pepper spray');
    this.scream.anchor.set(0.5, 0.96);
    this.wake = stuntProp(art, 'napalm', layer, 10, 131, 'wake');
    this.wake.anchor.set(0.93, 0.5);
    this.duck = stuntProp(art, 'napalm', layer, 9, 92, 'roast duck');
    this.wing = stuntProp(art, 'napalm', layer, 6, 41, 'hot wing');
    this.wing.anchor.set(0.76, 0.57);
    this.wing.tint = 0xff9720;
    this.jet = stuntProp(art, 'napalm', layer, 10, 126, 'jet');
    this.jet.anchor.set(0.93, 0.5);
    this.chilli = stuntProp(art, 'napalm', layer, 8, 77, 'warhead');
    this.chilli.anchor.set(0.6, 0.76);
  }

  /** Follow the pitch out of the tub. The chilli points along the tangent, landing directly under the next plume. @hot */
  private fire(t: number, span: number, hit: number, reach: number) {
    const at = hit - FALL;
    const p = ease.linear((t - at) / FALL);
    const start = cockpit(at, span);
    const y = altitude(at) + 29;
    const depth = laneDepth(span, reach);
    const dx = reach - depth - start;
    const dy = -36 - laneRise(depth) - y;
    const arc = 40 * p * (1 - p);
    const x = start + dx * p;
    const floor = y + dy * p - arc;
    const turn = Math.atan2(dy + 80 * p - 40, dx);
    this.chilli.position.set(x, floor);
    this.chilli.scale.set(0.32 + 0.34 * p);
    this.chilli.rotation = turn - 0.93;
    this.jet.position.set(x, floor);
    this.jet.rotation = turn;
    this.jet.setSize(24 + 55 * p, 40 + 23 * p);
    return 1 - ease.outQuad(p * 1.85);
  }

  /** A late draw still catches the ignition. Only one pepper can be in flight at once. @hot */
  launch(t: number, span: number, x: number, rise: number, tap: number) {
    let age = t;
    let recoil = 0;
    this.chilli.visible = false;
    for (let i = 0; i < NAPALM.length; i++) {
      const volley = NAPALM[i];
      if (!volley) continue;
      const hit = volley[0];
      if (t >= hit) age = t - hit;
      else if (t >= hit - FALL) {
        this.chilli.visible = true;
        recoil = this.fire(t, span, hit, volley[1]);
      }
    }
    this.jet.visible = this.chilli.visible;
    this.scream.visible = age < 0.23;
    const bark = ease.outQuad(age / 0.084);
    this.scream.alpha = 1 - ease.inCubic(age / 0.23);
    this.scream.setSize(122 - 51 * bark, 85 + 66 * bark);
    this.scream.position.set(x, -rise + 3);
    this.scream.rotation = 0.08 * Math.sin(21 * t) - 0.11 * tap;
    const prev = specialReach('napalm', Math.max(t - CHASE, 0));
    const depth = laneDepth(span, prev);
    const p = 1 - ease.outQuad(age / CHASE);
    this.burn(
      t,
      x + p * (prev - depth - x),
      rise + p * (laneRise(depth) - rise),
      tap,
    );
    return recoil;
  }

  /** The incendiary duck stays at the edge between strikes, pecking on the matching tap. @hot */
  private burn(t: number, x: number, rise: number, tap: number) {
    const lunge = 0.5 + 0.5 * Math.sin(37 * t);
    const big = ease.outBack((t - LAST) / 0.13);
    const end = 1 - ease.inCubic((t - 0.925) / 0.075);
    this.duck.alpha = end;
    this.wing.alpha = end;
    this.wake.alpha = end;
    this.duck.position.set(
      x - 14 + 9 * tap,
      -rise - 42 - 12 * lunge - 24 * big,
    );
    this.duck.rotation = -0.26 * lunge + 0.37 * tap;
    this.duck.setSize(88 + 47 * big + 15 * tap, 95 + 45 * big);
    this.wing.position.set(this.duck.x - 6, this.duck.y + 17);
    this.wing.rotation = -0.61 + 1.47 * lunge - 0.47 * tap;
    this.wing.setSize(39 + 12 * big);
    this.wake.position.set(x - 8, -rise - 16);
    this.wake.setSize(99 + 76 * tap + 66 * big, 74 + 23 * lunge);
    this.wake.rotation = 0.19 * lunge;
  }
}

class Sortie {
  private readonly tub: Tub;
  private readonly salvo: Salvo;

  constructor(art: FuryArt, layer: Container, side: Side) {
    this.tub = new Tub(art, layer, side);
    this.salvo = new Salvo(art, layer);
  }

  /** The rack jumps as each pilot drops its next bomb. @hot */
  pose(t: number, x: number, rise: number, tap: number, span: number) {
    const shot = this.salvo.launch(t, span, x, rise, tap);
    this.tub.pose(t, span, tap, shot);
  }
}

/** Two repurposed bathtubs with quacking ordnance and very poor ejector seats. */
export class Bombers extends Encore {
  constructor(decor: Container, art: FuryArt) {
    super(decor, art, 'napalm', Sortie);
  }
}
