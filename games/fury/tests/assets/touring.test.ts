import assert from 'node:assert/strict';
import test from 'node:test';
import { booking } from '../../src/view/players/roles';
import { prepareFight } from '../../src/loads';
import { blankFury } from '../../src/sim/fresh';
import { soundHall } from '../opening/sound-room';
import { venueAt } from '../../src/sim/content/venues';
import { bookedBosses } from '../../src/view/openers/booking';
import { tourReady } from '../../src/view/footwork/performance';
import { headlinerAct } from '../../src/view/headliners/acts';
import { scrapVenue } from '../../src/view/demolition/booking';
import { sceneryCast } from '../../src/view/scenery/booking';
import { Painting } from '../../src/view/scenery/painting';
import { stopArt, venuePainting } from '../../src/view/players/program';
import { theatre } from '../support/theatre';

void test('the windmill needs no touring set and a preloaded sky still books its performers before travel', async (t) => {
  const art = theatre(t, 1368, 912);
  const { audio } = await soundHall(t);
  const first = blankFury({ seed: 11, tutorial: true });
  const { route } = first;
  const farm = venueAt(route, 0);
  const candy = venueAt(route, 1);
  await prepareFight(art, audio, first);
  assert.equal(sceneryCast(farm.level), null);
  assert.throws(
    () => sceneryCast(candy.level),
    /Unprepared scenery for venue 2/,
  );
  assert.throws(bookedBosses, /Unprepared boss cast/);
  for (const actor of [
    'sheep',
    'palePig',
    'hindMan',
    'foreMan',
    'wiener',
    'panicWool',
    'fireGoose',
    'panicEgg',
    'pelican',
  ] as const) {
    assert.equal(booking(actor).plan.id, actor.toLowerCase());
  }
  const pilot = booking('pelican');
  assert.throws(() => booking('frosty'), /Unprepared puppet: frosty/);
  assert.equal(tourReady(0), true);
  assert.equal(tourReady(1), false);
  assert.throws(scrapVenue, /Unprepared demolition stage/);
  const baler = headlinerAct('baler');
  assert.equal(baler.rig, headlinerAct('baler').rig);
  const mill = new Painting(art.get(venuePainting(farm)), art, farm, 0);
  assert.equal(mill.mill?.view.parent?.parent, mill.view);
  mill.view.destroy({ children: true });
  for (const path of stopArt(route, 1, 'travel', undefined, 11))
    await art.load(path);
  const second = blankFury({
    seed: 11,
    resume: { ...first.checkpoint, stop: 1 },
  });
  await prepareFight(art, audio, second, 'travel');
  const cast = sceneryCast(2);
  const guests = bookedBosses();
  assert.equal(booking('frosty').plan.id, 'frosty');
  assert.equal(booking('pelican'), pilot);
  assert.equal(headlinerAct('jaws').period, guests.plans.jaws.period);
  assert.throws(scrapVenue, /Unprepared demolition stage/);
  assert.equal(cast?.waterReady(2, art), true);
  const stage = new Painting(art.get(venuePainting(candy)), art, candy, 0);
  assert.equal(stage.racket?.view.parent, stage.view);
  stage.view.destroy({ children: true });
  await prepareFight(art, audio, first);
  assert.equal(sceneryCast(1), null);
  assert.equal(sceneryCast(2), cast);
});

void test('a level 16 challenge skips the junkyard while an interrupted crossing resumes with its stage already present', async (t) => {
  const art = theatre(t);
  const { audio } = await soundHall(t);
  const checkpoint = { ...blankFury({ seed: 11 }).checkpoint, stop: 15 };
  const challenge = blankFury({ seed: 11, resume: checkpoint });
  await prepareFight(art, audio, challenge);
  assert.throws(scrapVenue, /Unprepared demolition stage/);
  const crossing = blankFury({
    seed: 11,
    resume: { ...checkpoint, pending: 'demolition' },
  });
  await prepareFight(art, audio, crossing);
  const stage = scrapVenue();
  assert.equal(
    stage,
    (await import('../../src/view/demolition/stage')).ScrapStage,
  );
  assert.equal(tourReady(1), false);
  const medal = blankFury({ seed: 11, resume: { ...checkpoint, stop: 18 } });
  await prepareFight(art, audio, medal, 'travel');
  assert.equal(tourReady(1), true);
  assert.equal(tourReady(6), false);
  const shuttle = blankFury({ seed: 11, resume: { ...checkpoint, stop: 30 } });
  await prepareFight(art, audio, shuttle, 'travel');
  assert.equal(scrapVenue(), stage);
});
