import assert from 'node:assert/strict';
import { before, type TestContext } from 'node:test';
import type { FuryAction } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { MeatPress } from '../../src/view/headliners/press';
import { Litter } from '../../src/view/arena/litter';
import type { Card } from '../../src/view/controls/headline';
import { FightPurse } from '../../src/view/controls/purse';
import { directCombat } from '../../src/view/director';
import { Acts } from '../../src/view/gear/acts';
import type { Remains } from '../../src/view/players/fall';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { curtainDelta, fitLayout } from '../../src/view/stage';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { sparringRing } from '../headliners/rehearsal';
import { perfectBot, stepOnce } from '../support/fury-bot';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

function canvas(span: number) {
  const width = 2 * span;
  return fitLayout({
    width,
    height: span === 290 ? 968 : 470,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
    dpr: 2,
  });
}

function rehearsal(t: TestContext, s: FuryState, span: number) {
  const ring = sparringRing(t, span);
  const { lane } = ring;
  const world = new Litter().view;
  world.addChild(lane);
  lane.sortableChildren = true;
  const pressSights: number[][] = [];
  const remains: Remains[] = [];
  const blood: number[][] = [];
  const cards: Card[] = [];
  const checks: number[] = [];
  const awards: FuryEvent[] = [];
  const clock = { age: 0, start: -1 };
  const noop = () => {};
  const machinery = new Acts(lane);
  const purse = new FightPurse();
  const show = {
    ...ring,
    press: new MeatPress(),
    machinery,
    roll: () => 0.55,
    stage: {
      actors: lane,
      world,
      layout: canvas(span),
      closeUp: (x: number, y: number) => {
        pressSights.push([x, y]);
        clock.start = s.step;
        clock.age = 0;
        return pressSights.length === 1;
      },
      get closingAge() {
        return clock.age;
      },
      shake: noop,
      zoomPunch: noop,
      scenery: {},
    },
    pads: { splash: noop, press: noop },
    hud: { purse },
    halftime: { dunk: () => false },
    kills: 0,
    supers: {
      feed: (body: Remains) => {
        body.player?.view.destroy({ children: true });
        return true;
      },
    },
    front: { carry: () => false, follow: noop },
    banner: { show: (c: Card) => cards.push(c), queue: noop },
    ink: { shock: noop, flash: noop, heat: noop, impact: noop },
    rupture: { fire: noop },
    popups: { award: (ev: FuryEvent) => awards.push(ev), show: noop },
    gore: {
      corpse: (body: Remains) => {
        if (!body.struck) {
          body.player?.view.destroy({ children: true });
          return;
        }
        remains.push(body);
        checks.push(s.step - clock.start);
      },
      offal: { book: () => null },
      spray: (...a: number[]) => blood.push(a),
      giblets: noop,
      stain: noop,
    },
    arena: {
      tag: noop,
      knockLater: noop,
      rain: { active: false },
      crowd: { splash: noop, cheer: noop, rave: noop },
      props: { smash: () => [] },
      radar: { clock: noop },
    },
  } as unknown as Show;
  t.after(() => {
    show.press.clear();
    machinery.clear();
    purse.destroy({ children: true });
    world.destroy();
  });
  const sync = (dt: number) => {
    const beat = curtainDelta(s, clock.age, dt);
    ring.extras.update(beat);
    show.press.update(show, s, s.time);
    machinery.update(beat);
    if (clock.start >= 0) clock.age += beat;
  };
  return {
    ...ring,
    show,
    sync,
    pressSights,
    checks,
    blood,
    awards,
    cards,
    purse,
    remains,
  };
}

function projected(ev: FuryEvent) {
  if (ev.type === 'kick' || ev.type === 'shot' || ev.type === 'coins')
    return true;
  if (ev.type === 'hit') return ev.kind === 'boss' || ev.kind === 'shot';
  if (ev.type !== 'kill') return false;
  return (
    ev.kind === 'boss' ||
    ev.kind === 'pinata' ||
    (ev.kind === 'shot' && ev.grade === 'perfect')
  );
}

