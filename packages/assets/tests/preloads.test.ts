import assert from 'node:assert/strict';
import test from 'node:test';
import { refreshModulePreloads } from '../src/index.ts';

void test('manual recovery checks only missing scripts and styles in the current nested or root bundle', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  });
  const probes: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    probes.push(init.mode + ' ' + init.method + ' ' + url);
    return new Response(null, { status: 404 });
  });
  for (const href of [
    'https://unit.invalid/player/421/index.html?version=3#launch',
    'https://unit.invalid/',
    'capacitor://localhost/index.html',
  ]) {
    const location = new URL(href);
    const prefix = new URL('./assets/', location).href;
    const missing = prefix + 'player-12345678.js';
    const sheet = prefix + 'app-789abcd_.css';
    const files = [
      missing,
      sheet,
      missing,
      prefix + 'player.js',
      prefix + 'player-12345678.js?retry=1',
      'https://foreign.invalid/assets/player-12345678.js',
      new URL('/other/assets/player-12345678.js', location).href,
    ];
    if (location.search)
      files.push(location.origin + '/assets/root-12345678.js');
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        location,
        querySelectorAll: () => files.map((url) => ({ href: url })),
      },
    });
    probes.length = 0;
    assert.equal(await refreshModulePreloads(), true);
    assert.deepEqual(probes, [
      'same-origin HEAD ' + missing,
      'same-origin HEAD ' + sheet,
    ]);
  }
});
