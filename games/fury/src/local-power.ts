import {
  type DeepReadonly,
  type SignalSource,
  random,
  signal,
  stream,
} from '../../../packages/core/src/index';
import type { SettleWhy } from '../../../packages/host/src/index';
import type {
  ActionMap,
  ActionZone,
} from '../../../packages/platform/src/index';
import type { FurySave } from './save/save';
import { FURY_CHORDS } from './input';
import { oppositionLeft } from './sim/combat/charge';
import { commandRestTicks } from './sim/types/footwork';
import { STEP } from './sim/tuning';
import { commandShow } from './sim/types/command';
import { furySim, type FuryAction } from './sim/def';
import { FOOTWORK } from './sim/footwork';
import { retryWaiting } from './sim/retry';
import type { FuryEvent, FuryState } from './sim/types/types';

/** E2E, test servers, production builds and hosted previews cannot offer this shortcut. */
export const LOCAL_POWER =
  typeof import.meta.env !== 'undefined' &&
  import.meta.env.DEV &&
  import.meta.env.MODE === 'development';

const PRESS = '__furyOneTap';

/** The host records this down at its real tick. Only the local input map can emit it. */
export type LocalAction = FuryAction | typeof PRESS;

type Requests = { pending: number; played: number; seed: number };
type Stage = FuryState & { __furyOneTap?: Requests };

// Replay a shuffle from its first down so Again can get a different running order.
function pick({ played, seed }: Requests) {
  const roll = random(
    stream(seed, PRESS, Math.floor(played / FOOTWORK.length)).s,
  );
  const deck = FOOTWORK.slice();
  for (let i = 0; i < played % FOOTWORK.length; i++)
    deck.splice(Math.floor(roll() * deck.length), 1);
  const move = deck[Math.floor(roll() * deck.length)];
  if (!move) throw new Error('Empty POWER deck');
  return { code: move.code, side: move.side };
}

function request(s: Stage) {
  if (retryWaiting(s) || !oppositionLeft(s)) return;
  const q = (s.__furyOneTap ??= {
    pending: 0,
    played: 0,
    seed: stream(s.seed, PRESS, s.step, s.checkpoint.tries).s,
  });
  // Cancel an S down stamped just before this half of SP.
  delete s.meter.solo;
  q.pending++;
}

function collect(s: Stage, actions: readonly LocalAction[]) {
  for (const action of actions) {
    if (action === PRESS) request(s);
    if (action === 'cancel' && s.__furyOneTap) s.__furyOneTap.pending = 0;
  }
  return s.__furyOneTap;
}

// Only the barbecue's falling coals last longer than the trailing guard.
function performing(s: Stage) {
  if (s.meter.special || s.meter.guard) return true;
  const last = s.meter.resting?.at(-1);
  if (last?.code !== 'LRXLL.RX') return false;
  const curtain = commandShow(last.code).ticks - 1 + Math.round(1.75 / STEP);
  return commandRestTicks(s.stop) - last.ticks < curtain;
}

function queue(s: Stage, actions: readonly LocalAction[]) {
  const q = collect(s, actions);
  if (!q?.pending || actions.includes('cancel') || !oppositionLeft(s)) return;
  // Each fresh down can overlap an earlier POWER. A batch already waiting
  // for the banked move still demonstrates one complete gag at a time.
  const active = s.meter.special;
  if (active && !active.footwork) return;
  if (!actions.includes(PRESS) && performing(s)) return;
  const mark = pick(q);
  if (s.meter.resting?.some((item) => item.code === mark.code)) return;
  s.meter.solo = {
    kind: 'command',
    mark,
    atHit: s.tally.hits,
    untilTick: s.step + 1,
  };
  return mark;
}

function ordinary(
  actions: readonly LocalAction[],
): actions is readonly FuryAction[] {
  return !actions.includes(PRESS);
}

