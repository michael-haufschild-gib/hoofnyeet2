import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';
import { midwayArc } from '../midway/mechanism';
import type { VenueImpact } from '../venues/response';
import { ventImpulse } from '../vents/marks';
import { swimRim } from './dive';
import { RoyalSplash } from './throne';
import { VenueTube } from './tube';
import { costumePath } from '../../players/program';

const TAU = 2 * Math.PI;

class Suction {
  private readonly shaft;
  private readonly glove;
  private readonly cup;
  private readonly eyes;
  private readonly seal;
  private readonly rubber = new Container({ label: 'stuck plunger' });

  constructor(layer: Container, art: FuryArt) {
    this.seal = stuntProp(art, 'soak', layer, 9, 140, 'glass seal');
    this.shaft = stuntProp(art, 'soak', layer, 5, 129, 'pump handle');
    this.shaft.anchor.set(0.47, 0.91);
    this.glove = stuntProp(art, 'soak', layer, 7, 62, 'grip');
    layer.addChild(this.rubber);
    this.cup = stuntProp(art, 'soak', this.rubber, 4, 139, 'rubber cup');
    this.cup.anchor.y = 0.72;
    this.eyes = stuntProp(art, 'soak', this.rubber, 6, 76, 'judge');
  }

  /** The red lip sticks, the stem telescopes and the glove plunges deep into the stand. @hot */
  frame(t: number, w: VenueImpact, span: number) {
    const stick = ease.inQuad(w.elapsed / 0.33);
    const squash = ventImpulse(w.elapsed, 0.25, 0.34, 0.53);
    const pull = ease.outBack((w.elapsed - 0.34) / 0.33);
    const pressure = Math.max(0.71 * squash, w.hit * stick);
    const jump = midwayArc(w.elapsed, 0.33);
    const x = -198 - 136 * span - 12 * stick;
    const y =
      -87 -
      46 * stick -
      21 * stick * (1 - span) -
      76 * jump +
      5 * Math.sin(t * 2) * (1 - stick);
    const size = 0.64 + 0.48 * stick;
    this.seal.visible = stick === 1;
    this.seal.position.set(x, y + 15);
    this.seal.scale.set(1.11 + 0.22 * pressure, 0.38);
    this.rubber.position.set(x, y + 7);
    this.rubber.scale.set(
      size * (1 + 0.14 * pressure),
      size * (1 - 0.41 * pressure),
    );
    this.rubber.rotation = -0.36 * (1 - stick) + 0.34 * jump;
    this.eyes.position.set(8 + 8 * w.sway, -12 - 11 * pressure);
    const gripX = x - 36 + (180 + 61 * span + 64 * pressure) * pull;
    const gripY = y - 89 - 26 * w.sway + (52 + 21 * (1 - span)) * pressure;
    const jointY = y - 47 * size * (1 - 0.41 * pressure);
    const dx = gripX - x;
    const dy = gripY - jointY;
    this.shaft.position.set(x, jointY);
    this.shaft.rotation = Math.atan2(dx, -dy) - 0.052;
    this.shaft.scale.set(0.99, Math.hypot(dx, dy) / 119);
    this.glove.position.set(gripX, gripY);
    this.glove.rotation =
      0.35 * Math.sin(t * 4) + Math.PI * pull - 0.68 * pressure;
  }
}

class Swimmer {
  private readonly float = new Container({ label: 'reef swimmer' });
  private readonly far;
  private readonly near;
  private readonly guest;
  private readonly cheering;
  private readonly panic;
  private readonly column: number;

  constructor(layer: Container, art: FuryArt, column: number) {
    this.column = column;
    this.cheering =
      column === 0
        ? art.fan('sealFan')
        : column < 0
          ? art.fan('guardFan')
          : art.actor('siren');
    this.panic = column === 0 ? art.cutout('ringpull', 6) : this.cheering;
    layer.addChild(this.float);
    this.far = this.float.addChild(swimRim(art, 0));
    this.guest = this.float.addChild(pictureOf(this.cheering, 86));
    this.guest.anchor.set(0.5, 0.72);
    this.guest.label = 'flustered fan';
    this.near = this.float.addChild(swimRim(art, 72));
  }

  /** The float lands upright with the bather still threaded through it upside down. @hot */
  frame(t: number, feed: number, w: VenueImpact, span: number, bowl: Sprite) {
    const col = this.column;
    const age = feed - (col + 1) * 0.16;
    const take = ease.inQuad(age / 0.62);
    const up = ease.outQuad((age - 0.68) / 0.19);
    const shoot = ease.linear((age - 0.68) / 0.84);
    const fall = midwayArc(shoot, 1);
    const overturn = ease.smoothstep(shoot);
    const rest = -19 + col * (81 + span * 26);
    const hit = w.hit * w.hold;
    const home = -135 - 18 * col * w.sway - 6 * Math.sin(4 * t + col);
    const whirl = Math.PI * 2.6 * take + col * 0.8;
    const radius = 69 * midwayArc(take, 1);
    const waterX = bowl.x - 16;
    const waterY = bowl.y + 3;
    const x = rest + (9 - rest) * take + radius * Math.cos(whirl);
    const y = home + (-62 - home) * take + radius * 0.57 * Math.sin(whirl);
    const mark = 1 - take + up;
    this.float.visible = mark > 0;
    if (!this.float.visible) return;
    this.float.position.set(
      take < 1 ? x + 21 * hit : waterX + (rest - waterX + 32 * hit) * shoot,
      take < 1
        ? y - 9 * hit
        : waterY + (home - waterY) * shoot - (116 + 15 * col) * fall - 18 * hit,
    );
    this.float.scale.set(mark);
    this.float.rotation =
      0.13 * Math.sin(3 * t + col) + 0.31 * w.sway + TAU * (take + shoot);
    const faced = age < 0 ? this.cheering : this.panic;
    if (this.guest.texture !== faced) {
      this.guest.texture = faced;
      this.guest.setSize(86);
    }
    this.guest.rotation = -0.37 * w.sway - Math.PI * overturn;
    this.guest.y = -13 - 30 * overturn - 14 * hit;
    this.far.y = this.near.y = this.guest.y;
    this.far.rotation = this.near.rotation =
      0.16 * w.sway + 0.09 * Math.sin(4 * t + col);
    this.far.scale.set(0.56 + 0.16 * span, 0.23 + 0.025 * hit);
    this.near.scale.copyFrom(this.far.scale);
  }
}

