import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { DEMOLITION_LIMIT, demolitionSide } from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { Demolition } from '../../sim/types/demolition';
import type { Side } from '../../sim/types/types';
import { scrapJoint, type BreakingShell, type ScrapCell } from './panels';

const INK = 0x211828;
const UNIT = 240 / 288;

function hatch(cell: ScrapCell, side: Side) {
  const top = side === -1;
  const leaf = new Container({ label: top ? 'upper hatch' : 'lower hatch' });
  leaf.y = side * 38;
  const skin = scrapJoint(
    leaf,
    cell(0),
    'hatch skin',
    102,
    top ? 99 : 137,
    100,
    38,
  );
  skin.anchor.set(0.5, top ? 0 : 1);
  const lip = new Graphics()
    .rect(-50, 0, 100, 38)
    .stroke({ color: INK, width: 2.5 })
    .rect(-50, 29, 100, 9)
    .fill(INK);
  const slant = 3 * side;
  for (let x = -40; x <= 40; x += 16)
    lip
      .poly([
        x - 4 - slant,
        37,
        x - 4 + slant,
        30,
        x + 4 + slant,
        30,
        x + 4 - slant,
        37,
      ])
      .fill(0xffb633);
  lip
    .roundRect(-8, 28, 16, 10, 2)
    .fill(0xc33432)
    .stroke({ color: INK, width: 2 })
    .rect(-5, 30, 10, 2)
    .fill(0xffc891);
  lip.scale.y = -side;
  leaf.addChild(lip);
  return leaf;
}

function hinges(y: number) {
  const pins = new Graphics({ label: y < 0 ? 'upper pivots' : 'lower pivots' });
  for (const x of [-34, 34]) {
    pins
      .roundRect(x - 10, y - 4, 20, 8, 3)
      .fill(0x846254)
      .stroke({ color: INK, width: 2 })
      .rect(x - 8, y - 2, 16, 2)
      .fill(0xffe5a7);
  }
  return pins;
}

// Each spring bottoms out before the earliest possible next panel failure.
function throwAt(panel: number, step: number, progress: number) {
  if (panel === step) return ease.outBack(progress);
  return panel > step ? 1 : 0;
}

/** The cargo doors hinge off the fixed spine. The seated pilot is also the launch rig. */
export class ShuttleBay {
  readonly view = new Container({ label: 'cargo bay' });
  readonly seat = new Container({ label: 'duck seat' });
  private readonly upper;
  private readonly lower;
  private readonly body;
  private readonly round;
  private readonly reduced;

  constructor(
    cell: ScrapCell,
    body: BreakingShell,
    round: Readonly<Demolition>,
    reduced: boolean,
  ) {
    this.body = body;
    this.round = round;
    this.reduced = reduced;
    this.upper = hatch(cell, -1);
    this.lower = hatch(cell, 1);
    // Cover the painted passenger on the second plate even as the outer panels compress.
    const well = new Graphics()
      .roundRect(-52, -39, 104, 78, 5)
      .fill(0x151323)
      .stroke({ color: 0x62555b, width: 3 })
      .roundRect(-47, -34, 94, 68, 6)
      .stroke({ color: 0x524451, width: 3 });
    this.view.scale.set(UNIT);
    this.view.position.set(8 * UNIT, -119 * UNIT);
    this.view.addChild(
      well,
      this.upper,
      hinges(-38),
      this.seat,
      this.lower,
      hinges(38),
    );
    body.view.addChild(this.view);
  }

  /** Tilt the two leaves around their pins and return the pilot's wing effort. @hot */
  pose(time: number) {
    const panel = Math.floor(this.body.bend);
    const now = Math.min(time, DEMOLITION_LIMIT * STEP);
    // A final-tick spring can still settle. Only the flapping stops at the bell.
    const age = this.reduced ? 1 : time - (this.round.jumpedAt ?? 0) * STEP;
    const side =
      demolitionSide(this.round) * (2 * ease.smoothstep(age / 0.18) - 1);
    const kick =
      this.reduced || time >= DEMOLITION_LIMIT * STEP ? 0 : this.body.jolt;
    const peek = throwAt(panel, 1, age / 0.32);
    const pop = throwAt(panel, 2, (age - 0.025) / 0.34);
    const eject = throwAt(panel, 3, (age - 0.045) / 0.44);
    const top = peek * (1.36 + 0.1 * kick) + 0.58 * pop + 0.86 * eject;
    const bottom = pop * (1.31 - 0.1 * kick) + 1.27 * eject;
    this.upper.scale.y = Math.cos(top);
    this.lower.scale.y = Math.cos(bottom);
    this.upper.skew.x = 0.25 * side * Math.sin(top);
    this.lower.skew.x = -0.25 * side * Math.sin(bottom);

    const lift = throwAt(panel, 1, (age - 0.06) / 0.33);
    this.seat.visible = lift > 0;
    if (!this.seat.visible) return 0;
    const wave = this.reduced ? 0 : Math.sin(18 * now);
    const rise = 18 - 13 * Math.sin(this.round.lap);
    this.seat.position.set(
      -8 * eject + 6 * kick,
      18 - 22 * lift - 4 * pop - rise * eject - 3 * wave * eject,
    );
    this.seat.rotation = side * (0.16 + 0.07 * wave) - 0.2 * kick;
    this.seat.scale.set(
      (0.32 + 0.26 * lift + 0.19 * pop + 0.23 * eject) / UNIT,
    );
    return wave * (0.35 * pop + 0.9 * eject);
  }
}
