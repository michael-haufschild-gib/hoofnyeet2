import { Container, Graphics, type Sprite } from 'pixi.js';
import { ASSQUAKE_DROP } from '../../rigs/pony-specials';
import { specialReach } from '../../sim/combat/special';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf } from '../gear/acts';
import { type Show, toUnit } from '../show';
import type { FuryStage } from '../stage';

const SPAN = specialReach('quake', 1);

function crack(g: Graphics, dir: Side) {
  const edge = dir * SPAN;
  const line = [
    0, -1, 0.26, -10, 0.19, -3, 0.59, 1, 0.5, -10, 0.82, -7, 1, -1, 0.85, 0,
    0.59, -5, 0.72, 8, 0.29, 5, 0.38, 14, 0.14, 4, 0, 8,
  ];
  for (let i = 0; i < line.length; i += 2) line[i] = (line[i] ?? 0) * edge;
  g.poly(line)
    .fill(0xff8c00)
    .stroke({ color: 0x491822, width: 4, join: 'round' })
    .moveTo(0, 2)
    .lineTo(0.45 * edge, 3)
    .lineTo(0.65 * edge, 5)
    .lineTo(0.55 * edge, -7)
    .lineTo(0.83 * edge, -4)
    .stroke({ color: 0xfff799, width: 3, join: 'round' });
}

/** Two walls of soil lift with the expanding strike. A second front blows out at touchdown. */
function toss(rock: Sprite, i: number, t: number, reach: number) {
  const dir = i % 2 === 0 ? 1 : -1;
  const pair = Math.floor(i / 2);
  const delay = pair < 4 ? pair * 0.088 : ASSQUAKE_DROP + (pair - 4) * 0.025;
  const u = (t - delay) / 0.5;
  rock.visible = u >= 0 && u < 1;
  if (!rock.visible) return;
  const from =
    pair < 4 ? specialReach('quake', delay) - 35 : 54 + (pair - 4) * 32;
  const h = pair < 4 ? 42 + 15 * pair : 93 + ((i * 53) % 86);
  const x = Math.min(reach + 80, from + u * (94 + 12 * pair));
  rock.position.set(dir * x, -5 - h * 4 * u * (1 - u));
  rock.rotation = dir * (i * 0.6 + u * (2 + (i % 5)));
  rock.alpha = Math.min(1, (1 - u) * 6);
}

function land(show: Show) {
  const x = show.pony.bodyX - 26 * show.pony.view.scale.x;
  show.cues.play('seat-impact');
  show.stage.zoomPunch(0.095);
  show.stage.shake(0.78);
  show.arena.crowd.cheer(x);
  show.gore.stain(x, 5, 0x8f4929, 1.3);
  const layout = show.stage.layout;
  const shock = Math.min(0.54, (205 * layout.zoom) / layout.height);
  for (const side of [-1, 1] as const) {
    const at = toUnit(layout, x + side * 154, 8);
    show.ink.shock(at.x, at.y, shock);
    show.gore.spray(x, -8, 0xe6a12d, 16, side, 0.58);
    for (const prop of show.arena.props.smash(
      (side * SPAN) / 2,
      SPAN / 2,
      side,
    ))
      show.gore.spray(prop, -60, 0xc37a28, 7, side, 0.6);
  }
}

/** Assquake opens the lane on takeoff and lands with enough force to uproot its props. */
export class Fault {
  readonly view = new Container({ label: 'assquake' });
  private readonly seam = new Graphics();
  private readonly boom = new Graphics();
  private readonly ring = new Graphics();
  private readonly rocks: Sprite[] = [];
  private landed = false;

  constructor(stage: FuryStage, art: FuryArt) {
    this.view.visible = false;
    stage.decor.addChild(this.view);
    crack(this.seam, -1);
    crack(this.seam, 1);
    this.seam.y = 7;
    const ink = 0x631627;
    this.boom
      .star(0, 0, 17, 150, 60, 0.3)
      .fill(0xf5491d)
      .stroke({ color: ink, width: 5, join: 'round' })
      .star(0, 0, 13, 119, 46, 0.07)
      .fill(0xffcd1c)
      .star(0, 0, 11, 77, 40)
      .fill(0xffffc4);
    this.ring.ellipse(0, 0, 1, 1).stroke({ color: 0xffe160, width: 0.12 });
    this.view.addChild(this.boom, this.ring, this.seam);
    for (let i = 0; i < 16; i += 1) {
      const rock = pictureOf(art.stunt('clod'), 19 + ((i * 17) % 34));
      this.rocks.push(rock);
      this.view.addChild(rock);
    }
  }

  /** A skipped video frame may cross the landing. Trigger its sound and camera kick once. */
  pose(show: Show, t: number, reach: number, fresh: boolean) {
    if (fresh) this.landed = false;
    const age = (t - ASSQUAKE_DROP) / (1 - ASSQUAKE_DROP);
    if (!this.landed && age >= 0) {
      this.landed = true;
      land(show);
    }
    const k = Math.max(0, age);
    this.view.alpha = Math.min(1, (1 - t) * 7);
    this.seam.scale.set(reach / SPAN, 0.9 + Math.max(0, 1 - Math.abs(age) * 3));
    this.boom.visible = age >= 0 && age < 0.65;
    this.boom.position.set(-22, -9);
    this.boom.scale.set(0.78 + 1.65 * k, Math.max(0.01, 0.86 - 1.3 * k));
    this.boom.alpha = Math.max(0, 1 - 1.6 * k);
    const radius = this.landed ? 80 + k * 377 : reach;
    this.ring.position.set(-18, 4);
    this.ring.scale.set(radius, radius * 0.088);
    this.ring.alpha = 0.9 - k * 0.85;
    this.rocks.forEach((rock, i) => toss(rock, i, t, reach));
    return this.view;
  }
}
