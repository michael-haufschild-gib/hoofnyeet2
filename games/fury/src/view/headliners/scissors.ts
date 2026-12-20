import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';

const INK = 0x2c101e;
const PIN = 81;

function arm() {
  const g = new Graphics({ label: 'cross arm' });
  g.poly([
    -9, -10, 119, -10, 136, -15, 150, -8, 150, 8, 136, 15, 119, 10, -9, 10,
  ])
    .fill(INK)
    .rect(0, -7, 125, 14)
    .fill(0xe62a43)
    .rect(0, -5, 121, 5)
    .fill(0xffefbc)
    .rect(0, 4, 124, 3)
    .fill(0xa41a3d)
    .poly([121, -7, 136, -11, 146, -6, 146, 6, 136, 11, 121, 7])
    .fill(0xffa51e)
    .rect(127, -6, 10, 4)
    .fill(0xffefbc)
    .circle(137, 1, 5)
    .fill(INK)
    .circle(0, 0, 14)
    .fill(INK)
    .circle(0, 0, 10)
    .fill(0xed942b)
    .circle(-2, -2, 6)
    .fill(0xffedcc);
  return g;
}

/** Two steel arms unfold from the bottom pin of the one occupied piston. */
export class PressLock extends Container {
  private readonly high = this.addChild(arm());
  private readonly low = this.addChild(arm());

  constructor() {
    super({ label: 'press lock', zIndex: 3.3 });
    this.high.y = -PIN;
  }

  /** The telescoping pair share a brace width while their pivots stay fixed on the jaw. @hot */
  close(jaw: Graphics, side: Side, span: number, grip: number) {
    this.visible = grip > 0;
    if (!this.visible) return;
    this.position.set(jaw.x + 23 * side, jaw.y + PIN);
    this.scale.x = -side;
    const wide = ease.smoothstep((span - 290) / 128);
    const room = Math.max(0, Math.abs(jaw.x) - 83);
    const reach = Math.min(room, 108 + wide * 44) * grip;
    const angle = Math.atan2(PIN, reach);
    const length = Math.hypot(PIN, reach) / 140;
    this.low.rotation = -angle;
    this.high.rotation = angle;
    this.low.scale.x = this.high.scale.x = length;
  }
}
