import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint, midwayLink } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

/** A pearl hits the high note. The orchestra supplies a frying pan for the encore. */
export class PearlSolo {
  readonly view = new Container({ label: 'Mothercluck Hall' });
  private readonly diva = new Container({ label: 'aria' });
  private readonly wig = new Container({ label: 'toupee' });
  private readonly wigLeft: Sprite;
  private readonly wigRight: Sprite;
  private readonly eyes: Sprite;
  private readonly kiss: Sprite;
  private readonly gem: Sprite;
  private readonly mic: Sprite;
  private readonly elbow: Sprite;
  private readonly pan: Sprite;
  private readonly egg: Sprite;
  private readonly yolk: Sprite;
  private readonly drops: Sprite[] = [];

  constructor(art: MidwaySheet) {
    this.elbow = midwayJoint(this.view, art, 'elbow', 0, 0, 0, 9);
    this.view.addChild(this.diva);
    midwayJoint(this.diva, art, 'pearl', 0, 0, 48, 114);
    this.eyes = midwayJoint(this.diva, art, 'gaze', -7, -69, 26, 26);
    this.kiss = midwayJoint(this.diva, art, 'high note', -13, -38, 24, 24);
    this.gem = midwayJoint(this.diva, art, 'gem', 40, -59, 17, 3);
    this.pan = midwayJoint(this.view, art, 'griddle', 1108, 508, 53, 69);
    this.egg = midwayJoint(this.view, art, 'albumen', 1108, 495, 50, 50);
    this.yolk = midwayJoint(this.view, art, 'soloist', 1108, 474, 37, 37);
    this.view.addChild(this.wig);
    this.wigLeft = midwayJoint(this.wig, art, 'wig curl', -27, 0, 32, 22);
    this.wigRight = midwayJoint(this.wig, art, 'wig curl', 31, 3, 32, 22);
    midwayJoint(this.wig, art, 'wig curl', -3, -8, 32, 23).rotation = -1.38;
    midwayJoint(this.view, art, 'fork', 1037, 420);
    this.mic = midwayJoint(this.view, art, 'mic', 0, 0, 14, 14);
    for (let i = 0; i < 4; i++)
      this.drops.push(midwayJoint(this.view, art, 'droplet', 0, 0, 11, 11));
  }

  private aria(time: number, note: number, vibrato: number, flight: number) {
    const blink = midwayArc((time % 3.68) - 1.54, 0.19);
    this.diva.position.set(1111, 525 - 129 * flight);
    this.diva.rotation =
      0.19 * Math.sin(2.62 * time) + 0.08 * note + 0.53 * flight;
    this.eyes.scale.set(1, 1 - 0.93 * blink);
    this.eyes.x = -7 - 4 * note;
    this.kiss.scale.set(
      0.61 + note * 0.42,
      0.63 + note * (0.41 + vibrato * 0.15),
    );
    this.gem.rotation = -0.58 * Math.sin(3.18 * time) - 0.41 * flight;
    const s = Math.sin(this.diva.rotation);
    const c = Math.cos(this.diva.rotation);
    this.wig.position.set(
      1111 + 99 * s,
      this.diva.y - 99 * c - 15 * note - 21 * flight,
    );
    this.wig.rotation = this.diva.rotation;
    this.mic.position.set(
      1111 - 13 * c + 38 * s - 38 - 9 * note,
      this.diva.y - 13 * s - 38 * c,
    );
  }

  private solo(time: number, w: MidwayWreck, tier: Tier) {
    const draw = ease.outBack((w.elapsed - 0.14) / 0.39);
    const fried = w.elapsed >= 0.63;
    const fat = fried ? ease.outBack((w.elapsed - 0.63) / 0.26) : 0;
    this.pan.visible = true;
    this.pan.scale.set(draw);
    this.pan.rotation = -0.12 * w.swing;
    this.diva.visible = !fried;
    this.egg.visible = this.yolk.visible = fried;
    this.egg.scale.set(fat, 0.58 * fat);
    this.egg.rotation = this.pan.rotation;
    const hop = midwayArc((w.elapsed - 0.63) % 1.31, 0.89);
    const x = 1108 + 22 * w.swing;
    const y = 482 - 41 * hop - 44 * w.lift;
    this.yolk.position.set(x, y);
    this.yolk.rotation = 0.17 * Math.sin(9 * time) + 0.26 * w.swing;
    if (fried) {
      this.mic.position.set(x - 43, y + 7);
      this.wig.position.set(x, y - 33 - 49 * hop);
      this.wig.rotation = this.yolk.rotation;
    }
    let i = 0;
    for (const drop of this.drops) {
      const u = (time * 1.23 + i * 0.27) % 1;
      const side = i % 2 === 0 ? 1 : -1;
      const arc = midwayArc(u, 1);
      drop.visible = fried && (tier < 2 || i < 2);
      drop.position.set(
        1108 + side * (32 + 89 * u),
        487 - (47 + 27 * w.lift + 18 * i) * arc + 36 * u,
      );
      drop.scale.set(0.9 * arc);
      drop.rotation = 3.4 * u * side;
      i++;
    }
  }

  /** The microphone follows the singer through the catch and the flying yolk thereafter. @hot */
  frame(time: number, tier: Tier, w: MidwayWreck | null) {
    const t = time % 4.44;
    const note =
      midwayArc(t - 0.18, 0.79) +
      midwayArc(t - 1.21, 0.65) +
      midwayArc(t - 2.1, 2.03);
    const vibrato = Math.sin(16.2 * time);
    this.diva.visible = true;
    this.pan.visible = this.egg.visible = this.yolk.visible = false;
    this.aria(time, note, vibrato, w ? midwayArc(w.elapsed, 0.63) : 0);
    if (w) this.solo(time, w, tier);
    else for (const drop of this.drops) drop.visible = false;
    this.mic.rotation = 1.19 + 0.19 * note + 0.06 * vibrato;
    const c = Math.cos(this.mic.rotation);
    const s = Math.sin(this.mic.rotation);
    const wristX = this.mic.x + 22 * c - 46 * s;
    const wristY = this.mic.y + 22 * s + 46 * c;
    midwayLink(this.elbow, wristX, wristY, this.mic.x + 38, this.mic.y + 13);
    this.wigLeft.rotation = 0.39 + 0.11 * vibrato;
    this.wigRight.rotation = -0.39 + 0.14 * Math.sin(9 * time);
  }
}
