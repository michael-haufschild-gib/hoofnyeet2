import { MenuButton } from '../paper/button';
import {
  type CSSProperties,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { KeyboardPage } from '../keyboard/context';
import type { FramePort } from '../../../../../packages/core/src/index';
import { TitleGlyph, TitleHead } from '../fury-title-art';
import { titleBilling } from './billing';
import { Short } from './stage';
import { TitleReel } from './projector';
import { titleTake } from './take';

interface ReelProps {
  frames: FramePort;
  still: boolean;
  obscured: boolean;
  children: ReactNode;
}

/** The background follows a fraction of the actors' camera move. */
export function TitleFilm({ frames, still, obscured, children }: ReelProps) {
  const [paused, setPaused] = useState(still);
  const page = useContext(KeyboardPage);
  const input = page?.input;
  const life = page?.lifecycle;
  const stage = useRef<HTMLDivElement>(null);
  const [reel] = useState(() => new TitleReel());
  const [cel, draw] = useState(() => titleTake(0));
  useLayoutEffect(() => {
    if (paused || obscured) return undefined;
    const screen = stage.current?.closest('.fury-title') ?? null;
    return reel.play(frames, draw, screen, input, life);
  }, [frames, reel, paused, obscured, input, life]);
  const { x, y, z } = cel.camera;
  const move: CSSProperties & { '--film-pan': string } = {
    '--film-pan': `translate(${(480 - x) / 56}%, ${(320 - y) / 36}%) scale(${1.01 + (z - 1) * 0.16})`,
  };
  return (
    <>
      <TitleHead pose={titleBilling(cel)} />
      {children}
      <div className="fury-sundown" style={move} aria-hidden="true" />
      <div className="fury-film" ref={stage}>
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
