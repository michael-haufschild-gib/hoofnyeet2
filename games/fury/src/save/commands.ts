import {
  commandRestTicks,
  FOOT_SCORES,
  RECENT_COMMANDS,
  type CommandRest,
  type FootCode,
} from '../sim/types/footwork';

function moveCode(key: unknown): key is FootCode {
  return typeof key === 'string' && Object.hasOwn(FOOT_SCORES, key);
}

/** Keep the latest real keys in performance order. Repeated moves count. */
export function readRecentCommands(tally: object) {
  const value: unknown = Reflect.get(tally, 'recent');
  if (!Array.isArray(value)) return;
  const recent: FootCode[] = [];
  for (
    let i = value.length - 1;
    i >= 0 && recent.length < RECENT_COMMANDS;
    i--
  ) {
    const code: unknown = value[i];
    if (moveCode(code)) recent.push(code);
  }
  return recent.length ? recent.reverse() : undefined;
}

function commandRest(value: unknown, limit: number) {
  if (!value || typeof value !== 'object') return;
  const code: unknown = Reflect.get(value, 'code');
  const ticks: unknown = Reflect.get(value, 'ticks');
  if (
    moveCode(code) &&
    typeof ticks === 'number' &&
    Number.isSafeInteger(ticks) &&
    ticks > 0 &&
    ticks <= limit
  )
    return { code, ticks };
  return undefined;
}

/** Combat expires one move at a time, in launch order. Reject ties and duplicates. */
export function readCommandRests(run: object, stop: number) {
  const value: unknown = Reflect.get(run, 'resting');
  if (!Array.isArray(value) || !value.length) return {};
  const limit = commandRestTicks(stop);
  const resting: CommandRest[] = [];
  for (const item of value) {
    const move = commandRest(item, limit);
    if (!move || move.ticks <= (resting.at(-1)?.ticks ?? 0)) return {};
    if (resting.some((prior) => prior.code === move.code)) return {};
    resting.push(move);
  }
  return { resting };
}
