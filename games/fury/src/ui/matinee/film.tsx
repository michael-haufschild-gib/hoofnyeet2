import { MenuButton } from '../paper/button';
import { useEffect, useState, type CSSProperties } from 'react';
import type { FramePort } from '../../../../../packages/core/src/index';
import { TitleGlyph } from '../fury-title-art';
import { Short } from './stage';
import { titleTake } from './take';

interface ReelProps {
  frames: FramePort;
  still: boolean;
  obscured: boolean;
}

const FPS = 24;

/** Keep the projector isolated so controls, focus, save and mixer never update with the cartoon. */
function useProjector(frames: FramePort, running: boolean) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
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
  }, [frames, running]);
  return frame;
}

/** The background follows a fraction of the actors' camera move. */
export function TitleFilm({ frames, still, obscured }: ReelProps) {
  const [paused, setPaused] = useState(still);
  const frame = useProjector(frames, !paused && !obscured);
  const cel = titleTake(frame / FPS);
  const { x, y, z } = cel.camera;
  const move: CSSProperties & { '--film-pan': string } = {
    '--film-pan': `translate(${(480 - x) / 56}%, ${(320 - y) / 36}%) scale(${1.01 + (z - 1) * 0.16})`,
  };
  return (
    <>
      <div className="fury-sundown" style={move} aria-hidden="true" />
      <div className="fury-film">
        <Short cel={cel} />
      </div>
      <MenuButton
        className="fury-projector"
        aria-label={paused ? 'Resume cartoon' : 'Pause cartoon'}
        title={paused ? 'Resume cartoon' : 'Pause cartoon'}
        onClick={() => setPaused(!paused)}
      >
        <TitleGlyph name={paused ? 'film' : 'pause'} />
      </MenuButton>
    </>
  );
}