/** The familiar golden throne upstage throws its passengers clear even before the king arrives. */
export class Backwash {
  readonly view = new Container({ label: 'underwater grandstand' });
  readonly ready = 0.64;
  private readonly art: FuryArt;
  private readonly trap;
  private readonly plug;
  private readonly drain;
  private readonly pump;
  private readonly bowl;
  private readonly jet;
  private readonly swimmers: Swimmer[] = [];
  private readonly falls: Sprite[] = [];
  private live: RoyalSplash | undefined;

  constructor(art: FuryArt) {
    this.art = art;
    this.trap = new VenueTube(
      this.view,
      art.get(costumePath('soak')),
      1,
      'flush-pipe',
    );
    this.drain = stuntProp(art, 'ringpull', this.view, 4, 148, 'plughole');
    this.plug = this.view.addChild(pictureOf(art.actor('stopper'), 146));
    this.plug.label = 'royal plug';
    this.bowl = this.view.addChild(pictureOf(art.actor('stopper', 1), 194));
    this.bowl.label = 'royal bowl';
    this.jet = stuntProp(art, 'ringpull', this.view, 5, 145, 'flushed');
    this.jet.anchor.set(0.49, 0.95);
    for (let i = -1; i <= 1; i++)
      this.swimmers.push(new Swimmer(this.view, art, i));
    this.pump = new Suction(this.view, art);
    for (const item of [6, 0, 6, 0])
      this.falls.push(
        stuntProp(art, 'ringpull', this.view, item, 70, 'pumped out'),
      );
  }

  /** Keep all wet effects with the rig. The departing boss owns their destruction. */
  throne(boss: Container) {
    if (this.live?.owner !== boss) {
      const rig = boss.getChildByLabel('bidet');
      if (!rig) return undefined;
      this.live = new RoyalSplash(this.art, boss, rig);
    }
    return this.live;
  }

  private release(t: number, feed: number, w: VenueImpact, span: number) {
    const tug = ease.smoothstep((w.elapsed - 0.28) / 0.29);
    const launch = midwayArc(w.elapsed - 0.29, 0.48);
    this.drain.position.set(9, -62);
    this.drain.scale.set(1.22, 0.56 + 0.11 * w.hit);
    this.drain.rotation = 0.13 * w.sway;
    this.plug.position.set(
      13 - (103 + 42 * span) * tug - 22 * w.sway,
      -86 - 59 * launch - 18 * w.hit,
    );
    this.plug.scale.set(1 - 0.4 * tug, 0.72 - 0.12 * tug);
    this.plug.rotation = 0.07 * Math.sin(2 * t) - 3.9 * tug - 0.38 * w.sway;
    const plume = ventImpulse(feed, 0.58, 0.84, 1.49);
    const gush = Math.max(plume, w.hit * ease.linear(feed - 0.8));
    this.bowl.position.set(
      185 + 133 * span + 8 * w.sway,
      -114 - 11 * gush + 3 * Math.sin(2 * t),
    );
    this.bowl.rotation = 0.1 * w.sway + 0.16 * plume;
    const elapsed = feed < 1.4 ? feed - 0.58 : w.age();
    const wave = elapsed < 0 ? -1 : elapsed / 0.22;
    this.trap.wind(
      0,
      9,
      -62,
      this.bowl.x * 0.51,
      13,
      this.bowl.x - 11,
      this.bowl.y + 54,
      13,
      wave,
    );
    this.jet.visible = gush > 0;
    this.jet.position.set(this.bowl.x - 16, this.bowl.y + 3);
    this.jet.scale.set(0.71 * gush, 1.07 * gush);
    this.jet.rotation = 0.14 * Math.sin(t * 12) - 0.14;
  }

  /** The swimmers go once. The next pumps blast the stragglers out one at a time. @hot */
  frame(t: number, feed: number, w: VenueImpact, span: number, tier: number) {
    if (this.live?.owner.destroyed) this.live = undefined;
    this.live?.frame(t);
    this.pump.frame(t, w, span);
    this.release(t, feed, w, span);
    for (const swimmer of this.swimmers)
      swimmer.frame(t, feed, w, span, this.bowl);
    const count = tier < 2 ? 4 : 2;
    for (let i = 0; i < this.falls.length; i++) {
      const bit = this.falls[i];
      if (!bit) continue;
      const age = w.burst(i, count);
      const u = ease.linear(age / 0.63);
      bit.visible = feed - age > 1.48 && u > 0 && u < 1 && i < count;
      if (!bit.visible) continue;
      const out = midwayArc(u, 1);
      bit.rotation = TAU * u;
      bit.position.set(
        this.bowl.x - 16 - u * (88 + 24 * i + span * 71),
        this.bowl.y + 3 - out * (132 + 9 * i),
      );
      bit.scale.set(0.62 * ventImpulse(u, 0, 0.49, 1));
    }
  }
}
