import assert from 'node:assert/strict';
import test from 'node:test';
import { Runner } from '../../../../packages/core/src/index';
import {
  FakePlatform,
  ManualClock,
} from '../../../../packages/testkit/src/index';
import { PracticeFingers } from '../../src/ui/moves/rehearsal';
import { bindPracticePad, FURY_INPUT, wireFuryPad } from '../../src/input';
import { type FuryAction, furySim } from '../../src/sim/def';

void test('both shoulders stamp independent kicks on one Fury tick and holding south stamps a single SPECIAL', () => {
  const { input } = new FakePlatform();
  const clock = new ManualClock(0);
  const applied: [number, FuryAction][] = [];
  const runner = new Runner(furySim, furySim.create({ seed: 11 }, []), {
    clock,
    log: {
      input: (tick, action) => applied.push([tick, action]),
      stepped: () => {},
    },
  });
  input.bind(FURY_INPUT);
  input.onAction((action, ms) => {
    const known = FURY_INPUT.chords?.pairs.find(
      (pair) => pair[2] === action,
    )?.[2];
    if (known) runner.input(known, ms);
    else if (
      action === 'L' ||
      action === 'R' ||
      action === 'sDown' ||
      action === 'sUp'
    )
      runner.input(action, ms);
  });
  input.samplePad([4, 5], 6);
  input.samplePad([4, 5, 0], 10);
  input.samplePad([4, 5, 0], 20);
  input.samplePad([4], 25);
  input.samplePad([4, 5], 30);
  clock.advance(0.04);
  runner.frame(() => {});
  assert.deepEqual(applied, [
    [1, 'L'],
    [1, { key: 'R', held: 'L' }],
    [2, 'sDown'],
    [3, 'sUp'],
    [4, 'R'],
  ]);
});

interface Sheet {
  activeElement: unknown;
  body: object;
  first?: Panel;
  querySelector: () => Panel | undefined;
}

function sheet(): Sheet {
  return {
    activeElement: null,
    body: {},
    querySelector() {
      return this.first;
    },
  };
}

/** Minimal DOM surface. Each screen replaces its own buttons, with nested native dialogs above. */
class Panel {
  readonly ownerDocument: Sheet;
  readonly isConnected = true;
  readonly dataset: Record<string, string> = {};
  readonly dialogs: Panel[] = [];
  readonly clicks: string[] = [];
  readonly buttons: ReturnType<Panel['button']>[] = [];
  readonly classList: Set<string> & { contains: (name: string) => boolean };

  constructor(doc: Sheet = sheet(), name = 'fury') {
    this.ownerDocument = doc;
    doc.first ??= this;
    const names = new Set([name]);
    this.classList = Object.assign(names, {
      contains: (kind: string) => names.has(kind),
    });
  }
  button(name: string, kind = '', visible = true) {
    const button = {
      name,
      kind,
      classList: { contains: (token: string) => kind === token },
      disabled: false,
      getClientRects: () => (visible ? [1] : []),
      focus: () => {
        this.ownerDocument.activeElement = button;
      },
      click: () => {
        this.clicks.push(name);
      },
    };
    return button;
  }
  add(...buttons: ReturnType<Panel['button']>[]) {
    this.buttons.push(...buttons);
  }
  contains(target: unknown): boolean {
    return (
      this.buttons.some((button) => button === target) ||
      this.dialogs.some((dialog) => dialog.contains(target))
    );
  }
  querySelector(query: string) {
    return (
      this.buttons.find(
        (button) =>
          'button.' + button.kind === query ||
          'button[data-kick="' + button.kind + '"]' === query,
      ) ?? null
    );
  }
  querySelectorAll(query: string) {
    if (query === 'dialog[open]') return this.dialogs;
    assert.equal(query, 'button:enabled');
    return this.buttons.filter((button) => !button.disabled);
  }
  mount(input: FakePlatform['input']) {
    return wireFuryPad(input, this as unknown as HTMLElement);
  }
}

