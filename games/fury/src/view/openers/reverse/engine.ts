import { Container, Point, type Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import { headlinerPath } from '../../players/program';
import { Debris } from '../debris';
import { stagePin } from '../first/cameo';

function cylinder(block: Container, steel: Texture, side: number) {
  const ram = pictureOf(steel, 88);
  ram.label = 'piston';
  ram.anchor.y = 0;
  ram.rotation = Math.PI + 0.71 * side;
  ram.x = 16 * side;
  block.addChild(ram);
  return ram;
}

function bulb(face: Container, art: FuryArt) {
  const eye = pictureOf(art.common('sprites/eye'), 1);
  eye.label = 'popping eye';
  face.addChild(eye);
  return eye;
}

function bulge(eye: Sprite, p: number, side: number) {
  const grow = ease.outBack((p - 0.54) / 0.27);
  eye.visible = grow > 0;
  eye.position.set((32 + 9 * grow) * side, 12 + side * 5 - 14 * grow);
  eye.rotation = -1.7 * grow + 0.18 * side;
  eye.setSize(80 * grow, 88 * grow);
  eye.scale.x = -Math.abs(eye.scale.x);
}

/** Back pressure throws the engine clear on its own jack, then reels it into the live mill. */
export class LastRevolution {
  private readonly block = new Container({ label: 'heart of the machine' });
  private readonly clear = new Point();
  private readonly left;
  private readonly bag;
  private readonly right;
  private readonly drive;
  private readonly rod;
  private readonly near;
  private readonly far;
  private readonly spray;

  constructor(body: Container, mill: Container, art: FuryArt) {
    const sheet = headlinerPath('baler');
    this.bag = stagePin(body, 'bag');
    const face = stagePin(body, 'temper');
    this.near = bulb(face, art);
    this.far = bulb(face, art);
    const jack = art.frame(sheet, 0, 288, 288, 288);
    this.rod = pictureOf(jack, 72);
    this.rod.anchor.set(0.87, 0.29);
    mill.addChild(this.rod, this.block);
    const steel = art.frame(sheet, 82, 430, 81, 109);
    this.left = cylinder(this.block, steel, -1);
    this.right = cylinder(this.block, steel, 1);
    const heart = pictureOf(art.common('carnage/heart'), 130);
    heart.y = -9;
    this.drive = pictureOf(art.frame(sheet, 576, 0, 288, 288), 58);
    this.drive.label = 'flywheel';
    this.drive.position.set(-19, 37);
    this.block.addChild(heart, this.drive);
    this.spray = new Debris(mill);
    for (let i = 0; i < 7; i++) {
      this.spray.toss(
        art.common('carnage/droplet'),
        'arterial spray',
        0.66 + 0.017 * i,
        0.39,
        32 + i,
        -225 + 43 * i,
        -287 - (i % 3) * 42,
        182,
        i - 6,
      );
    }
  }

  /** Resolve against the actual roller frame, even after a late return. @hot */
  pose(p: number, mill: Container, body: Container, side: number) {
    const eject = ease.outBack(p / 0.43);
    const bite = ease.smoothstep((p - 0.52) / 0.37);
    const crush = ease.smoothstep((p - 0.67) / 0.31);
    const spin = p * 20 - 8 * bite;
    // Swing from the chassis, so the first recoil can't lever a piston above the frame.
    this.clear.set(body.pivot.x - side * 92, body.pivot.y - 5);
    mill.toLocal(this.clear, body, this.clear);
    const x = -71 + (1 - bite) * (32 + (this.clear.x + 39) * eject);
    const y = 5 + (1 - bite) * (-47 + (this.clear.y + 42) * eject);
    this.bag.scale.x *= 1 - ease.smoothstep(p / 0.24);
    this.rod.visible = p > 0 && crush < 1;
    this.block.visible = this.rod.visible;
    this.rod.position.set(-34, -42);
    this.rod.rotation = Math.atan2(-42 - y, -34 - x) + 0.34;
    this.rod.scale.x = Math.hypot(-34 - x, -42 - y) / 233;
    this.rod.scale.y = 0.38 * eject * (1 - crush);
    this.block.position.set(x, y);
    this.block.rotation =
      0.42 - 0.59 * eject + 1.15 * bite - side * mill.rotation;
    this.block.scale.set(eject * (1 - 0.72 * crush), eject * (1 - crush));
    this.drive.rotation = spin;
    const stroke = 15 * Math.cos(spin);
    this.left.x = -16 + stroke;
    this.right.x = 16 + stroke;
    this.left.y = 4 + stroke;
    this.right.y = 4 - stroke;
    bulge(this.near, p, -1);
    bulge(this.far, p, 1);
    this.spray.update(p, -71, 5);
  }
}
