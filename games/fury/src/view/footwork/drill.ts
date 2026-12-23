import { Container, Graphics, Sprite } from 'pixi.js';
import { PONY_FRAMES } from '../../rigs/pony';
import { blankFury } from '../../sim/fresh';
import type { Side } from '../../sim/types/types';
import { STEP } from '../../sim/tuning';
import type { FootMark } from '../../sim/types/footwork';
import type { FuryArt } from '../art';
import { MUGS } from '../pictures';
import { costumePath } from '../players/program';
import type { CoatPainter } from '../pony/coats';
import { PonyView } from '../pony-view';
import { FOOTWORK_PICTURES, billPictures } from './pictures';

const TACK = [
  ...[...PONY_FRAMES]
    .filter((frame) => frame.startsWith('sprites/'))
    .map((frame) => '/art/' + frame + '.webp'),
  ...MUGS,
  costumePath('forelock'),
  '/art/sprites/jetpack.webp',
  '/art/sprites/wing-left.webp',
];

/** Every room borrows the pony and the props for its book, including the next practice step. */
export function practicePictures(earned: number) {
  return [...TACK, ...billPictures(earned)];
}

/** A complete rehearsal set for the full book. */
export const PRACTICE_PICTURES = [...TACK, ...FOOTWORK_PICTURES];

const INK = 0x290d24;
const ARM = 128;
const ROPE = 110;

function hangers() {
  const g = new Graphics({ label: 'bag hangers' });
  for (const x of [-ARM, ARM]) {
    g.rect(x - 4, -1, 8, 1).fill(INK);
    g.rect(x - 2, -1, 4, 1).fill(0xc87a3a);
    g.rect(x - 1, -1, 1, 1).fill(0xffdb74);
  }
  return g;
}

function bag(art: FuryArt, side: Side) {
  const target = new Container({ label: side < 0 ? 'bag-left' : 'bag-right' });
  target.position.set(side * ARM, -ROPE - 52);
  const knot = new Graphics()
    .rect(-3, 0, 6, ROPE)
    .fill(INK)
    .rect(-1, 0, 2, ROPE)
    .fill(0xe7ab53)
    .circle(0, 5, 6)
    .fill(INK)
    .circle(0, 5, 3)
    .fill(0xffc941);
  const sheep = new Sprite(art.actor('sheep'));
  sheep.anchor.set(0.5);
  sheep.y = ROPE;
  sheep.scale.set(69 / Math.max(1, sheep.texture.height));
  sheep.scale.x *= -side;
  target.addChild(knot, sheep);
  return target;
}

function rock(side: Side, age: number) {
  if (age >= 1.1 || age < 0) return 0;
  return -side * 0.78 * Math.sin(13 * age) * Math.exp(-4.2 * age);
}

/** A display pose and two suspended targets. No live state, score, physics world or sim step. */
export class PracticeRig {
  readonly view = new Container({ label: 'practice' });
  readonly state = blankFury({ seed: 1 });
  private readonly pony: PonyView;
  private readonly wires = hangers();
  private readonly left: Container;
  private readonly right: Container;
  private readonly struck = { [-1]: -2, 1: -2 };

  constructor(art: FuryArt, painter?: CoatPainter) {
    this.state.phase = 'wave';
    this.pony = new PonyView(art, painter);
    this.left = bag(art, -1);
    this.right = bag(art, 1);
    this.view.addChild(
      this.wires,
      this.pony.shadow,
      this.left,
      this.right,
      this.pony.view,
    );
  }

  /** Anchor the fixed lines to the fly loft, leaving only the knotted ends free to swing. */
  place(center: number, top: number, feet: number, zoom: number) {
    this.view.scale.set(zoom);
    this.view.position.set(center, top + feet);
    this.wires.y = this.left.y + 4;
    this.wires.scale.y = zoom > 0 ? Math.max(0, feet / zoom + this.wires.y) : 0;
  }

  /** Tap the same independent legs used in the arena, including a simultaneous split. */
  hit(side: Side, time: number) {
    const s = this.state;
    s.time = time;
    s.step = Math.round(time / STEP);
    s.pony.aim = side;
    s.pony.aimedAt = time;
    s.pony.lastKick = { at: time, side, grade: 'good', y: 52 };
    this.pony.kick(s, { type: 'kick', side, d: ARM, y: 52, grade: 'good' });
    this.pony.strike(side, side * (ARM - 25), -52, time);
    this.struck[side] = time;
  }

  /** The targets swing home with diminishing amplitude, always available for the next tap. */
  draw(
    time: number,
    dt: number,
    zoom: number,
    mark: FootMark | null = null,
    age = 0,
  ) {
    this.wires.visible = this.left.visible = this.right.visible = mark === null;
    const s = this.state;
    s.time = time;
    s.step = Math.round(time / STEP);
    this.pony.perform(mark, age);
    this.pony.update(s, time, dt, zoom, s.pony.aim);
    this.left.rotation = rock(-1, time - this.struck[-1]);
    this.right.rotation = rock(1, time - this.struck[1]);
  }
}