void test('an optional award leaves unsteered A on the first perk and the D-pad can still ask for details', () => {
  const { input } = new FakePlatform();
  const page = new Panel();
  const ticket = page.button('Details', 'fury-unlock');
  page.add(
    ticket,
    page.button('Boots', 'fury-perk'),
    page.button('Glitter', 'fury-perk'),
  );
  page.mount(input);
  input.samplePad([0], 1);
  input.samplePad([15], 2);
  assert.equal(page.ownerDocument.activeElement, ticket);
  input.samplePad([0], 3);
  assert.deepEqual(page.clicks, ['Boots', 'Details']);
});

void test('a held title confirmation opens one guide, East backs out safely and Again never starts with a SPECIAL', () => {
  const { input } = new FakePlatform();
  const page = new Panel();
  page.add(page.button('Play', 'fury-play'));
  const guide = new Panel(page.ownerDocument, 'fury-controls');
  guide.add(
    guide.button('Replace', 'fury-play'),
    guide.button('Cancel', 'fury-back'),
  );
  const events: unknown[] = [];
  input.onAction((action) => events.push(action));
  page.mount(input);
  input.samplePad([0], 10);
  page.dialogs.push(guide);
  input.samplePad([0], 20);
  input.samplePad([0, 1], 30);
  input.samplePad([], 40);
  input.samplePad([0, 4], 50);
  assert.deepEqual(page.clicks, ['Play']);
  assert.deepEqual(guide.clicks, ['Cancel', 'Replace']);
  page.dialogs.length = 0;
  page.buttons.length = 0;
  input.bind(FURY_INPUT);
  input.samplePad([0, 4, 5], 60);
  page.add(page.button('Pause', 'fury-pause'));
  input.samplePad([0, 4, 5], 70);
  input.samplePad([], 80);
  input.samplePad([4, 5], 90);
  page.buttons.length = 0;
  input.bind({});
  input.samplePad([0], 100);
  page.add(page.button('Again', 'fury-play'));
  input.samplePad([0], 110);
  input.samplePad([], 120);
  input.samplePad([0], 130);
  page.buttons.length = 0;
  page.add(page.button('Pause', 'fury-pause'));
  input.bind(FURY_INPUT);
  input.samplePad([0], 140);
  input.samplePad([], 150);
  input.samplePad([0], 160);
  assert.deepEqual(page.clicks, ['Play', 'Again']);
  assert.deepEqual(events, ['L', { key: 'R', held: 'L' }, 'sDown']);
});

void test('Start takes the entire chord, waits through nested help and resumes even when Quit has focus', () => {
  const { input } = new FakePlatform();
  const page = new Panel();
  page.add(page.button('Pause', 'fury-pause'));
  const pause = new Panel(page.ownerDocument, 'fury-paused');
  const quit = pause.button('Quit');
  pause.add(pause.button('Resume', 'fury-play'), quit);
  const help = new Panel(page.ownerDocument, 'fury-controls');
  help.add(help.button('Back', 'fury-play'));
  const actions: unknown[] = [];
  input.bind(FURY_INPUT);
  input.onAction((action) => actions.push(action));
  page.mount(input);
  input.samplePad([9, 0, 4], 10);
  page.dialogs.push(pause);
  input.samplePad([9, 5], 20);
  input.samplePad([], 30);
  page.dialogs.push(help);
  input.samplePad([9], 40);
  input.samplePad([1, 5], 50);
  page.dialogs.pop();
  quit.focus();
  input.samplePad([9, 0], 60);
  assert.deepEqual(page.clicks, ['Pause']);
  assert.deepEqual(pause.clicks, ['Resume']);
  assert.deepEqual(help.clicks, ['Back']);
  assert.deepEqual(actions, []);
});

