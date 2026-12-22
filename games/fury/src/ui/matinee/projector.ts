import { useEffect, useState } from 'react';
import type {
  FramePort,
  InputPort,
  LifecyclePort,
} from '../../../../../packages/core/src/index';
import { REEL, titleTake, type CartoonCel } from './take';

const FPS = 24;
const TICKET = REEL * FPS;
const BILL = 3 * TICKET;

function project(frames: FramePort, expose: (advance: number) => void) {
  let previous = frames.now();
  let remainder = 0;
  return frames.onFrame((ms) => {
    remainder += Math.max(0, Math.min(0.2, (ms - previous) / 1000)) * FPS;
    previous = ms;
    const advance = Math.floor(remainder);
    if (advance === 0) return;
    remainder -= advance;
    expose(advance);
  });
}

/** Keep the projector isolated so controls, focus, save and mixer never update with the cartoon. */
export function useProjector(
  frames: FramePort,
  running: boolean,
  from = 0,
  end?: number,
) {
  const [frame, setFrame] = useState(() => Math.floor(from * FPS + 1e-7));
  const finished = end !== undefined && frame >= end * FPS;
  useEffect(() => {
    if (!running || finished) return undefined;
    return project(frames, (advance) => setFrame((n) => n + advance));
  }, [frames, running, finished]);
  return frame / FPS;
}

// A second look at the next set of teeth. Only the lids, ears and gaze
// move between tickets. The clock starts again from the same drawing.
const LOOKS = [
  [1600, 0.5, 0],
  [1642, 1, 0],
  [1725, 0.5, 1],
  [1767, 0, 1],
  [3080, 0, 0.5],
  [3122, 0, 0],
  [9570, 0, 0.5],
  [9612, 0, 1],
  [9904, 0.5, 1],
  [9946, 1, 1],
  [10029, 0.5, 0],
  [10071, 0, 0],
  [17250, 0.5, 0],
  [17292, 1, 0],
  [17375, 0.5, 1],
  [17417, 0, 1],
  [20125, 0, 0.5],
  [20167, 0, 0],
] as const;

type Draw = (cel: CartoonCel) => void;

function intermission(
  frames: FramePort,
  home: CartoonCel,
  draw: Draw,
  roll: () => void,
) {
  const start = frames.now();
  const end = (BILL * 1000) / FPS;
  let timer: ReturnType<typeof setTimeout>;
  let index = 0;
  function look() {
    const elapsed = frames.now() - start;
    if (elapsed >= end) return roll();
    let pose: (typeof LOOKS)[number] | undefined;
    let next = LOOKS[index];
    while (next && next[0] <= elapsed) {
      pose = next;
      next = LOOKS[++index];
    }
    if (pose) {
      const [, lid, glance] = pose;
      draw({ ...home, pony: { ...home.pony, lid, glance } });
    }
    timer = setTimeout(look, Math.ceil((next?.[0] ?? end) - elapsed));
  }
  look();
  return () => clearTimeout(timer);
}

type Gestures = Pick<InputPort<unknown>, 'onGesture'>;

function watchScreen(
  screen: EventTarget | null,
  resume: () => void,
  suspend: () => void,
  input?: Gestures,
  life?: LifecyclePort,
) {
  const wake = () => {
    if (life?.visibility !== 'hidden') resume();
  };
  const offLife = life?.on((event) => {
    if (event === 'blur') return;
    suspend();
    if (event !== 'pagehide') wake();
  });
  const offGesture = input?.onGesture(wake);
  // Pad navigation moves focus or clicks a button without a trusted gesture.
  screen?.addEventListener('focusin', wake, { capture: true });
  screen?.addEventListener('click', wake, { capture: true });
  wake();
  return () => {
    suspend();
    offGesture?.();
    offLife?.();
    screen?.removeEventListener('click', wake, { capture: true });
    screen?.removeEventListener('focusin', wake, { capture: true });
  };
}

/** Retain the last exposure across a manual pause or an obscuring dialog. */
export class TitleReel {
  private frame = 0;

  /** The opening shows all three contestants. An unattended encore plays one whole ticket. */
  play(
    frames: FramePort,
    draw: Draw,
    screen: EventTarget | null,
    input?: Gestures,
    life?: LifecyclePort,
  ) {
    let through = 0;
    let stop: (() => void) | undefined;

    const expose = (advance: number) => {
      const next = this.frame + advance;
      if (frames.holding && next >= through) through += TICKET;
      this.frame = Math.min(next, through);
      const cel = titleTake(this.frame / FPS);
      draw(cel);
      if (this.frame !== through) return;
      stop?.();
      stop = intermission(frames, cel, draw, () => {
        through += TICKET;
        roll();
      });
    };
    const roll = () => {
      stop?.();
      stop = project(frames, expose);
    };
    const resume = () => {
      const resting = this.frame === through;
      through = Math.ceil(this.frame / TICKET) * TICKET + BILL;
      if (resting || !stop) roll();
    };
    const suspend = () => {
      stop?.();
      stop = undefined;
    };
    return watchScreen(screen, resume, suspend, input, life);
  }
}
