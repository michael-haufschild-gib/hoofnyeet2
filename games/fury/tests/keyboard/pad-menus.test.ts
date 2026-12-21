import assert from 'node:assert/strict';
import test from 'node:test';
import { FakePlatform } from '../../../../packages/testkit/src/index';
import { bindFuryMenuPad, FURY_INPUT, wireFuryPad } from '../../src/input';

function menuHarness() {
  const { input } = new FakePlatform();
  const dialogs: HTMLElement[] = [];
  const commands: string[] = [];
  const root = {
    isConnected: true,
    dataset: {},
    ownerDocument: { querySelector: (): object => root },
    closest: (): object => root,
    querySelector: () => null,
    querySelectorAll: () => dialogs,
  };
  const menu = root as unknown as HTMLElement;
  input.bind(FURY_INPUT);
  input.onAction(() => commands.push('combat'));
  wireFuryPad(input, menu);
  let stamp = 0;
  const sample = (...buttons: number[]) => input.samplePad(buttons, ++stamp);
  return { menu, dialogs, sample, commands };
}

void test('a perk tray takes Start only until its own cleanup and no held chord gets through to combat', () => {
  const { menu, sample, commands } = menuHarness();
  const bind = (name: string) =>
    bindFuryMenuPad(menu, { pause: () => commands.push(name) });
  const old = bind('old');
  const current = bind('pause');
  old?.();
  sample(9, 0, 4);
  sample(9, 0, 5);
  sample();
  current?.();
  sample(9);
  assert.deepEqual(commands, ['pause']);
});

void test('a Free Play direction wins over simultaneous A and the top dialog never pauses the page below', () => {
  const { menu, dialogs, sample, commands } = menuHarness();
  const gate = {
    classList: { contains: () => false },
    closest: (): object => gate,
  };
  const sheet = gate as unknown as HTMLElement;
  bindFuryMenuPad(menu, { pause: () => commands.push('pause') });
  bindFuryMenuPad(sheet, { dial: (by) => commands.push(String(by)) });
  dialogs.push(sheet);
  sample(9, 0);
  sample();
  sample(0, 15);
  sample(0);
  sample(4);
  sample(5);
  sample(12);
  sample(13);
  sample(14);
  sample(0);
  assert.deepEqual(commands, ['1', '-50', '50', '10', '-10', '-1', 'play']);
});
