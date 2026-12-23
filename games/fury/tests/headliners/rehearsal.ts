import assert from 'node:assert/strict';
import type { FuryCue } from '../../src/audio/cues';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import type { Remains } from '../../src/view/players/fall';
import { FightPurse } from '../../src/view/controls/purse';
import type { Show } from '../../src/view/show';
import { COUNTER_FLIGHT } from '../../src/view/headliners/counter';
import { Acts } from '../../src/view/gear/acts';
import { PonyView } from '../../src/view/pony-view';
import type { ActorId } from '../../src/sim/content/roster';
import { PARTS } from '../../src/view/players/directory';
import { costumePath, stopArt } from '../../src/view/players/program';
import { before, type TestContext } from 'node:test';
import { checkpointOf } from '../../src/sim/fresh';
import {
  bossAmmo,
  bossAt,
  WAVES,
  standardRoute,
  plusOneAt,
} from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { Headliner } from '../../src/view/headliners/headliner';
import { CastingOffice } from '../../src/view/openers/bout/company';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import { STEP } from '../../src/sim/tuning';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

/** Look up a moving bone, including the ones inside a captive's rig. */
export function findPerformer(body: Headliner['view'], name: string) {
  const part = body.getChildByLabel(name, true);
  if (!part) throw new Error('Missing ' + name + ' on ' + body.label);
  return part;
}

/** The red centre of the hammer head, measured on the 288 px cel independently of its grip. */
export function cuckooMallet(hammer: Headliner['view']) {
  const { x, y, width, height } = hammer.getLocalBounds();
  return { x: x + (width * 192) / 288, y: y + (height * 85) / 288 };
}

const PITCHERS = new Set<ActorId>([
  'jaws',
  'piano',
  'sun',
  'blueSun',
  'sugar',
  'claw',
  'postmaster',
]);

/** Only actual throwers should show a round after disposing of the captive. */
export function checkOpeningLoad(e: Enemy, body: Headliner['view']) {
  const armed = PITCHERS.has(e.actor);
  assert.equal(e.ammo > 0, armed, e.actor);
  const load = findPerformer(body, 'loaded');
  assert.equal(load.visible, armed, e.actor);
  return load;
}

/** Follow the same mounted joints through the first legal shot or windup. */
export function openingLead(
  t: TestContext,
  art: FuryArt,
  s: FuryState,
  e: Enemy,
  span: number,
) {
  const desk = new CastingOffice();
  const ticket = desk.cast(art, s, e);
  const player = ticket.player;
  if (!(player instanceof Headliner)) assert.fail('Missing puppet ' + e.actor);
  const body = ticket.sprite;
  t.after(() => {
    if (!body.destroyed) player.dispose();
    ticket.shadow.destroy();
    desk.shade.destroy();
  });
  const place = (time: number) => ticket.place(s, e, time, span);
  const due = e.next;
  const release = () => {
    while ((s.step + 1) * STEP < due) stepOnce(s);
    place(s.time);
    assert.equal(e.next, due);
    assert.equal(e.count, 0);
    const load = checkOpeningLoad(e, body);
    const events = stepOnce(s);
    const shots = events.filter(
      (ev) => ev.type === 'shot' && ev.owner === e.uid,
    );
    assert.equal(e.count, 1, e.actor);
    if (e.bout) {
      assert.equal(shots.length, 0, e.actor);
      assert.deepEqual(
        events.filter((ev) => ev.type === 'windup' && ev.uid === e.uid),
        [{ type: 'windup', uid: e.uid, at: e.at }],
      );
      assert.equal(e.path.type, 'lunge', e.actor);
      place(s.time);
      const start = body.toGlobal(player.contact);
      const at = e.at;
      while ((s.step + 1) * STEP < at && s.phase === 'boss') stepOnce(s);
      place(s.time);
      const tip = body.toGlobal(player.contact);
      assert.ok((start.x - tip.x) * e.side > 50, e.actor);
      assert.ok(Math.abs(tip.x * e.side - e.d) < 0.01, e.actor);
      assert.ok(tip.y < -30 && tip.y > -110, e.actor);
    } else {
      assert.deepEqual([load.x, load.y], [player.muzzle.x, player.muzzle.y]);
      const round = s.enemies.find((a) => a.owner === e.uid);
      assert.equal(round?.actor, bossAmmo(e.actor));
      assert.deepEqual(shots, [
        { type: 'shot', owner: e.uid, uid: round?.uid },
      ]);
      player.fire(s.time);
    }
    assert.equal(load.visible, false, e.actor);
  };
  return { player, body, place, release };
}

