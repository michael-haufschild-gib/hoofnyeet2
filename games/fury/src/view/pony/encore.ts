import { Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { STEP } from '../../sim/tuning';
import type { FuryArt } from '../art';
import { pictureOf } from '../gear/acts';
import type { Show } from '../show';
import { STEP_TICKS } from './moves';
import type { PonyRagdoll } from './ragdoll';

const PAGE = '/arcade/bandwagon.webp';
const LENGTH = 1.6;
const CRUSH = 16;
const IMPACT = CRUSH * STEP_TICKS * STEP;
const BLOOD = 0xc81e2e;
/** Centre of the open mouth in the 368 px head, measured from the centre. */
const MOUTH = { x: 2, y: 50 };

/** The bellows take the landing, with one shoe missing and the baton a fraction behind. */
class Soprano extends Container {
  readonly face;
  private readonly pipes;
  private readonly hand;
  private readonly baton;
  private readonly toe;
  private readonly heel;

  constructor(art: FuryArt) {
    super({ label: 'prima donna' });
    this.toe = this.addChild(pictureOf(art.frame(PAGE, 4, 376, 110, 64), 44));
    this.toe.scale.x *= -1;
    this.heel = this.addChild(
      pictureOf(art.frame(PAGE, 120, 376, 112, 64), 44),
    );
    this.pipes = this.addChild(
      pictureOf(art.frame(PAGE, 376, 144, 136, 144), 102),
    );
    this.pipes.anchor.set(0.5, 1);
    this.face = this.addChild(pictureOf(art.frame(PAGE, 4, 4, 368, 368), 224));
    this.face.label = 'soprano';
    this.hand = this.addChild(pictureOf(art.frame(PAGE, 376, 292, 62, 98), 81));
    this.baton = this.addChild(
      pictureOf(art.frame(PAGE, 440, 292, 72, 90), 96),
    );
    this.baton.label = 'conducting';
    this.baton.anchor.set(0.62, 0.87);
    this.hand.anchor.set(0.47, 0.88);
  }

  override destroy() {
    super.destroy({ children: true });
  }

  pose(time: number) {
    const landed = time - IMPACT;
    const dive = ease.inQuad(time / IMPACT);
    const press =
      ease.outQuad(landed / 0.042) - ease.smoothstep((landed - 0.042) / 0.113);
    const bounce =
      ease.smoothstep((landed - 0.055) / 0.112) -
      ease.smoothstep((landed - 0.167) / 0.23);
    const breath =
      ease.smoothstep((landed - 0.13) / 0.21) -
      ease.smoothstep((landed - 0.5) / 0.31);
    const length = 100 - 74 * press + 24 * bounce + 20 * breath;
    const lean =
      Math.sin(time * 9.4) * 0.095 + (1 - dive) * 0.23 - 0.15 * press;
    this.y = 4 - 608 * (1 - dive) - 605 * ease.inQuad((time - 1.28) / 0.32);
    this.toe.position.set(-42 - 14 * press, -21 - 24 * (1 - dive));
    this.toe.rotation = 0.63 * (1 - dive) - 0.17 * bounce;
    this.heel.position.set(42 + 14 * press, -21);
    this.heel.rotation = -0.43 * (1 - dive) + 0.13 * bounce;
    this.pipes.position.set(0, -25);
    this.pipes.rotation = lean * 0.5;
    this.pipes.scale.set(0.83 + 0.26 * press, length / 144);
    const nod = landed > 0 ? Math.sin(landed * 32) * 0.032 * breath : 0;
    this.face.position.set(lean * 112, -114 - length);
    this.face.rotation = lean + nod;
    this.face.scale.set(
      0.61 + 0.115 * press + 0.024 * breath,
      0.61 - 0.114 * press + 0.034 * breath,
    );
    const cue = ease.smoothstep((time - 0.164) / 0.14);
    const sweep = cue - 0.91 * ease.smoothstep((time - 0.327) / 0.22);
    this.hand.position.set(-105 + lean * 45, -50 - length * 0.5 - 27 * breath);
    this.hand.rotation = -0.68 + 0.52 * sweep + 0.56 * breath;
    this.baton.position.set(108 + lean * 38, -53 - length * 0.69 + 22 * sweep);
    this.baton.rotation =
      -0.69 + 2.04 * sweep + 0.43 * Math.sin(time * 14) * breath;
  }
}

function pipe(show: Show, star: Soprano, i: number) {
  const note = pictureOf(show.art.frame(PAGE, 232, 376, 72, 64), 54);
  note.label = 'aria ' + i;
  const lip = show.stage.fx.toLocal(MOUTH, star.face);
  const side = i % 2 === 0 ? -1 : 1;
  const reach = side * (258 + 42 * (i % 3));
  const lift = 184 - (i % 4) * 67;
  const size = note.scale.y;
  show.extras.play(0.69, note, (k) => {
    const arc = 4 * k * (1 - k);
    const fly = 0.42 * k + 0.58 * ease.outQuad(k);
    note.position.set(lip.x + reach * fly, lip.y - lift * k - 58 * arc);
    note.rotation = side * (k * 0.62 + Math.sin(k * 10) * 0.36);
    note.scale.set(size * (0.24 + 0.84 * ease.outCubic(k * 5)));
    note.alpha = 1 - ease.smoothstep((k - 0.59) / 0.41);
  });
}

function flatten(doll: PonyRagdoll) {
  doll.push(0, 1800);
  doll.cut('head', 250, 900);
  doll.cut('frontLeg1', 700, 100);
  doll.cut('backLeg2', 700, 100);
}

/** The sixth death. Follow the airborne torso until the first downbeat and sing from that spot. */
export function curtainSolo(show: Show, doll: PonyRagdoll | null) {
  const star = new Soprano(show.art);
  let planted = false;
  show.extras.play(LENGTH, star, (k) => {
    if (!planted) star.x = doll?.at[0] ?? 0;
    star.pose(k * LENGTH);
  });
  doll?.later(CRUSH, () => flatten(doll));
  show.cues.play('encore-diva');
  show.extras.after(IMPACT, () => {
    planted = true;
    for (const side of [-1, 1]) {
      const x = star.x + 30 * side;
      show.gore.spray(x, -19, BLOOD, 25, side, 0.77);
      show.gore.giblets(x, -29, BLOOD, 4, side);
    }
    show.gore.stain(star.x, 12, BLOOD, 2.2);
    show.stage.shake(0.64);
    show.cues.play('encore-glass');
  });
  for (let i = 0; i < 7; i++)
    show.extras.after(0.36 + i * 0.067, () => pipe(show, star, i));
}
