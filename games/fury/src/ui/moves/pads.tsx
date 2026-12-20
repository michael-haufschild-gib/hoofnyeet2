import type { PointerEvent } from 'react';
import { FACTORY_KEYS } from '../../save/keyboard';
import { useKeyLayout } from '../keyboard/context';
import type { FootFigure, FootPress } from '../../sim/footwork';
import type { useRehearsal } from './rehearse';
import {
  MOVE_CALLS,
  actionSymbol,
  moveStrip,
  practiceMouse,
  practicePrompt,
  pressedSigns,
  type PracticeTurn,
} from './rehearsal';

type Key = FootPress['key'];
type Trial = ReturnType<typeof useRehearsal>;

const LABELS = {
  L: { pad: 'LB / L1', mouse: 'Left click' },
  P: { pad: 'LT / L2', mouse: 'Click POWER' },
  S: { pad: 'A / ✕', mouse: 'Wheel click' },
  R: { pad: 'RB / R1', mouse: 'Right click' },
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
  const { name } = MOVE_CALLS[button];
  const layout = useKeyLayout();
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
        {actionSymbol(button, layout)} {name}
      </span>
      <small className="fury-pad-only">{LABELS[button].pad}</small>
      <small className="fury-key-only">
        {layout[button].map((k) => k.label).join(' · ')}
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

function prompt(
  figure: FootFigure,
  round: PracticeTurn,
  custom: boolean,
  intro?: string,
) {
  if (round.mode === 'ready' && intro) return intro;
  if (round.mode === 'ready' && custom)
    return 'Follow your keys. Tap stacked pairs together.';
  return practicePrompt(figure, round);
}

/** A playhead crosses the spaces, distinct from the examiner's next expected button. */
export function CountStrip({
  figure,
  round,
  intro,
}: {
  intro: string | undefined;
  figure: FootFigure;
  round: PracticeTurn;
}) {
  const strip = moveStrip(figure);
  const layout = useKeyLayout();
  const result = round.mode === 'play' ? round.call.kind : round.mode;
  const active = result === 'watch' || result === 'next';
  return (
    <>
      <ol className="fury-steps" aria-label="Move sequence">
        {strip.map(({ key, first: start, end }, slot) => {
          const actual = pressedSigns(round, start, end, layout);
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
                        {actionSymbol(pad, layout)}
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
        {prompt(figure, round, layout !== FACTORY_KEYS, intro)}
      </p>
    </>
  );
}
