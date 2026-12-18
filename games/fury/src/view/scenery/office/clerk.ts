import { Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { Atlas } from '../../../../../../packages/render/src/index';
import { type MinistrySheet, officeJoint } from './pieces';

function door(layer: Container, texture: Texture, x: number, pivot: number) {
  const blade = new Sprite(texture);
  blade.label = texture.label ?? 'panel';
  blade.position.set(x, 555);
  blade.pivot.x = pivot;
  return layer.addChild(blade);
}

/** The two rails converge on the landing behind the threshold as each door recedes. */
function hinge(leaf: Sprite, cos: number, rise: number) {
  leaf.scale.x = Math.sqrt(cos * cos + rise * rise);
  leaf.skew.y = Math.atan2(rise, cos);
}

/** A glance from the dim corridor, then a furious phone call in full regalia. */
export class MinistryClerk {
  readonly view = new Container({ label: 'reception' });
  private readonly clerk = new Container({ label: 'duty judge' });
  private readonly neck = new Container({ label: 'neck' });
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly wig: Sprite;
  private readonly jaw: Sprite;
  private readonly arm: Sprite;
  private readonly web: Sprite;
  private readonly belly: Sprite;

  constructor(picture: Texture, sheet: MinistrySheet) {
    const panels = new Atlas(picture, [
      ['lobby', { x: 776, y: 698, w: 68, h: 38 }],
      ['corridor', { x: 770, y: 555, w: 68, h: 93 }],
      ['left door', { x: 770, y: 555, w: 34, h: 93 }],
      ['right door', { x: 804, y: 555, w: 34, h: 93 }],
    ]);
    this.view.once('destroyed', () => panels.destroy());
    const hall = door(this.view, panels.frame('corridor'), 770, 0);
    hall.tint = 0x39455a;
    hall.zIndex = -3;
    const floor = new Sprite(panels.frame('lobby'));
    floor.position.set(770, 610);
    floor.tint = 0x4b4343;
    floor.zIndex = -2;
    this.view.addChild(floor);
    this.left = door(this.view, panels.frame('left door'), 770, 0);
    this.right = door(this.view, panels.frame('right door'), 838, 34);
    this.view.addChild(this.clerk);
    officeJoint(this.clerk, sheet, 'chair', -12, -46, 50, 50).scale.set(0.94);
    this.belly = officeJoint(this.clerk, sheet, 'robes', 1, -59, 44, 44);
    this.belly.scale.set(0.83);
    officeJoint(this.clerk, sheet, 'web', 17, -47, 13, 6).scale.set(0.81);
    this.web = officeJoint(this.clerk, sheet, 'web', 6, -45, 13, 6);
    this.web.scale.set(0.87);
    this.clerk.addChild(this.neck);
    this.wig = officeJoint(this.neck, sheet, 'wig', -6, -22, 36, 36);
    this.wig.scale.set(0.93);
    this.jaw = officeJoint(this.neck, sheet, 'jaw', 1, -18, 23, 37);
    officeJoint(this.neck, sheet, 'head', 0, 0, 22, 55);
    this.arm = officeJoint(this.clerk, sheet, 'gavel', -14, -57, 12, 48);
    this.arm.scale.set(0.96);
  }

  /** Cover the distant chair with the closing doors as it recedes into the corridor. @hot */
  private threshold(open: number, out: number) {
    const angle = open * 1.52;
    const depth = Math.cos(angle);
    const rise = -0.135 * Math.sin(angle);
    hinge(this.left, depth, rise);
    hinge(this.right, depth, -rise);
    this.clerk.zIndex = open < 0.99 ? -1 : 1;
    this.clerk.scale.set(0.34 + 0.66 * out);
    this.clerk.position.set(804 + 14 * out, 614 + 40 * out);
  }

  /** The arm catches the lower cap at the same point it knocks it back toward the filing cabinet. @hot */
  frame(t: number, honk: number, leap: number) {
    const open =
      ease.smoothstep((t - 1.04) / 0.4) - ease.smoothstep((t - 4.77) / 0.29);
    this.view.visible = open > 0;
    if (!this.view.visible) return;
    const out =
      ease.smoothstep((t - 1.4) / 0.51) - ease.smoothstep((t - 4.3) / 0.47);
    this.threshold(open, out);
    const reach =
      ease.smoothstep((t - 1.68) / 0.31) - ease.smoothstep((t - 4.18) / 0.2);
    const wind =
      ease.smoothstep((t - 3.89) / 0.18) - ease.smoothstep((t - 4.07) / 0.09);
    const listen = Math.sin((t - 2.4) * 7.5) * (1 - honk);
    this.arm.rotation = 0.04 + reach * 0.34 - 1.02 * wind;
    this.web.rotation = 0.32 * listen - 0.66 * honk;
    this.belly.rotation = 0.05 * listen - 0.09 * honk;
    this.neck.position.set(
      6 + reach * 2 - honk * 4,
      -79 + 1.5 * listen - 6 * honk,
    );
    this.neck.rotation = 0.14 + listen * 0.17 - honk * 0.43;
    this.jaw.scale.y = 0.28 + honk * 0.72;
    this.jaw.rotation = -0.13 * (1 - honk);
    this.wig.position.set(-5 - leap * 6, -21 - leap * 56);
    this.wig.rotation = 0.1 * listen + 0.66 * leap;
  }
}