void test('D-pad moves once in menu order past hidden settings and disabled rerolls and never picks during navigation', () => {
  const { input } = new FakePlatform();
  const page = new Panel();
  const card = page.button('Card 1');
  const retired = page.button('Spent');
  retired.disabled = true;
  page.add(
    card,
    page.button('Hidden', '', false),
    retired,
    page.button('Reroll'),
  );
  page.mount(input);
  input.bind(FURY_INPUT);
  input.samplePad([13], 10);
  input.samplePad([13], 20);
  assert.equal(page.ownerDocument.activeElement, card);
  input.samplePad([15, 0], 30);
  input.samplePad([], 40);
  input.samplePad([0], 50);
  input.samplePad([12], 60);
  input.samplePad([0], 70);
  input.samplePad([14], 80);
  input.samplePad([0], 90);
  assert.deepEqual(page.clicks, ['Reroll', 'Card 1', 'Reroll']);
  assert.equal(page.dataset.kilnPad, '');
  input.gesture('click');
  assert.equal(page.dataset.kilnPad, '');
  input.gesture('keydown');
  assert.equal(page.dataset.kilnPad, undefined);
});

void test('two pages sharing one document answer only on the focused page and release focus styling on cleanup', () => {
  const a = new FakePlatform();
  const b = new FakePlatform();
  const first = new Panel();
  const second = new Panel(first.ownerDocument);
  first.add(first.button('First'));
  const next = second.button('Second');
  second.add(next);
  first.mount(a.input);
  const off = second.mount(b.input);
  function sample(buttons: number[]) {
    a.input.samplePad(buttons, 100);
    b.input.samplePad(buttons, 100);
  }
  sample([0]);
  sample([]);
  next.focus();
  sample([0]);
  off?.();
  sample([]);
  sample([0]);
  assert.deepEqual(first.clicks, ['First']);
  assert.deepEqual(second.clicks, ['Second']);
  assert.equal(second.dataset.kilnPad, undefined);
});

void test('the rehearsal controller takes A as SPECIAL on every rep and B as Back without moving focus or leaking a held trigger', () => {
  const { input } = new FakePlatform();
  const main = new Panel();
  main.add(main.button('Pause', 'fury-pause'));
  const floor = new Panel(main.ownerDocument, 'fury-studio');
  const special = floor.button('SPECIAL', 'S');
  const back = floor.button('Back', 'fury-back');
  const hoof = floor.button('HOOF', 'L');
  floor.add(back, hoof, special);
  const hands = new PracticeFingers();
  const kicked: unknown[] = [];
  const actual: string[] = [];
  input.bind(FURY_INPUT);
  input.onAction((action) => kicked.push(action));
  main.mount(input);
  main.dialogs.push(floor);
  const off = bindPracticePad(
    floor as unknown as HTMLDialogElement,
    (key, phase, contact, atMs) => {
      if (phase === 'down') {
        const note = hands.down(contact, key, atMs, 'pad');
        if (note) actual.push((note.held ?? '') + note.key);
      } else if (hands.up(contact)) actual.push('lift');
    },
  );
  back.focus();
  input.samplePad([0], 5);
  input.samplePad([], 10);
  input.samplePad([4, 5], 15);
  assert.equal(main.ownerDocument.activeElement, back);
  input.samplePad([], 20);
  input.samplePad([6], 25);
  input.samplePad([6, 5], 30);
  input.samplePad([], 35);
  input.samplePad([0, 6], 40);
  input.samplePad([], 45);
  input.samplePad([0], 50);
  input.samplePad([], 55);
  assert.deepEqual(actual, [
    'S',
    'lift',
    'L',
    'LR',
    'P',
    'PR',
    'S',
    'SP',
    'lift',
    'S',
    'lift',
  ]);
  hoof.focus();
  input.samplePad([5], 60);
  input.samplePad([], 65);
  assert.deepEqual(actual.slice(11), ['R']);
  assert.equal(main.ownerDocument.activeElement, hoof);
  input.samplePad([0], 70);
  assert.deepEqual(actual.slice(12), ['S']);
  assert.equal(main.ownerDocument.activeElement, hoof);
  input.samplePad([1, 6], 75);
  off();
  main.dialogs.pop();
  main.ownerDocument.activeElement = null;
  input.samplePad([6], 80);
  assert.deepEqual(floor.clicks, ['Back']);
  assert.deepEqual(kicked, []);
  assert.deepEqual(actual.slice(13), ['lift']);
  input.samplePad([], 85);
  input.samplePad([6], 90);
  assert.deepEqual(kicked, ['P']);
});
