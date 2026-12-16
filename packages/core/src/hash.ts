/**
 * State and event hashes: canonical JSON hashed with two chained FNV-1a 32
 * passes. This package's tests/fixtures/hash-vectors.json pins the canonical
 * text and the hash of every value shape; the Fury goldens are recorded with
 * the same hashes.
 */

/** How ±Infinity hashes: 'throw' refuses it, 'legacy' writes "∞" / "-∞". */
export type NonFinite = 'throw' | 'legacy';

/** Options of stateHash and eventHash. */
export interface HashOptions {
  /** Default 'throw'. NaN is refused in both modes. */
  readonly nonFinite?: NonFinite;
}

/**
 * Raised for a value canonical JSON cannot represent. `path` is
 * JSONPath-like: `$` is the root, `.key` an identifier key, `["a b"]` any
 * other key, `[3]` an array index.
 */
export class StateShapeError extends Error {
  /** Where the offending value sits, e.g. `$.foes[2].hp`. */
  readonly path: string;

  constructor(path: string, what: string) {
    super(
      `[AGENT FIX]: ${path} is ${what}. Sim state and events must be plain JSON data: ` +
        'plain objects, arrays without holes, finite numbers, strings, booleans and null.',
    );
    this.name = 'StateShapeError';
    this.path = path;
  }
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** The JSONPath-like path of `trail`, the keys from the root down. */
function pathOf(trail: readonly (string | number)[]): string {
  let path = '$';
  for (const step of trail) {
    if (typeof step === 'number') path += `[${step}]`;
    else if (IDENTIFIER.test(step)) path += '.' + step;
    else path += `[${JSON.stringify(step)}]`;
  }
  return path;
}

/** What a value that is not JSON data is, for StateShapeError. */
function describe(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'object' || value === null) return 'a ' + typeof value;
  const proto: unknown = Object.getPrototypeOf(value);
  const ctor: unknown =
    typeof proto === 'object' && proto !== null
      ? Reflect.get(proto, 'constructor')
      : undefined;
  return typeof ctor === 'function' && ctor.name
    ? 'a ' + ctor.name
    : 'an exotic object';
}

/** True for an object literal or an Object.create(null) object. */
function isPlainObject(value: object): boolean {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** One canonical-JSON rendering: output parts, the path so far, the open containers. */
class Canon {
  readonly parts: string[] = [];
  private readonly trail: (string | number)[] = [];
  private readonly open: object[] = [];
  private readonly mode: NonFinite;

  constructor(mode: NonFinite) {
    this.mode = mode;
  }

  /** Appends `value`; throws StateShapeError at the first non-JSON part. */
  value(value: unknown): void {
    if (value === null) this.parts.push('null');
    else if (typeof value === 'string') this.parts.push(JSON.stringify(value));
    else if (typeof value === 'number') this.number(value);
    else if (typeof value === 'boolean') this.parts.push(String(value));
    else if (typeof value === 'object') this.container(value);
    else this.fail(describe(value));
  }

  private number(n: number): void {
    if (Number.isFinite(n)) this.parts.push(String(n));
    else if (this.mode === 'legacy' && !Number.isNaN(n))
      this.parts.push(n > 0 ? '"∞"' : '"-∞"');
    else this.fail(describe(n));
  }

  private container(value: object): void {
    if (this.open.includes(value))
      throw new StateShapeError(
        pathOf(this.trail),
        'a reference back to a value that contains it',
      );
    this.open.push(value);
    if (Array.isArray(value)) this.array(value);
    else if (isPlainObject(value)) this.object(value);
    else this.fail(describe(value));
    this.open.pop();
  }

  private array(list: readonly unknown[]): void {
    this.parts.push('[');
    for (let i = 0; i < list.length; i += 1) {
      this.trail.push(i);
      const item: unknown = list[i];
      if (item === undefined)
        this.fail(i in list ? 'undefined' : 'an array hole');
      if (i > 0) this.parts.push(',');
      this.value(item);
      this.trail.pop();
    }
    this.parts.push(']');
  }

  private object(record: object): void {
    this.parts.push('{');
    let first = true;
    for (const key of Object.keys(record).sort()) {
      const item: unknown = Reflect.get(record, key);
      if (item === undefined) continue;
      this.parts.push(first ? '' : ',', JSON.stringify(key), ':');
      first = false;
      this.trail.push(key);
      this.value(item);
      this.trail.pop();
    }
    this.parts.push('}');
  }

  private fail(what: string): never {
    throw new StateShapeError(pathOf(this.trail), what);
  }
}

/**
 * Canonical JSON of `value`: keys sorted by UTF-16 code units,
 * undefined-valued keys skipped, -0 written as 0, strings as JSON.stringify
 * writes them. Throws StateShapeError on Map, Set, class instances,
 * functions, symbols, bigints, undefined or missing array items, cycles,
 * NaN and, unless `mode` is 'legacy', ±Infinity.
 */
export function canonicalJson(
  value: unknown,
  mode: NonFinite = 'throw',
): string {
  const canon = new Canon(mode);
  canon.value(value);
  return canon.parts.join('');
}

/** FNV-1a 32 over the UTF-16 code units of `text` (not its bytes), as a uint32. */
export function fnv1a(text: string, basis = 0x811c9dc5): number {
  let h = basis;
  for (let i = 0; i < text.length; i += 1)
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Eight lowercase hex digits of a uint32. */
function hex8(n: number): string {
  return n.toString(16).padStart(8, '0');
}

/** Salt that seeds the second FNV pass from the first: the golden ratio's bits. */
const SECOND_PASS_SALT = 0x9e3779b9;

/** Two chained FNV-1a passes over a canonical text, as 16 hex digits. */
function digest(canonical: string): string {
  const first = fnv1a(canonical);
  const second = fnv1a(canonical, (first ^ SECOND_PASS_SALT) >>> 0);
  return hex8(first) + hex8(second);
}

/**
 * Sixteen hex digits identifying `value` as plain data: hex8(h1) + hex8(h2)
 * where h1 is fnv1a of canonicalJson(value) and h2 the same text hashed from
 * basis h1 ^ 0x9e3779b9. Equal data gives equal hashes whatever the key
 * order; see canonicalJson for what throws.
 */
export function stateHash(value: unknown, o: HashOptions = {}): string {
  return digest(canonicalJson(value, o.nonFinite ?? 'throw'));
}

/**
 * Hash of an event window (InputLog checks): the same digest as stateHash
 * of the list, so a window of [tick, event] pairs hashes like plain data.
 */
export function eventHash(
  events: readonly unknown[],
  o: HashOptions = {},
): string {
  return digest(canonicalJson(events, o.nonFinite ?? 'throw'));
}
