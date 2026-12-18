import assert from 'node:assert/strict';
import test from 'node:test';
import { FakeKv } from '../../testkit/src/index.ts';
import { BOOT_SCHEMA, BootLog } from '../src/boot.ts';
import {
  type BootRecord,
  openBoot,
  planBoot,
  RESUME_POLICY,
  type ResumeToken,
} from '../src/index.ts';

const NOW = 1_000_000_000;
const token: ResumeToken = {
  game: 'metronome',
  rules: 1,
  payload: { seed: 7, level: 2 },
  atMs: NOW - 60_000,
};

void test('planBoot offers the token of a page that died mid-level within 30 minutes, counts the boot, and forces tier 3 on the second such boot in a row', () => {
  const rows: readonly [string, BootRecord, ReturnType<typeof planBoot>][] = [
    [
      'a first boot',
      BOOT_SCHEMA.fresh(),
      { offer: null, crashes: 0, tier3: false },
    ],
    [
      'a clean exit',
      { token, clean: true, crashes: 1 },
      { offer: null, crashes: 0, tier3: false },
    ],
    [
      'died once',
      { token, clean: false, crashes: 0 },
      { offer: token, crashes: 1, tier3: false },
    ],
    [
      'died twice running',
      { token, clean: false, crashes: 1 },
      { offer: token, crashes: 2, tier3: true },
    ],
    [
      'died a third time',
      { token, clean: false, crashes: 2 },
      { offer: token, crashes: 3, tier3: true },
    ],
    [
      'died over 30 minutes ago',
      {
        token: { ...token, atMs: NOW - RESUME_POLICY.offerMs },
        clean: false,
        crashes: 1,
      },
      { offer: null, crashes: 0, tier3: false },
    ],
    [
      'died with no level to offer',
      { token: null, clean: false, crashes: 1 },
      { offer: null, crashes: 0, tier3: false },
    ],
    [
      'a token from the future (the clock was set back)',
      { token: { ...token, atMs: NOW + 1 }, clean: false, crashes: 1 },
      { offer: null, crashes: 0, tier3: false },
    ],
  ];
  for (const [label, record, plan] of rows)
    assert.deepEqual(planBoot(record, NOW), plan, label);
});

void test('openBoot stores the counted crashes at once and leaves the record clean with no token, so a page closed before any level never counts as a crash', () => {
  const kv = new FakeKv({
    'kiln:boot': JSON.stringify({
      version: 1,
      data: { token, clean: false, crashes: 1 },
    }),
  });
  const boot = openBoot(kv, NOW);
  assert.deepEqual(boot.plan, { offer: token, crashes: 2, tier3: true });
  assert.deepEqual(new BootLog(kv).current, {
    token: null,
    clean: true,
    crashes: 2,
  });
  assert.deepEqual(openBoot(kv, NOW).plan, {
    offer: null,
    crashes: 0,
    tier3: false,
  });
});

void test('the boot record reads anything stored under kiln:boot without throwing: garbage, a wrong shape or a token with a bad field reads as no token', () => {
  const read = (text: string) =>
    new BootLog(new FakeKv({ 'kiln:boot': text })).current;
  const wrap = (data: unknown) => JSON.stringify({ version: 1, data });
  assert.deepEqual(
    [
      read('not json'),
      read(
        wrap({ token: { ...token, game: 'Fury' }, clean: false, crashes: 3 }),
      ),
      read(
        wrap({
          token: { ...token, payload: undefined, rules: '1' },
          clean: false,
          crashes: -2,
        }),
      ),
      read(wrap({ token, clean: 'yes', crashes: 1.7 })),
    ],
    [
      { token: null, clean: true, crashes: 0 },
      { token: null, clean: false, crashes: 3 },
      { token: null, clean: false, crashes: 0 },
      { token, clean: true, crashes: 1 },
    ],
  );
});
