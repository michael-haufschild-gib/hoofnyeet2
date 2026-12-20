import type { PointerEvent } from 'react';
import { FOOTWORK_BILL } from '../../content/footwork';
import { KEY_ROWS } from '../../save/keyboard';
import { useKeyLayout, useTouchLabels } from '../keyboard/context';
import {
  CHORD_MS,
  PRESS_MS,
  type FootFigure,
  type FootPress,
} from '../../sim/footwork';
import { moveReceipt } from './receipt';
import type { useRehearsal } from './rehearse';
import {
  MOVE_CALLS,
  actionSymbol,
  moveStrip,
  practiceMouse,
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

function cancel(event: PointerEvent<HTMLButtonElement>, trial: Trial) {
  if (event.pointerType !== 'mouse') return trial.cancel(event.pointerId);
  // Mouse buttons share one pointer but own separate physical contacts.
  for (const button of [0, 1, 2]) trial.cancel('mouse' + button);
}

function PracticePad({ button, trial }: { button: Key; trial: Trial }) {
  const { name } = MOVE_CALLS[button];
  const layout = useKeyLayout();
  const touch = useTouchLabels();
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
      onPointerCancel={(event) => cancel(event, trial)}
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
      <span>{touch ? name : actionSymbol(button, layout) + ' ' + name}</span>
      {!touch && (
        <>
          <small className="fury-pad-only">{LABELS[button].pad}</small>
          <small className="fury-key-only">
            {layout[button].map((k) => k.label).join(' · ')}
            <span> · {LABELS[button].mouse}</span>
          </small>
        </>
      )}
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

const PAD_CAPS = { L: 'LB', P: 'LT', S: 'A / ✕', R: 'RB' };

/** The same input window applies to the book, the practice floor and the live match. */
export function MoveTiming() {
  const layout = useKeyLayout();
  const touch = useTouchLabels();
  return (
    <div className="fury-move-timing">
      <p>
        Each tap gives you <b>{PRESS_MS} ms</b> for the next.
      </p>
      <p>
        Stacked pair? Tap both within <b>{CHORD_MS} ms</b>, either order.
      </p>
      {!touch && (
        <p className="fury-move-map">
          {KEY_ROWS.map((pad) => {
            const icon = actionSymbol(pad, layout);
            const label = layout[pad][0]?.label;
            return (
              <span key={pad}>
                {icon !== label ? icon + ' ' : ''}
                {MOVE_CALLS[pad].name}{' '}
                <kbd className="fury-key-only">{label}</kbd>
                <kbd className="fury-pad-only">{PAD_CAPS[pad]}</kbd>
              </span>
            );
          })}
        </p>
      )}
    </div>
  );
}

function mark(round: PracticeTurn, first: number, end: number) {
  if (!('call' in round)) return undefined;
  const { kind, index } = round.call;
  if (kind === 'complete' || index >= end) return 'done';
  if (index < first) return undefined;
  return kind === 'next' ? 'next' : 'miss';
}

function pairMark(actual: string, touch: boolean) {
  const paired = touch ? actual.includes('\n') : actual.length > 1;
  return paired ? '' : undefined;
}

/** Highlight the current box and print each physical press under its target. */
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
  const touch = useTouchLabels();
  const labels = touch ? 'touch' : layout;
  const result = round.mode === 'play' ? round.call.kind : round.mode;
  const active = result === 'watch' || result === 'next';
  const receipt = moveReceipt(figure, round, labels, intro, strip);
  return (
    <>
      <ol
        className="fury-steps"
        aria-label="Move sequence"
        data-thumbs={touch ? Math.ceil(strip.length / 2) : undefined}
      >
        {strip.map(({ key, first: start, end }, slot) => {
          const actual = pressedSigns(round, start, end, labels);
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
                {MOVE_CALLS[key].pads.map((pad) => (
                  <span key={pad} data-kick={pad}>
                    {actionSymbol(pad, labels)}
                  </span>
                ))}
              </b>
              <span className="fury-sr">{MOVE_CALLS[key].name}</span>
              <i data-pair={pairMark(actual, touch)}>{actual}</i>
            </li>
          );
        })}
      </ol>
      <p
        className="fury-receipt"
        data-result={result}
        aria-live={active ? 'off' : 'polite'}
      >
        {result === 'complete'
          ? receipt + ' ' + FOOTWORK_BILL[figure.code].payoff
          : receipt}
      </p>
    </>
  );
}
