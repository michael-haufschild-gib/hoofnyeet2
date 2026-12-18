import { Container } from 'pixi.js';
import type { FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import type { Dressed, Pin } from './pins';

function dangling(pin: Pin) {
  return (
    pin.id !== 'lifering' &&
    pin.id !== 'udder' &&
    pin.id !== 'ghostly' &&
    (pin.page === 'tack' || pin.page === 'saddlebag')
  );
}

/** Even the tiniest buckle stays pinned to a strap when the barrel stretches. */
function fasten(
  row: Container,
  pieces: Pin[],
  start: number,
  count: number,
  w: number,
) {
  const span = Math.min(24, w / count);
  const size = count === 1 ? 36 : span * 1.09;
  for (let index = 0; index < count; index++) {
    const pin = pieces[index + start];
    if (!pin) continue;
    const x = (index - (count - 1) / 2) * span;
    const y = 1 - x * x * 0.0023;
    pin.fit(row, x, y, size, 0.5, 0.38);
  }
}

/** The spare part case hangs off the back of the saddle when the first belt fills. */
function straps(view: Container, pieces: Pin[], art: FuryArt) {
  const n = pieces.length;
  if (n === 0) return;
  const rows = Math.ceil(n / 4);
  const w = Math.min(75, 35 + 10 * n);
  const shoulder = stuntProp(art, 'tack', view, 9, 69, 'surcingle');
  shoulder.setSize(39, 68);
  shoulder.position.set(-10, 0);
  shoulder.rotation = -0.12;
  if (n > 3) {
    const caseOf = stuntProp(art, 'tack', view, 8, 60, 'leather');
    caseOf.setSize(65, 55);
    caseOf.position.set(-9, -5);
  }
  const drop = rows > 3 ? 15 : 20;
  let cursor = 0;
  for (let tier = 0; tier < rows; tier++) {
    const count = Math.ceil((n - cursor) / (rows - tier));
    const row = view.addChild(new Container({ label: 'girth' }));
    row.position.set(
      -8 + (tier % 2) * 5,
      -1 + drop * (tier - (rows - 1) * 0.5),
    );
    row.rotation = 0.075 - tier * 0.05;
    const belt = stuntProp(art, 'tack', row, 7, 44, 'buckle');
    belt.setSize(w + 16, rows === 1 ? 52 : 30);
    belt.y = -3;
    fasten(row, pieces, cursor, count, w);
    cursor += count;
  }
}

/** The old belts ride below the saddle, with loose kit and an inflatable life preserver. */
export class Pannier {
  private readonly cargo: Pin[];
  private readonly worn: Dressed;
  private readonly belt = new Container({ label: 'saddlebags' });

  constructor(
    w: Dressed,
    list: Pin[],
    art: FuryArt,
    torso: Container,
    tail: Container,
  ) {
    this.worn = w;
    if (w.lifering) w.lifering.fit(torso, -2, 9, 107).height = 64;
    w.udder?.fit(torso, 1, 19, 39, 0.5, 0.08);
    w.ghostly?.fit(tail, -10, w.tailwind ? 16 : -8, 36, 0.75, 0.48);
    this.cargo = list.filter(dangling);
    if (!this.cargo.length) return;
    torso.addChild(this.belt);
    straps(this.belt, this.cargo, art);
  }

  private bob(time: number, kick: number) {
    const { ghostly, udder, lifering } = this.worn;
    if (ghostly) {
      const ghost = ghostly.view;
      ghost.rotation = 0.17 * Math.sin(time * 4.7) + 0.18 * kick;
      ghostly.part.y = Math.sin(time * 4) * 4 + ghostly.force * 13;
      ghostly.part.x = kick * -9 - ghostly.force * 21;
      ghost.alpha = 0.84 + 0.16 * Math.cos(time * 4.3);
    }
    if (udder) {
      udder.view.rotation = kick * 0.38 + Math.sin(time * 5) * 0.06;
      udder.view.scale.y = 1 + udder.force * 0.47 - 0.13 * kick;
    }
    if (lifering) {
      lifering.view.rotation =
        0.06 + Math.sin(time * 5.57) * 0.031 + lifering.force * 0.17;
      lifering.view.scale.y = 1 - 0.24 * kick + lifering.force * 0.38;
    }
  }

  /** The pressure gauge tilts with the charge and the singularity runs backwards. */
  private dials(s: FuryState, time: number) {
    const { blackhole, valve, teapot, pepper } = this.worn;
    if (blackhole)
      blackhole.part.rotation =
        time * (s.pony.hearts === s.pony.maxHearts ? -1.8 : -0.42);
    if (valve) valve.part.rotation = (s.meter.rage - 0.71) * 0.93 + valve.force;
    if (teapot)
      teapot.part.rotation =
        -s.meter.rage * 0.36 + Math.sin(time * 15) * s.meter.rage * 0.058;
    if (pepper) pepper.part.rotation = pepper.force * 0.45;
  }

  /** Pitch from the shared buckle, then individual recoil from the leather loops. @hot */
  pose(s: FuryState, time: number, kick: number) {
    this.bob(time, kick);
    this.dials(s, time);
    this.belt.rotation = 0.049 * kick;
    const sway = 0.064 * Math.sin(time * 6.1);
    for (let i = 0; i < this.cargo.length; i++) {
      const pin = this.cargo[i];
      if (!pin) continue;
      const v = pin.view;
      v.rotation =
        -v.x * 0.01 + sway + (i % 2 ? 0.28 : 0.15) * kick + pin.force * 0.46;
      v.scale.set(1 + pin.force * 0.63);
      pin.part.y = -pin.force * 4;
    }
  }
}