/** The same reservation, landing ticks, targets, score and events as a learned command. */
export function stepLocalPower(
  s: Stage,
  actions: readonly LocalAction[],
  out: FuryEvent[],
) {
  if (!s.__furyOneTap?.pending && ordinary(actions))
    return furySim.step(s, actions, out);
  const mark = queue(s, actions);
  // An SP chord can arrive in the same batch as the Resume cancellation.
  const buttons = ordinary(actions)
    ? actions
    : actions.filter(
        (a): a is FuryAction => a !== PRESS && a !== 'sDown' && a !== 'sUp',
      );
  furySim.step(s, buttons, out);
  const q = s.__furyOneTap;
  if (!q?.pending) return;
  if (mark && s.meter.special?.footwork?.code === mark.code) {
    q.played++;
    q.pending--;
  }
  if (s.phase !== 'wave' && s.phase !== 'boss' && s.phase !== 'lull')
    q.pending = 0;
}

class PowerSwitch {
  readonly mode: SignalSource<'off' | 'on' | 'spent'> = signal('off');

  get unranked() {
    return this.mode.get() !== 'off';
  }

  watch(round: object) {
    switches?.set(round, this);
  }

  toggle() {
    this.mode.set(this.mode.get() === 'on' ? 'spent' : 'on');
  }
}

let switches: WeakMap<object, PowerSwitch> | undefined;

/** The prepared run kit outlives a restart but never another trip from the title. */
export function powerFor(kit: object) {
  return switches?.get(kit);
}

function replaceKeys(map: Readonly<Record<string, LocalAction>> | undefined) {
  const result: Record<string, LocalAction> = {};
  for (const [key, action] of Object.entries(map ?? {}))
    result[key] = action === 'P' ? PRESS : action;
  return result;
}

function replaceZones(zones: ActionMap<LocalAction>['zones']) {
  return zones?.map<ActionZone<LocalAction>>((z) =>
    z.action === 'P' ? { ...z, action: PRESS } : z,
  );
}

function localBindings(
  power: PowerSwitch,
  map: Readonly<Record<string, LocalAction>> | undefined,
) {
  return power.mode.get() === 'on' ? replaceKeys(map) : map;
}

function controls(
  base: ActionMap<LocalAction>,
  power: PowerSwitch,
): ActionMap<LocalAction> {
  return {
    ...base,
    enabled: (action) =>
      base.enabled?.(action === PRESS ? 'P' : action) ?? true,
    // The host inventories possible actions at boot, then binds the current map on Resume.
    chords: {
      ...FURY_CHORDS,
      pairs: [
        ...FURY_CHORDS.pairs,
        ['R', PRESS, PRESS],
        ['sDown', PRESS, PRESS],
        [PRESS, 'R', { key: 'R', held: 'P' }],
        [PRESS, 'sDown', { key: 'S', held: 'P' }],
      ],
    },
    get keys() {
      return localBindings(power, base.keys);
    },
    get mouse() {
      return localBindings(power, base.mouse);
    },
    get pad() {
      return localBindings(power, base.pad);
    },
    get zones() {
      return power.mode.get() === 'on' ? replaceZones(base.zones) : base.zones;
    },
  };
}

type Ports = {
  readonly input: ActionMap<LocalAction>;
  readonly sim: typeof furySim;
  settle(save: FurySave, s: DeepReadonly<FuryState>, why: SettleWhy): FurySave;
};

/** Local debug runs may opt out of banking. The live game keeps all presenters and cues. */
export function localPowerGame<G extends Ports>(
  game: G,
  kit: object,
  hostname: string,
) {
  if (!/^(?:127\.0\.0\.1|\[::1\]|(?:[a-z0-9-]+\.)*localhost)$/u.test(hostname))
    return game;
  const power = new PowerSwitch();
  switches ??= new WeakMap();
  switches.set(kit, power);
  const settle: Ports['settle'] = (save, s, why) =>
    power.unranked || PRESS in s ? save : game.settle(save, s, why);
  return {
    ...game,
    input: controls(game.input, power),
    sim: { ...game.sim, step: stepLocalPower },
    settle,
  };
}
