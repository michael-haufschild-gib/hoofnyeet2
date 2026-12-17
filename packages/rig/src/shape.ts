/**
 * Shapes: checks of JSON read from outside, built from small parts. Each
 * walks a value and records a 'shape' RigError for every field of the wrong
 * form, naming the form to write instead.
 */

import { member, type RigErrors, suggestName } from './error.ts';

/**
 * A check of one JSON value. `accepts` tests its outer form (a number, a
 * list, an object), `check` walks the whole value and records what is
 * wrong, and `expected` names the form in messages.
 */
export interface Shape {
  readonly expected: string;
  readonly accepts: (value: unknown) => boolean;
  readonly check: (value: unknown, at: string, errors: RigErrors) => void;
}

/** What a value is, for messages: `the string "5"`, `null`, `a list`. */
function describe(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'a list';
  if (typeof value === 'string') return `the string ${JSON.stringify(value)}`;
  if (typeof value === 'number' || typeof value === 'boolean')
    return `the ${typeof value} ${String(value)}`;
  return typeof value === 'object' ? 'an object' : typeof value;
}

/** Records that `value` at `at` is not of the `expected` form. */
function mismatch(
  errors: RigErrors,
  at: string,
  value: unknown,
  expected: string,
) {
  const where = at === '' ? 'the definition' : at;
  errors.add('shape', at, `${where} is ${describe(value)}: write ${expected}.`);
}

/** True for an object that is not a list or null. */
function isFields(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A shape that only tests its outer form. */
function leaf(expected: string, accepts: (value: unknown) => boolean): Shape {
  return {
    expected,
    accepts,
    check: (value, at, errors) => {
      if (!accepts(value)) mismatch(errors, at, value, expected);
    },
  };
}

/** A number of the form `expected` names, such as 'a number of px'. */
export function numberShape(expected: string): Shape {
  return leaf(expected, (value) => typeof value === 'number');
}

/** A string; `accept` narrows which, as a lowercase id. */
export function stringShape(
  expected: string,
  accept: (text: string) => boolean = () => true,
): Shape {
  return leaf(expected, (value) => typeof value === 'string' && accept(value));
}

/** One of `values`, compared with ===. */
export function oneOf(values: readonly (string | number)[]): Shape {
  const shown = values.map((v) =>
    typeof v === 'string' ? `'${v}'` : String(v),
  );
  const expected = `${shown.length > 1 ? 'one of ' : ''}${shown.join(', ')}`;
  return leaf(expected, (value) => values.some((v) => v === value));
}

/** The first shape whose outer form fits, else a mismatch naming both. */
export function either(first: Shape, second: Shape): Shape {
  const expected = `${first.expected}, or ${second.expected}`;
  return {
    expected,
    accepts: (value) => first.accepts(value) || second.accepts(value),
    check: (value, at, errors) => {
      if (first.accepts(value)) first.check(value, at, errors);
      else if (second.accepts(value)) second.check(value, at, errors);
      else mismatch(errors, at, value, expected);
    },
  };
}

/** `inner`, or null. */
export function nullable(inner: Shape): Shape {
  return either(
    leaf('null', (value) => value === null),
    inner,
  );
}

/** Records a list's length outside `min`..`max`. */
function checkLength(
  list: readonly unknown[],
  at: string,
  min: number,
  max: number,
  expected: string,
  errors: RigErrors,
) {
  if (list.length >= min && list.length <= max) return;
  const items = list.length === 1 ? 'item' : 'items';
  errors.add(
    'shape',
    at,
    `${at} holds ${list.length} ${items}: write ${expected}.`,
  );
}

/** A list, walked by `walk` once its outer form fits. */
function arrayShape(
  expected: string,
  walk: (list: readonly unknown[], at: string, errors: RigErrors) => void,
): Shape {
  return {
    expected,
    accepts: Array.isArray,
    check: (value, at, errors) => {
      if (Array.isArray(value)) walk(value, at, errors);
      else mismatch(errors, at, value, expected);
    },
  };
}

/** An object that is not a list, walked by `walk` once its outer form fits. */
function fieldsShape(
  expected: string,
  walk: (value: object, at: string, errors: RigErrors) => void,
): Shape {
  return {
    expected,
    accepts: isFields,
    check: (value, at, errors) => {
      if (isFields(value)) walk(value, at, errors);
      else mismatch(errors, at, value, expected);
    },
  };
}

/** A list of `item`, holding `min` to `max` items. */
export function listOf(
  item: Shape,
  expected: string,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
): Shape {
  return arrayShape(expected, (list, at, errors) => {
    checkLength(list, at, min, max, expected, errors);
    list.forEach((v, i) => item.check(v, `${at}[${i}]`, errors));
  });
}

/** A list of exactly one item per shape in `items`. */
export function tupleOf(items: readonly Shape[], expected: string): Shape {
  return arrayShape(expected, (list, at, errors) => {
    checkLength(list, at, items.length, items.length, expected, errors);
    items.forEach((item, i) => {
      if (i < list.length) item.check(list[i], `${at}[${i}]`, errors);
    });
  });
}

/** An object whose every field, whatever its name, is `item`. */
export function recordOf(item: Shape, expected: string): Shape {
  return fieldsShape(expected, (value, at, errors) => {
    for (const [key, v] of Object.entries(value))
      item.check(v, member(at, key), errors);
  });
}

/** Records each field `known` lacks, with the nearest name it has. */
function unknownFields(
  value: object,
  known: readonly string[],
  at: string,
  what: string,
  errors: RigErrors,
) {
  for (const key of Object.keys(value)) {
    if (known.includes(key)) continue;
    const path = member(at, key);
    errors.add(
      'shape',
      path,
      `${path} is not a field of ${what}: ${suggestName(key, known)}`,
    );
  }
}

/** Checks each field of `fields` in `value`, recording required ones it lacks. */
function checkFields(
  value: object,
  fields: Readonly<Record<string, Shape>>,
  optional: readonly string[],
  at: string,
  errors: RigErrors,
) {
  for (const [key, shape] of Object.entries(fields)) {
    const v: unknown = Reflect.get(value, key);
    const path = member(at, key);
    if (v !== undefined) shape.check(v, path, errors);
    else if (!optional.includes(key))
      errors.add(
        'shape',
        path,
        `${path} is missing: add it, as ${shape.expected}.`,
      );
  }
}

/**
 * An object with exactly `fields`, of which the names in `optional` may be
 * absent; `what` names it in messages ('a bone').
 */
export function objectOf(
  what: string,
  fields: Readonly<Record<string, Shape>>,
  optional: readonly string[] = [],
): Shape {
  const known = Object.keys(fields);
  return fieldsShape(
    `${what}, { ${known.join(', ')} }`,
    (value, at, errors) => {
      checkFields(value, fields, optional, at, errors);
      unknownFields(value, known, at, what, errors);
    },
  );
}

/** An object whose field `key` picks which of `variants` it must match. */
export function unionOf(
  key: string,
  variants: Readonly<Record<string, Shape>>,
  expected: string,
): Shape {
  const tag = oneOf(Object.keys(variants));
  return fieldsShape(expected, (value, at, errors) => {
    const picked: unknown = Reflect.get(value, key);
    const variant =
      typeof picked === 'string' && Object.hasOwn(variants, picked)
        ? variants[picked]
        : undefined;
    if (variant === undefined) tag.check(picked, member(at, key), errors);
    else variant.check(value, at, errors);
  });
}
