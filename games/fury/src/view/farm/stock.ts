import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { boardLine } from '../arena/sign';
import { pictureOf, stuntProp } from '../gear/acts';

function heckler(art: FuryArt) {
  const fan = new Container({ label: 'never let go' });
  const board = new Graphics()
    .rect(-2, -70, 4, 70)
    .fill(0x863513)
    .roundRect(-37, -72, 74, 39, 4)
    .fill(0xfff7e7)
    .stroke({ width: 3, color: 0x32121c });
  const text = boardLine(15, 0x210816, -53);
  text.text = 'STILL\nHOLDING';
  const watcher = pictureOf(art.fan('cowFan'), 55);
  const grip = pictureOf(art.common('sprites/bone'), 18);
  grip.position.set(0, -17);
  grip.rotation = 0.25;
  fan.addChild(board, text, watcher, grip);
  return fan;
}

class Moo {
  readonly view = new Container({ label: 'udder panic' });
  private readonly head;
  private readonly feet;

  constructor(art: FuryArt) {
    this.feet = Array.from({ length: 4 }, (_, i) => {
      const leg = stuntProp(art, 'haywire', this.view, 10, 40, 'cow leg');
      leg.anchor.set(0.5, 0.09);
      leg.position.set(i % 2 === 0 ? 16 : -22, 10);
      return leg;
    });
    stuntProp(art, 'haywire', this.view, 9, 68, 'cow');
    this.head = stuntProp(art, 'haywire', this.view, 8, 65, 'too late');
    this.head.anchor.set(0.69, 0.6);
  }

  run(t: number, jolt: number) {
    this.head.position.set(-20 - jolt * 10, -14);
    this.head.rotation = 0.23 * Math.sin(15 * t) + jolt * 0.66;
    for (let i = 0; i < this.feet.length; i++) {
      const hoof = this.feet[i];
      if (hoof)
        hoof.rotation =
          (i % 2 === 0 ? -0.6 : 0.6) + 0.68 * Math.sin(i * 5 + 22 * t);
    }
  }
}

/** The last loop runs from the sheep on the sail to the newest farmyard passenger. */
export class Livestock {
  readonly view = new Container({ label: 'ball of wool' });
  private readonly rope;
  private readonly fleece;
  private readonly face;
  private readonly post;
  private readonly cow;
  private readonly fan;
  private readonly legs;
  private readonly ankles;
  private readonly splash;
  private started = 0;
  private source = 0;
  private count = 0;
  private jolted = 0;

  constructor(art: FuryArt) {
    this.rope = stuntProp(art, 'haywire', this.view, 11, 30, 'wool');
    this.rope.anchor.set(0, 0.5);
    this.legs = this.view.addChild(new Container({ label: 'the getaway' }));
    this.ankles = Array.from({ length: 4 }, (_, i) => {
      const leg = stuntProp(art, 'paddock', this.legs, 2, 30, 'mutton leg');
      leg.anchor.set(0.5, 0.09);
      leg.x = (i - 1.5) * 11;
      return leg;
    });
    this.post = this.view.addChild(pictureOf(art.rail('farm', 110), 38));
    this.cow = new Moo(art);
    this.fan = heckler(art);
    this.view.addChild(this.cow.view, this.fan);
    this.fleece = stuntProp(art, 'paddock', this.view, 0, 72, 'spun wool');
    this.face = stuntProp(art, 'paddock', this.view, 3, 58, 'untethered');
    this.splash = this.view.addChild(
      pictureOf(art.common('carnage/splat'), 54),
    );
  }

  snag(time: number, x: number) {
    this.count++;
    this.jolted = time;
    if (this.count === 1) {
      this.started = time;
      this.source = x;
    }
    return this.count === 3;
  }

  private run(age: number, span: number) {
    const flee = ease.inQuad((age - 0.57) / 0.81);
    this.legs.visible = flee < 1;
    if (!this.legs.visible) return;
    const stride = age * 27;
    const y = -32 - 11 * Math.abs(Math.sin(stride));
    this.legs.position.set(this.source + (span + 60 - this.source) * flee, y);
    for (let i = 0; i < this.ankles.length; i++) {
      const leg = this.ankles[i];
      if (leg) leg.rotation = 0.89 * Math.sin(stride + i * 4);
    }
  }

  private snagMore(t: number, x: number, y: number, r: number, a: number) {
    const jolt = 1 - ease.outQuad((t - this.jolted) / 0.26);
    this.post.visible = this.count >= 2;
    this.cow.view.visible = this.count >= 3;
    this.fan.visible = this.count >= 4;
    const dx = r * Math.sin(a);
    const dy = r * Math.cos(a);
    this.post.position.set(x + dx, y - dy);
    this.post.scale.set(0.59 + 0.11 * jolt);
    this.post.rotation = a + 0.33 + 0.44 * jolt;
    if (!this.cow.view.visible) return;
    this.cow.view.position.set(x + dy, y + dx);
    this.cow.view.scale.set(0.77 + 0.11 * jolt);
    this.cow.view.rotation = a - 0.73 + 0.25 * jolt;
    this.cow.run(t, jolt);
    if (!this.fan.visible) return;
    this.fan.position.set(x - dy, y - dx);
    this.fan.rotation = a - 1.5 + 0.44 * jolt;
    this.fan.scale.set(0.59 + 0.12 * jolt);
  }

  private wind(age: number, x: number, y: number, spin: number) {
    const pull = ease.inQuad((age - 0.36) / 0.23);
    const back = ease.outQuad((age - 0.67) / 0.29);
    const reach = pull * (1 - back);
    const end = x + 22;
    this.face.position.set(
      end + (this.source - end) * reach,
      y - 8 + (-56 - y) * reach,
    );
    this.face.rotation = 0.4 * Math.sin(16 * age) + 0.61 * pull - 0.81 * back;
    this.face.scale.set(0.37 + 0.16 * reach, 0.37 - 0.098 * reach);
    this.rope.position.copyFrom(this.fleece.position);
    const tx = this.count > 2 ? this.cow.view.x : this.face.x;
    const ty = this.count > 2 ? this.cow.view.y : this.face.y;
    const dx = tx - x;
    const dy = ty - y;
    this.rope.rotation = Math.atan2(dy, dx);
    this.rope.scale.set(Math.sqrt(dx * dx + dy * dy) / 144, 0.23 + 0.07 * spin);
  }

  /** The fleece stays on the bottom spoke. Its legs have other ideas. */
  frame(
    time: number,
    span: number,
    x: number,
    y: number,
    r: number,
    a: number,
    free: boolean,
  ) {
    const age = time - this.started;
    const spin = Math.cos(a);
    const floored = free ? ease.inQuad((spin - 0.71) / 0.29) : 0;
    const climb = ease.outQuad((age - 0.05) / 0.23);
    const fx = this.source + (x - r * Math.sin(a) - this.source) * climb;
    const fy =
      -57 + (y + r * spin + 57) * climb - 47 * Math.sin(Math.PI * climb);
    this.fleece.position.set(fx, fy);
    this.fleece.scale.set(0.42 + 0.31 * floored, 0.42 - 0.18 * floored);
    this.fleece.rotation = 0.24 * Math.sin(a * 2);
    this.splash.visible = floored > 0.12;
    this.splash.position.set(fx, fy + 15);
    this.splash.scale.set(floored * 0.52, floored * 0.22);
    this.run(age, span);
    this.snagMore(time, x, y, r, a);
    this.wind(age, fx, fy, spin);
  }
}
