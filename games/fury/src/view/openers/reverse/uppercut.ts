import { Container, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { Debris } from '../debris';
import { gesture, stagePin, headlinerPiece } from '../first/cameo';

/** The swallowed strongman makes a boxing glove of the little wind-up teeth. */
export class Uppercut {
  private readonly raised = new Container();
  private readonly glove = new Container({ label: 'wind-up glove' });
  private readonly fist = new Point();
  private readonly seat = new Point();
  private readonly arm;
  private readonly rest;
  private readonly lower;
  private readonly crown;
  private readonly teeth;
  private readonly top;
  private readonly bottom;
  private readonly key;
  private readonly spray = new Debris(this.raised);

  constructor(body: Container, art: FuryArt) {
    const rig = stagePin(body, 'jawbreaker');
    this.lower = stagePin(rig, 'lower');
    const upper = stagePin(rig, 'upper');
    this.crown = [upper, stagePin(rig, 'leftEye'), stagePin(rig, 'rightEye')];
    this.teeth = stagePin(rig, 'false');
    this.arm = stagePin(this.lower, 'last rep');
    this.rest = this.arm.scale.x;
    // Split the gum and eye planes so neither the knuckles nor the loose teeth blind him.
    this.raised.zIndex = upper.zIndex + 0.5;
    rig.addChild(this.raised);
    rig.sortChildren();
    this.top = headlinerPiece(art, 'jaws', 576, 368, 224, 69);
    this.bottom = headlinerPiece(art, 'jaws', 576, 437, 224, 60);
    this.key = headlinerPiece(art, 'jaws', 800, 380, 64, 102);
    this.top.anchor.set(1, 1);
    this.bottom.anchor.set(1, 0);
    this.key.anchor.set(0, 0.56);
    this.glove.pivot.set(-98, 0);
    this.glove.addChild(this.key, this.top, this.bottom);
    for (let i = 0; i < 7; i++) {
      const tooth = i % 3 === 0;
      this.spray.toss(
        art.common(tooth ? 'carnage/tooth' : 'carnage/droplet'),
        tooth ? 'loose molar' : 'gum spray',
        0.41 + i * 0.012,
        0.5,
        32 + i,
        i % 2 ? 189 + 9 * i : -162 - 11 * i,
        -133 - (i % 4) * 45,
        144,
        i - 6,
      );
    }
    this.raised.addChild(this.arm, this.glove);
  }

  /** Keep the shoulder in the gum through the recoil, even when the fist clears the lip. @hot */
  pose(p: number, body: Container, side: number, span: number) {
    // Clear the rising shoe on a direct hit without pushing the back eye out of a narrow frame.
    const clearance = Math.min(span - 118, 222);
    const tuck = ease.outCubic(p / 0.63);
    body.x += (side * clearance - body.x) * tuck;
    body.y += (16 + 24 * (1 - gesture(span, 290, 360))) * tuck;
    const { arm, raised, lower, glove } = this;
    lower.updateLocalTransform();
    raised.setFromMatrix(lower.localTransform);
    const guard = gesture(p, 0, 0.16) * (1 - gesture(p, 0.76, 0.95));
    const punch = gesture(p, 0.14, 0.45) * (1 - gesture(p, 0.7, 0.95));
    const crack = ease.outBack((p - 0.36) / 0.2) * (1 - gesture(p, 0.7, 0.96));
    arm.rotation += (1.57 - arm.rotation) * guard - 1.61 * punch;
    arm.scale.set(this.rest * (1 + 0.39 * guard + 1.49 * punch));
    const bite = 1 - gesture(p, 0.13, 0.42);
    for (const part of this.crown) part.y += 38 * bite - 23 * crack;
    const grip = gesture(p, 0, 0.25) * (1 - gesture(p, 0.79, 0.95));
    glove.visible = grip > 0;
    this.teeth.renderable = !glove.visible;
    this.fist.set(53, -79);
    raised.toLocal(this.fist, arm, this.fist);
    this.seat.set(0, 0);
    raised.toLocal(this.seat, this.teeth, this.seat);
    const x = this.seat.x + (this.fist.x - this.seat.x) * grip;
    const y = this.seat.y + (this.fist.y - this.seat.y) * grip;
    glove.position.set(x, y);
    glove.scale.set(0.27 + 0.11 * grip + 0.15 * punch);
    glove.rotation = 0.24 * guard - 0.32 * punch;
    this.top.rotation = 0.22 * (guard - punch) + 0.07 * crack;
    this.bottom.rotation = -this.top.rotation;
    this.key.scale.y = Math.cos(p * 19);
    this.spray.update(p, -117, -92);
  }
}
