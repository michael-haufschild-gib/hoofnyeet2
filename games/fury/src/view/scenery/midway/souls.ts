import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayAxle, midwayJoint } from './mechanism';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';

const PERIOD = 7.18;

/** Reverse the escapement to dislodge the halo, then wind back to the original speed. */
function wind(t: number) {
  const rate = (2 * Math.PI) / PERIOD;
  const stopped = Math.min(t, 2.28);
  const back = ease.inOutQuad((t - 2.64) / 0.44);
  const release = ease.inOutQuad((t - 3.2) / 2.1);
  const bounce = midwayArc(t - 2.28, 0.31);
  const travel = stopped + (t - stopped) * release;
  return -rate * travel + 0.255 * back * (1 - release) - 0.053 * bounce;
}

class RunawaySoul {
  private readonly chicken = new Container({ label: 'runaway soul' });
  private readonly head: Sprite;
  private readonly halo: Sprite;
  private readonly near: Sprite;
  private readonly far: Sprite;

  constructor(stage: Container, art: MidwaySheet) {
    stage.addChild(this.chicken);
    this.far = midwayJoint(this.chicken, art, 'wings', 11, 8, 4, 49);
    midwayJoint(this.chicken, art, 'belly', 0, 9, 24, 26);
    this.head = midwayJoint(this.chicken, art, 'spirit', -3, 0, 31, 46);
    this.near = midwayJoint(this.chicken, art, 'wings', -13, 9, 4, 49);
    this.near.scale.x = -1;
    this.halo = midwayJoint(stage, art, 'halo', 0, 0, 29, 29);
  }

  jam(w: MidwayWreck) {
    const struggle = Math.sin(w.elapsed * 13.3);
    this.chicken.x = w.mix(this.chicken.x, 918 + 16 * w.swing);
    this.chicken.y =
      w.mix(this.chicken.y, 473 + 3 * struggle - 10 * w.lift) - 64 * w.impact;
    this.chicken.rotation = w.mix(this.chicken.rotation, 0.37 + 0.36 * w.swing);
    this.near.rotation = w.mix(
      this.near.rotation,
      0.4 * struggle + 1.11 * w.left.pulse,
    );
    this.far.rotation = w.mix(
      this.far.rotation,
      -0.4 * struggle - 1.11 * w.right.pulse,
    );
    this.head.rotation = w.mix(this.head.rotation, -0.49 * w.lift);
    this.halo.position.set(
      w.mix(this.halo.x, 936 + 8 * w.swing),
      w.mix(this.halo.y, 446 - 8 * w.lift),
    );
    this.halo.rotation = w.mix(this.halo.rotation, 0.63 + 0.43 * w.swing);
    this.halo.scale.set(w.mix(this.halo.scale.x, 0.81));
    this.chicken.scale.set(
      w.mix(this.chicken.scale.x, -0.78),
      w.mix(this.chicken.scale.y, 0.78),
    );
  }

  frame(t: number) {
    this.chicken.visible = t < 4.93;
    this.halo.visible = t < 4.93;
    if (!this.chicken.visible) return;
    const size =
      ease.outQuad(t / 0.44) * (1 - ease.inOutQuad((t - 4.07) / 0.86));
    const u = ease.linear(t / 2.28);
    const hook = ease.inOutQuad((t - 2.64) / 0.44);
    const panic = midwayArc(t - 2.07, 1.59);
    const bounce = midwayArc(t - 2.28, 0.31);
    const down = ease.linear((t - 3.21) / 1.72);
    const fling = midwayArc(down, 1);
    const flap = Math.sin(t * 13 + 9 * panic);
    const peel = ease.smoothstep((t - 3.16) / 0.49);
    this.chicken.x =
      806 + 100 * u + 74 * midwayArc(u, 1) + 22 * hook - 22 * fling - 54 * down;
    this.chicken.y =
      388 +
      93 * u * u -
      95 * midwayArc(u, 1) -
      24 * hook -
      14 * bounce -
      66 * fling +
      110 * down;
    this.chicken.rotation = -0.53 * fling - 0.19 * flap + 0.62 * panic;
    this.chicken.scale.set(-0.78 * size, (0.78 + 0.13 * panic) * size);
    this.head.rotation = 0.24 * flap - 0.41 * panic;
    this.near.rotation = 0.52 * flap;
    this.far.rotation = 0.21 - 0.52 * flap;
    const catchUp = ease.smoothstep((t - 1.93) / 0.35) * (1 - peel);
    const x = this.chicken.x + 15 - 20 * fling;
    const y = this.chicken.y - 38 - 24 * fling;
    this.halo.position.set(
      x + (935 + 22 * hook - x) * catchUp,
      y + (454 - 24 * hook - y) * catchUp,
    );
    this.halo.rotation =
      -0.39 + 0.23 * flap + 0.82 * catchUp + Math.PI * 2 * ease.outQuad(down);
    this.halo.scale.set(0.81 * size);
  }
}

