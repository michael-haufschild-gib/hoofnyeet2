import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { defaultFurySave } from '../../src/save/save';
import { furySim, type FuryAction } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { optionsFor, planRun } from '../../src/ui/selection';
import { Banner } from '../../src/view/banner';
import { announceLevel, directShow } from '../../src/view/showrunner';
import { standsLayout } from '../controls/stand-fixture';
import { announcerStage } from '../support/announcer';
import { standStill } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';

const funeral = 'YOUR OWN BLOODY FUNERAL';
const reply = 'SWITCH TRICKS!';
const paid = 'CONTEMPT OF HOOF';
const steps = [4, 2, 1];

function entry(level: number, resting = false) {
  const save = defaultFurySave();
  const start = planRun({ freeLevel: level }, save, resting ? 71933 : 11);
  if (resting && start.resume) {
    start.resume.resting = [{ code: 'LLRR.LL', ticks: 902 }];
    save.run = start.resume;
    return furySim.create(optionsFor(planRun('continue', save), save), []);
  }
  return furySim.create(optionsFor(start, save), []);
}

function again(s: FuryState) {
  standStill(s);
  assert.equal(s.phase, 'dead');
  return furySim.create(
    { seed: s.seed, resume: s.checkpoint, retry: 'death' },
    [],
  );
}

function opening(t: TestContext, s: FuryState, stride: number) {
  const { show } = announcerStage();
  const layout = stride === 4 ? standsLayout(568, 320) : standsLayout(320, 568);
  const banner = (show.banner = new Banner());
  show.stage.layout = layout;
  t.after(() => {
    show.art.dispose();
    banner.view.destroy({ children: true });
  });
  announceLevel(show, s, true);
  const actions = new Map<number, FuryAction>();
  const cue = (first: number, leg: 'L' | 'R' = 'L') => {
    actions.set(first, leg);
    actions.set(first + 18, leg);
    actions.set(first + 36, 'P');
    actions.set(first + 54, 'sDown');
    actions.set(first + 60, 'sUp');
  };
  const heard: [number, string][] = [];
  const paint = (dt: number) => {
    banner.update(s, layout, dt);
    return posterLines(banner.view.children)
      .filter((line) => line.alpha > 0)
      .map((line) => line.text.replaceAll('\n', ' '));
  };
  const frames = new Map<number, string[]>();
  const until = (tick: number) => {
    while (s.step < tick && s.phase !== 'dead') {
      const button = actions.get(s.step + 1);
      const events: FuryEvent[] = [];
      furySim.step(s, button ? [button] : [], events);
      for (const ev of events) {
        if (ev.type === 'switchTricks' || ev.type === 'footwork')
          heard.push([s.step, ev.type]);
        if (ev.type === 'special' && ev.stage === 'fire')
          heard.push([s.step, ev.footwork?.code ?? ev.id]);
        if (
          ev.type === 'wave' ||
          ev.type === 'special' ||
          ev.type === 'switchTricks' ||
          ev.type === 'armed'
        )
          directShow(show, s, ev);
      }
      if (s.step % stride === 0) frames.set(s.step, paint(stride * STEP));
    }
  };
  const showing = (word: string) =>
    [...frames].flatMap(([tick, lines]) =>
      lines.includes(word) ? [tick] : [],
    );
  return { cue, until, showing, heard, frames, paint, show };
}

void test('a starter crossing the first story frame pays on time and leaves one full chapter after the performance', (t) => {
  letteringCanvas(t);
  for (const stride of steps) {
    const bill = opening(t, entry(37), stride);
    bill.cue(128);
    bill.until(720);
    assert.deepEqual(bill.heard, [
      [186, 'LLRR.LL'],
      [227, 'footwork'],
    ]);
    assert.equal(bill.showing(paid)[0], Math.ceil(186 / stride) * stride);
    const chapter = bill.showing(funeral);
    assert.ok((chapter[0] ?? 0) > 450);
    assert.ok(chapter.length * stride >= 215);
    assert.ok(chapter.length * stride <= 216 + stride);
    assert.equal(bill.frames.get(720)?.[0], 'OVERTIME');
  }
});

void test('a late chapter already on stage gets a fresh reading after an interruption but a finished joke stays finished', (t) => {
  letteringCanvas(t);
  for (const first of [166, 280]) {
    const bill = opening(t, entry(37), 4);
    bill.cue(first);
    bill.until(840);
    assert.equal(bill.showing(funeral)[0], 180);
    assert.equal(bill.showing(paid)[0], Math.ceil((first + 58) / 4) * 4);
    const replay = bill.showing(funeral).filter((tick) => tick > first + 58);
    assert.equal(replay.length, first === 166 ? 54 : 0);
  }
});

void test('a held final SPECIAL after GO keeps the returning Sun off the frame until the starter exits on Again', (t) => {
  letteringCanvas(t);
  for (const stride of steps) {
    const bill = opening(t, again(entry(37)), stride);
    bill.cue(434);
    bill.until(1010);
    assert.equal(bill.frames.get(484)?.[0], 'GO!');
    assert.deepEqual(bill.frames.get(488), []);
    assert.equal(bill.showing(paid)[0], 492);
    assert.ok((bill.showing(funeral)[0] ?? 0) >= 778);
    assert.ok(bill.showing(funeral).length * stride >= 215);
  }
});

