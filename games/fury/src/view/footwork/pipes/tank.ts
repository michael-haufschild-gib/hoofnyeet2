import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { PorcelainJet } from './jet';
import { ventImpulse } from '../../scenery/vents/marks';
import {
  EndAct,
  type FinaleFrame,
  FinaleScatter,
  splitPainting,
} from '../end/stage';
import { pipeBurst, pipeCel } from './plumbing';

const SMILE = [
  [0, 176],
  [63, 164],
  [85, 158],
  [99, 172],
  [136, 183],
  [168, 177],
  [195, 164],
  [207, 153],
  [224, 170],
  [288, 170],
] as const;

function hub(parent: Container, x: number, y: number) {
  const piece = parent.addChild(new Graphics({ label: 'brass hub' }));
  piece.context.batchMode = 'batch';
  piece.circle(0, 0, 12).fill(0x713b25).stroke({ color: 0xffc344, width: 3 });
  piece
    .moveTo(-9, 0)
    .lineTo(9, 0)
    .moveTo(0, -9)
    .lineTo(0, 9)
    .stroke({ color: 0xd88728, width: 4, cap: 'round' });
  piece.circle(0, 0, 4).fill(0xffe695);
  piece.position.set(x - 144, y - 144);
  return piece;
}

class Cistern {
  private readonly tank;
  private readonly barrel;
  private readonly wheels;
  muzzleX = 0;
  muzzleY = 0;

  constructor(art: FuryArt, parent: Container) {
    this.tank = parent.addChild(new Container({ label: 'armoured bathroom' }));
    pipeCel(art, this.tank, 8, 288, 'potty tracks');
    this.wheels = [
      hub(this.tank, 32, 175),
      hub(this.tank, 77, 184),
      hub(this.tank, 145, 194),
      hub(this.tank, 209, 188),
    ];
    this.barrel = pipeCel(art, parent, 9, 194, 'cistern cannon');
    this.barrel.anchor.set(78 / 288, 186 / 288);
  }

  /** The turret traverses while the treads cross the stage. Muzzle coordinates include the recoil. @hot */
  position(f: FinaleFrame, at: number) {
    const time = f.age - at;
    const roll = ease.smoothstep(
      (f.age - f.first - 0.08) / (f.second - f.first - 0.319),
    );
    const turn = ease.smoothstep((f.age - f.first - 0.179) / 0.206);
    const aim = ease.smoothstep((f.age - f.second - 0.026) / 0.31);
    const lead = at === f.last ? 0.431 : 0.219;
    const kick = ventImpulse(time, -lead, -lead + 0.066, -lead + 0.197);
    const enter = ease.outCubic(f.age / 0.259);
    const recoil = ease.outQuad((f.age - f.last + 0.253) / 0.471);
    const dir = 1 - 2 * turn;
    const lane = Math.min(211, 0.321 * f.w);
    const x =
      lane * (2 * roll - 1) +
      124 * recoil -
      dir * 19 * kick -
      174 * (1 - enter);
    const y = f.floor - 76 - (f.floor - 218) * 4 * roll * (1 - roll) + 6 * kick;
    this.tank.position.set(x, y);
    this.tank.scale.set(0.873 + 0.064 * kick, 0.873 - 0.074 * kick);
    this.tank.rotation = 0.083 * dir * kick + 0.094 * recoil;
    this.tank.alpha = this.barrel.alpha = enter * (1 - recoil);
    const angle = dir * (-0.348 - 0.278 * aim - 0.17 * kick);
    this.barrel.position.set(x - dir * (12 + 19 * kick), y - 68);
    this.barrel.rotation = angle;
    this.barrel.scale.set(dir * 0.698, 0.698);
    const x0 = 177 * this.barrel.scale.x;
    const y0 = -43 * this.barrel.scale.y;
    this.muzzleX = this.barrel.x + x0 * Math.cos(angle) - y0 * Math.sin(angle);
    this.muzzleY = this.barrel.y + x0 * Math.sin(angle) + y0 * Math.cos(angle);
    for (const wheel of this.wheels) wheel.rotation = x / 21;
  }
}

class GiantRound {
  private readonly ball;
  private readonly grin;
  private gap = 0;
  private readonly a;
  private readonly b;
  constructor(art: FuryArt, rear: Container) {
    this.a = new PorcelainJet(rear, 'left blowback', 'muck');
    this.b = new PorcelainJet(rear, 'right blowback', 'muck');
    this.ball = rear.addChild(new Container({ label: 'three ton round' }));
    const shell = splitPainting(
      art.stuntProp('LRLLX', 10),
      SMILE,
      'smoking fuse',
      'septic grin',
    );
    const mouth = this.ball.addChild(new Graphics());
    mouth.context.batchMode = 'batch';
    mouth.ellipse(0, 32, 74, 40).fill(0x451432);
    mouth.ellipse(4, 50, 31, 8).fill(0xec5162);
    this.grin = this.ball.addChild(shell.base);
    this.ball.addChild(shell.top);
  }

  /** Open only the painted mouth. The outer columns still touch the upper half of the face. @hot */
  private smile(laugh: number) {
    if (laugh === this.gap) return;
    this.gap = laugh;
    const p = this.grin.geometry.positions;
    for (let i = 0; i < SMILE.length; i++) {
      const point = SMILE[i];
      if (!point) continue;
      const weight = ease.smoothstep((76 - Math.abs(point[0] - 144)) / 31);
      p[4 * i + 1] = point[1] - 144 + 18 * weight * laugh;
    }
    this.grin.geometry.getBuffer('aPosition').update();
  }