function booking(
  t: TestContext,
  art: FuryArt,
  stop: number,
  seed: number,
  span: number,
) {
  const resume = { ...checkpointOf(createFury({ seed })), stop };
  const s = createFury({ seed, resume });
  s.phase = 'wave';
  s.wave = WAVES - 1;
  const actor = bossAt(s.route, stop).actor;
  for (let i = 0; i < 150; i++) {
    stepOnce(s);
    if (s.enemies.some((a) => a.kind === 'boss' && a.actor === actor)) break;
  }
  const e = s.enemies.find((a) => a.kind === 'boss' && a.actor === actor);
  if (!e || e.path.type !== 'arc')
    throw new Error('Missing entrance for ' + actor);
  const lead = openingLead(t, art, s, e, span);
  const arc = e.path;
  const play = (p: number) => lead.place(arc.at + arc.span * p);
  return { s, e, ...lead, play, arc };
}

/** Place each real actor on its own release arc with the same art and canvas. */
export function rehearseOpening(t: TestContext) {
  shaderCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  return (stop: number, seed: number, span: number) =>
    booking(t, art, stop, seed, span);
}

type Billing = readonly [ActorId, number, string, ActorId, string, string];

/** A victim's page must be in every pack where the attacker can perform, including encores. */
export function packedVictims(
  acts: readonly Billing[],
  start: number,
  limit: number,
) {
  const route = standardRoute();
  const seen = new Set<ActorId>();
  for (let stop = start; stop < limit; stop++) {
    const packed = stopArt(route, stop);
    for (const boss of [bossAt(route, stop), plusOneAt(route, stop)]) {
      const row = acts.find(([name]) => name === boss?.actor);
      if (!row) continue;
      const part = PARTS.get(row[3]);
      if (!part) throw new Error('Missing costume ' + row[3]);
      assert.equal(
        packed.has(costumePath(part.page)),
        true,
        row[0] + ' at stop ' + stop,
      );
      seen.add(row[0]);
    }
  }
  return seen;
}

/** Pose real actors and impacts on one lane, with a silent cue log. */
export function sparringRing(t: TestContext, span: number) {
  shaderCanvas(t);
  const lane = new Litter().view;
  const floor = new Litter().view;
  const art = new FuryArt();
  const sounds: FuryCue[] = [];
  const cues = { play: (note: FuryCue) => sounds.push(note) };
  const cast = new CastView(lane, floor, art, cues);
  const pony = new PonyView(art);
  lane.addChild(pony.view);
  const extras = new Acts(lane);
  t.after(() => {
    extras.clear();
    cast.clear();
    lane.destroy({ children: true });
    floor.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  return {
    stage: { layout: { span } },
    lane,
    art,
    extras,
    cast,
    pony,
    cues,
    sounds,
  };
}

/** Observe exits and payouts on a real cast with no frame driver. */
export function counterStage(t: TestContext) {
  const stage = sparringRing(t, 290);
  const { lane } = stage;
  const flung: string[] = [];
  const machinery = new Acts(lane);
  const purse = new FightPurse();
  const tickets: number[] = [];
  const noop = () => {};
  const show = {
    ...stage,
    machinery,
    roll: () => 0.5,
    stage: {
      ...stage.stage,
      closeUp: () => true,
      closingAge: COUNTER_FLIGHT,
      shake: noop,
      scenery: {},
    },
    banner: { show: noop },
    pads: { splash: noop },
    hud: { purse },
    kills: 0,
    popups: { award: noop },
    gore: {
      corpse: (body: Remains) => {
        flung.push(body.player?.view.label ?? 'sprite');
        body.player?.view.destroy({ children: true });
      },
      spray: noop,
      giblets: noop,
      stain: noop,
      offal: { book: () => null },
    },
    arena: {
      tag: noop,
      knockLater: noop,
      crowd: { splash: noop },
      props: { smash: () => [] },
      radar: { clock: (side: number) => tickets.push(side) },
    },
    front: { carry: () => false, follow: noop },
  } as unknown as Show;
  t.after(() => {
    machinery.clear();
    purse.destroy({ children: true });
  });
  return { ...stage, show, flung, tickets, purse };
}