void test('a rapid repeat answers once at the end of the paid title unless the other starter already took over', (t) => {
  letteringCanvas(t);
  for (const stride of steps) {
    for (const linked of [false, true]) {
      const bill = opening(t, entry(37), stride);
      bill.cue(68);
      bill.cue(158);
      if (linked) bill.cue(228, 'R');
      bill.until(644);
      assert.deepEqual(bill.heard.slice(0, 3), [
        [126, 'LLRR.LL'],
        [216, 'switchTricks'],
        [227, 'footwork'],
      ]);
      const payoff = 'SERVE THE SUMMONS. NAIL IT TO THE DEFENDANT.';
      assert.ok(bill.frames.get(276)?.includes(payoff));
      const answer = bill.showing(reply);
      if (linked) {
        assert.equal(
          bill.showing('BENCH PRESS')[0],
          Math.ceil(286 / stride) * stride,
        );
        assert.deepEqual(answer, []);
      } else {
        assert.equal(answer[0], stride === 1 ? 289 : 288);
        assert.equal(answer.length * stride, 120);
        assert.ok((bill.showing(funeral)[0] ?? 0) >= 412);
      }
    }
  }
});

void test('the next wave retires a postponed chapter without taking a boss cue or the verdict with it', (t) => {
  letteringCanvas(t);
  const s = entry(37);
  const bill = opening(t, s, 4);
  bill.cue(128);
  bill.until(420);
  s.phase = 'lull';
  s.wave = 1;
  assert.deepEqual(bill.paint(0.05), []);
  assert.deepEqual(bill.paint(0.05), []);
  s.phase = 'boss';
  directShow(bill.show, s, { type: 'rampart', stage: 'spill' });
  directShow(bill.show, s, { type: 'switchTricks', code: 'LLRR.LL', side: -1 });
  assert.deepEqual(bill.paint(0.15), ['INCOMING!']);
  assert.deepEqual(bill.paint(1), []);
  directShow(bill.show, s, { type: 'switchTricks', code: 'LLRR.LL', side: -1 });
  directShow(bill.show, s, { type: 'special', id: 'copter', stage: 'fire' });
  assert.equal(bill.paint(0.12)[0], 'MEAT COPTER');
  s.phase = 'clear';
  bill.show.banner.show({
    title: 'YEETED!',
    sub: 'LAST CALL',
    ink: bill.show.art.handbill('verdict'),
  });
  directShow(bill.show, s, { type: 'switchTricks', code: 'LLRR.LL', side: -1 });
  assert.deepEqual(bill.paint(1.1), ['LAST CALL']);
  assert.deepEqual(bill.paint(1), []);
});

void test('an unspent cooldown at Continue and Again answers on the first free draw and yields to the next paid move', (t) => {
  letteringCanvas(t);
  for (const stride of steps) {
    for (const retry of [false, true]) {
      const cold = entry(37, true);
      const bill = opening(t, retry ? again(cold) : cold, stride);
      const start = retry ? 428 : 68;
      bill.cue(start);
      bill.cue(start + 80, 'R');
      bill.until(start + 180);
      assert.deepEqual(bill.heard.slice(0, 2), [
        [start + 58, 'switchTricks'],
        [start + 138, 'LLRR.RR'],
      ]);
      const draw = Math.ceil((start + 58) / stride) * stride;
      assert.deepEqual(bill.frames.get(draw), [reply, 'GIVE THAT ONE A REST']);
      assert.equal(bill.showing(reply).length * stride, 80);
      assert.equal(bill.frames.get(draw + 80)?.[0], 'BENCH PRESS');
      assert.deepEqual(bill.showing(funeral), []);
    }
  }
});

void test('the same failed starter answers during a tin lesson without taking its instruction or queuing another reply', (t) => {
  letteringCanvas(t);
  const bill = opening(t, entry(25, true), 4);
  bill.cue(68);
  bill.until(312);
  assert.deepEqual(bill.frames.get(124), ['TIN HATS!', '×2? KICK TWICE!']);
  assert.deepEqual(bill.frames.get(128), [reply, '×2? KICK TWICE!']);
  assert.ok(bill.showing(reply).length * 4 >= 116);
  assert.equal(bill.frames.get(312)?.[0], 'YOU KILLED THE SUN');
});

void test('a late notice and an overtime opener wait for the pressed phrase without losing their first word', (t) => {
  letteringCanvas(t);
  for (const [level, line] of [
    [61, 'THE ORGAN BANK IS OPEN'],
    [109, 'SURPRISE FARM INSPECTION'],
    [133, funeral],
    [145, 'THEY’RE EVICTING YOUR ARSE'],
    [157, 'THE ORGAN BANK IS OPEN'],
    [195, 'THE SUN HAS HIRED A NOTARY'],
  ] as const) {
    const bill = opening(t, entry(level), 4);
    bill.cue(124);
    bill.until(600);
    assert.equal(bill.showing(paid)[0], 184);
    const first = bill.showing(line)[0] ?? 0;
    assert.ok(first > 450 && first < 500, level + ' at ' + first);
  }
});
