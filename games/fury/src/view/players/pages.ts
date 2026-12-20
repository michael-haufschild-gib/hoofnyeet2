import { hogballKit } from '../halftime/hogball';
import type { PlayerRole } from './roles';
import { PARTS } from './directory';
import type { FuryArt } from '../art';

/** The paper cutouts the puppeteer hangs on an actor's bones. */
export function wardrobe(art: FuryArt, actor: PlayerRole) {
  if (actor === 'hogball') return hogballKit(art);
  if (actor === 'smog') return [0, 3, 2].map((i) => art.cutout('paddock', i));
  if (actor === 'broccoli')
    return [9, 8].map((i) => art.cutout('bonebroth', i));
  if (actor === 'drummer')
    return [
      ...[8, 9, 10, 11].map((i) => art.cutout('nightshift', i)),
      ...[2, 3, 1, 7].map((i) => art.cutout('bonebroth', i)),
    ];
  const row = PARTS.get(actor);
  if (row) return [0, 1, 2, 3].map((i) => art.cutout(row.page, row.offset + i));
  const spares = (i: number) => art.cutout('spares', i);
  const set = (i: number) =>
    [0, 1, 2, 3].map((slot) => art.cutout('tongues', 4 * i + slot));
  switch (actor) {
    case 'piggy':
    case 'biggles':
    case 'brunnhilde': {
      const moods = [0, 1, 2].map((k) => art.actor(actor, k));
      moods.push(art.actor('piggy', 3));
      if (actor === 'piggy') return [...moods, spares(6)];
      if (actor === 'biggles') return [...moods, spares(8), spares(9)];
      return [...moods, spares(10), spares(7)];
    }
    case 'braces':
      return [...set(0), spares(4)];
    case 'frenchie':
      return [...set(1), spares(4)];
    case 'pulletPin':
      return set(2);
    case 'gutterBall':
      return [0, 1, 2, 3, 5].map(spares);
    default:
      throw new Error('No parts for ' + actor);
  }
}
