/**
 * Finite state machines as pure tables: screens and other flows whose
 * states and transitions must be listed in one place, where the compiler
 * checks every state has a row.
 */

/**
 * Each state's row: for an event type, the state it leads to, or a guard
 * that picks the next state from the event (returning `from` to refuse).
 * Event types a row leaves out are ignored in that state.
 */
export type MachineTable<
  S extends string,
  E extends { readonly type: string },
> = {
  readonly [From in S]: {
    readonly [T in E['type']]?:
      | S
      | ((event: Extract<E, { readonly type: T }>, from: From) => S);
  };
};

/** A pure state machine over states `S` and events `E`. */
export interface Machine<
  S extends string,
  E extends { readonly type: string },
> {
  readonly initial: S;
  /** Every state, in table order. */
  readonly states: readonly S[];
  /** The state `event` leads to from `from`; `from` itself when it has no transition. */
  next(from: S, event: E): S;
  /** True when `from` has a transition for events of `type` (a guard may still refuse). */
  accepts(from: S, type: E['type']): boolean;
}

/** The [AGENT FIX] error for a machine table that names an unknown state. */
function unknownState(where: string, state: unknown): Error {
  return new RangeError(
    `[AGENT FIX]: machine ${where} names ${JSON.stringify(state)}, which has no row in the table. Add its row or fix the name.`,
  );
}

/** The rule `from` has for events of `type`, if any. */
function ruleIn(
  rows: Readonly<Record<string, object>>,
  from: string,
  type: string,
): unknown {
  const row = rows[from];
  return row === undefined ? undefined : Reflect.get(row, type);
}

/** Throws unless every fixed target in `rows` is a state. */
function checkTargets(
  rows: Readonly<Record<string, object>>,
  isState: (value: unknown) => boolean,
): void {
  for (const [from, row] of Object.entries(rows))
    for (const [type, target] of Object.entries(row))
      if (typeof target !== 'function' && !isState(target))
        throw unknownState(`${from} --${type}-->`, target);
}

/**
 * A machine starting at `initial`, moving by `table`. Throws a RangeError
 * when `initial` or a fixed target has no row; a guard returning an unknown
 * state throws when it runs.
 */
export function machine<S extends string, E extends { readonly type: string }>(
  initial: S,
  table: MachineTable<S, E>,
): Machine<S, E> {
  const rows: Readonly<Record<string, object>> = table;
  const names = Object.keys(rows);
  const isState = (value: unknown): value is S =>
    typeof value === 'string' && names.includes(value);
  if (!isState(initial)) throw unknownState('initial state', initial);
  checkTargets(rows, isState);
  const next = (from: S, event: E): S => {
    const rule = ruleIn(rows, from, event.type);
    if (rule === undefined) return from;
    const to: unknown =
      typeof rule === 'function'
        ? Reflect.apply(rule, undefined, [event, from])
        : rule;
    if (!isState(to))
      throw unknownState(`${from} --${event.type}--> guard`, to);
    return to;
  };
  return Object.freeze({
    initial,
    states: Object.freeze(names.filter(isState)),
    next,
    accepts: (from: S, type: E['type']) =>
      ruleIn(rows, from, type) !== undefined,
  });
}
