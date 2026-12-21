import { bookScenery } from '../../../src/view/scenery/booking';
import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { venueAt } from '../../../src/sim/content/venues';
import { STEP } from '../../../src/sim/tuning';
import { venuePainting } from '../../../src/view/players/program';
import { Painting } from '../../../src/view/scenery/painting';
import { lessonWave, marchingSheep, playButtons } from '../../combat/entrants';
import { theatre } from '../../support/theatre';
import { pieceOfShowground } from '../box-seat';
import { hangPainting } from '../workshop';

/** Pair the banked second wave with its painted stop and a clean print for retry checks. */
export async function mountWreckStage(t: TestContext, level: number) {
  const s = lessonWave(level);
  s.wave = 1;
  const art = theatre(t, 1368, 912);
  await art.prepareStop(s.route, s.stop);
  const venue = venueAt(s.route, s.stop);
  await bookScenery(venue.level);
  const fresh = () => {
    const painting = new Painting(art.get(venuePainting(venue)), art, venue, 0);
    const fit = hangPainting(t, painting);
    const find = (label: string) => pieceOfShowground(painting.view, label);
    const frame = (when: number, tier: 0 | 3 = 3) =>
      painting.place(0, when, tier);
    frame(0);
    return { painting, fit, frame, find };
  };
  const show = fresh();
  const kick = (at: number, side: -1 | 1, hit = true) => {
    while (s.step < at) show.painting.read(s, playButtons(s));
    show.frame(at * STEP);
    if (hit) marchingSheep(s, s.time, side);
    const events = playButtons(s, side === -1 ? 'L' : 'R');
    const contact = events.find((ev) => ev.type === 'kick');
    if (!contact) throw new Error('No stroke');
    assert.equal(contact.side, side);
    assert.equal(contact.d > 0, hit);
    show.painting.read(s, events);
    show.painting.react(s);
  };
  return { ...show, s, venue, kick, fresh };
}
