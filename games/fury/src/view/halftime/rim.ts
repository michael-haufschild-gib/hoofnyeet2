import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';
import type { Player } from '../players/player';
import { costumePath } from '../players/program';

const NET = 132 / 144;
const DROP = 0.31;
const RAIL = -82;

function bracket(side: Side) {
  const post = new Graphics()
    .roundRect(-10, -120, 20, 146, 5)
    .fill(0x271820)
    .rect(-6, -107, 12, 129)
    .fill(0x687f9b)
    .rect(-6, -107, 4, 129)
    .fill(0xb7ddec)
    .roundRect(-24, -9, 48, 22, 4)
    .fill(0x261923)
    .roundRect(-21, -6, 42, 16, 3)
    .fill(0x8499aa);
  for (const x of [-14, 14]) {
    post.circle(x, 2, 5).fill(0x38282b).circle(x, 1, 3).fill(0xe8ebc9);
  }
  post.scale.x = side;
  post.label = 'hoop clamp';
  return post;
}

class Glass {
  private readonly sheet: Sprite;
  private readonly shards: Sprite[] = [];
  readonly view = new Container();

  constructor(art: FuryArt) {
    this.sheet = stuntProp(art, 'halftime', this.view, 4, 144, 'backboard');
    this.view.y = -33;
    const page = costumePath('halftime');
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 3; i++) {
        const image = art.frame(page, 48 * i, 144 + row * 72, 48, 72);
        const piece = pictureOf(image, 72);
        piece.label = 'backboard shard';
        piece.visible = false;
        this.view.addChild(piece);
        this.shards.push(piece);
      }
    }
  }

  shatter(age: number) {
    this.sheet.visible = age < 0;
    if (age < 0) return;
    const t = ease.linear(age / 0.53);
    for (let i = 0; i < this.shards.length; i++) {
      const piece = this.shards[i];
      if (!piece) continue;
      const x = (i % 3) - 1;
      const side = i % 2 ? 1 : -1;
      const y = i < 3 ? -1 : 1;
      piece.visible = true;
      piece.position.set(
        x * (48 + t * 147) + side * t * 39,
        y * 36 - t * (213 - y * 91 + side * 43) + 398 * t * t,
      );
      piece.rotation = t * side * (6 + i * 0.82);
      piece.alpha = 1 - ease.smoothstep((t - 0.35) / 0.5);
    }
  }
}

interface Dunk {
  toy: Player;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  pay: ((x: number, y: number) => void) | null;
  start?: number;
}

/** The last real crossover raises the hoop. Only the released bank passes through its rim. */
export class Rim {
  readonly view = new Container();
  readonly uid: number;
  private readonly post;
  private readonly mount = new Container();
  private readonly glass;
  private readonly net;
  private readonly lip;
  private readonly side: Side;
  private readonly raised: number;
  private dropped: number | null = null;
  private ball: Dunk | null = null;

  constructor(art: FuryArt, uid: number, side: Side, time: number) {
    this.uid = uid;
    this.side = side;
    this.raised = time;
    this.view.label = 'pigpen arena';
    this.post = bracket(side);
    this.glass = new Glass(art);
    const page = costumePath('halftime');
    this.lip = pictureOf(art.frame(page, 144, 144, 144, 42), 42 * NET);
    this.lip.anchor.set(0.5, 1);
    this.net = pictureOf(art.frame(page, 144, 186, 144, 102), 102 * NET);
    this.net.anchor.set(0.5, 0);
    this.net.label = 'swish';
    this.view.addChild(this.post, this.mount);
    this.mount.addChild(this.glass.view, this.lip, this.net);
  }

  miss(time: number) {
    this.dropped = time;
  }

  dunk(toy: Player, pay: (x: number, y: number) => void) {
    const body = toy.view;
    this.ball = {
      toy,
      pay,
      x: body.x,
      y: body.y,
      w: body.scale.x,
      h: body.scale.y,
      angle: body.rotation,
    };
    this.mount.addChild(body);
  }

  private shoot(ball: Dunk, time: number) {
    ball.start ??= time;
    const age = time - ball.start;
    const t = ease.linear(age / DROP);
    const after = age - DROP;
    const fall = ease.linear(after / 0.14);
    const jam = ease.smoothstep((after + 0.06) / 0.06) * (1 - fall);
    const squash = 1 - ease.outQuad(t * 3);
    const turn = ease.smoothstep(t);
    const body = ball.toy.view;
    const x = (ball.x - this.view.x) * (1 - ease.smoothstep(t / 0.88));
    const rim = this.view.y + this.mount.y;
    // Put the centre 101 units above the iron halfway through, even on a low catch.
    const lift = ball.y - rim;
    const y = lift * (1 - t) - (404 + 2 * lift) * t * (1 - t) + 93 * fall;
    // Clear the front of the hoop on the way up, then drop behind the lip.
    if (t >= 0.54 && this.mount.children.at(-1) === body)
      this.mount.setChildIndex(body, this.mount.getChildIndex(this.net));
    body.position.set(x, y);
    body.rotation = ball.angle + this.side * turn * Math.PI * 2;
    body.scale.set(
      ball.w * (1 - squash * 0.06 - 0.39 * jam - 0.57 * fall),
      ball.h * (1 + squash * 0.09 + 0.35 * jam - 0.4 * fall),
    );
    body.alpha = 1 - ease.inQuad(fall);
    this.net.scale.set(NET * (1 + 0.08 * jam), NET * (1 + 0.37 * jam));
    this.mount.rotation = this.side * 0.19 * (jam + 5 * fall * fall);
    this.glass.shatter(after);
    if (after >= 0 && ball.pay) {
      ball.pay(this.view.x, rim);
      ball.pay = null;
    }
    return after;
  }

  pose(time: number, span: number) {
    const raise = ease.outBack((time - this.raised) / 0.22);
    const drop =
      this.dropped === null ? 0 : ease.inQuad((time - this.dropped) / 0.2);
    this.view.position.set(this.side * Math.min(span - 79, 292), RAIL);
    this.view.alpha = Math.max(0, Math.min(1, raise - drop));
    this.mount.y = -78 * (raise - drop);
    this.post.scale.y = Math.max(0.01, raise - drop);
    if (!this.ball) return drop < 1;
    const after = this.shoot(this.ball, time);
    const fall = ease.inQuad((after - 0.05) / 0.34);
    this.post.rotation = this.side * fall * 2;
    this.net.y = this.lip.y = 250 * fall;
    this.net.alpha = this.lip.alpha = this.post.alpha = 1 - fall;
    return after < 0.55;
  }
}
