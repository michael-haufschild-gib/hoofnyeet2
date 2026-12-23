import { Container, Sprite, Text } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { costumePath } from '../players/program';
import { DISPLAY_FONT } from '../popups';

type Robe = 'red' | 'queen' | 'general';

const CAST = {
  red: { row: 0, split: 43, cuff: 81, hinge: 97, wig: 'white wig' },
  queen: { row: 1, split: 46, cuff: 70, hinge: 106, wig: 'lilac wig' },
  general: { row: 2, split: 40, cuff: 77, hinge: 102, wig: 'amber wig' },
};

/** A powder-blue verdict for the plumbing and hand-painted numbers for the bench. */
export function scoreCard(art: FuryArt, label: string, mirror: boolean) {
  const board = new Container({ label: 'paddle' });
  const loo = label.length > 2;
  const face = stuntProp(art, 'objection', board, 4, 48, 'ivory');
  const width = loo ? 99 : 54;
  face.width = width;
  if (!loo) {
    const hand = stuntProp(art, 'objection', board, 3, 29, 'score hand');
    // The other arm is busy with the gavel, fan or lever. Turn about the free hand.
    const side = mirror ? 1 : -1;
    hand.position.set(26 * side, 5);
    hand.rotation = 0.13 * side;
    hand.scale.x *= side;
    board.pivot.copyFrom(hand.position);
  }
  const ink = new Text({
    label: 'score',
    text: label,
    style: {
      fontFamily: DISPLAY_FONT,
      fontSize: fontSize(label),
      align: 'center',
      lineHeight: 17,
      fill: loo ? 0x044663 : 0x5e0e17,
      padding: 3,
    },
    resolution: 2,
  });
  ink.anchor.set(0.5);
  if (mirror) ink.scale.x = -1;
  board.addChild(ink);
  return board;
}

function fontSize(label: string) {
  if (label.includes('\n')) return 20;
  if (label.length > 6) return 19;
  if (label.length > 2) return 26;
  return 37;
}

/** The coat hangs behind independently swinging boots. Both socks tuck under the hem. */
function outfit(art: FuryArt, frame: Container, robe: Robe) {
  const { row, split, cuff, hinge } = CAST[robe];
  const cloth = new Container({ label: 'coat' });
  frame.addChild(cloth);
  cloth.position.set(0, -34);
  cloth.scale.set(94 / 144);
  const section = (
    x: number,
    y: number,
    w: number,
    h: number,
    hip: number,
    label: string,
  ) => {
    const patch = new Sprite(
      art.frame(costumePath('tribunal'), x, row * 144 + y, w, h),
    );
    patch.label = label;
    patch.anchor.set((hip - x) / w, 0);
    patch.position.set(hip - 72, y - 72);
    cloth.addChild(patch);
    return patch;
  };
  // One column of the Queen's heel doubles as the edge of the other toe.
  const toe = robe === 'queen' ? split - 1 : split;
  const top = hinge - 2;
  const left = section(0, top, toe, 40, split - 12, 'buckled shoe');
  const right = section(split, top, cuff - split, 40, cuff - 15, 'stocking');
  section(cuff, top, 144 - cuff, 40, cuff, 'hem');
  section(0, 0, 144, hinge, 72, 'collar');
  return { cloth, left, right };
}

/** A judge's neck carries a loose wig and the features of its verdict face. */
export class Magistrate {
  readonly view: Container;
  readonly neck = new Container({ label: 'neck' });
  readonly wig: Sprite;
  readonly arm: Sprite;
  private readonly score?: Container;
  private readonly clothes: ReturnType<typeof outfit>;
  private readonly face: Sprite;
  private readonly still;
  private readonly excited;
  private readonly delay: number;

  constructor(art: FuryArt, role: Robe, label?: string) {
    this.view = new Container({ label: role });
    const { row, wig } = CAST[role];
    this.delay = 0.06 * row;
    this.clothes = outfit(art, this.view, role);
    this.view.addChild(this.neck);
    this.still = art.cutout('tribunal', row * 4 + 1);
    this.excited = art.cutout('tribunal', row * 4 + 2);
    this.face = new Sprite(this.still);
    this.face.label = 'face';
    this.face.anchor.set(0.54, 0.8);
    this.face.setSize(72);
    this.neck.addChild(this.face);
    this.wig = stuntProp(art, 'objection', this.neck, row, 72, wig);
    switch (role) {
      case 'red':
        this.arm = stuntProp(art, 'tribunal', this.view, 3, 69, 'gavel');
        this.arm.anchor.set(0.57, 0.84);
        this.view.swapChildren(this.neck, this.arm);
        this.wig.setSize(85, 58);
        break;
      case 'queen':
        this.arm = stuntProp(art, 'tribunal', this.view, 7, 68, 'fan');
        this.arm.anchor.set(0.49, 0.83);
        break;
      case 'general':
        this.arm = stuntProp(art, 'objection', this.view, 7, 72, 'glove');
        this.arm.anchor.set(0.56, 0.82);
    }
    if (label)
      this.score = this.view.addChild(
        scoreCard(art, label, role !== 'general'),
      );
  }

  /** A thump travels through the shoulders, chin, wig and boots in that order. @hot */
  sit(t: number, delighted: boolean, recoil: number, lean: number) {
    const time = t - this.delay;
    const enter = ease.outBack(time / 0.25);
    const exit = ease.inCubic((time - 1.83) / 0.2);
    this.view.y = 120 * (1 - enter + exit);
    this.view.visible = time > 0 && exit < 1;
    this.view.rotation = (1 - enter) * 0.24;
    const jolt = Math.sin(ease.linear((time - 0.16) / 0.16) * Math.PI);
    this.react(time, delighted, recoil, lean, 6 * jolt);
  }

  /** A stolen bench rocks the same shoulders before there is a vote to show. @hot */
  react(
    time: number,
    delighted: boolean,
    recoil: number,
    lean: number,
    jolt = 0,
  ) {
    const wiggle = Math.sin(14 * time);
    const bounce = jolt + recoil;
    const { cloth, left, right } = this.clothes;
    cloth.rotation = lean * 0.45;
    cloth.scale.y = (94 - bounce) / 144;
    cloth.y = -34 + bounce * 0.28;
    const heels = Math.sin(time * 25);
    left.rotation = heels * 0.35 + recoil * 0.036;
    right.rotation = -heels * 0.24;
    // Keep the top of each stocking tucked under the hem as the heel swings out.
    left.skew.y = -0.84 * left.rotation;
    right.skew.y = -0.6 * right.rotation;
    this.neck.position.set(lean * 16, -58 + bounce + 0.98 * wiggle);
    this.neck.rotation = lean + 0.055 * wiggle;
    this.face.texture = delighted ? this.excited : this.still;
    this.wig.rotation = lean * -0.39 - 0.043 * wiggle;
    if (!this.score) return;
    const up = ease.outBack((time - 0.32) / 0.24);
    const lower = ease.inQuad((time - 1.77) / 0.19);
    const k = up - lower;
    const grip = this.score.pivot.x;
    this.score.position.set(
      grip + 12 * k + 2 * wiggle,
      -12 - 13 * k + bounce * 0.22,
    );
    this.score.rotation =
      (1 - k) * 0.52 * Math.sign(grip) + 0.04 * Math.sin(time * 11);
    this.score.visible = k > 0;
    this.score.scale.set(ease.outQuad(k * 1.8), ease.outQuad(k * 1.2));
  }
}
