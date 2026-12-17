import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type BudgetCaps,
  createBudget,
  DEVICE_BUDGETS,
  type MemoryBudget,
} from '../src/index.ts';

type Group = 'ui' | 'arena-1' | 'arena-2' | 'arena-3' | 'arena-4';

const CAPS: BudgetCaps = {
  gpu: 100,
  imageCopies: 50,
  audio: 40,
  encodedAudio: 10,
};

/**
 * ui is kept (never named by use()); arenas 1-3 were used by levels 1-3 and
 * are idle; arena-4 is the current level's. GPU 120 of 100.
 */
function levels(): MemoryBudget<Group> {
  const budget = createBudget<Group>(CAPS);
  budget.hold('ui', 'gpu', 30);
  budget.hold('arena-1', 'gpu', 30);
  budget.hold('arena-1', 'imageCopies', 10);
  budget.hold('arena-2', 'gpu', 20);
  budget.hold('arena-3', 'audio', 30);
  budget.hold('arena-4', 'gpu', 40);
  budget.use(['arena-1'], 1);
  budget.use(['arena-2'], 2);
  budget.use(['arena-3'], 3);
  budget.use(['arena-4'], 4);
  return budget;
}

void test('DEVICE_BUDGETS holds the caps of design §3.4 in MB of 2^20 bytes, mobile and desktop', () => {
  const MB = 1024 * 1024;
  assert.deepEqual(DEVICE_BUDGETS, {
    mobile: {
      gpu: 160 * MB,
      imageCopies: 32 * MB,
      audio: 48 * MB,
      encodedAudio: 8 * MB,
    },
    desktop: {
      gpu: 384 * MB,
      imageCopies: 384 * MB,
      audio: 128 * MB,
      encodedAudio: 16 * MB,
    },
  });
  assert.deepEqual(
    createBudget(DEVICE_BUDGETS.mobile).caps,
    DEVICE_BUDGETS.mobile,
  );
});

void test('a budget sums what every group holds per line, replaces a hold, and forgets a released group on every line', () => {
  const budget = levels();
  assert.deepEqual(
    [
      budget.used('gpu'),
      budget.used('imageCopies'),
      budget.used('audio'),
      budget.used('encodedAudio'),
    ],
    [120, 10, 30, 0],
  );
  budget.hold('arena-4', 'gpu', 10);
  assert.equal(budget.used('gpu'), 90);
  budget.release('arena-1');
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [60, 0]);
});

void test('over the GPU cap, idle level groups are evicted least recently used first, only until the line fits', () => {
  const budget = levels();
  assert.deepEqual(budget.plan(), {
    evict: ['arena-1'],
    over: [],
    dropTier: false,
  });
  budget.hold('arena-4', 'gpu', 70);
  assert.deepEqual(budget.plan(), {
    evict: ['arena-1', 'arena-2'],
    over: [],
    dropTier: false,
  });
});

void test('a group holding nothing on an over line is skipped, and the kept and current groups are never evicted', () => {
  const budget = levels();
  budget.hold('arena-4', 'gpu', 90);
  assert.deepEqual(budget.plan(), {
    evict: ['arena-1', 'arena-2'],
    over: ['gpu'],
    dropTier: true,
  });
});

void test('evicting a group frees its texture with its copy, so an over copy line can free GPU bytes too', () => {
  const budget = levels();
  budget.hold('arena-4', 'gpu', 0);
  budget.hold('ui', 'imageCopies', 45);
  const { evict } = budget.plan();
  assert.deepEqual(evict, ['arena-1']);
  for (const group of evict) budget.release(group);
  assert.deepEqual([budget.used('gpu'), budget.used('imageCopies')], [50, 45]);
  budget.hold('arena-1', 'gpu', 30);
  budget.hold('arena-1', 'imageCopies', 10);
  budget.use(['arena-1'], 5);
  budget.use(['arena-4'], 6);
  assert.deepEqual(budget.plan(), {
    evict: ['arena-1'],
    over: [],
    dropTier: false,
  });
  budget.hold('ui', 'imageCopies', 60);
  assert.deepEqual(budget.plan(), {
    evict: ['arena-1'],
    over: ['imageCopies'],
    dropTier: true,
  });
});

void test('an audio line over its cap evicts idle groups holding audio but never asks for a tier drop', () => {
  const budget = levels();
  budget.hold('arena-4', 'gpu', 0);
  budget.hold('ui', 'audio', 15);
  assert.deepEqual(budget.plan(), {
    evict: ['arena-3'],
    over: [],
    dropTier: false,
  });
  budget.hold('ui', 'audio', 50);
  assert.deepEqual(budget.plan(), {
    evict: ['arena-3'],
    over: ['audio'],
    dropTier: false,
  });
});

void test('a group used again moves to the back of the eviction order, and groups last used together go in name order', () => {
  const budget = levels();
  budget.hold('arena-4', 'gpu', 100);
  budget.use(['arena-2', 'arena-1'], 5);
  budget.use(['arena-4'], 6);
  assert.deepEqual(budget.plan().evict, ['arena-1', 'arena-2']);
  budget.use(['arena-1'], 7);
  budget.use(['arena-4'], 8);
  assert.deepEqual(budget.plan().evict, ['arena-2', 'arena-1']);
});

void test('a budget whose lines all fit plans nothing, and a group still held but no longer idle is not evicted', () => {
  const budget = levels();
  budget.hold('arena-4', 'gpu', 0);
  assert.deepEqual(budget.plan(), { evict: [], over: [], dropTier: false });
  budget.hold('arena-4', 'gpu', 40);
  budget.use(['arena-1', 'arena-4'], 5);
  assert.deepEqual(budget.plan(), {
    evict: ['arena-2'],
    over: [],
    dropTier: false,
  });
});

void test('negative or fractional byte counts and caps, and a use() stamp that goes back, are refused with an AGENT FIX', () => {
  const budget = levels();
  assert.throws(
    () => budget.hold('ui', 'gpu', -1),
    /\[AGENT FIX\]: what ui holds on gpu is -1/,
  );
  assert.throws(
    () => budget.hold('ui', 'gpu', 1.5),
    /whole numbers, 0 or more/,
  );
  assert.throws(() => budget.use(['arena-1'], 3), /stamp 3 comes before 4/);
  assert.throws(
    () => createBudget({ ...CAPS, audio: -5 }),
    /\[AGENT FIX\]: the audio cap is -5/,
  );
});
