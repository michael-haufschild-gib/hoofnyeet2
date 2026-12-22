import { Container, Graphics, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { BossActor } from '../../../sim/content/bosses';
import type { Enemy, FuryState, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stageHalf } from '../perch';
import { stagePin } from '../first/cameo';

const INK = 0x281439;
const BRASS = 0xffbf2e;
const STEEL = 0x97869e;

function skillet() {
  return new Graphics({ label: 'cast iron' })
    .moveTo(-118, -26)
    .bezierCurveTo(-101, 22, 93, 22, 118, -26)
    .lineTo(120, -45)
    .lineTo(-121, -45)
    .closePath()
    .fill(0x422a43)
    .stroke({ color: INK, width: 6 })
    .ellipse(0, -41, 121, 26)
    .fill(STEEL)
    .stroke({ color: INK, width: 5 })
    .ellipse(0, -41, 105, 17)
    .fill(0x33243c)
    .moveTo(-74, -12)
    .quadraticCurveTo(-44, -4, -24, -5)
    .stroke({ color: 0xf3cda7, width: 6, cap: 'round' });
}

function handle() {
  return new Graphics({ label: 'hot handle' })
    .roundRect(-109, -15, 109, 30, 13)
    .fill(BRASS)
    .stroke({ color: INK, width: 6 })
    .roundRect(-98, -12, 64, 22, 8)
    .fill(0xbe3732)
    .roundRect(-84, -11, 6, 20, 3)
    .fill(0xff7557)
    .circle(-15, 0, 8)
    .fill(INK)
    .circle(-17, -2, 4)
    .fill(0xfff3db);
}

/** Cod grabs the other handle on the return bill. Each successful lever tosses the actual chef. */
export class KitchenSink {
  private readonly pan = new Container({ label: 'cooking lesson' });
  private readonly iron = skillet();
  private readonly grip = handle();
  private readonly diners = new Container({ label: 'egg table' });
  private readonly platter: Sprite;
  private readonly rig: Container;
  private readonly spoon?: Container;
  private readonly eaten: boolean;
  private side: Side = 1;
  private served?: number;

  constructor(art: FuryArt, root: Container, rig: Container, actor: BossActor) {
    this.rig = rig;
    this.eaten = actor === 'chef';
    if (this.eaten) this.spoon = stagePin(rig, 'spoon');
    const chef = art.headliner('chef');
    const diner = chef[4];
    const runny = chef[5];
    if (!runny || !diner) throw new Error('Chef missing his table');
    this.platter = new Sprite(runny);
    this.platter.anchor.set(0.5);
    this.platter.scale.set(144 / runny.width);
    for (let i = 0; i < 3; i++) {
      const waiter = new Sprite(diner);
      waiter.anchor.set(0.5, 0.9);
      waiter.position.set(-53 + i * 58, -47);
      waiter.scale.set((i === 1 ? 79 : 63) / diner.width);
      waiter.rotation = (1 - i) * 0.22;
      this.diners.addChild(waiter);
    }
    this.diners.visible = false;
    this.platter.visible = false;
    this.pan.addChild(this.diners, this.iron, this.grip, this.platter);
    root.addChildAt(this.pan, 0);
    this.pan.visible = false;
  }

  private reset() {
    this.rig.pivot.y = 0;
    this.rig.position.set(0, 0);
    this.rig.rotation = 0;
    this.rig.scale.set(1);
    if (this.spoon) this.spoon.renderable = true;
  }

  private toss(t: number, flips: number) {
    const q = ease.linear(t / 0.68);
    const rise = Math.sin(q * Math.PI);
    this.rig.pivot.y = -122;
    this.rig.scale.set(1 - 0.14 * rise);
    this.rig.y = -122 - (45 + 8 * Math.min(6, flips)) * rise;
    this.rig.rotation = this.side * Math.PI * 2 * ease.smoothstep(q);
  }

  private deck(s: FuryState, e: Enemy) {
    for (const other of s.enemies) {
      if (other !== e && other.bout?.kind === 'pan') return true;
    }
    return false;
  }

  /** A handle is in the live lane. The iron itself stays below the hoof. @hot */
  pose(
    s: FuryState,
    e: Enemy,
    time: number,
    d: number,
    pin: { x: number; y: number },
    span: number,
  ) {
    const b = e.bout;
    const pan = this.pan;
    this.reset();
    pan.visible = false;
    if (b?.kind !== 'pan' || e.path.type === 'arc' || e.ammo) return;
    this.side = e.side;
    if (this.spoon) this.spoon.renderable = false;
    const joined = this.deck(s, e);
    const edge = Math.max(64, 250 - d);
    const age = b.flipped === undefined ? 1 : time - b.flipped;
    const spring = 1 - ease.smoothstep(age / 0.37);
    pan.visible = true;
    pan.scale.x = -e.side;
    this.iron.visible = !joined || this.eaten;
    const width = stageHalf(span);
    this.iron.scale.x = joined ? (width + 40) / 120 : 1;
    this.iron.position.set(joined ? width : 0, 19 - 7 * spring);
    this.grip.position.set(edge, -49 - 47 * spring);
    this.grip.scale.x = (edge + 8) / 109;
    this.grip.rotation = -0.2 - 0.45 * spring;
    if (this.eaten) this.toss(age, b.flips);
    else this.rig.rotation = e.side * (spring * 0.47 + (edge - 64) / 600);
    pin.x = -e.side * edge;
    pin.y = this.grip.y;
  }

  /** The chef's actual knockout gets the table. The fish is never served in his place. */
  serve(time: number) {
    if (this.eaten) this.served = time;
  }

  /** The existing knockout clock drives the tasting, even on a skipped frame. */
  finish(time: number) {
    this.reset();
    this.pan.visible = this.served !== undefined;
    if (this.served === undefined) return;
    const t = ease.smoothstep((time - this.served) / 0.18);
    this.grip.visible = false;
    this.iron.visible = true;
    this.iron.scale.x = 1;
    this.iron.position.set(0, 0);
    this.diners.visible = true;
    this.diners.y = 103 * (1 - t);
    this.platter.visible = true;
    this.platter.position.set(0, -67 - (1 - t) * 102);
    this.platter.rotation = -0.53 * (1 - t);
    this.rig.y = -87 * t;
    this.rig.rotation = this.side * 0.45 * t;
    this.rig.scale.set(1 - 0.19 * t, 1 - 0.42 * t);
  }
}
