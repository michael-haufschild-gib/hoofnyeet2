import { bookScenery } from '../../../src/view/scenery/booking';
import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { parseFurySave } from '../../../src/save/save';
import { wound } from '../../../src/sim/combat/blast';
import { slay } from '../../../src/sim/combat/slay';
import { venueAt } from '../../../src/sim/content/venues';
import { createFury } from '../../../src/sim/sim';
import { fitLayout } from '../../../src/view/stage';
import { venuePainting } from '../../../src/view/players/program';
import { Painting } from '../../../src/view/scenery/painting';
import { playButtons } from '../../combat/entrants';
import { bossBout, firstExchange } from '../../combat/late-cast';
import { theatre } from '../../support/theatre';
import { closeToPin, pieceOfShowground } from '../box-seat';
import { hangPainting } from '../workshop';

/** Real boss shots and their matching lens attachment at any point in the engagement. */
export async function observatory(t: TestContext) {
  const art = theatre(t, 1368, 912);
  const { s } = bossBout(199);
  await art.prepareStop(s.route, s.stop);
  await bookScenery(venueAt(s.route, s.stop).level);
  return (level = 200, tries = 0, fade = 0) => {
    const { s, host } = bossBout(level - 1, 11, 0, [], tries);
    const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
    if (!guest) throw new Error('No second boss');
    firstExchange(s, host);
    const venue = venueAt(s.route, s.stop);
    assert.equal(venue.level, 32);
    const paper = new Painting(art.get(venuePainting(venue)), art, venue, fade);
    const fit = hangPainting(t, paper);
    const find = (name: string) => pieceOfShowground(paper.view, name);
    const egg = find('orb');
    const crown = find('finial');
    const tube = find('tube');
    const place = (seconds: number, tier: 0 | 3 = 3) =>
      paper.place(0, seconds + fade, tier);
    const hit = () => {
      assert.equal(wound(s, host, 1, 'kick', 'perfect'), false);
      paper.react(s);
    };
    const knockOut = (first: boolean) => {
      slay(s, first ? guest : host, 'special', 'perfect');
      const events = playButtons(s);
      paper.read(s, events);
      assert.equal(s.phase, first ? 'boss' : 'clear');
    };
    const pinned = () => {
      const lip = tube.toGlobal({ x: 116, y: 20 });
      const base = crown.getGlobalPosition();
      closeToPin(base.x, lip.x);
      closeToPin(base.y, lip.y);
    };
    paper.react(s);
    place(0);
    return {
      s,
      guest,
      fit,
      find,
      egg,
      crown,
      tube,
      place,
      hit,
      knockOut,
      pinned,
      paper,
    };
  };
}

/** Resume a bankable final Dome on the same seed with or without the retry count-in. */
export function continueDome(again: boolean) {
  const seed = 11;
  const run = { ...createFury({ seed }).checkpoint, stop: 199, tries: 1 };
  const resume = parseFurySave(JSON.stringify({ run })).run;
  if (!resume) throw new Error('Missing Dome checkpoint');
  return createFury(
    again ? { seed, resume, retry: 'death' } : { seed, resume },
  );
}

/** Frame the actual boss plates and their cutout on a turned stage. */
export function courtLayout(width: number, height: number, inset = 0, top = 0) {
  const safe = { left: inset, right: inset, bottom: inset ? 21 : 0, top };
  return fitLayout({ width, height, safe, dpr: 2 });
}
