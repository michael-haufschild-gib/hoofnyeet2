import { MenuButton } from '../paper/button';
import { useState, type CSSProperties } from 'react';
import type { FramePort } from '../../../../../packages/core/src/index';
import { TitleGlyph } from '../fury-title-art';
import { Short } from './stage';
import { useProjector } from './projector';
import { titleTake } from './take';

interface ReelProps {
  frames: FramePort;
  still: boolean;
  obscured: boolean;
}

/** The background follows a fraction of the actors' camera move. */
export function TitleFilm({ frames, still, obscured }: ReelProps) {
  const [paused, setPaused] = useState(still);
  const time = useProjector(frames, !paused && !obscured);
  const cel = titleTake(time);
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
