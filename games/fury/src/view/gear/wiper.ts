import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';

/** A stroke in each direction, then leave the road to the fighters. */
const SWEEP = 0.4;
const REST = 8;

/** A hinged arm, a black rubber lip and one bright strip down the blade. */
function forge(arm: Graphics, reach: number, thickness: number) {
  const joint = -reach * 0.51;
  const t = thickness;
  arm
    .clear()
    .moveTo(0, 0)
    .lineTo(-1.6 * t, joint * 0.69)
    .lineTo(0, joint)
    .stroke({ color: 0x241a28, width: t * 0.79, join: 'round' })
    .roundRect(-t * 0.52, -reach, t, reach * 0.72, t * 0.4)
    .fill(0x1d192a)
    .roundRect(-t * 0.46, -reach + t, t * 0.28, reach * 0.72 - 2 * t, t * 0.14)
    .fill(0x9b93a6)
    .circle(0, joint, t * 1.07)
    .fill(0x181224)
    .circle(0, joint, t * 0.62)
    .fill(0xe7ae48)
    .circle(0, joint, t * 0.31)
    .fill(0x663a36);
}

/** Two wipers fling blood back out to the edges without crossing the pony. */
export class Wiper {
  readonly view = new Container({ label: 'windscreen', visible: false });
  private readonly left = this.view.addChild(new Graphics());
  private readonly right = this.view.addChild(new Graphics());
  onSqueak: () => void = () => {};
  onClear: () => void = () => {};
  private age = SWEEP * 2;
  private rested = REST;
  private cleared = true;
  private width = 0;
  private height = 0;
  private tilt = 0;

  /** Use the same two limiting dimensions as the world zoom. */
  private fit(width: number, height: number) {
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    const gap = Math.min(width * 0.184, height * 0.237);
    const hinge = Math.min(width * 0.245, height * 0.338);
    const reach = Math.hypot(hinge - gap, height * 0.917);
    this.tilt = Math.atan2(hinge - gap, height * 0.917);
    const thickness = Math.min(
      6,
      Math.max(2.6, Math.min(width, height) * 0.0086),
    );
    forge(this.left, reach, thickness);
    forge(this.right, reach, thickness);
    this.left.position.set(width * 0.5 - hinge, height + 5);
    this.right.position.set(width * 0.5 + hinge, height + 5);
    this.right.scale.x = -1;
  }

  /** Starts a sweep if the glass is filthy and both blades are parked. */
  private wake(mess: number) {
    if (this.age < SWEEP * 2 || this.rested < REST || mess < 2) return;
    this.age = 0;
    this.rested = 0;
    this.cleared = false;
    this.onSqueak();
  }

  /** A null reading parks both arms on the return leg before the verdict. */
  update(dt: number, mess: number | null, width: number, height: number) {
    if (mess === null && this.age < SWEEP) this.age = 2 * SWEEP - this.age;
    this.age += dt;
    this.rested += dt;
    if (mess !== null) this.wake(mess);
    if (!this.cleared && this.age > SWEEP * 0.5) {
      this.cleared = true;
      this.onClear();
    }
    this.view.visible = this.age < SWEEP * 2;
    if (!this.view.visible) return;
    this.fit(width, height);
    const stroke = ease.smoothstep(1 - Math.abs(1 - this.age / SWEEP));
    const angle = stroke * (this.tilt + Math.PI / 2) - Math.PI / 2;
    this.left.rotation = angle;
    this.right.rotation = -angle;
  }
}
