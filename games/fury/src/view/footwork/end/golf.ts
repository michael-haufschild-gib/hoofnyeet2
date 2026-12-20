import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../../scenery/vents/marks';
import { pocketY } from './guests';
import {
  EndAct,
  endCel,
  type FinaleFrame,
  FinaleScatter,
  propEyes,
} from './stage';

function vortex(color: number) {
  const spiral = new Graphics();
  spiral.context.batchMode = 'batch';
  for (let j = 0; j < 5; j++) {
    const a = j * Math.PI * 0.4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    spiral
      .moveTo(0, 0)
      .bezierCurveTo(
        62 * c,
        62 * s,
        107 * c - 61 * s,
        107 * s + 61 * c,
        112 * c - 113 * s,
        112 * s + 113 * c,
      )
      .bezierCurveTo(
        164 * c + 49 * s,
        164 * s - 49 * c,
        41 * c + 35 * s,
        41 * s - 35 * c,
        0,
        0,
      )
      .fill(color);
  }
  return spiral;
}

class Cup {
  private readonly root;
  private readonly swirl;
  private readonly rim;
  private readonly flag;
  constructor(layer: Container) {
    this.root = layer.addChild(new Container({ label: 'gravity cup' }));
    this.flag = this.root.addChild(new Graphics());
    this.flag.context.batchMode = 'batch';
    this.flag
      .moveTo(0, 0)
      .lineTo(0, -137)
      .stroke({ color: 0x421a33, width: 11 });
    this.flag
      .moveTo(0, 0)
      .lineTo(0, -137)
      .stroke({ color: 0xffe2a5, width: 6 });
    this.flag
      .poly([2, -137, 57, -111, 2, -94])
      .fill(0xff4a48)
      .stroke({ color: 0x461c37, width: 5, join: 'round' });
    const tilt = this.root.addChild(new Container());
    tilt.rotation = -0.27;
    tilt.scale.y = 0.59;
    this.swirl = tilt.addChild(vortex(0x533676));
    this.rim = tilt.addChild(vortex(0xd89ffe));
    this.rim.scale.set(0.79);
    const maw = tilt.addChild(new Graphics());
    maw.context.batchMode = 'batch';
    maw.circle(0, 0, 79).fill(0x19112c).stroke({ color: 0x482844, width: 10 });
    maw.circle(0, 0, 69).stroke({ color: 0x86edec, width: 5 });
    maw.ellipse(0, 9, 54, 48).fill(0x070518);
  }

  /** The spinning well drags the pennant in last, pole first. @hot */
  pose(f: FinaleFrame) {
    const leave = ease.inQuad((f.age - f.last - 0.32) / 0.4);
    const arrive = ease.outBack((f.age - 0.12) / 0.44);
    this.root.position.set(0.268 * f.w, pocketY(f));
    this.root.scale.set(
      arrive * (1 - 0.97 * leave) * Math.min(1.13, 0.00151 * f.w),
    );
    this.swirl.rotation = -4 * f.age;
    this.rim.rotation = 0.5 - 5.2 * f.age;
    this.flag.rotation = 0.11 * Math.sin(f.age * 14) + 4.4 * leave;
    this.flag.y = 104 * leave;
    this.flag.scale.set(1 - 0.9 * leave);
    this.root.rotation = -3 * leave;
  }
}

/** A plaid golfer drives a pair of eyes down the same funnel and follows his second putt. */
export class GalacticGolf extends EndAct {
  private readonly cup;
  private readonly player;
  private readonly club;
  private readonly first;
  private readonly last;
  private readonly scatter;

  constructor(art: FuryArt) {
    super();
    this.cup = new Cup(this.rear);
    this.player = this.rear.addChild(new Container({ label: 'mole golfer' }));
    endCel(art, this.player, 2, 207, 'plaid waistcoat');
    this.club = endCel(art, this.player, 3, 173, 'steel putter');
    this.club.anchor.set(0.35, 0.415);
    this.club.position.set(42, 17);
    [this.first, this.last] = propEyes(art, this.front, 42);
    this.first.label = 'first putt';
    this.last.label = 'second putt';
    this.scatter = new FinaleScatter(art, this.front, [
      'spark',
      'tooth',
      'spark',
      'eye',
      'spark',
      'spark',
    ]);
  }

  /** The iron toe and ball meet before the ball reaches the crowd. @hot */
  private ball(f: FinaleFrame, node: typeof this.first, t: number) {
    node.visible = t >= -0.72 && t < 0.18;
    if (!node.visible) return;
    const u = ease.linear((t + 0.16) / 0.34);
    const arrive = ease.outCubic((t + 0.72) / 0.25);
    const x = -0.253 * f.w + 141;
    const y = 0.465 * f.h + 110;
    const drop = 1 - arrive;
    const rise = 4 * u * (1 - u);
    node.position.set(
      x + (0.268 * f.w - x) * ease.outQuad(u),
      y + (pocketY(f) - y) * u - 43 * rise - 129 * drop,
    );
    node.rotation = -1.5 + 10 * u + drop;
    node.height = (1 - ease.inCubic(u)) * 43;
    node.width = node.height;
    node.alpha = arrive;
  }

  /** Follow-through drags the hands forward and the golfer off his feet. @hot */
  pose(f: FinaleFrame) {
    const dt = f.age - f.last;
    const t = f.age < f.first + 0.18 ? f.age - f.first : dt;
    const swing = t + 0.16;
    const arrive = ease.outBack(f.age / 0.36);
    const wind = ventImpulse(swing, -0.5, -0.195, 0);
    const follow = ventImpulse(swing, 0, 0.142, 0.37);
    const trip = ease.inOutCubic((dt + 0.04) / 0.48);
    this.cup.pose(f);
    this.player.position.set(
      -0.253 * f.w - 157 * (1 - arrive) + 0.521 * f.w * trip,
      0.465 * f.h -
        18 * wind +
        26 * follow +
        (pocketY(f) - 0.465 * f.h) * trip -
        358 * trip * (1 - trip),
    );
    this.player.alpha = arrive * (1 - ease.smoothstep((trip - 0.85) / 0.15));
    this.player.rotation = -0.32 * wind + 0.21 * follow + trip * 6.2;
    this.player.scale.set(1 - 0.9 * ease.inQuad(trip));
    this.club.rotation = 1.63 * wind - 1.77 * follow + 4.6 * trip;
    this.ball(f, this.first, f.age - f.first);
    this.ball(f, this.last, dt);
    this.scatter.fly(t, 0.268 * f.w, pocketY(f), 101);
  }
}
