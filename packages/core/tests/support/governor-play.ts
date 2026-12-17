import { createGovernor, type Tier, type TierStep } from '../../src/index.ts';

/** Frame intervals (ms) repeated until a frame reaches `until`, or one gap. */
export type GovernorPhase =
  | { readonly until: number; readonly every: readonly number[] }
  | { readonly gap: number };

/** A governor fed frames from 0 ms on, with loads and calm by frame time. */
export interface GovernorScenario {
  readonly name: string;
  readonly tier: Tier;
  readonly phases: readonly GovernorPhase[];
  readonly calm?: (ms: number) => boolean;
  readonly loads?: readonly number[];
}

/** Each tier change with the frame it landed on, and where the governor ended. */
export interface GovernorOutcome {
  readonly name: string;
  readonly changes: readonly (readonly [ms: number, tier: Tier])[];
  readonly hz: number;
  readonly pending: TierStep;
}

/** A table row: a scenario and the outcome it must have. */
export type GovernorRow = readonly [
  GovernorScenario,
  Omit<GovernorOutcome, 'name'>,
];

/** Runs a scenario and reports every tier change. */
export function playGovernor(scenario: GovernorScenario): GovernorOutcome {
  const governor = createGovernor(scenario.tier);
  const calm = scenario.calm ?? (() => true);
  const loads = [...(scenario.loads ?? [])];
  const changes: [number, Tier][] = [];
  let tier = scenario.tier;
  let ms = 0;
  const feed = (at: number) => {
    while (loads.length > 0 && (loads[0] ?? at) <= at)
      governor.load(loads.shift() ?? at);
    const now = governor.frame(at, calm(at));
    if (now !== tier) changes.push([at, now]);
    tier = now;
  };
  feed(0);
  for (const phase of scenario.phases) {
    if ('gap' in phase) {
      ms += phase.gap;
      feed(ms);
      continue;
    }
    for (let i = 0; ms < phase.until; i = (i + 1) % phase.every.length) {
      ms += phase.every[i] ?? 0;
      feed(ms);
    }
  }
  return {
    name: scenario.name,
    changes,
    hz: governor.hz,
    pending: governor.pending,
  };
}

/** What each row's scenario did, and what it must do, both named, for one deepEqual. */
export function tableOutcomes(
  table: readonly GovernorRow[],
): [GovernorOutcome[], GovernorOutcome[]] {
  return [
    table.map(([scenario]) => playGovernor(scenario)),
    table.map(([scenario, outcome]) => ({ name: scenario.name, ...outcome })),
  ];
}
