import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { standardRoute } from '../../sim/content/realms';
import { venueAt } from '../../sim/content/venues';
import { FREE_PLAY_LIMIT } from '../selection';
import { TitleGlyph } from '../fury-title-art';
import { MenuButton } from '../paper/button';
import { TicketWindow } from './gate';
import './free.css';

interface Entry {
  initial: number;
  desktop: boolean;
  back: () => void;
  play: (level: number) => void;
}

const TOUR = standardRoute();

function useLevelEntry(desktop: boolean) {
  const title = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!desktop) {
      title.current?.focus();
      return;
    }
    field.current?.focus();
    field.current?.select();
  }, [desktop]);
  const enter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!event.repeat) go.current?.click();
  };
  return { title, field, go, enter };
}

/** Leave the numeric keyboard tucked away on phones until someone taps the ticket. */
export function FreeGate({ initial, desktop, back, play }: Entry) {
  const [raw, write] = useState(String(initial));
  const { title, field, go, enter } = useLevelEntry(desktop);
  const level = Number(raw);
  const valid =
    Number.isInteger(level) && level >= 1 && level <= FREE_PLAY_LIMIT;
  const value = valid ? level : initial;
  return (
    <TicketWindow label="Free Play" back={back}>
      <h2 ref={title} tabIndex={-1}>
        Free Play
      </h2>
      <div className="fury-free-ticket">
        <label htmlFor="fury-level">Level</label>
        <div className="fury-free-dial">
          <MenuButton
            aria-label="Previous level"
            disabled={value === 1}
            onClick={() => write(String(value - 1))}
          >
            −
          </MenuButton>
          <input
            id="fury-level"
            type="number"
            ref={field}
            inputMode="numeric"
            enterKeyHint="go"
            min={1}
            max={FREE_PLAY_LIMIT}
            value={raw}
            aria-invalid={!valid}
            aria-describedby="fury-destination"
            onChange={(event) => write(event.currentTarget.value)}
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={enter}
          />
          <MenuButton
            aria-label="Next level"
            disabled={value === FREE_PLAY_LIMIT}
            onClick={() => write(String(value + 1))}
          >
            +
          </MenuButton>
        </div>
        <strong id="fury-destination" aria-live="polite">
          {valid
            ? venueAt(TOUR, level - 1).title
            : 'Pick a level from 1 to ' + FREE_PLAY_LIMIT}
        </strong>
        <div className="fury-free-track">
          <span>1</span>
          <input
            type="range"
            aria-label="Scrub levels"
            min={1}
            max={FREE_PLAY_LIMIT}
            value={value}
            onChange={(event) => write(event.currentTarget.value)}
            onKeyDown={enter}
          />
          <span>{FREE_PLAY_LIMIT}</span>
        </div>
      </div>
      <p className="fury-free-fine">
        Perks &amp; moves for your level. Nothing saved.
      </p>
      <MenuButton
        className="fury-button fury-free-go"
        ref={go}
        onClick={() => play(value)}
        disabled={!valid}
      >
        <TitleGlyph name="play" />
        {valid ? 'Play level ' + level : 'Choose a level'}
      </MenuButton>
    </TicketWindow>
  );
}
