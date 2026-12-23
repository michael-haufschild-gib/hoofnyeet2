import assert from 'node:assert/strict';
import test from 'node:test';
import { FakePlatformInput } from '../../../../packages/testkit/src/index';
import type { PadScreen } from '../../../../packages/platform/src/index';
import { FuryKeyboard } from '../../src/keyboard';
import { bindFuryMenuPad, FURY_INPUT, wireFuryPad } from '../../src/input';

class Screens extends FakePlatformInput {
  changed: PadScreen = () => {
    throw new Error('No screen bound');
  };

  override onPad(screen: PadScreen) {
    this.changed = screen;
    return super.onPad(screen);
  }
}

function menuHarness() {
  const input = new Screens();
  const keyboard = new FuryKeyboard();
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
  wireFuryPad(input, menu, keyboard.pad);
  let stamp = 0;
  const sample = (...buttons: number[]) => input.samplePad(buttons, ++stamp);
  return { menu, dialogs, sample, commands, input, keyboard };
}

void test('the latest controller down owns the page until its unplug or a keyboard or touch takeover', () => {
  const { input, keyboard, menu, commands } = menuHarness();
  const { pad } = keyboard;
  const press = { atMs: 12, pressed: 16, released: 0, cancelled: false };
  const deck = { ...press, index: 0, legend: 'deck' } as const;
  const sony = { ...press, index: 1, legend: 'playstation' } as const;
  input.changed(16, 16, [{ ...deck, atMs: 14 }, sony]);
  assert.equal(pad.get(), 'deck');
  const lift = { pressed: 0, released: 16, atMs: 17 };
  input.changed(0, 0, [
    { ...deck, ...lift },
    { ...sony, ...lift },
  ]);
  assert.equal(pad.get(), 'deck');
  input.changed(16, 16, [{ ...sony, atMs: 20 }]);
  assert.equal(pad.get(), 'playstation');
  const unplug = { pressed: 0, released: 0, cancelled: true, atMs: 24 };
  input.changed(0, 0, [{ ...sony, ...lift, atMs: 22 }]);
  input.changed(0, 0, [{ ...deck, ...unplug }]);
  assert.equal(pad.get(), 'playstation');
  input.changed(0, 0, [{ ...sony, ...unplug }]);
  assert.equal(pad.get(), false);
  assert.equal(menu.dataset.kilnPad, undefined);
  input.changed(16, 16, [{ ...press, index: 1, atMs: 30 }]);
  assert.equal(pad.get(), 'standard');
  input.gesture('keydown');
  assert.equal(pad.get(), false);
  input.changed(16, 16, [{ ...deck, atMs: 31 }]);
  input.gesture('pointerdown');
  input.changed(0, 0, [{ ...deck, atMs: 32, pressed: 0, released: 16 }]);
  assert.equal(pad.get(), false);
  assert.deepEqual(commands, []);
});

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
