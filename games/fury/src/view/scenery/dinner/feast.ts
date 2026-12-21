import { Container, type MeshSimple, type Texture } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { Atlas } from '../../../../../../packages/render/src/index';
import type { FuryArt } from '../../art';
import { BANQUET_PIECES, dinnerJoint, type BanquetArt } from './pieces';
import { banquetCutout } from './silhouettes';
import { SleepingRoast } from './roast';
import { CARVING_TIME } from './carve';

const HANGERS = [
  [310, 169],
  [349, 135],
  [435, 87],
  [487, 34],
  [562, 108],
  [618, 142],
  [648, 165],
] as const;

function suspend(parent: Container, parts: BanquetArt) {
  return HANGERS.map(([x, y]) => {
    const cable = parts.frame(x === 487 ? 'chain' : 'rope');
    const rope = dinnerJoint(
      parent,
      cable,
      x,
      y,
      cable.width / 2,
      cable.height,
    );
    return { rope, x, y };
  });
}

function bounce(t: number, duration: number) {
  const u = ease.linear(t / duration);
  return 4 * u * (1 - u);
}

/** Seven fixed ceiling hooks carry the restored bell. The bird's drumsticks return the favour. */
export class DinnerBell {
  readonly view = new Container({ label: 'Last Supper Club' });
  readonly rig = this.view.addChild(new Container({ label: 'supper' }));
  private readonly roast: SleepingRoast;
  private readonly cover: MeshSimple;
  private readonly cords;
  private serving = false;
  private roadAfter: number | null = null;
  private readonly table = { joint: 450, wide: 0, short: 0, ceiling: 0 };

  constructor(sheet: Texture, art: FuryArt) {
    const parts = new Atlas(sheet, BANQUET_PIECES);
    this.view.once('destroyed', () => parts.destroy());
    this.roast = new SleepingRoast(this.rig, parts, art);
    this.cords = suspend(this.rig, parts);
    this.cover = banquetCutout(this.rig, parts, 'cloche', 478, 405, 306, 385);
    banquetCutout(this.view, parts, 'tray', 208, 542, 0, 0);
  }

  /** Aim the cords through their ceiling hooks without stretching the gilded braids. */
  private hang() {
    const sin = Math.sin(this.cover.rotation);
    const cos = Math.cos(this.cover.rotation);
    for (let i = 0; i < this.cords.length; i++) {
      const socket = this.cords[i];
      if (!socket) continue;
      const { rope, x, y } = socket;
      const dx = x - 478;
      const dy = y - 405;
      rope.x = this.cover.x + dx * cos - dy * sin;
      rope.y = this.cover.y + dx * sin + dy * cos;
      rope.rotation = Math.atan2(x - rope.x, rope.y + 180);
    }
  }

  /** A long warning hoist, a short drop, then a second swing as the winch catches. */
  private swing(t: number, p: number, crush: number, enter: number) {
    const hoist =
      ease.smoothstep((p - 1.48) / 0.89) - ease.inQuad((p - 2.37) / 0.32);
    const rock = Math.sin(t * 1.56);
    const recoil = bounce(p - 2.83, 1.33);
    const x = 478 + 29 * rock;
    const y =
      388 - 15 * Math.sin(2.1 * t) - 99 * hoist + 132 * crush - 81 * recoil;
    const angle = 0.055 * Math.sin(t * 1.56 - 0.49) + 0.13 * recoil;
    this.cover.x += (x - this.cover.x) * (1 - enter);
    this.cover.y += (y - this.cover.y) * (1 - enter);
    this.cover.rotation += (angle - this.cover.rotation) * (1 - enter);
  }

  /** A first double kick launches it. Each landed hoof can keep it in the air afterwards. */
  private volley(
    t: number,
    age: number,
    rise: number,
    force: number,
    side: number,
  ) {
    const lift = bounce(age - 0.53, 0.89);
    const bank = side * 0.013 + 0.012 * Math.sin(t * 2.54);
    this.cover.x = 478 + 9 * Math.sin(t * 1.86) + 27 * lift - 19 * force * side;
    this.cover.y = 522 - 108 * rise - 163 * lift - force * 94;
    this.cover.rotation = bank + 0.21 * lift + force * (0.1 + 0.16 * side);
  }

  /** Cut between the drifting sign and Buttercup's hats. Split scores narrow that gap. */
  setTable(visible: number, focus: number, room: number) {
    const { table, rig } = this;
    table.wide = ease.smoothstep((visible - 0.74) / 0.14);
    table.short = ease.linear((1 - rig.scale.x) / 0.12);
    const x = 1536 * (focus - visible * (0.156 - 0.048 * table.wide));
    table.joint = rig.pivot.x + (x - rig.x) / rig.scale.x;
    table.ceiling = rig.pivot.y - room / rig.scale.y;
  }

  /** Count from the closing bell even if this print was off camera at departure. */
  depart(delay: number) {
    this.roadAfter ??= delay;
  }

  /** Even the lowest tier keeps the full pantomime. @hot */
  frame(
    t: number,
    _tier: Tier,
    age: number,
    left: number,
    right: number,
    lift: number,
    served: number,
  ) {
    const phase = t % 7.15;
    const slam =
      ease.inQuad((phase - 2.37) / 0.32) - ease.outQuad((phase - 2.83) / 0.55);
    const panic =
      ease.smoothstep((phase - 2.66) / 0.18) -
      ease.smoothstep((phase - 4.4) / 0.86);
    const enter = ease.smoothstep(age / 0.27);
    const rise = ease.smoothstep((age - 0.31) / 0.19);
    const first =
      ease.smoothstep((age - 0.32) / 0.17) -
      ease.smoothstep((age - 0.53) / 0.33);
    const ready = ease.smoothstep((age - 1.31) / 0.18);
    const pressed = slam + (1 - rise - slam) * enter;
    const awake = panic + (1 - panic) * enter;
    this.volley(t, age, rise, ready * lift, right - left);
    if (enter < 1) this.swing(t, phase, slam, enter);
    if (served >= 0) {
      const hoist = ease.smoothstep((served - 0.04) / 0.38);
      this.cover.y +=
        (224 - this.cover.y) * hoist - 24 * bounce(served - 0.42, 0.47);
      this.cover.rotation -= 0.09 * hoist;
    }
    this.hang();
    const road = this.roadAfter === null ? -1 : served - this.roadAfter;
    const wince = road < 0 ? 0 : bounce(road - CARVING_TIME, 0.34);
    this.roast.recoil(
      t,
      awake,
      panic * (1 - enter) + first + wince,
      pressed,
      lift,
    );
    this.roast.kick(
      this.cover,
      t,
      panic * (1 - enter),
      ready,
      first,
      left,
      right,
    );
    if (served >= 0 || this.serving) {
      this.serving = served >= 0;
      this.roast.carve(served, road, this.table);
    }
  }
}
