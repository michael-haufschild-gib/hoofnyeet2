/**
 * Where two plain-data values first differ, walked in canonical JSON order
 * (object keys sorted by UTF-16 units, undefined-valued keys skipped, -0
 * equal to 0), so the path names the first part of the state whose hash
 * differs.
 */

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * The JSONPath-like path (as @kiln/core#StateShapeError writes it: `$`,
 * `.key`, `["a b"]`, `[3]`) of the first place where `a` and `b` differ
 * in canonical order: a value, a type, a key only one side has, or the
 * first index past the shorter array. Null when they are equal as JSON data.
 */
export function statePath(a: unknown, b: unknown): string | null {
  return differ(a, b, '$');
}

function differ(a: unknown, b: unknown, path: string): string | null {
  if (Array.isArray(a) && Array.isArray(b)) return arrays(a, b, path);
  if (isRecord(a) && isRecord(b)) return records(a, b, path);
  return a === b ? null : path;
}

function isRecord(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function arrays(a: unknown[], b: unknown[], path: string): string | null {
  const shorter = Math.min(a.length, b.length);
  for (let i = 0; i < shorter; i += 1) {
    const at = differ(a[i], b[i], `${path}[${i}]`);
    if (at !== null) return at;
  }
  return a.length === b.length ? null : `${path}[${shorter}]`;
}

function records(a: object, b: object, path: string): string | null {
  const keys = [...new Set([...definedKeys(a), ...definedKeys(b)])].sort();
  for (const key of keys) {
    const at = differ(
      Reflect.get(a, key),
      Reflect.get(b, key),
      child(path, key),
    );
    if (at !== null) return at;
  }
  return null;
}

function definedKeys(value: object): string[] {
  return Object.keys(value).filter(
    (key) => Reflect.get(value, key) !== undefined,
  );
}

function child(path: string, key: string): string {
  return IDENTIFIER.test(key)
    ? `${path}.${key}`
    : `${path}[${JSON.stringify(key)}]`;
}
