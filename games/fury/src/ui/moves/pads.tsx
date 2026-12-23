import { useId, type PointerEvent } from 'react';
import { KEY_ROWS, mouseLabel } from '../../save/keyboard';
import { PAD_GUIDES } from '../../keyboard';
import { useKeyLayout, useTouchLabels } from '../keyboard/context';
import { padGlyph, usePadLegend } from '../keyboard/description';
import {
  CHORD_MS,
  PRESS_MS,
  type FootFigure,
  type FootPress,
} from '../../sim/footwork';
import { drillAdvice, moveReceipt, type drillCue } from './receipt';
import type { useRehearsal } from './rehearse';
import {
  MOVE_CALLS,
  actionSymbol,
  moveStrip,
  pressedSigns,
  type PracticeTurn,
} from './rehearsal';

type Key = FootPress['key'];
type Trial = ReturnType<typeof useRehearsal>;
type Cue = ReturnType<typeof drillCue>;

function pointer(
  event: PointerEvent<HTMLButtonElement>,
  button: Key,
  trial: Trial,
) {
  if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId);
  if (event.pointerType === 'mouse' || event.button !== 0) return;
  event.preventDefault();
  trial.down(event.pointerId, button, event.nativeEvent.timeStamp);
}

function PracticePad({
  button,
  trial,
  cue,
}: {
  button: Key;
  trial: Trial;
  cue: Cue;
}) {
  const { name } = MOVE_CALLS[button];
  const layout = useKeyLayout();
  const touch = useTouchLabels();
  const pad = usePadLegend();
  const description = useId();
  return (
    <button
      type="button"
      data-kick={button}
      data-cue={cue.key.includes(button) || undefined}
      aria-label={name}
      aria-describedby={pad ? description : undefined}
      onKeyDown={(event) => {
        if (event.repeat) event.preventDefault();
      }}
      onPointerDown={(event) => pointer(event, button, trial)}
      onPointerUp={(event) => trial.up(event.pointerId)}
      onPointerCancel={(event) => {
        if (event.pointerType !== 'mouse') trial.cancel(event.pointerId);
      }}
      onClick={(event) => {
        if (event.detail !== 0) return;
        trial.down('activate', button, event.nativeEvent.timeStamp);
        trial.up('activate');
      }}
    >
      <span>{name}</span>
      {pad ? (
        <>
          <small className="fury-pad-only" aria-hidden="true">
            {pad[button].cap}
          </small>
          <span id={description} hidden>
            {pad[button].spoken}
          </span>
        </>
      ) : (
        !touch && (
          <small className="fury-key-only">
            <span>{layout[button].map((k) => k.label).join(' · ')}</span>
            <span>{mouseLabel(layout.mouse[button])}</span>
          </small>
        )
      )}
    </button>
  );
}

/** The left thumb takes HOOF and POWER, the right thumb takes SPECIAL and YEET. */
export function PracticePads({ trial, cue }: { trial: Trial; cue: Cue }) {
  return (
    <fieldset className="fury-drums" aria-label="Practice pads">
      {KEY_ROWS.map((button) => (
        <PracticePad key={button} button={button} trial={trial} cue={cue} />
      ))}
    </fieldset>
  );
}

/** The same input window applies to the book, the practice floor and the live match. */
export function MoveTiming() {
  const layout = useKeyLayout();
  const touch = useTouchLabels();
  const controller = usePadLegend();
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
                {!controller && icon !== label ? icon + ' ' : ''}
                {MOVE_CALLS[pad].name}{' '}
                {controller ? (
                  <kbd>
                    {padGlyph(
                      pad === 'S' ? controller.S.cap : controller[pad].short,
                      controller[pad].spoken,
                      'fury-pad-only',
                    )}
                  </kbd>
                ) : (
                  <kbd className="fury-key-only">{label}</kbd>
                )}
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

function Direction({
  round,
  text,
  cue,
}: {
  round: PracticeTurn;
  text: string;
  cue: Cue | undefined;
}) {
  const result = round.mode === 'play' ? round.call.kind : round.mode;
  const silent = result === 'watch' || result === 'next' || result === 'solo';
  return (
    <p
      className="fury-receipt"
      data-result={result}
      aria-live={silent ? 'off' : 'polite'}
      aria-atomic="true"
    >
      {cue && <strong>{cue.prompt}</strong>}
      <span>{text}</span>
    </p>
  );
}

function boxSymbols(
  key: keyof typeof MOVE_CALLS,
  signs: Parameters<typeof actionSymbol>[1],
  buttons: ReturnType<typeof usePadLegend>,
) {
  const { pads, name } = MOVE_CALLS[key];
  return (
    <>
      <b aria-hidden="true">
        {pads.map((pad) => (
          <span key={pad} data-kick={pad}>
            {buttons ? buttons[pad].short : actionSymbol(pad, signs)}
          </span>
        ))}
      </b>
      <span className="fury-sr">
        {buttons
          ? pads
              .map((pad) => {
                const cap = buttons[pad];
                const keyName =
                  buttons === PAD_GUIDES.standard ? cap.short : cap.spoken;
                return MOVE_CALLS[pad].name + ' on ' + keyName;
              })
              .join(' and ')
          : name}
      </span>
    </>
  );
}

// For an unidentified controller, Practice calls the action instead of guessing a button marking.
function useScoreButtons(cue: Cue | undefined) {
  const pad = usePadLegend();
  return cue && pad === PAD_GUIDES.standard ? null : pad;
}

/** The score stays on its chosen page. The lit box and the playable pads share one instruction. */
export function CountStrip({
  figure,
  round,
  intro,
  cue,
}: {
  intro?: string | undefined;
  figure: FootFigure;
  round: PracticeTurn;
  cue?: Cue;
}) {
  const strip = moveStrip(figure);
  const layout = useKeyLayout();
  const touch = useTouchLabels();
  const buttons = useScoreButtons(cue);
  const labels = touch ? 'touch' : layout;
  const active = round.mode === 'watch' ? round.slot : cue?.slot;
  const signs = cue ? 'touch' : labels;
  const advice = buttons ? 'touch' : labels;
  const receipt = cue
    ? drillAdvice(figure, round, labels)
    : moveReceipt(figure, round, advice, intro, strip);
  return (
    <>
      <ol
        className="fury-steps"
        aria-label="Move sequence"
        data-thumbs={
          signs === 'touch' ? Math.ceil(strip.length / 2) : undefined
        }
      >
        {strip.map(({ key, first: start, end }, slot) => {
          const actual = pressedSigns(round, start, end, advice);
          return (
            <li
              key={slot}
              data-kick={key}
              data-mark={mark(round, start, end)}
              aria-current={active === slot ? 'step' : undefined}
            >
              <small>{slot + 1}</small>
              {boxSymbols(key, signs, buttons)}
              {actual && (
                <span className="fury-sr">
                  Pressed <i>{actual}</i>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <Direction round={round} text={receipt} cue={cue} />
    </>
  );
}
