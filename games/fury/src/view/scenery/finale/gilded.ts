import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint, midwayLink } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

const TOSS = 0.65;

/** The diva tries to fly clear of her throne. Her ankle runs out of chain first. */
export class GildedParole {
  readonly view = new Container({ label: 'The Last Squawk' });
  private readonly links: Sprite[] = [];
  private readonly body = new Container({ label: 'parole' });
  private readonly head = new Container({ label: 'long live the queen' });
  private readonly leg: Sprite;
  private readonly claw: Sprite;
  private readonly far: Sprite;
  private readonly near: Sprite;
  private readonly crown: Sprite;
  private readonly beak: Sprite;
  private readonly neck: Sprite;
  private readonly down: Sprite[] = [];
  private ceiling = 0;
  private room = 1;
  private lateral = 0;
  private aim = 0;
  private ringX = 0;
  private ringY = 0;

  constructor(art: MidwaySheet) {
    for (let i = 0; i < 9; i++)
      this.links.push(midwayJoint(this.view, art, 'link', 0, 0, 3.5, 12));
    this.view.addChild(this.body);
    this.leg = midwayJoint(this.body, art, 'claw', -15, 21, 12, 9);
    this.claw = midwayJoint(this.body, art, 'claw', 15, 21, 12, 9);
    this.far = midwayJoint(this.body, art, 'plume', 14, -7, 73, 69);
    this.far.scale.set(-1, 1);
    this.neck = midwayJoint(this.body, art, 'royal spring', 21, -13, 6, 63);
    midwayJoint(this.body, art, 'hen', 0, 0, 54, 54);
    midwayJoint(this.body, art, 'ruff', 33, -23, 31, 31);
    this.near = midwayJoint(this.body, art, 'plume', -11, 2, 73, 69);
    midwayJoint(this.body, art, 'cuff', -13, 31, 14, 14);
    this.body.addChild(this.head);
    midwayJoint(this.head, art, 'soprano', 0, 0, 44, 48);
    this.beak = midwayJoint(this.head, art, 'beak', -0.25, 2.5, 7, 7);
    this.beak.scale.set(0.7, 0.76);
    this.crown = midwayJoint(this.view, art, 'crown', 0, -33, 39, 54);
    this.crown.scale.set(0.81);
    for (let i = 0; i < 4; i++)
      this.down.push(midwayJoint(this.view, art, 'down', 0, 0, 15, 15));
  }

  /** Save room for the comb in landscape and the end of the beak on very tall screens. */
  fitSky(top: number, visible: number) {
    this.ceiling = Math.max(0, -1024 * top);
    this.room = ease.smoothstep((visible - 0.32) / 0.16);
    this.lateral = ease.smoothstep((this.ceiling - 100) / 160);
    this.aim = 1008 + 40 * ease.smoothstep((this.ceiling - 281) / 60);
  }

  private tether(x: number, y: number, sag: number) {
    let ax = 833;
    let ay = 552;
    let i = 0;
    for (const link of this.links) {
      const u = ++i / this.links.length;
      const bx = 833 + (x - 833) * u;
      const by = 552 + (y - 552) * u + sag * midwayArc(u, 1);
      midwayLink(link, ax, ay, bx, by);
      // Link centers overlap by one rim so the chain stays interlocked when stretched.
      link.scale.x *= 24 / 17;
      link.scale.y = i % 2 === 0 ? 0.57 : 0.76;
      if (i === 7) {
        this.ringX = bx;
        this.ringY = by;
      }
      ax = bx;
      ay = by;
    }
  }

