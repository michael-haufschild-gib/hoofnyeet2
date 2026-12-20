import { useEffect, useState } from 'react';
import type { FramePort } from '../../../../../packages/core/src/index';

const FPS = 24;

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
    let previous = frames.now();
    let remainder = 0;
    return frames.onFrame((ms) => {
      remainder += Math.max(0, Math.min(0.2, (ms - previous) / 1000)) * FPS;
      previous = ms;
      const advance = Math.floor(remainder);
      if (advance === 0) return;
      remainder -= advance;
      setFrame((n) => n + advance);
    });
  }, [frames, running, finished]);
  return frame / FPS;
}
