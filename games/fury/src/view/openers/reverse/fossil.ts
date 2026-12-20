import { Container, Point, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { Debris } from '../debris';
import { gesture, stagePin, headlinerPiece } from '../first/cameo';

/** The roast wakes up on the grill. Its carving fork becomes a lower jaw. */
export class SecondBite {
  private readonly coals = new Container();
  private readonly bite = new Container({ label: 'barbecue bite' });
  private readonly skull = new Container({ label: 'flaming skull' });
  private readonly palm = new Point();
  private readonly spray = new Debris(this.coals);
  private readonly grill;
  private readonly pilot;
  private readonly mitt;
  private readonly veil;
  private readonly face;
  private readonly lid;
  private readonly fork;
  private readonly size;

  constructor(body: Container, art: FuryArt, full: boolean) {
    const rig = stagePin(body, 'merry-widow');
    this.grill = stagePin(rig, 'grill');
    this.pilot = stagePin(this.grill, 'pilot light');
    this.mitt = stagePin(rig, 'mitt');
    this.veil = stagePin(rig, 'veil');
    this.face = stagePin(rig, 'face');
    this.lid = stagePin(rig, 'lid');
    this.size = full ? 0.69 : 0.58;
    this.coals.zIndex = 7;
    rig.addChild(this.coals);
    rig.sortChildren();
    const head = headlinerPiece(art, 'widow', 576, 288, 288, 168);
    head.anchor.set(136 / 288, 1);
    const eye = new Sprite(art.common('sprites/eye'));
    eye.anchor.set(0.5);
    eye.setSize(55);
    eye.position.set(-6, -63);
    this.skull.addChild(head, eye);
    this.fork = headlinerPiece(art, 'widow', 576, 456, 146, 66);
    this.fork.label = 'fossil fork';
    this.fork.anchor.set(136 / 146, 0);
    this.bite.pivot.set(-72, 0);
    this.bite.addChild(this.fork, this.skull);
    this.coals.addChild(this.bite);
    for (let i = 0; i < 6; i++) {
      this.spray.toss(
        art.common('carnage/droplet'),
        'hot grease',
        0.406 + 0.014 * i,
        0.45,
        51 * this.size,
        (-191 + i * 71) * this.size,
        (-330 + 19 * i) * this.size,
        365 * this.size,
        6 - i * 2,
      );
    }
  }

  /** Line the teeth up on the throwing hand even if the draw skips the grab. @hot */
  pose(p: number, body: Container, side: number, span: number) {
    const tuck = ease.outCubic(p / 0.48);
    body.x += (side * Math.min(span - 106, 222) - body.x) * tuck;
    body.y += 10 * tuck;
    const { grill, mitt, coals, bite, palm, pilot } = this;
    grill.updateLocalTransform();
    coals.setFromMatrix(grill.localTransform);
    const flip = gesture(p, 0.03, 0.406);
    const open = gesture(p, 0.065, 0.24) * (1 - gesture(p, 0.25, 0.414));
    const tug = gesture(p, 0.341, 0.45) * (1 - gesture(p, 0.73, 0.95));
    const lean = Math.sign(grill.scale.x);
    const yank = Math.sin(p * 23) * tug;
    mitt.rotation += lean * (0.23 * tug + 0.11 * yank);
    mitt.y += 34 * tug;
    mitt.x -= lean * 30 * tug;
    const lift =
      Math.max(0, this.face.y + 222) *
      gesture(p, 0.076, 0.385) *
      (1 - gesture(p, 0.67, 0.93));
    this.face.y -= lift;
    this.veil.y -= lift;
    this.lid.rotation +=
      lean * 0.92 * gesture(p, 0.1, 0.39) * (1 - gesture(p, 0.68, 0.9));
    pilot.setSize(36 + 27 * open, 46 + 82 * open);
    palm.set(-115, 28);
    coals.toLocal(palm, mitt, palm);
    bite.position.set(
      pilot.x + (palm.x - pilot.x) * flip,
      pilot.y + (palm.y - pilot.y) * flip - 47 * open,
    );
    const scale =
      this.size * gesture(p, 0, 0.23) * (1 - gesture(p, 0.81, 0.99));
    bite.visible = scale > 0;
    bite.scale.set(scale);
    bite.rotation = 0.44 * (1 - flip) + 0.28 * yank;
    this.skull.rotation = 0.41 * open;
    this.fork.rotation = -0.34 * open;
    this.spray.update(p, bite.x, bite.y);
  }
}
