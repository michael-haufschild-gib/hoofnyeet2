import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope } from '../src/index.ts';

/** A resource that writes its name to `freed` when it is released. */
function resource(
  freed: string[],
  label: string,
  how: 'dispose' | 'destroy' = 'dispose',
) {
  const free = () => {
    freed.push(label);
  };
  return how === 'dispose'
    ? { label, dispose: free }
    : { label, destroy: free };
}

void test('dispose frees children first, then resources and hooks newest first, each exactly once', () => {
  const freed: string[] = [];
  const page = createScope('page');
  page.own(resource(freed, 'atlas'));
  page.onDispose(() => freed.push('hook'));
  const game = page.child('game');
  game.own(resource(freed, 'music', 'destroy'));
  const level = game.child('level');
  level.own(resource(freed, 'backdrop'));
  page.own(resource(freed, 'font'));
  page.dispose();
  page.dispose();
  assert.deepEqual(freed, ['backdrop', 'music', 'font', 'hook', 'atlas']);
  assert.equal(level.disposed, true);
  assert.equal(level.name, 'page/game/level');
});

void test('children are disposed newest first, each subtree whole, before the parent frees its own', () => {
  const freed: string[] = [];
  const level = createScope('level');
  level.own(resource(freed, 'tiles'));
  const back = level.child('back');
  back.own(resource(freed, 'sky'));
  back.own(resource(freed, 'hills'));
  const front = level.child('front');
  front.own(resource(freed, 'pony'));
  front.child('fx').own(resource(freed, 'dust'));
  level.dispose();
  assert.deepEqual(freed, ['dust', 'pony', 'hills', 'sky', 'tiles']);
});

void test('live lists every resource still owned in the subtree and stops listing the resources of a child once that child is disposed', () => {
  const freed: string[] = [];
  const run = createScope('run');
  run.own(resource(freed, 'pony'));
  run.own({ dispose: () => {} });
  const level = run.child('level');
  level.own(resource(freed, 'sky'));
  run.onDispose(() => {});
  assert.deepEqual(run.live(), ['run:pony', 'run:resource', 'run/level:sky']);
  level.dispose();
  assert.deepEqual(run.live(), ['run:pony', 'run:resource']);
  for (let again = 0; again < 20; again += 1) run.child('level').dispose();
  assert.deepEqual(run.live(), ['run:pony', 'run:resource']);
});

void test('whatever reaches a disposed scope is freed at once: late resources, hooks and children', () => {
  const freed: string[] = [];
  const level = createScope('level');
  level.dispose();
  const late = level.own(resource(freed, 'late-load'));
  level.onDispose(() => freed.push('late-hook'));
  const child = level.child('fx');
  assert.equal(late.label, 'late-load');
  assert.deepEqual(freed, ['late-load', 'late-hook']);
  assert.equal(child.disposed, true);
  assert.deepEqual(level.live(), []);
});

void test('a cancelled hook does not run, and owning a resource twice is refused before it can be freed twice', () => {
  const freed: string[] = [];
  const scope = createScope('s');
  const cancel = scope.onDispose(() => freed.push('cancelled'));
  scope.onDispose(() => freed.push('kept'));
  cancel();
  const shared = resource(freed, 'shared');
  scope.own(shared);
  assert.throws(
    () => scope.own(shared),
    /\[AGENT FIX\]: scope s already owns this shared/,
  );
  scope.dispose();
  assert.deepEqual(freed, ['shared', 'kept']);
});

void test('every disposer runs even when some throw; one error is rethrown as is, several as an AggregateError', () => {
  const freed: string[] = [];
  const one = createScope('one');
  one.own(resource(freed, 'a'));
  one.onDispose(() => {
    throw new Error('hook broke');
  });
  one.own(resource(freed, 'b'));
  assert.throws(() => one.dispose(), /^Error: hook broke$/);
  assert.deepEqual(freed, ['b', 'a']);
  const many = createScope('many');
  many.child('x').onDispose(() => {
    throw new Error('child broke');
  });
  many.onDispose(() => {
    throw new Error('parent broke');
  });
  many.own(resource(freed, 'c'));
  assert.throws(
    () => many.dispose(),
    (error: unknown) =>
      error instanceof AggregateError &&
      error.errors.length === 2 &&
      /2 disposers of scope many threw/.test(error.message),
  );
  assert.deepEqual(freed, ['b', 'a', 'c']);
});
