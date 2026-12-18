import { Sprite } from 'pixi.js';
import type { Rank } from '../../sim/types/types';
import { toScreen, type Show } from '../show';

const KIT_RALLY = '/arcade/kit-rally.webp';
const CELL = 192;
/** What each judge holds up, by grade. The fourth judge is a toilet. */
const SCORES: Record<Rank, readonly string[]> = {
  S: ['10', '10', '10', 'ROYAL FLUSH'],
  A: ['9', '8', '9', 'GLUG'],
  B: ['6', '7', '5', 'GLUG'],
  C: ['2', '3', '1', 'BLOCKED'],
};
/** Where the panel sits, as shares of the room either side of the pony. */
const SEATS = [-0.86, -0.46, 0.46, 0.86];
/** Seconds the panel stays up. */
const STAY = 2.3;

function unit(value: number) {
  return Math.max(0, Math.min(1, value));
}

/** The panel pops up either side of the pony and holds up its scores. */
export function seatJudges(show: Show, grade: Rank) {
  const layout = show.stage.layout;
  const reach = Math.min(250, layout.span - 55);
  const tall = Math.min(112, reach * 0.52);
  SEATS.forEach((seat, index) => {
    const judge = new Sprite(
      show.art.frame(
        KIT_RALLY,
        (index % 3) * CELL,
        Math.floor(index / 3) * CELL,
        CELL,
        CELL,
      ),
    );
    judge.anchor.set(0.5, 1);
    const size = tall / CELL;
    const x = seat * reach;
    show.extras.play(STAY, judge, (k) => {
      const t = k * STAY - index * 0.07;
      const up = unit(t / 0.16) - unit((t - STAY + 0.4) / 0.2);
      const boing = Math.sin(unit(t / 0.45) * Math.PI) * 0.22;
      judge.position.set(x, 6);
      judge.scale.set(
        size * (1 - boing) * (seat < 0 ? 1 : -1),
        size * Math.max(0, up) * (1 + boing),
      );
    });
    const at = toScreen(layout, x, -tall - 26);
    show.popups.show(SCORES[grade][index] ?? '', at.x, at.y, {
      color: index === 3 ? 0x9fe8ff : 0xffe066,
      size: 26,
      span: 1.5,
    });
  });
  show.sound.play('stamp', 0.8, 1.1, 2);
}
