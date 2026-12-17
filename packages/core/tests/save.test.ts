import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import {
  type DecodedSave,
  decodeSave,
  encodeSave,
  type SaveSchema,
} from '../src/index.ts';

/** Version 3 of a small profile; version 1 called the name `nick` and had no coins. */
interface Profile {
  readonly best: number;
  readonly name: string;
  readonly coins: number;
}

const KEY = 'kiln:test:profile';
const OLD_KEY = 'test-profile';
const OLDEST_KEY = 'test-profile-beta';

/** A whole count of 0 or more, or `fallback`. */
function count(source: unknown, key: string, fallback: number): number {
  const value: unknown =
    typeof source === 'object' && source !== null
      ? Reflect.get(source, key)
      : undefined;
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : fallback;
}

const SCHEMA: SaveSchema<Profile> = {
  key: KEY,
  version: 3,
  fresh: () => ({ best: 0, name: '', coins: 0 }),
  parse: (raw) => {
    const name: unknown =
      typeof raw === 'object' && raw !== null
        ? Reflect.get(raw, 'name')
        : undefined;
    return {
      best: count(raw, 'best', 0),
      name: typeof name === 'string' ? name.slice(0, 20) : '',
      coins: count(raw, 'coins', 0),
    };
  },
  migrate: {
    1: (prev) => {
      if (typeof prev !== 'object' || prev === null)
        throw new TypeError('version 1 data is not an object');
      const { nick, ...rest } = Object.fromEntries(Object.entries(prev));
      return { ...rest, name: nick };
    },
    2: (prev) => {
      if (typeof prev !== 'object' || prev === null)
        throw new TypeError('version 2 data is not an object');
      return { ...prev, coins: 0 };
    },
  },
  legacy: [
    { key: OLD_KEY, toV1: (raw): unknown => JSON.parse(raw) },
    {
      key: OLDEST_KEY,
      toV1: (raw) => ({ best: Number.parseInt(raw, 10), nick: 'beta' }),
    },
  ],
};

/** decodeSave over a store holding `texts`, and every key it read, in order. */
function decode(
  texts: Readonly<Record<string, string>>,
): [DecodedSave<Profile>, string[]] {
  const reads: string[] = [];
  const found = decodeSave(SCHEMA, (key) => {
    reads.push(key);
    return texts[key] ?? null;
  });
  return [found, reads];
}

void test('decodeSave over an empty store gives the fresh save, reason empty, after reading the key and each legacy key once', () => {
  assert.deepEqual(decode({}), [
    {
      from: 'fresh',
      value: { best: 0, name: '', coins: 0 },
      why: 'empty',
      detail: '',
    },
    [KEY, OLD_KEY, OLDEST_KEY],
  ]);
});

void test('an envelope at the current version reads back as current, parsed field by field, and the legacy keys stay unread', () => {
  const text = encodeSave(SCHEMA, { best: 12, name: 'Rex', coins: 3 });
  assert.equal(text, '{"version":3,"data":{"best":12,"name":"Rex","coins":3}}');
  assert.deepEqual(decode({ [KEY]: text, [OLD_KEY]: '{"best":99}' }), [
    { from: 'current', value: { best: 12, name: 'Rex', coins: 3 } },
    [KEY],
  ]);
  assert.deepEqual(
    decode({ [KEY]: '{"version":3,"data":{"best":-4,"name":7,"coins":2}}' })[0],
    {
      from: 'current',
      value: { best: 0, name: '', coins: 2 },
    },
  );
});

void test('envelopes at versions 1 and 2 run every migration from their version up, then parse, and say which version they came from', () => {
  assert.deepEqual(
    decode({ [KEY]: '{"version":1,"data":{"best":12,"nick":"Rex"}}' })[0],
    {
      from: 'migrated',
      value: { best: 12, name: 'Rex', coins: 0 },
      version: 1,
    },
  );
  assert.deepEqual(
    decode({
      [KEY]: '{"version":2,"data":{"best":5,"name":"Ada","coins":9}}',
    })[0],
    {
      from: 'migrated',
      value: { best: 5, name: 'Ada', coins: 0 },
      version: 2,
    },
  );
});

void test('with the key empty, the first legacy key holding text is read as version 1 and migrated, and decides even when an older one also holds text', () => {
  assert.deepEqual(
    decode({ [OLD_KEY]: '{"best":7,"nick":"Old"}', [OLDEST_KEY]: '3' }),
    [
      {
        from: 'legacy',
        value: { best: 7, name: 'Old', coins: 0 },
        key: OLD_KEY,
      },
      [KEY, OLD_KEY],
    ],
  );
  assert.deepEqual(decode({ [OLDEST_KEY]: '41' }), [
    {
      from: 'legacy',
      value: { best: 41, name: 'beta', coins: 0 },
      key: OLDEST_KEY,
    },
    [KEY, OLD_KEY, OLDEST_KEY],
  ]);
});

