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
  bossAt,
  WAVES,
  standardRoute,
  plusOneAt,
} from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { Headliner } from '../../src/view/headliners/headliner';
import { CastMember } from '../../src/view/players/member';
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
  const ticket = new CastMember(art, s, e, false);
  const player = ticket.player;
  if (!(player instanceof Headliner))
    throw new Error('Missing puppet ' + actor);
  const body = ticket.sprite,
    arc = e.path;
  const play = (p: number) => ticket.place(s, e, arc.at + arc.span * p, span);
  t.after(() => {
    if (!body.destroyed) player.dispose();
    ticket.shadow.destroy({ context: true });
  });
  return { s, e, player, body, play, arc };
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