  /** The projectile comes toward the lens. Its split grin opens two jets aimed at opposite lanes. @hot */
  fire(f: FinaleFrame, cannon: Cistern) {
    const t = f.age - f.last;
    const u = ease.linear(1 + t / 0.431);
    const jump = 4 * u * (1 - u);
    const hit = ventImpulse(t, -0.042, 0.045, 0.189);
    const leave = ease.outQuad((t - 0.257) / 0.466);
    const laugh =
      ventImpulse(t, -0.092, 0.023, 0.192) +
      ventImpulse(t, 0.137, 0.229, 0.391);
    const size =
      0.212 +
      Math.min(0.794, (f.floor - 197) / 307) * ease.smoothstep(u) -
      0.241 * leave;
    const top = Math.min(f.floor - 274, 0.375 * f.floor);
    this.ball.visible = f.age >= f.last - 0.431;
    this.ball.position.set(
      cannon.muzzleX * (1 - u) - 0.217 * f.w * leave,
      cannon.muzzleY * (1 - u) +
        top * u -
        0.074 * f.floor * jump +
        12 * hit -
        66 * Math.sin(Math.PI * leave),
    );
    this.ball.scale.set(size * (1 + 0.14 * hit), size * (1 - 0.167 * hit));
    this.ball.rotation = -1.74 * (1 - u) * (1 - u) - 0.164 * hit - 5.43 * leave;
    this.smile(laugh);
    this.ball.updateLocalTransform();
    const firstLeft = (f.aim(2)?.x ?? -1) <= 0;
    this.blow(f, this.a, -1, firstLeft ? 0 : 1, laugh);
    this.blow(f, this.b, 1, firstLeft ? 1 : 0, laugh);
  }

  /** Each stream begins in its own moving cheek, whichever lane was booked first. @hot */
  private blow(
    f: FinaleFrame,
    jet: PorcelainJet,
    side: number,
    rank: number,
    laugh: number,
  ) {
    const mark = f.aim(2, rank);
    const m = this.ball.localTransform;
    const x = 86 * side,
      y = 39 + 14 * laugh;
    jet.run(
      f.age - f.last,
      m.tx + x * m.a + y * m.c,
      m.ty + x * m.b + y * m.d,
      mark?.x ?? side * 182,
      mark?.y ?? f.floor - 26,
      Math.min(f.floor * 0.237, 113),
      !!mark,
    );
  }
}

/** Two ranging shots of toilet paper precede one grinning, three-ton projectile. */
export class SepticTank extends EndAct {
  private readonly cannon;
  private readonly first;
  private readonly second;
  private readonly round;
  private readonly spray;
  private readonly crash;

  constructor(art: FuryArt) {
    super();
    this.cannon = new Cistern(art, this.rear);
    this.first = pipeCel(art, this.rear, 11, 129, 'first roll');
    this.second = pipeCel(art, this.rear, 11, 139, 'second roll');
    this.round = new GiantRound(art, this.rear);
    this.spray = new FinaleScatter(art, this.front, [
      'spark',
      'eye',
      'spark',
      'tooth',
      'bone',
      'spark',
    ]);
    this.crash = new FinaleScatter(art, this.rear, [
      'eye',
      'spark',
      'heart',
      'spark',
      'bone',
      'spark',
      'tooth',
      'eye',
    ]);
  }

  /** A paper round visibly unspools from the bore before ricocheting off its target. @hot */
  private range(f: FinaleFrame, roll: Sprite, at: number, side: number) {
    const t = f.age - at;
    const u = ease.linear(1 + t / 0.219);
    const across = ease.outQuad(u);
    const lift = ease.outQuad(t / 0.345);
    const target = f.aim(at === f.first ? 0 : 1);
    const x = target?.x ?? side * 178,
      y = target?.y ?? f.floor - 42;
    roll.visible = f.age >= at - 0.219 && t < 0.345;
    roll.position.set(
      this.cannon.muzzleX * (1 - across) +
        x * across +
        side * (114 * lift + 84 * u * (1 - u)),
      this.cannon.muzzleY * (1 - u) +
        y * u -
        f.floor * (0.489 * lift + 0.288 * 4 * u * (1 - u)),
    );
    roll.rotation = side * (0.775 * u + 4.61 * lift);
    const scale = (0.209 + 0.246 * u) * (1 - ease.inQuad(lift));
    roll.scale.set(-side * scale, scale);
  }

  /** @hot */
  pose(f: FinaleFrame) {
    const at =
      f.age < f.second - 0.234
        ? f.first
        : f.age < f.last - 0.453
          ? f.second
          : f.last;
    this.cannon.position(f, at);
    this.range(f, this.first, f.first, 1);
    this.range(f, this.second, f.second, -1);
    this.round.fire(f, this.cannon);
    const hit = f.age < f.second - 0.09 ? f.first : f.second;
    pipeBurst(f, this.spray, hit === f.first ? 0 : 1, f.age - hit, 139);
    pipeBurst(f, this.crash, 2, f.age - f.last, 142, 1.12);
  }

  /** Unrolling paper carries its catch up the wing. Twin jets throw the last pair clear. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const dir = x < 0 ? -1 : 1;
    if (at !== f.last) {
      const roll = at === f.first ? this.first : this.second;
      const pull = ease.outQuad(u / 0.307);
      const twist = place % 2 === 0 ? -1 : 1;
      guest.position.set(
        x + (roll.x - x + dir * (20 + twist * 26)) * pull,
        y + (roll.y - y + twist * 35) * pull,
      );
      guest.rotation = roll.rotation * pull;
      guest.scale.y *= 1 - 0.28 * Math.sin(Math.PI * pull);
      return;
    }
    const arc = 4 * u * (1 - u);
    guest.position.set(
      x + dir * 0.285 * f.w * u,
      y - Math.min(y * 0.713, f.h * (0.369 + 0.057 * (place % 3))) * arc,
    );
    guest.rotation = dir * 7.68 * u;
  }
}