class CloudStream {
  private readonly vapor: Sprite[] = [];
  private readonly veil: Sprite[] = [];
  private readonly mist: Sprite[] = [];
  private readonly flow: Sprite[] = [];
  private readonly spill: Sprite[] = [];

  constructor(layer: Container, art: MidwaySheet) {
    for (let i = 0; i < 3; i++) {
      this.vapor.push(midwayJoint(layer, art, 'vapor', 0, 0, 36, 23));
      this.veil.push(midwayJoint(layer, art, 'veil', 0, 0, 42, 32));
      this.mist.push(midwayJoint(layer, art, 'mist', 0, 0, 26, 24));
      this.flow.push(midwayJoint(layer, art, 'fall', 0, 0, 16, 21));
      this.spill.push(midwayJoint(layer, art, 'cascade', 0, 0, 20, 21));
    }
  }

  private puff(
    mark: Sprite | undefined,
    x: number,
    y: number,
    r: number,
    size: number,
  ) {
    if (!mark) return;
    mark.visible = size > 0;
    mark.position.set(x, y);
    mark.rotation = r;
    mark.scale.set(size);
  }

  frame(t: number, tier: Tier) {
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.72 + i / 3) % 1;
      const h = tier > 1 && i === 2 ? 0 : midwayArc(u, 1);
      const v = (t * 0.95 + i / 3) % 1;
      const k = tier > 1 && i === 2 ? 0 : midwayArc(v, 1);
      this.puff(
        this.vapor[i],
        811 + 110 * u,
        376 - 26 * u + 9 * h,
        -0.35 * u,
        h * 0.91,
      );
      this.puff(
        this.veil[i],
        894 + 49 * u,
        361 - 26 * h + 46 * u * u,
        u - 0.2,
        h * 0.91,
      );
      this.puff(this.mist[i], 951 - 40 * u, 408 + 116 * u, -0.11 * u, h * 0.73);
      this.puff(this.flow[i], 809 + i * 4, 568 + 61 * v * v, 0, k * 0.56);
      this.puff(this.spill[i], 936 + i * 4, 573 + 55 * v * v, 0, k * 0.71);
    }
  }
}

/** A spirit's halo fouls the brass escapement. The shaft stays bolted to the shell. */
export class SecondhandSouls {
  readonly view = new Container({ label: 'Secondhand Souls' });
  private readonly spindle: Container;
  private readonly spirit: RunawaySoul;
  private readonly plume: CloudStream;

  constructor(art: MidwaySheet) {
    this.spindle = midwayAxle(
      this.view,
      1003.5,
      535.5,
      93.5 / 89,
      0,
      -7 / 89,
      125 / 89,
    );
    midwayJoint(this.spindle, art, 'spokes', 0, 0, 89, 89);
    midwayJoint(this.view, art, 'shade', 1003.5, 535.5, 97, 128);
    midwayJoint(this.view, art, 'hub', 980, 503);
    this.plume = new CloudStream(this.view, art);
    this.spirit = new RunawaySoul(this.view, art);
    midwayJoint(this.view, art, 'shell', 842, 395);
    midwayJoint(this.view, art, 'horn', 771, 334);
  }

  /** The fixed oblique projection keeps the outer rim still as the teeth turn. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = wreck
      ? Math.max(0, time - wreck.elapsed) % PERIOD
      : time % PERIOD;
    this.spindle.rotation = wind(t);
    this.spirit.frame(wreck ? Math.min(t, 4.929) : t);
    if (wreck) {
      this.spindle.rotation +=
        ((wreck.right.travel - wreck.left.travel) * Math.PI) / 9 +
        0.08 * wreck.impact;
      this.spirit.jam(wreck);
    }
    this.plume.frame(time, tier);
  }
}
