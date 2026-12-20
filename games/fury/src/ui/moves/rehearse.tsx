import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { Platform } from '../../../../../packages/platform/src/index';
import type { FootFigure, FootPress } from '../../sim/footwork';
import type { PracticeRoom } from '../../practice';
import type { practiceStep, practiceTempo } from './rotation';
import { MenuButton } from '../paper/button';
import { keyboardActions } from '../../input';
import { useKeyLayout } from '../keyboard/context';
import {
  PracticeFingers,
  practiceTick,
  advancePractice,
  finishPractice,
  earnedSide,
  practiceKey,
  practicePress,
  type PracticeTurn,
} from './rehearsal';

type Key = FootPress['key'];
const ready: PracticeTurn = { mode: 'ready' };

/** The selected routine and practice speed survive the trip from page to ring and back. */
export interface MoveLesson extends ReturnType<typeof practiceTempo> {
  figure: FootFigure;
  guide: ReturnType<typeof practiceStep>;
  changeSpeed: () => void;
  changeSource: () => void;
}

type Down = (contact: string | number, key: Key, ms: number) => void;

function keyboard(
  event: KeyboardEvent,
  down: Down,
  keys: ReturnType<typeof keyboardActions>,
) {
  if (
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.nativeEvent.isComposing
  )
    return;
  const key = practiceKey(event.code, keys);
  if (!key) return;
  event.preventDefault();
  if (!event.repeat) down(event.code, key, event.timeStamp);
}

type Change = (next: PracticeTurn) => void;
type Latest = RefObject<PracticeTurn>;

function useCount(
  frames: Platform['frames'],
  lesson: MoveLesson,
  round: PracticeTurn,
  latest: Latest,
  change: Change,
) {
  const { beat, figure } = lesson;
  const running =
    round.mode === 'solo' ||
    round.mode === 'watch' ||
    (round.mode === 'play' && round.call.kind === 'next');
  useEffect(() => {
    if (!running) return undefined;
    return frames.onFrame((ms) =>
      change(advancePractice(figure, latest.current, practiceTick(ms), beat)),
    );
  }, [beat, figure, frames, running, change, latest]);
}

function useKeys(
  lifecycle: Platform['lifecycle'],
  latest: Latest,
  change: Change,
) {
  const [held] = useState(() => new PracticeFingers());
  useEffect(
    () =>
      lifecycle.on((event) => {
        if (event !== 'hidden' && event !== 'pagehide' && event !== 'blur')
          return;
        held.clear();
        const round = latest.current;
        if (round.mode !== 'play' || round.call.kind !== 'complete')
          change(ready);
      }),
    [lifecycle, change, latest, held],
  );

  return held;
}

function useScore(
  room: PracticeRoom | null,
  lesson: MoveLesson,
  latest: Latest,
  change: Change,
  held: PracticeFingers,
): Down {
  const { figure, beat } = lesson;
  return (contact, key, ms) => {
    if (!room) return;
    const edge = held.down(contact, key, ms, beat);
    if (!edge) return;
    const take = practicePress(figure, latest.current, edge);
    if (take === latest.current) return;
    if (take.mode !== 'solo' && !earnedSide(figure, take)) room.press(key);
    change(take);
  };
}

/** Page time advances independently of a paused host. A controller may deliver both shoulders before React paints. */
export function useRehearsal(
  { frames, lifecycle }: Pick<Platform, 'frames' | 'lifecycle'>,
  lesson: MoveLesson,
  room: PracticeRoom | null,
) {
  const [round, set] = useState<PracticeTurn>(ready);
  const latest = useRef<PracticeTurn>(ready);
  const change = useCallback((next: PracticeTurn) => {
    if (latest.current === next) return;
    latest.current = next;
    set(next);
  }, []);
  useCount(frames, lesson, round, latest, change);
  const held = useKeys(lifecycle, latest, change);
  const down = useScore(room, lesson, latest, change, held);
  const layout = useKeyLayout(true);
  const keys = useMemo(() => keyboardActions(layout), [layout]);
  const reset = () => {
    held.clear();
    change(ready);
  };
  const up = (contact: string | number) => {
    if (held.up(contact)) change(finishPractice(latest.current));
  };
  return {
    round,
    down,
    reset,
    up,
    slow: lesson.slow,
    source: lesson.source,
    fast: lesson.fast,
    next: lesson.next,
    song: () => {
      reset();
      lesson.changeSource();
    },
    speed: () => {
      reset();
      lesson.changeSpeed();
    },
    demonstrate: () =>
      change(
        round.mode === 'watch'
          ? ready
          : { mode: 'watch', start: practiceTick(frames.now()), slot: 0 },
      ),
    onKeyDown: (event: KeyboardEvent) => keyboard(event, down, keys),
    onKeyUp: (event: KeyboardEvent) => {
      if (event.key === 'Meta') reset();
      else up(event.code);
    },
  };
}

function countLabel(next: MoveLesson['next']) {
  return next === 'Three' ? '3 in 2' : next;
}

/** The example shows the rhythm, never the payoff. A real press can take over immediately. */
export function PracticeTools({
  trial,
  children,
}: {
  trial: ReturnType<typeof useRehearsal>;
  children?: ReactNode;
}) {
  return (
    <div className="fury-move-tools">
      <MenuButton className="fury-watch" onClick={trial.demonstrate}>
        {trial.round.mode === 'watch' ? 'Stop' : 'Watch'}
      </MenuButton>
      <MenuButton aria-pressed={trial.slow} onClick={trial.speed}>
        Slow
      </MenuButton>
      {trial.source && (
        <MenuButton
          aria-pressed={trial.fast ? undefined : trial.source === 'Song'}
          onClick={trial.song}
        >
          {trial.fast ? countLabel(trial.next) : 'Song'}
        </MenuButton>
      )}
      {children}
    </div>
  );
}
