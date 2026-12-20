import { Graphics } from 'pixi.js';
import type { FuryArt } from '../../art';
import { RedWake } from '../aftermath';
import { endMesh, stageHinge } from '../end/stage';
import { ScoredSet } from '../scored';

const SEAM: readonly (readonly [number, number])[] = [
  [0, 122],
  [33, 119],
  [61, 119],
  [91, 134],
  [104, 144],
  [162, 145],
  [198, 148],
  [215, 143],
  [249, 105],
  [288, 95],
];

const DIVISIONS = 14;

/** The cloth folds under tension as it leaves the table. Both borders share the same travelling crease. */
function altarCloth(art: FuryArt) {
  const uv = new Float32Array((DIVISIONS + 1) * 4);
  const idx = new Uint32Array(6 * DIVISIONS);
  for (let i = 0; i <= DIVISIONS; i++) {
    const u = i / DIVISIONS;
    uv.set([u, 0, u, 1], i * 4);
    const k = i * 2;
    if (i > 0) idx.set([k - 2, k - 1, k, k, k - 1, k + 1], (i - 1) * 6);
  }
  return endMesh(art.stuntProp('LRLRL', 10), 'altar cloth', uv, idx);
}

function note() {
  return new Graphics()
    .ellipse(-8, 0, 12, 9)
    .fill(0x34132b)
    .roundRect(-3, -36, 7, 36, 2)
    .fill(0x34132b)
    .poly([2, -36, 20, -26, 20, -16, 2, -23])
    .fill(0x34132b)
    .ellipse(-8, -1, 8, 5)
    .fill(0xffca1f)
    .rect(0, -31, 2, 30)
    .fill(0xffda20)
    .poly([1, -32, 17, -25, 17, -22, 1, -26])
    .fill(0xffec81);
}

function fountain() {
  return new Graphics()
    .moveTo(0, 6)
    .quadraticCurveTo(55, -148, 143, -53)
    .quadraticCurveTo(73, -96, 39, 8)
    .closePath()
    .fill(0x092d63)
    .moveTo(5, 4)
    .quadraticCurveTo(49, -124, 128, -64)
    .quadraticCurveTo(71, -88, 36, 4)
    .closePath()
    .fill(0x25ceea)
    .moveTo(9, 3)
    .quadraticCurveTo(43, -84, 97, -75)
    .quadraticCurveTo(52, -77, 17, 5)
    .closePath()
    .fill(0xcdffff)
    .ellipse(144, -65, 7, 5)
    .ellipse(121, -79, 5, 3)
    .ellipse(82, -96, 8, 5)
    .ellipse(167, -47, 9, 6)
    .fill(0xabefff);
}

function repeats(drawing: Graphics, n: number) {
  drawing.context.batchMode = 'batch';
  return Array.from({ length: n }, (_, i) =>
    i === 0 ? drawing : new Graphics({ context: drawing.context }),
  );
}

/** Props borrowed from the Sunday service, in order of depth. */
export class Chapel extends ScoredSet {
  readonly organ = this.prop(0, 'pipe organ');
  readonly choir = this.prop(2, 'soloist');
  readonly cycle = this.prop(6, 'exorcise bike');
  readonly table = this.prop(9, 'refectory table');
  readonly cloth = this.stage.addChild(altarCloth(this.art));
  readonly font = this.prop(4, 'baptismal font');
  readonly demon = this.prop(8, 'possessed rider');
  readonly pews = Array.from({ length: 5 }, (_, i) =>
    this.guest('pew ' + (i + 1)),
  );
  readonly wheel = this.prop(7, 'flaming crank');
  readonly brick = this.prop(5, 'brick');
  readonly hearts = Array.from({ length: 4 }, (_, i) =>
    this.prop(1, 'flying heart ' + i),
  );
  readonly pants = Array.from({ length: 5 }, (_, i) =>
    this.prop(11, 'trousers ' + (i + 1)),
  );
  readonly notes = repeats(note(), 8);
  readonly jets = repeats(fountain(), 2);
  readonly keys = repeats(
    new Graphics()
      .roundRect(-6, -5, 12, 23, 3)
      .fill(0xffba16)
      .roundRect(-5, -4, 7, 18, 2)
      .fill(0xffffba),
    9,
  );
  readonly upper;
  readonly lower;
  readonly spray: RedWake;

  constructor(art: FuryArt) {
    super(art, 'LRLRL', 'Sunday service');
    this.stage.addChild(...this.keys, ...this.notes, ...this.jets);
    const teeth = art.stuntProp('LRLRL', 3);
    this.upper = this.stage.addChild(
      stageHinge(teeth, 'upper plate', SEAM, 'upper'),
    );
    this.lower = this.stage.addChild(
      stageHinge(teeth, 'lower plate', SEAM, 'lower'),
    );
    this.upper.pivot.set(58, 3);
    this.lower.pivot.copyFrom(this.upper.pivot);
    this.spray = new RedWake(art);
    this.stage.addChild(this.spray.view);
  }
}