  private squawk(
    time: number,
    stretch: number,
    w: MidwayWreck | null,
    toss: number,
    lunge: number,
    jerk: number,
  ) {
    const loose = w?.entered ?? 0;
    const shake = w ? w.right.reach - w.left.reach : 0;
    const lift = w?.lift ?? 0;
    const loft = Math.min(
      478 - this.ceiling,
      32 + 12 * stretch + 10 * (w?.impact ?? 0) + 6 * lift,
    );
    const thrust =
      32 + 14 * stretch + loose * (44 + 12 * Math.sin(7 * time)) + 28 * lift;
    const line = Math.min(537, this.ceiling + 85 + loft);
    const rise = Math.max(line - this.body.y + 13, -thrust);
    const reach = 17 + 9 * Math.sin(3.4 * time) + 48 * shake;
    const turn =
      -0.27 * stretch - 0.22 * loose + 0.11 * Math.sin(7 * time) + 0.31 * shake;
    // The spring uncoils sideways under the scoreboard. Leave the crown on the old arc.
    this.dethrone(
      this.body.x + 21 + reach - 65 * lunge + loft * Math.sin(turn),
      this.body.y - 13 + rise - loft * Math.cos(turn),
      turn + 0.1 * Math.sin(4.2 * time) - 0.46 * (w?.power ?? 0),
      w?.swing ?? 0,
      toss,
      jerk,
    );
    const low =
      Math.min(530, this.ceiling + 192) - 12 * lift - 7 * Math.sin(7 * time);
    const dx = reach + 89 * lunge;
    const dy = rise + (low - this.body.y + 13 - rise) * lunge;
    this.head.position.set(21 + dx, dy - 13);
    this.head.rotation = turn + 0.42 * lunge;
    this.neck.rotation = Math.atan2(dy, dx) + Math.PI * 0.25;
    this.neck.scale.set(Math.sqrt(dx * dx + dy * dy) / (57 * Math.SQRT2));
    const gape = (Math.sin(13 * time) + 1) * 0.5;
    this.beak.rotation = 0.08 - 0.39 * gape + 0.11 * stretch;
  }

  private dethrone(
    x: number,
    y: number,
    tilt: number,
    shake: number,
    toss: number,
    jerk: number,
  ) {
    const air = midwayArc(toss, 1);
    const height = Math.min(69, Math.max(0, y - this.ceiling - 55));
    const loose = tilt - 0.33 * shake;
    const snag = 0.08 + 0.52 * shake + 0.55 * jerk;
    const drift = this.lateral * ease.outQuad(toss * 4);
    const path = x + (this.aim - x) * drift;
    this.crown.position.set(
      path + (this.ringX - path) * toss - 32 * (1 - this.lateral) * air,
      y + (this.ringY - y) * toss * toss - height * air,
    );
    this.crown.rotation = loose + (snag - loose - 2 * Math.PI) * toss;
  }

  private molt(time: number, tier: Tier, flight: number) {
    let i = 0;
    for (const feather of this.down) {
      const u = (time * 0.64 + i * 0.25) % 1;
      const side = i % 2 === 0 ? 1 : -1;
      const arc = midwayArc(u, 1);
      feather.visible = flight > 0.12 && (tier < 2 || i < 2);
      feather.position.set(
        926 + side * (66 + u * 73 + Math.sin(15 * u) * 9),
        478 + 87 * u - arc * 62,
      );
      feather.rotation = side * (u * 5.2 - 0.4);
      feather.scale.set(arc * flight);
      i++;
    }
  }

  /** The first blow loosens the neck spring. Each side pulls the other way. @hot */
  frame(time: number, tier: Tier, w: MidwayWreck | null) {
    const t = time % 4.86;
    const flight =
      ease.outQuad((t - 0.57) / 0.66) - ease.inQuad((t - 1.67) / 0.57);
    const stretch =
      midwayArc(t - 1.19, 0.66) + 0.58 * midwayArc(t - 2.25, 0.46);
    const held = w?.mix(flight, 0.35 + 0.08 * Math.sin(3.6 * time)) ?? flight;
    const lift = w?.lift ?? 0;
    const toss = ease.linear((w?.releaseAge ?? -1) / TOSS);
    const lunge = this.lateral * ease.smoothstep((toss - 0.12) / 0.7);
    const pull =
      (w?.entered ?? 0) *
      (96 + 72 * (w?.power ?? 0) - 65 * (this.lateral - lunge));
    const x =
      905 + held * 49 + 10 * (w?.swing ?? 0) + pull * (0.5 + 0.5 * this.room);
    const y = Math.max(
      this.ceiling + 102,
      536 - 89 * held + 4 * stretch - 22 * lift,
    );
    const beat = Math.sin(15 * time);
    this.body.position.set(x, y);
    this.leg.rotation = 0.31 * held;
    this.claw.rotation = -0.52 * held + 0.18 * Math.sin(time * 4.4);
    this.far.rotation = 0.49 - (0.24 + 0.83 * held + 0.19 * lift) * beat;
    this.near.rotation = -0.83 + (0.31 + 0.82 * held + 0.21 * lift) * beat;
    const jerk = midwayArc((w?.releaseAge ?? -1) - TOSS, 0.32);
    const sag =
      28 * (1 - held) - ease.outQuad(toss) * (75 + 16 * lift + 28 * jerk);
    this.tether(x - 13, y + 31, Math.max(this.ceiling + 55 - y - 31, sag));
    this.squawk(time, stretch, w, toss, lunge, jerk);
    this.molt(time, tier, Math.max(held, w?.entered ?? 0));
  }
}