/** Follow the real fight, detachment and verdict clocks with a movable camera. */
export function rehearseClimax(t: TestContext, s: FuryState, span: number) {
  const ring = rehearsal(t, s, span);
  const { show, cast, pony, sync } = ring;
  const heard: string[] = [];
  let previous = s.step - 1;
  const dispatch = (events: FuryEvent[]) => {
    if (s.duel) show.press.open(show, s);
    for (const ev of events) {
      if (projected(ev) || (s.phase === 'clear' && ev.type === 'kill'))
        directCombat(show, s, ev);
      if (
        ev.type === 'shot' ||
        ev.type === 'rank' ||
        (ev.type === 'phase' && ev.phase === 'clear')
      )
        directShow(show, s, ev);
    }
  };
  const draw = () => {
    const dt = (s.step - previous) * STEP;
    previous = s.step;
    cast.update(s, s.time, dt, show.stage.layout.span);
    show.stolen?.update(show, s, s.time);
    pony.update(s, s.time, dt, show.stage.layout.zoom);
    for (const ev of pony.heard) heard.push(ev.name);
    sync(dt);
  };
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) dispatch(stepOnce(s));
    draw();
  };
  return { ...ring, s, heard, advance, draw, dispatch };
}

/** Reach the final pair with ordinary kicks, no charge, perks or overrides. */
export function manualPair(
  t: TestContext,
  level: number,
  seed: number,
  span: number,
  byTick: number,
) {
  const { s } = bossBout(level - 1, seed);
  const rig = rehearseClimax(t, s, span);
  const exits: Extract<FuryEvent, { type: 'kill' }>[] = [];
  const start = s.step;
  for (let i = 0; i < byTick && s.phase === 'boss'; i++) {
    const buttons: FuryAction[] = [];
    perfectBot(s, (a) => buttons.push(a));
    const events = playButtons(s, ...buttons);
    rig.dispatch(events);
    for (const ev of events)
      if (ev.type === 'kill' && ev.kind === 'boss') exits.push(ev);
    if (s.step % 2 === 0 || exits.length === 2) rig.draw();
  }
  return {
    ...rig,
    exits: exits.map((e) => [
      e.actor,
      e.cause,
      e.duel?.stage,
      e.duel && e.duel.tick - start,
    ]),
  };
}

/** Put the next real charge on the strike line, optionally leaving each target one hit from defeat. */
export function pressStage(
  t: TestContext,
  level = 37,
  span = 290,
  clock = 0,
  seed = 11,
) {
  const { s } = bossBout(level - 1, seed, clock);
  const rig = rehearseClimax(t, s, span);
  const { cast, dispatch, draw, advance } = rig;
  s.pony.invuln = s.time + 15;
  let called = false;
  for (let i = 0; i < 440; i++) {
    const events = stepOnce(s);
    dispatch(events);
    if (s.duel) draw();
    if (!s.duel || events.filter((e) => e.type === 'windup').length !== 2)
      continue;
    called = true;
    break;
  }
  assert.equal(called, true, 'missing shared windup on ' + level);
  const [a, b] = s.enemies.filter((e) => e.kind === 'boss');
  if (!a || !b) assert.fail('missing duet');
  const first = cast.headliner(a.uid);
  const last = cast.headliner(b.uid);
  if (!first || !last) assert.fail('missing costumes');
  const strike = (target: 'both' | 'first' | 'last', lethal = true) => {
    for (let i = 0; i < 600; i++) {
      const active = target === 'last' ? b : a;
      if (active.path.type === 'lunge' && active.at <= s.time + STEP) break;
      advance(1);
    }
    if (lethal && target !== 'last') a.hp = 1;
    if (lethal && target !== 'first') b.hp = 1;
    const side = target === 'last' ? b.side : a.side;
    const events =
      target === 'both'
        ? playButtons(s, 'L', 'R')
        : playButtons(s, side === -1 ? 'L' : 'R');
    dispatch(events);
    draw();
    return events;
  };
  return { ...rig, first, last, a, b, strike };
}

/** The Cuckoo steals the wheel first. Counter the thief, then take the
 * exposed cart before looking for the one signed round it knocks loose. */
export function returnStage(t: TestContext) {
  const { s, host: a } = bossBout(36);
  const stage = rehearseClimax(t, s, 290);
  stage.draw();
  const first = stage.cast.headliner(a.uid);
  if (!first) assert.fail('missing organ cart');
  for (let tick = 1; tick <= 435; tick++) {
    const keys: FuryAction[] = [];
    if (tick === 284) keys.push('R');
    if (tick === 345) keys.push('L');
    stage.dispatch(playButtons(s, ...keys));
    stage.draw();
  }
  assert.equal(s.duel, 'opening');
  assert.equal(s.enemies.find((e) => e.kind === 'shot')?.actor, 'beatingHeart');
  return { ...stage, a, first };
}
