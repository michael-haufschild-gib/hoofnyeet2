import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { PERCH } from '../../../sim/combat/blast';
import type { BossActor } from '../../../sim/content/bosses';
import type { Enemy, FuryState } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { stagePin } from '../first/cameo';
import { matineeProp } from '../second/victim';

const INK = 0x311936;
const BRASS = 0xffb73d;
const GLEAM = 0xfff9c4;
const SILL = 45;
const DECK = -75;
const TOE = -51;

type Hatch = Extract<NonNullable<Enemy['bout']>, { kind: 'hatch' }>;

function shop(actor: BossActor) {
  switch (actor) {
    case 'appendix':
      return {
        joint: 'bowl',
        sheet: 'chew',
        head: 10,
        hand: 11,
        boot: 7,
      } as const;
    case 'popcorn':
      return {
        joint: 'tub',
        sheet: 'boudoir',
        head: 1,
        hand: 2,
        boot: 3,
      } as const;
    case 'shitbeard':
      return {
        joint: 'china',
        sheet: 'hotseat',
        head: 1,
        hand: 11,
        boot: 2,
      } as const;
    default:
      return {
        joint: 'saucer',
        sheet: 'cheesus',
        head: 4,
        hand: 6,
        boot: 7,
      } as const;
  }
}

function iron(parent: Container, label: string) {
  const part = new Graphics({ label });
  parent.addChild(part);
  return part;
}

function door(parent: Container) {
  const rim = iron(parent, 'hiring hall');
  rim.position.set(SILL, DECK);
  rim
    .roundRect(-44, -88, 88, 94, 26)
    .fill(0x56819b)
    .stroke({ color: INK, width: 6 });
  rim
    .roundRect(-34, -78, 68, 81, 21)
    .fill(INK)
    .stroke({ color: 0xa2fbed, width: 5 });
  for (const x of [-38, 38]) rim.circle(x, -27, 4).fill(GLEAM);

  const plate = iron(parent, 'gangplank');
  plate.position.copyFrom(rim.position);
  plate
    .roundRect(-3, -37, 81, 74, 13)
    .fill(BRASS)
    .stroke({ color: INK, width: 7 });
  for (const x of [4, 25, 46]) {
    plate.poly([x, -30, x + 10, -30, x + 25, 30, x + 15, 30]).fill(INK);
  }
  plate
    .roundRect(63, -35, 14, 70, 5)
    .fill(0xca4446)
    .stroke({ color: INK, width: 3 });
  plate.moveTo(70, -26).lineTo(70, 24).stroke({ color: GLEAM, width: 4 });
  rim.circle(0, 1, 8).fill(BRASS);
  return plate;
}

function sleeve(parent: Container, label: string, shade: number) {
  const rod = iron(parent, label);
  rod.roundRect(-3, -10, 106, 20, 6).fill(INK);
  rod.roundRect(0, -6, 100, 12, 5).fill(shade);
  rod.rect(2, -5, 96, 3).fill(GLEAM);
  return rod;
}

function span(rod: Graphics, dx: number, dy: number) {
  rod.rotation = Math.atan2(dy, dx);
  rod.scale.x = Math.sqrt(dx * dx + dy * dy) / 100;
}

function uniform(crew: Container) {
  const tie = iron(crew, 'manager tie');
  tie
    .poly([-6, 0, -9, 30, 0, 40, 9, 30, 6, 0])
    .fill(0xf52649)
    .stroke({ color: INK, width: 4 });
  tie.poly([-8, 13, 7, 3, 7, 10, -8, 20]).fill(GLEAM);
  const hat = iron(crew, 'tin hat');
  hat
    .roundRect(-29, -21, 58, 28, 14)
    .fill(BRASS)
    .stroke({ color: INK, width: 4 });
  hat.roundRect(-7, -25, 14, 25, 5).fill(GLEAM);
  hat
    .roundRect(-35, -4, 77, 12, 5)
    .fill(0xffdf41)
    .stroke({ color: INK, width: 4 });
  return { hat, tie };
}

function workBoot(bank: Container, shoe: Sprite, actor: BossActor) {
  // Only the captain's borrowed chicken leg points toe-first into the sole.
  const width = actor === 'shitbeard' ? 58 : -58;
  shoe.scale.set(width / shoe.texture.width, 58 / shoe.texture.height);
  shoe.position.set(-27, -6);
  const toe = iron(bank, 'strike cap');
  toe.roundRect(-50, 5, 48, 13, 4).fill(INK);
  toe
    .roundRect(-19, -14, 19, 29, 6)
    .fill(BRASS)
    .stroke({ color: INK, width: 4 });
  toe.roundRect(-12, -10, 7, 16, 3).fill(GLEAM);
}

// Two hires can share a birth tick. Let the foreman grab again between launches.
function shovedAside(s: FuryState, owner: number, time: number) {
  let push = 0;
  for (const worker of s.enemies) {
    if (
      worker.job !== 'union' ||
      worker.owner !== owner ||
      worker.path.type !== 'arc'
    )
      continue;
    const p = ease.linear((time - worker.path.at) / worker.path.span);
    const rise = 4 * p * (1 - p);
    push = Math.max(push, rise * rise);
  }
  return push;
}

function stamp(e: Enemy, time: number) {
  const left = e.next - time;
  return ease.smoothstep((0.16 - left) / 0.065) * ease.smoothstep(left / 0.08);
}

function gate(bout: Hatch, e: Enemy, time: number) {
  if (bout.move === 'open')
    return ease.outBack((time - e.next + 0.105) / 0.105);
  if (bout.move === 'door') {
    if (e.count === 1) return 1;
    return ease.outBack((time - bout.changed) / 0.21);
  }
  return 1 - ease.smoothstep((time - bout.changed - 0.03) / 0.13);
}

