import type { TestContext } from 'node:test';
import { createScope, encodeSave, type SaveSchema } from '@kiln/core';
import { webKv } from '../../src/kv.ts';
import { webLifecycle } from '../../src/lifecycle.ts';
import { openStore } from '../../src/store.ts';
import { FakePage } from './page.ts';

/** The account used by the two save policies. */
export interface Coins {
  readonly coins: number;
}

/** Version 2 saves coins; version 1 called them gold; the oldest build kept a bare number under 'old-gold'. */
export const SCHEMA: SaveSchema<Coins> = {
  key: 'test:save',
  version: 2,
  fresh: () => ({ coins: 0 }),
  parse: (raw) => {
    const coins: unknown =
      typeof raw === 'object' && raw !== null ? Reflect.get(raw, 'coins') : 0;
    return { coins: typeof coins === 'number' ? coins : 0 };
  },
  migrate: {
    1: (prev) => ({
      coins:
        typeof prev === 'object' && prev !== null
          ? Reflect.get(prev, 'gold')
          : 0,
    }),
  },
  legacy: [{ key: 'old-gold', toV1: (raw) => ({ gold: Number(raw) }) }],
};

/** A store opened on `kv` and `life`, and every save its external() listener heard. */
export function heardStore(
  kv: Parameters<typeof openStore>[1],
  life: Parameters<typeof openStore>[2],
) {
  const store = openStore(SCHEMA, kv, life);
  const heard: Coins[] = [];
  store.external((value) => heard.push(value));
  return { store, heard };
}

/** The text a version-2 build stores for `coins`. */
export const saved = (coins: number) => encodeSave(SCHEMA, { coins });

/** A page with `stored` in localStorage, its kv and lifecycle, and mock timers. */
export function page(
  t: TestContext,
  stored: Readonly<Record<string, string>> = {},
) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fake = new FakePage();
  for (const [key, text] of Object.entries(stored))
    fake.memory.items.set(key, text);
  const scope = createScope('test');
  const kv = webKv(fake, scope);
  const life = webLifecycle(fake, scope);
  /** Another tab stores `text` under the schema's key (null removes it). */
  const otherTab = (text: string | null) => {
    if (text === null) fake.memory.items.delete(SCHEMA.key);
    else fake.memory.items.set(SCHEMA.key, text);
    fake.fire('storage', {
      key: SCHEMA.key,
      newValue: text,
      storageArea: fake.memory,
    });
  };
  return { fake, kv, life, otherTab, items: fake.memory.items };
}

/** A page whose store has stored { coins: 1 } and has { coins: 2 } waiting for its quiet time to end. */
export function waiting(t: TestContext) {
  const tab = page(t);
  const { store, heard } = heardStore(tab.kv, tab.life);
  store.write({ coins: 1 });
  store.write({ coins: 2 });
  return { ...tab, store, heard };
}
