/**
 * What compileRig and parseRigDef report: one RigError per problem, each
 * naming where it is and the edit that fixes it.
 */

/**
 * The kind of problem: 'shape' (JSON of the wrong form), 'duplicate' (a
 * name or timeline given twice), 'unknown-ref' (a name nothing defines),
 * 'cycle' (bones that are their own ancestors, or an IK chain that moves its
 * own target or hangs from it), 'orphan' (a second bone without a parent), 'order' (a bone
 * before its parent, or keys and events out of time order), 'missing-frame'
 * (an image the atlas lacks) and 'invalid' (a value out of its range).
 */
export type RigErrorCode =
  | 'shape'
  | 'duplicate'
  | 'unknown-ref'
  | 'cycle'
  | 'orphan'
  | 'order'
  | 'missing-frame'
  | 'invalid';

/**
 * One problem with a rig definition. `path` is where it sits in the
 * definition, as code spells it (`bones[2].parent`, `skins.default.head`);
 * `message` says what is wrong and how to fix it.
 */
export interface RigError {
  readonly code: RigErrorCode;
  readonly path: string;
  readonly message: string;
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * The path of field `key` inside `at`: `at.key`, or `at["key"]` when
 * the key is not an identifier; `key` alone at the top (`at` empty).
 */
export function member(at: string, key: string): string {
  if (!IDENTIFIER.test(key)) return `${at}[${JSON.stringify(key)}]`;
  return at === '' ? key : `${at}.${key}`;
}

/** `list[i]`, or 0 past its end. */
function cell(list: readonly number[], i: number): number {
  return list[i] ?? 0;
}

/** The next row of the edit-distance table, for `char`, the i-th letter. */
function nextRow(
  char: string | undefined,
  b: string,
  previous: readonly number[],
  i: number,
): number[] {
  const row = [i];
  for (let j = 1; j <= b.length; j += 1) {
    const swap = char === b[j - 1] ? 0 : 1;
    row.push(
      Math.min(
        cell(previous, j) + 1,
        cell(row, j - 1) + 1,
        cell(previous, j - 1) + swap,
      ),
    );
  }
  return row;
}

/** Edit distance between two names, counting UTF-16 code units. */
function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1)
    previous = nextRow(a[i - 1], b, previous, i);
  return cell(previous, b.length);
}

/**
 * The fix for a name that matches none of `known`: the closest known name
 * when one is near (at most a third of its letters apart), else the list of
 * names to choose from.
 */
export function suggestName(name: string, names: readonly string[]): string {
  const known = [...new Set(names)];
  let best = '';
  let bestDistance = Math.max(1, Math.floor(name.length / 3)) + 1;
  for (const candidate of known) {
    const d = distance(name, candidate);
    if (d < bestDistance) {
      best = candidate;
      bestDistance = d;
    }
  }
  if (best !== '') return `did you mean '${best}'?`;
  if (known.length === 0) return 'there are none yet.';
  const shown = known.slice(0, 12).map((k) => `'${k}'`);
  const more = known.length > 12 ? `, … (${known.length} in all)` : '';
  return `use one of ${shown.join(', ')}${more}.`;
}

/** Collects RigErrors for one definition, in the order they are found. */
export class RigErrors {
  readonly list: RigError[] = [];

  /** Records one problem. */
  add(code: RigErrorCode, path: string, message: string): void {
    this.list.push({ code, path, message });
  }

  /**
   * Records an 'invalid' error unless `value` is a finite number, and says
   * whether it was; `what` names the unit, as in "a finite number of px".
   */
  finite(path: string, value: number, what: string): boolean {
    if (Number.isFinite(value)) return true;
    this.add('invalid', path, `${path} is ${value}: write ${what}.`);
    return false;
  }
}
