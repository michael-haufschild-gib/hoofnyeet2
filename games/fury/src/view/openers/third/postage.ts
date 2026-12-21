import { Container, Graphics, Point } from 'pixi.js';
import type { FuryArt } from '../../art';
import { solarWax } from '../../headliners/postmark';
import { gesture, stagePin } from '../first/cameo';

/** Centre and width of the folded letter at full grip, relative to the claw's hinge. */
export const PINCHED_DEED = { x: -74, y: -17, width: 78 };

function envelope(art: FuryArt) {
  // The Postmaster's atlas needn't travel with the claw. Only the die is common.
  const fold = new Container({ label: 'registered deed' });
  const ink = 0x34132c;
  fold.addChild(
    new Graphics()
      .roundRect(-50, -34, 100, 68, 7)
      .fill(0xd68632)
      .stroke({ color: ink, width: 5 })
      .poly([-47, 28, -11, -3, 11, -3, 47, 28])
      .fill(0xffe7ad)
      .stroke({ color: ink, width: 3 })
      .poly([-48, -29, 48, -29, 0, 12])
      .fill(0xfff7d6)
      .stroke({ color: ink, width: 4, join: 'round' }),
  );
  const seal = fold.addChild(solarWax(art));
  seal.position.set(-6, 8);
  seal.scale.set(0.32);
  return fold;
}

/** A loose deed escapes the tines into the stolen toque. On the repo run it takes a returned capsule. */
export class ClawMail {
  private readonly grip: Container;
  private readonly pants: Container;
  private readonly hat: Container;
  private readonly booth: Container;
  private readonly paper: Container;
  private readonly pin = new Point();
  private returned?: number;
  private readonly stop: 98 | 194;

  constructor(art: FuryArt, rig: Container, stop: 98 | 194) {
    this.stop = stop;
    const grip = stagePin(rig, 'grip');
    this.grip = grip;
    this.pants = stagePin(rig, 'pants');
    this.booth = stagePin(rig, 'booth');
    this.hat = stagePin(rig, 'magpie');
    this.paper = grip.addChildAt(envelope(art), grip.children.length - 1);
  }

  /** A second capsule cannot eject the same deed twice. */
  counter(time: number) {
    this.returned ??= time;
  }

  /** The second pocket belongs to the booth. Its trousers can fly off at half health. @hot */
  private pocket(pull: number) {
    const { pin, grip } = this;
    if (pull < 1) return grip.toLocal(pin.set(48, 16), this.pants, pin);
    return grip.toLocal(pin.set(44, 6), this.booth, pin);
  }

  /** The hen clears the grip first. The hat is already pinned by the time the paper can land. @hot */
  pose(time: number, demonstration: number) {
    const { pin, grip, paper } = this;
    const pull = gesture(demonstration, 0.44, 0.704);
    const letGo = gesture(demonstration, 0.782, 1);
    const loose =
      this.stop === 98
        ? letGo
        : gesture(time - (this.returned ?? time), 0, 0.42);
    const pinch = pull - letGo;
    const pocket = 1 - pinch - loose;
    let x = PINCHED_DEED.x * pinch;
    let y = PINCHED_DEED.y * pinch;
    if (pocket > 0) {
      const from = this.pocket(pull);
      x += from.x * pocket;
      y += from.y * pocket;
    }
    if (loose > 0) {
      pin.set(43, -90);
      grip.toLocal(pin, this.hat, pin);
      x += pin.x * loose;
      y += pin.y * loose;
    }
    // The first copy hooks around the far eye. The second ducks below the loaded chute.
    const tuck = this.stop === 98 ? -36 : 98;
    const arc = 4 * letGo * (1 - letGo);
    const hook = this.stop === 98 ? arc * (1 - letGo) : 0;
    paper.position.set(
      x - 62 * hook,
      y + 112 * pull * (1 - pull) + tuck * arc + 16 * hook,
    );
    paper.rotation = -0.43 * pocket + (0.48 - Math.PI) * loose;
    const size = 0.5 + (PINCHED_DEED.width / 100 - 0.5) * pinch;
    paper.scale.set(size, size * (1 - 0.23 * gesture(pinch, 0.8, 1)));
  }
}

// Centre of the ink pad in the painted 288px cell, relative to its elbow.
const PAD_X = ((60 - 237) * 167) / 288;
const PAD_Y = ((212 - 179) * 167) / 288;

/** Return to sender. The first egg folds the letter into his pocket and drives his own stamp into his face. */
export class PostalRecoil {
  private readonly stamp: Container;
  private readonly letter: Container;
  private readonly cap: Container;
  private readonly seal: Container;
  private readonly destination = new Point(-8, -22);
  private readonly reach = new Point();
  private returned?: number;

  constructor(art: FuryArt, rig: Container) {
    this.stamp = stagePin(rig, 'stamp');
    this.letter = stagePin(rig, 'letter');
    this.cap = stagePin(rig, 'cap');
    this.seal = this.cap.addChild(solarWax(art));
    this.seal.label = 'return receipt';
    this.seal.visible = false;
  }

  /** The egg's landing owns one impression, even across a skipped draw. */
  counter(time: number) {
    this.returned ??= time;
  }

  /** Ride the reset recoil pose, keeping the loaded pouch and the other arm free. @hot */
  pose(time: number) {
    if (this.returned === undefined) return;
    const t = time - this.returned;
    const { seal } = this;
    seal.visible = t >= 0.15 - 1e-7;
    if (t < 0) return;
    const lift = gesture(t, 0.24, 0.44);
    seal.position.set(this.destination.x, this.destination.y - lift * 42);
    seal.rotation = 0.57 * (1 - lift);
    seal.scale.set(0.44 + 0.48 * lift * (1 - lift));
    if (t < 0.31) this.strike(t);
  }

  /** Solve the die's reach in the moving sleeve's axes. Only its elbow can stretch. @hot */
  private strike(t: number) {
    const { stamp, letter } = this;
    // Restore the painted slots before the held knockout pose becomes loose parts.
    const reach = 1 - gesture(t, 0.24, 0.31);
    if (letter.visible) {
      letter.scale.x *= 1 - 0.52 * reach;
      letter.scale.y *= 1 - 0.52 * reach;
      letter.y += 112 * reach;
    }
    const force = gesture(t, 0.06, 0.15) * reach;
    if (!force) return;
    const { x, y } = stamp.toLocal(this.destination, this.cap, this.reach);
    const dx = -Math.sqrt(Math.max(1, x * x + y * y - PAD_Y * PAD_Y));
    const turn = Math.atan2(dx * y - PAD_Y * x, dx * x + PAD_Y * y);
    stamp.rotation += Math.sign(stamp.scale.x) * turn * force;
    stamp.scale.x *= 1 + (dx / PAD_X - 1) * force;
  }
}
