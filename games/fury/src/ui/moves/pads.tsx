import type { PointerEvent } from 'react';
import type { FootFigure, FootPress } from '../../sim/footwork';
import type { useRehearsal } from './rehearse';
import {
  MOVE_CALLS,
  moveStrip,
  practiceMouse,
  practicePrompt,
  pressedSigns,
  type PracticeTurn,
} from './rehearsal';

type Key = FootPress['key'];
type Trial = ReturnType<typeof useRehearsal>;

const LABELS = {
  L: { pad: 'LB / L1', keys: 'A · F · ←', mouse: 'Left click' },
  P: { pad: 'LT / L2', keys: 'E · ↓', mouse: 'Click POWER' },
  S: { pad: 'A / ✕', keys: 'W · ↑', mouse: 'Wheel click' },
  R: { pad: 'RB / R1', keys: 'S · D · J · →', mouse: 'Right click' },
};

function pointer(
  event: PointerEvent<HTMLButtonElement>,
  button: Key,
  trial: Trial,
) {
  if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId);
  if (event.pointerType === 'mouse' || event.button !== 0) return;
  event.preventDefault();
  trial.down(event.pointerId, button, event.timeStamp);
}

function PracticePad({ button, trial }: { button: Key; trial: Trial }) {
  const { name, arrow } = MOVE_CALLS[button];
  return (
    <button
      type="button"
      data-kick={button}
      aria-label={name}
      onKeyDown={(event) => {
        if (event.repeat) event.preventDefault();
      }}
      onPointerDown={(event) => pointer(event, button, trial)}
      onPointerUp={(event) => trial.up(event.pointerId)}
      onPointerCancel={trial.reset}
      onMouseDown={(event) => {
        const key = practiceMouse(button, event.button);
        if (!key) return;
        event.preventDefault();
        trial.down('mouse' + event.button, key, event.timeStamp);
      }}
      onMouseUp={(event) => trial.up('mouse' + event.button)}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.detail !== 0) return;
        trial.down('activate', button, event.timeStamp);
        trial.up('activate');
      }}
    >
      <span>
        {arrow} {name}
      </span>
      <small className="fury-pad-only">{LABELS[button].pad}</small>
      <small className="fury-key-only">
        {LABELS[button].keys}
        <span> · {LABELS[button].mouse}</span>
      </small>
    </button>
  );
}

/** The left thumb takes HOOF and POWER, the right thumb takes SPECIAL and YEET. */
export function PracticePads({ trial }: { trial: Trial }) {
  return (
    <fieldset className="fury-drums" aria-label="Practice pads">
      <PracticePad button="L" trial={trial} />
      <PracticePad button="P" trial={trial} />
      <PracticePad button="S" trial={trial} />
      <PracticePad button="R" trial={trial} />
    </fieldset>
  );
}

function mark(round: PracticeTurn, first: number, end: number) {
  if (!('call' in round)) return undefined;
  const { kind, index } = round.call;
  if (kind === 'complete' || index >= end) return 'done';
  if (index < first) return undefined;
  return kind === 'next' ? 'next' : 'miss';
}

/** A playhead crosses the spaces, distinct from the examiner's next expected button. */
export function CountStrip({
  figure,
  round,
}: {
  figure: FootFigure;
  round: PracticeTurn;
}) {
  const strip = moveStrip(figure);
  const result = round.mode === 'play' ? round.call.kind : round.mode;
  const active = result === 'watch' || result === 'next';
  return (
    <>
      <ol className="fury-steps" aria-label="Move sequence">
        {strip.map(({ key, first: start, end }, slot) => {
          const actual = pressedSigns(round, start, end);
          return (
            <li
              key={slot}
              data-kick={key}
              data-mark={mark(round, start, end)}
              aria-current={
                active && round.mode !== 'ready' && round.slot === slot
                  ? 'step'
                  : undefined
              }
            >
              <small>{slot + 1}</small>
              <b aria-hidden="true">
                {key === '-'
                  ? '–'
                  : MOVE_CALLS[key].pads.map((pad) => (
                      <span key={pad} data-kick={pad}>
                        {MOVE_CALLS[pad].arrow}
                      </span>
                    ))}
              </b>
              <span className="fury-sr">{MOVE_CALLS[key].name}</span>
              <i data-pair={actual.length > 1 ? '' : undefined}>{actual}</i>
            </li>
          );
        })}
      </ol>
      <p
        className="fury-receipt"
        data-result={result}
        aria-live={active ? 'off' : 'polite'}
      >
        {practicePrompt(figure, round)}
      </p>
    </>
  );
}
