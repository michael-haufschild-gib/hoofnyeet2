import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { ActorId } from '../../../sim/content/roster';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import type { Player } from '../../players/player';
import { PERFORMERS } from '../../players/roles';

// Most four-cell costumes put the moving head in cell 1. A number of
// the faces are two or three moving pieces, or ride a second pair of legs.
const FEATURES: Partial<Record<ActorId, readonly string[]>> = {
  frosty: ['eyes', 'grin'],
  pudding: ['gent'],
  butter: ['panic'],
  ketchupQueen: ['queen'],
  stamp: ['squint', 'choppers'],
  printer: ['alarm'],
  milkBlob: ['eye', 'grin'],
  wedge: ['wink', 'tongue'],
  mutation: ['quack', 'ears'],
  breaker: ['jaw', 'cap'],
  horns: ['fist'],
  siren: ['eyes', 'curlers'],
  plunger: ['eyes'],
  stopper: ['frown'],
  pearl: ['precious'],
  breakfastPan: ['yolk'],
  truffle: ['fang'],
  bass: ['brow', 'mouth'],
  lungs: ['moustache', 'note'],
  kidney: ['eyes', 'teeth'],
  noodles: ['gut'],
  germ: ['left', 'right', 'lick'],
  queasy: ['eyes'],
  screaming: ['eyes', 'howl'],
  parasol: ['kiss'],
  aceLiver: ['grin'],
  pendulum: ['eyes'],
  hoover: ['fang'],
  flatIron: ['fury'],
  bell: ['eyes'],
  clownShoe: ['eyes', 'teeth'],
  partyPrinter: ['drunk'],
  skateCheese: ['eyes'],
  hauntedVac: ['ghost'],
  deskBell: ['ring'],
  hellToaster: ['glare'],
  tuxTomato: ['fruit'],
  lodgerTurkey: ['tenant'],
  baconCano: ['pork'],
  balletLeg: ['skull'],
  looAngel: ['cry'],
  loudClock: ['rage'],
  lieIn: ['yawn'],
  divorceCake: ['gums', 'top'],
  drillBaby: ['molar'],
  bigToe: ['nail'],
  soggy: ['skull'],
  cork: ['plug'],
  pegRoll: ['roll'],
  narwhal: ['cap'],
  zombieBurger: ['snout'],
  shakes: ['cup'],
  cornCoffin: ['grin', 'jaw'],
  fanClub: ['shriek'],
  cagey: ['bird'],
  familyJewels: ['left', 'right'],
  lastLight: ['wax'],
  solarFlare: ['star'],
};

function pieces(actor: ActorId) {
  const special = FEATURES[actor];
  if (special) return special;
  const pin = PERFORMERS[actor]?.joints.find(
    ([, , frame]) =>
      frame === 1 || (typeof frame !== 'number' && frame[0] === 1),
  );
  return pin ? [pin[0]] : [];
}

// Never reparent a live attachment. Each donor's original rig owns its
// displays and one body can leave the fight long before its partner.
function imprint(host: Container, slot: Container) {
  const paint = slot.children.find((c) => c.visible && c instanceof Sprite);
  if (!(paint instanceof Sprite) || !slot.visible) return;
  slot.updateLocalTransform();
  paint.updateLocalTransform();
  const copy = new Sprite(paint.texture);
  copy.anchor.copyFrom(paint.anchor);
  copy.setFromMatrix(slot.localTransform.clone().append(paint.localTransform));
  host.addChild(copy);
  return copy;
}

function tuck(slot: Container) {
  for (const art of slot.children) art.renderable = false;
}

/** A snapshot of the expression at impact, returned to the other body's moving neck. */
export class BorrowedFace {
  readonly view = new Container();
  readonly bound: Container;
  readonly parent: Player;
  readonly width: number;
  readonly centre: { x: number; y: number };
  private readonly eye: Sprite | null;
  private readonly necks: Container[] = [];
  private readonly tip = { x: 0, y: 0 };
  private readonly joint = { x: 0, y: 0 };

  constructor(art: FuryArt, actor: ActorId, body: Player, twin: boolean) {
    this.parent = body;
    this.view.label = 'head of ' + actor;
    const paper = this.imprint(art, actor, body, twin);
    this.bound = this.necks[0] ?? body.view;
    this.view.addChild(paper);
    const box = paper.getLocalBounds();
    this.centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    this.bound.localTransform.applyInverse(this.centre, this.joint);
    this.width = Math.max(box.width, box.height, 34);
    paper.position.set(-this.centre.x, -this.centre.y);
    this.eye = twin
      ? this.view.addChild(
          pictureOf(art.common('sprites/eye'), this.width * 0.53),
        )
      : null;
    if (this.eye) this.eye.label = 'loose eye';
  }

  private imprint(art: FuryArt, actor: ActorId, body: Player, twin: boolean) {
    const paper = new Container();
    const joint = body.view.children[0];
    const grin = actor === 'sheep' && twin ? art.cutout('paddock', 1) : null;
    for (const part of pieces(actor)) {
      const slot = joint?.getChildByLabel(part);
      if (!slot) continue;
      const face = imprint(paper, slot);
      if (!face) continue;
      if (grin) face.texture = grin;
      this.necks.push(slot);
    }
    return paper;
  }

  /** Hide every native frame in this slot so later blinks cannot restore the old head. */
  detach(layer: Container) {
    for (const slot of this.necks) tuck(slot);
    this.view.visible = true;
    layer.addChild(this.view);
  }

  /** Where the centre of the missing head is in the pair's common flight layer. */
  mark() {
    const torso = this.parent.view;
    this.bound.updateLocalTransform();
    this.bound.localTransform.apply(this.joint, this.tip);
    torso.updateLocalTransform();
    return torso.localTransform.apply(this.tip, this.tip);
  }

  /** Separate the arcs by a head width, then have the recipient's rig pin the new face. */
  fly(to: BorrowedFace, t: number, side: Side) {
    const k = ease.smoothstep(t);
    const leap = 4 * k * (1 - k);
    const origin = this.mark();
    const dest = to.mark();
    const torso = this.parent.view;
    const target = to.parent.view;
    const scale = Math.min(1.68, Math.max(0.72, to.width / this.width));
    const turn = ease.smoothstep((k - (side === -1 ? 0.17 : 0.64)) / 0.19);
    const sx =
      torso.scale.x * (1 - turn) +
      target.scale.x * scale * to.parent.facing * this.parent.facing * turn;
    const sy = torso.scale.y * (1 - k) + target.scale.y * scale * k;
    const x = origin.x + (dest.x - origin.x) * k;
    const y = origin.y + (dest.y - origin.y) * k;
    this.view.position.set(x, y - (side === -1 ? 50 : -5) * leap);
    this.view.rotation =
      torso.rotation * (1 - k) + target.rotation * k + side * leap * 0.38;
    this.view.scale.set(sx * (1 + leap * 0.19), sy + leap * 0.14);
    if (this.eye) {
      this.eye.x = this.width * this.parent.facing * (0.18 + 0.25 * leap);
      this.eye.y = -this.width * (0.28 + 0.2 * leap);
      this.eye.rotation = k * 5;
    }
    if (k === 1) to.bound.reparentChild(this.view);
  }
}
