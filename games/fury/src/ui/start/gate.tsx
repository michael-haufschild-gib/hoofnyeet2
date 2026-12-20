import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { TitleGlyph } from '../fury-title-art';
import { arrowMenu } from '../keyboard/prizes';
import { startStop, type FuryMode } from '../selection';
import { MenuButton } from '../paper/button';
import './start.css';

const STARTS = [
  ['fresh', 'From start', 'No perks. Two loaded hooves.'],
  ['challenge', 'Give me a challenge', 'Random perks. No warm-up.'],
  ['stroke', 'Give me a stroke', 'Random perks + POWER moves.'],
] as const;

interface GateProps {
  back: () => void;
  choose: (mode: FuryMode) => void;
}

/** Opening as a modal keeps focus off the title and gives Escape back to the opener. */
export function TicketWindow({
  back,
  label,
  children,
}: {
  back: () => void;
  label: 'Free Play' | 'New run';
  children: ReactNode;
}) {
  const gate = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = gate.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={gate}
      className="fury-start-gate"
      aria-label={label}
      data-kiln-arrows=""
      onKeyDown={label === 'New run' ? arrowMenu : undefined}
      onCancel={back}
    >
      <div className="fury-bookie">
        {children}
        <MenuButton className="fury-back" aria-label="Back" onClick={back}>
          ×
        </MenuButton>
      </div>
    </dialog>
  );
}

/** Each ticket commits to one starting line. Keep the old save until a real result. */
export function StartingGate({ back, choose }: GateProps) {
  return (
    <TicketWindow label="New run" back={back}>
      <h2>Pick your poison</h2>
      {STARTS.map(([mode, label, copy]) => {
        const level = startStop(mode) + 1;
        const id = 'fury-start-' + mode;
        return (
          <MenuButton
            key={mode}
            className="fury-admit"
            data-start={mode}
            aria-labelledby={id}
            aria-describedby={id + '-stub ' + id + '-terms'}
            onClick={() => choose(mode)}
          >
            <span className="fury-start-stub" id={id + '-stub'}>
              <span>Level</span>
              <strong>{String(level).padStart(2, '0')}</strong>
            </span>
            <span className="fury-ticket-copy">
              <b id={id}>{label}</b>
              <small id={id + '-terms'}>{copy}</small>
            </span>
            <TitleGlyph name="play" />
          </MenuButton>
        );
      })}
    </TicketWindow>
  );
}
