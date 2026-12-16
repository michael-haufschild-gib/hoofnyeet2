import assert from 'node:assert/strict';
import test from 'node:test';
import { machine, type MachineTable } from '../src/index.ts';

type Screen = 'title' | 'run' | 'paused' | 'results';
type Flow =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'end'; cleared: boolean }
  | { type: 'again' };

const TABLE: MachineTable<Screen, Flow> = {
  title: { start: 'run' },
  run: { pause: 'paused', end: (e) => (e.cleared ? 'results' : 'run') },
  paused: { resume: 'run' },
  results: { again: 'run' },
};

void test('a machine follows its table, ignores events a state has no row for, and lists its states in table order', () => {
  const flow = machine<Screen, Flow>('title', TABLE);
  assert.equal(flow.initial, 'title');
  assert.deepEqual(flow.states, ['title', 'run', 'paused', 'results']);
  assert.equal(flow.next('title', { type: 'start' }), 'run');
  assert.equal(flow.next('run', { type: 'pause' }), 'paused');
  assert.equal(flow.next('paused', { type: 'resume' }), 'run');
  assert.equal(flow.next('title', { type: 'pause' }), 'title');
  assert.equal(flow.next('results', { type: 'again' }), 'run');
});

void test('a guard picks the next state from the event, and returning the current state refuses the move', () => {
  const flow = machine<Screen, Flow>('title', TABLE);
  assert.equal(flow.next('run', { type: 'end', cleared: true }), 'results');
  assert.equal(flow.next('run', { type: 'end', cleared: false }), 'run');
});

void test('accepts tells which event types a state has a transition for, guards included', () => {
  const flow = machine<Screen, Flow>('title', TABLE);
  assert.equal(flow.accepts('run', 'end'), true);
  assert.equal(flow.accepts('run', 'start'), false);
  assert.equal(flow.accepts('paused', 'resume'), true);
});

void test('a table naming an unknown initial state, fixed target or guard result is refused with an AGENT FIX', () => {
  const loose = (table: object): MachineTable<Screen, Flow> => {
    const typed: MachineTable<Screen, Flow> = { ...TABLE };
    return Object.assign(typed, table);
  };
  assert.throws(
    () => machine('nowhere' as Screen, TABLE),
    /initial state names "nowhere"/,
  );
  assert.throws(
    () => machine<Screen, Flow>('title', loose({ paused: { resume: 'lost' } })),
    /paused --resume--> names "lost"/,
  );
  const guarded = machine<Screen, Flow>(
    'title',
    loose({ title: { start: () => 'void' } }),
  );
  assert.throws(
    () => guarded.next('title', { type: 'start' }),
    /\[AGENT FIX\]: machine title --start--> guard names "void"/,
  );
});

void test('a machine is frozen: its states and transitions cannot be changed after it is built', () => {
  const flow = machine<Screen, Flow>('title', TABLE);
  assert.equal(Object.isFrozen(flow), true);
  assert.equal(Object.isFrozen(flow.states), true);
});
