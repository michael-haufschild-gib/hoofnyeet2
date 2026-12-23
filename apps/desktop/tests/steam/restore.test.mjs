import assert from 'node:assert/strict';
import test from 'node:test';
import { restoreCampaignFeats } from '../../main/awards.mjs';

import { awardSave as text } from './award-save.mjs';
function achievement(apiName, unlocked = true) {
  return {
    apiName,
    displayName: 'Paste Maker',
    description: '',
    unlocked,
    unlockTime: 0,
  };
}

void test('a current account restores only exact unlocked IDs and keeps local grades, stamps, unknowns and the full checkpoint', () => {
  const feats = ['crown', 'stamp:farm', 'grade:farm:S', 'future'];
  const source = text({
    feats,
    runs: 2,
    coins: 3,
    tutorialDone: true,
    music: false,
    effects: true,
    daily: { day: '2026-12-21', score: 123 },
    run: { seed: 42, stop: 7, tally: { hits: 8, kills: 11 }, perks: [] },
  });
  const rows = [
    achievement('ACH_WAKE'),
    achievement('ACH_PASTE', false),
    achievement('ACH_MILLION'),
    achievement('ACH_WAKE'),
    achievement('ACH_NEW'),
    achievement('stamp:moon'),
    achievement('ACH_CROWN'),
  ];
  const restored = restoreCampaignFeats(source, rows, true);
  const expected = JSON.parse(source);
  expected.data.feats.push('wake', 'million');
  assert.deepEqual(JSON.parse(restored), expected);
  assert.equal(restoreCampaignFeats(restored, rows, true), restored);
  assert.equal(restoreCampaignFeats(source, rows, false), source);
  assert.equal(restoreCampaignFeats(source, rows, 1), source);
});

void test('unavailable, unknown, ambiguous or unauthenticated unlocks leave the exact startup text intact', () => {
  const source = '  ' + text({ feats: ['paste'] });
  const one = achievement('ACH_DEAN');
  for (const rows of [
    undefined,
    null,
    [],
    [achievement('ACH_PASTE')],
    [achievement('ACH_DEAN', false)],
    [achievement('ACH_GHOST')],
    [achievement('ach_dean')],
    [{ name: 'ACH_DEAN', unlocked: true }],
    [achievement('ACH_DEAN', 1)],
    [one, achievement('ACH_DEAN', false)],
  ])
    assert.equal(restoreCampaignFeats(source, rows, true), source);
  assert.equal(restoreCampaignFeats(source, [one]), source);
  for (const invalid of [
    null,
    '{',
    '{}',
    text({}, 21),
    text({}, 19),
    text({ best: -1 }),
    text({ feats: 'unknown' }),
    text({ feats: [false] }),
  ])
    assert.equal(restoreCampaignFeats(invalid, [one], true), invalid);
});

void test('restored feats fit the save cap together or none displace existing entries', () => {
  const feats = Array.from({ length: 179 }, (_, i) => 'old-' + i);
  const source = text({ feats });
  const rows = [achievement('ACH_FIFTY'), achievement('ACH_CARPAL')];
  assert.equal(restoreCampaignFeats(source, rows, true), source);
  const full = restoreCampaignFeats(source, rows.slice(0, 1), true);
  assert.deepEqual(JSON.parse(full).data.feats, [...feats, 'fifty']);
  assert.equal(restoreCampaignFeats(full, rows, true), full);
  const overflow = text({ feats: [...feats, 'overflow1', 'overflow2'] });
  assert.equal(restoreCampaignFeats(overflow, rows, true), overflow);
});
