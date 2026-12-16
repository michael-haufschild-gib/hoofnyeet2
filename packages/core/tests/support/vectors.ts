import { readFileSync } from 'node:fs';

/** Parses a JSON file under packages/core/tests/fixtures. */
export function readFixture(name: string): unknown {
  const url = new URL('../fixtures/' + name, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8'));
}

/** The value a hash-vector tag stands for; `hole` is handled by the array walk. */
function special(tag: string): unknown {
  switch (tag) {
    case 'undefined':
      return undefined;
    case '-0':
      return -0;
    case 'Infinity':
      return Number.POSITIVE_INFINITY;
    case '-Infinity':
      return Number.NEGATIVE_INFINITY;
    case 'NaN':
      return Number.NaN;
    case 'Map':
      return new Map();
    case 'Set':
      return new Set();
    case 'Date':
      return new Date(0);
    case 'function':
      return () => 0;
    default:
      throw new Error('unknown hash-vector tag ' + tag);
  }
}

/** The tag of `{"$": tag}`, the only shape that stands for a special value. */
function tagOf(value: object): string | null {
  const keys = Object.keys(value);
  const tag: unknown = Reflect.get(value, '$');
  return keys.length === 1 && keys[0] === '$' && typeof tag === 'string'
    ? tag
    : null;
}

/**
 * Rebuilds a hash-vector input from its JSON form: `{"$": tag}` stands for
 * a value JSON cannot hold (undefined, -0, ±Infinity, NaN, Map, Set, Date,
 * a function), and `{"$": "hole"}` inside an array leaves a hole there.
 */
export function decodeVector(json: unknown): unknown {
  if (typeof json !== 'object' || json === null) return json;
  if (Array.isArray(json)) {
    const list: unknown[] = [];
    list.length = json.length;
    json.forEach((item: unknown, index) => {
      const isHole =
        typeof item === 'object' && item !== null && tagOf(item) === 'hole';
      if (!isHole) list[index] = decodeVector(item);
    });
    return list;
  }
  const tag = tagOf(json);
  if (tag !== null) return special(tag);
  const record: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(json))
    record[key] = decodeVector(item);
  return record;
}