void test('text that is not an envelope, or data that breaks a migration or toV1, gives the fresh save, reason corrupt, naming the fault', () => {
  const cases: [Record<string, string>, RegExp][] = [
    [{ [KEY]: 'not json' }, /^JSON\.parse threw: /],
    [{ [KEY]: '' }, /^JSON\.parse threw: /],
    [
      { [KEY]: '[1,2]' },
      /^the stored JSON is not a \{version, data\} envelope$/,
    ],
    [
      { [KEY]: '{"version":3}' },
      /^the stored JSON is not a \{version, data\} envelope$/,
    ],
    [{ [KEY]: '{"version":"3","data":{}}' }, /^the envelope's version is 3$/],
    [
      { [KEY]: '{"version":1.5,"data":{}}' },
      /^the envelope's version is 1\.5$/,
    ],
    [{ [KEY]: '{"version":0,"data":{}}' }, /^the envelope's version is 0$/],
    [
      { [KEY]: '{"version":2,"data":null}' },
      /^migrate\[2\] threw: version 2 data is not an object$/,
    ],
    [
      { [KEY]: '{"version":1,"data":7}' },
      /^migrate\[1\] threw: version 1 data is not an object$/,
    ],
    [{ [OLD_KEY]: '{"best":' }, /^toV1 of test-profile threw: /],
  ];
  const outcomes = cases.map(([texts, detail]) => {
    const [found] = decode(texts);
    return found.from === 'fresh' &&
      found.why === 'corrupt' &&
      detail.test(found.detail)
      ? 'fresh, corrupt'
      : JSON.stringify(found);
  });
  assert.deepEqual(
    outcomes,
    cases.map(() => 'fresh, corrupt'),
  );
});

void test('a parse, migration or toV1 that throws gives the fresh save, reason corrupt, with a detail even for a value String() cannot convert', () => {
  const revoked = Proxy.revocable({}, {});
  revoked.revoke();
  const thrown: [unknown, string][] = [
    [new RangeError('best is out of range'), 'best is out of range'],
    ['a bare string', 'a bare string'],
    [Object.create(null), '[object Object]'],
    [revoked.proxy, 'a thrown object'],
  ];
  const throwing = (value: unknown) => (): never => {
    throw value;
  };
  const details = thrown.map(([value]) => {
    const fail = throwing(value);
    const schema: SaveSchema<Profile> = {
      ...SCHEMA,
      parse: fail,
      migrate: { 1: fail, 2: SCHEMA.migrate[2] ?? fail },
      legacy: [{ key: OLD_KEY, toV1: fail }],
    };
    return [
      decodeSave(schema, (key) =>
        key === KEY ? encodeSave(SCHEMA, SCHEMA.fresh()) : null,
      ),
      decodeSave(schema, (key) =>
        key === KEY ? '{"version":1,"data":{}}' : null,
      ),
      decodeSave(schema, (key) => (key === OLD_KEY ? '{}' : null)),
    ].map((found) =>
      found.from === 'fresh' ? `${found.why}: ${found.detail}` : found.from,
    );
  });
  assert.deepEqual(
    details,
    thrown.map(([, message]) => [
      `corrupt: parse threw: ${message}`,
      `corrupt: migrate[1] threw: ${message}`,
      `corrupt: toV1 of ${OLD_KEY} threw: ${message}`,
    ]),
  );
});

void test('an envelope from a newer build gives the fresh save, reason newer, and is not taken for corrupt', () => {
  assert.deepEqual(
    decode({
      [KEY]: '{"version":4,"data":{"best":1}}',
      [OLD_KEY]: '{"best":2}',
    }),
    [
      {
        from: 'fresh',
        value: { best: 0, name: '', coins: 0 },
        why: 'newer',
        detail: 'version 4 is newer than 3',
      },
      [KEY],
    ],
  );
});

void test('a schema with an empty key, a version below 1, a missing migration or a legacy key equal to its key throws an AGENT FIX', () => {
  const broken: [Partial<SaveSchema<Profile>>, RegExp][] = [
    [{ key: '' }, /has an empty key/],
    [{ version: 0 }, /has version 0, not a whole number from 1/],
    [{ version: 2.5 }, /has version 2\.5/],
    [
      { migrate: { 2: (prev) => prev } },
      /has no migrate\[1\] \(version 1 to 2\)/,
    ],
    [
      { legacy: [{ key: KEY, toV1: (raw) => raw }] },
      /lists legacy key "kiln:test:profile"/,
    ],
  ];
  for (const [change, message] of broken) {
    const schema = { ...SCHEMA, ...change };
    assert.throws(() => decodeSave(schema, () => null), message);
    assert.throws(
      () => encodeSave(schema, SCHEMA.fresh()),
      /^RangeError: \[AGENT FIX\]: SaveSchema /,
    );
  }
});

void test('decodeSave never throws for any text under the key and the legacy keys, and always yields a profile parse keeps as it is', () => {
  const text = fc.oneof(
    fc.string(),
    fc.json(),
    fc
      .record({
        version: fc.oneof(
          fc.integer({ min: -1, max: 5 }),
          fc.double(),
          fc.string(),
        ),
        data: fc.jsonValue(),
      })
      .map((envelope) => JSON.stringify(envelope)),
    fc
      .record({ version: fc.integer({ min: 1, max: 3 }), data: fc.jsonValue() })
      .map((envelope) => JSON.stringify(envelope)),
  );
  const stored = fc.option(text, { nil: null });
  fc.assert(
    fc.property(stored, stored, stored, (current, old, oldest) => {
      const texts: Record<string, string> = {};
      if (current !== null) texts[KEY] = current;
      if (old !== null) texts[OLD_KEY] = old;
      if (oldest !== null) texts[OLDEST_KEY] = oldest;
      const [found] = decode(texts);
      assert.deepEqual(SCHEMA.parse(found.value), found.value);
      assert.ok(
        ['fresh', 'current', 'migrated', 'legacy'].includes(found.from),
      );
      if (found.from === 'fresh' && found.why === 'empty')
        assert.deepEqual(texts, {});
    }),
    { seed: 20261216, numRuns: 2000 },
  );
});