/** The foreman braces the lid on the wrong side. Its steel boot fires down the same ramp. */
export class UnionHatch {
  private readonly shop = new Container({
    label: 'union hatch',
    visible: false,
  });
  private readonly ankle = new Container({ label: 'steel boot' });
  private readonly mount;
  private readonly stem;
  private readonly hatch;
  private readonly piston;
  private readonly arm;
  private readonly face;
  private readonly hand;
  private readonly clothes;

  constructor(art: FuryArt, root: Container, rig: Container, actor: BossActor) {
    const { joint, sheet, head, hand, boot } = shop(actor);
    const bay = this.shop;
    this.mount = stagePin(rig, joint);
    bay.position.y = -157;
    bay.pivot.y = -157;
    this.stem = sleeve(bay, 'belly jack', 0x628399);
    this.stem.position.set(22, -91);
    this.hatch = door(bay);
    this.piston = sleeve(bay, 'boot piston', 0xed6440);
    this.piston.position.set(-51, TOE);
    this.arm = sleeve(bay, 'elbow', 0x4f8695);
    this.face = matineeProp(bay, art.cutout(sheet, head), 'shop steward');
    this.face.scale.set(
      78 / this.face.texture.width,
      78 / this.face.texture.height,
    );
    this.clothes = uniform(bay);
    bay.addChild(this.ankle);
    workBoot(
      this.ankle,
      matineeProp(this.ankle, art.cutout(sheet, boot), 'work shoe'),
      actor,
    );
    this.hand = matineeProp(bay, art.cutout(sheet, hand), 'lid grip');
    this.hand.scale.set(
      -52 / this.hand.texture.width,
      52 / this.hand.texture.height,
    );
    root.addChild(bay);
  }

  // Turn the broad door on edge as it falls. The metal shoe catches it on the upswing.
  private unfold(open: number, reach: number) {
    const lift = ease.smoothstep((reach - 37) / 61);
    const dx = 34 + (reach - 100) * lift;
    const dy = 69 - 42 * lift;
    this.hatch.rotation =
      -Math.PI / 2 + (Math.PI / 2 + Math.atan2(dy, dx)) * open;
    const extension = Math.sqrt(dx * dx + dy * dy) / 76;
    this.hatch.scale.set(1 + (extension - 1) * open, 1 - 0.72 * open);
  }

  private brace(open: number, pull: number, push: number, time: number) {
    const { face, arm, hand } = this;
    const { hat, tie } = this.clothes;
    const strain = Math.sin(time * 14);
    face.position.set(
      -23 - push * 14 - pull * 8,
      -112 - push * 13 - pull * 32 + 4 * strain,
    );
    face.rotation = -0.18 * open + 0.43 * pull - 0.22 * push + 0.07 * strain;
    hat.position.set(
      face.x + face.rotation * 20,
      face.y - 23 - 11 * push - 7 * pull,
    );
    hat.rotation = face.rotation + 0.32 * push + 0.07 * Math.cos(time * 14);
    arm.position.set(face.x, face.y + 16);
    this.hatch.updateLocalTransform();
    hand.position.set(47 - 35 * open, -25);
    this.hatch.localTransform.apply(hand.position, hand.position);
    hand.x += 19 * push;
    hand.y -= 15 * push;
    hand.rotation = -0.42 + 0.85 * open - 1.12 * push + 0.08 * strain;
    span(arm, hand.x - arm.x, hand.y - arm.y);
    tie.position.set(face.x + 5, face.y + 21);
    const dx = 10 - tie.x;
    const dy = -94 - tie.y;
    const caught = Math.min(1, pull);
    tie.rotation =
      (-0.25 + 0.3 * strain) * (1 - caught) - caught * Math.atan2(dx, dy);
    tie.scale.y = 1 + caught * (Math.sqrt(dx * dx + dy * dy) / 40 - 1);
  }

  /** The boot, impact pin and retracting sole never run on separate clocks. @hot */
  pose(
    s: FuryState,
    e: Enemy,
    time: number,
    d: number,
    contact: { x: number; y: number },
  ) {
    const b = e.bout;
    if (b?.kind !== 'hatch' || e.path.type === 'arc') {
      this.shop.visible = false;
      return;
    }
    this.shop.visible = true;
    this.shop.scale.x = -e.side;
    this.shop.scale.y =
      b.move === 'open' ? ease.smoothstep((time - e.next + 0.16) / 0.064) : 1;
    span(
      this.stem,
      -e.side * this.mount.x - this.stem.x,
      this.mount.y - this.stem.y,
    );
    const reach = PERCH - d;
    const open = gate(b, e, time);
    const jam =
      b.move === 'jammed'
        ? ease.outBack((time - b.changed) / 0.25) *
          ease.smoothstep((e.next - time) / 0.12)
        : 0;
    const jostle = b.sent ? shovedAside(s, e.uid, time) : 0;
    this.unfold(open, reach);
    this.brace(open, jam, jostle, time);
    const kick = b.move === 'open' ? stamp(e, time) : 0;
    this.ankle.position.set(reach + 42 * kick, TOE - 32 * kick);
    span(this.piston, this.ankle.x + 13, this.ankle.y - TOE);
    if (e.path.type === 'lunge' || e.shove) {
      contact.x = -e.side * reach;
      contact.y = TOE;
    }
  }

  /** A fatal cut retires the whole mechanism with its owner. */
  finish(_time: number, _age: number) {
    this.shop.visible = false;
  }
}
