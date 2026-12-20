import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { POWER_STOP } from '../games/fury/src/sim/types/footwork';
import { specialCost } from '../games/fury/src/sim/types/special';

void test('the browser listing quotes the opening and maximum SPECIAL price and the level POWER appears', () => {
  const html = readFileSync('index.html', 'utf8');
  const description =
    /<meta\s+name="description"\s+content="([^"]+)"/.exec(html)?.[1] ?? '';
  const price = specialCost(0) + '–' + specialCost(199) + ' kicks';
  assert.ok(description.includes(price), description);
  assert.ok(
    description.includes('POWER at level ' + (POWER_STOP + 1)),
    description,
  );
});
