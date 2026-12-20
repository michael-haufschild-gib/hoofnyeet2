import { useLayoutEffect, useRef, useState } from 'react';
import type { Host } from '../../../../../packages/host/src/index';
import { FOOTWORK_BILL } from '../../content/footwork';
import type { FuryKit } from '../../game';
import { TITLE_TRACK, trackBeat } from '../../sim/chart/music';
import type { FootFigure } from '../../sim/footwork';
import { COMMAND_REST_TICKS } from '../../sim/types/footwork';
import { STEP } from '../../sim/tuning';
import { arrowMenu } from '../keyboard/prizes';
import { MenuButton } from '../paper/button';
import { FuryMoves } from './book';
import { CountStrip } from './pads';
import { PowerReel } from './power-reel';
import { moveTargets } from './rehearsal';
import { ShoeSeal } from './seal';
import './new-move.css';

interface LessonProps {
  host: Host;
  kit: Pick<FuryKit, 'art' | 'audio'>;
  page: number;
  figure: FootFigure;
  back: () => void;
}

function explanation(figure: FootFigure) {
  if (figure.beginner)
    return figure.side === -1
      ? 'HOOF twice. POWER, then SPECIAL.'
      : 'YEET twice. POWER, then SPECIAL.';
  const rest = figure.notes.some((n, i) => n.slot !== i);
  const paired = figure.notes.some((n) => n.key.length > 1);
  if (paired && rest) return 'Tap pairs together. Leave dashes empty.';
  if (paired)
    return 'Tap stacked buttons together. Lift both before the next tap.';
  if (rest) return 'Leave each dash empty. Keep the rhythm.';
  return 'One button per box. Keep the rhythm.';
}

function LessonPage({
  lesson,
  practice,
  returning,
}: {
  lesson: LessonProps;
  practice: () => void;
  returning: boolean;
}) {
  const { host, kit, page, figure, back } = lesson;
  const ref = useRef<HTMLDialogElement>(null);
  const resume = useRef<HTMLButtonElement>(null);
  const learn = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const sheet = ref.current;
    sheet?.showModal();
    const entry = returning ? learn : resume;
    entry.current?.focus({ preventScroll: true });
    return () => sheet?.close();
  }, [returning]);
  const bill = FOOTWORK_BILL[figure.code];
  const targets = moveTargets(figure);
  return (
    <dialog
      ref={ref}
      className="fury-lesson"
      aria-labelledby="fury-new-move"
      data-kiln-arrows=""
      onKeyDown={arrowMenu}
      onCancel={(event) => {
        event.preventDefault();
        back();
      }}
    >
      <div className="fury-drill">
        <header>
          <ShoeSeal page={page} />
          <div>
            <p>New POWER</p>
            <h2 id="fury-new-move">{bill.name}</h2>
          </div>
        </header>
        <PowerReel
          earned={page}
          returning={returning}
          host={host}
          kit={kit}
          code={figure.code}
        />
        <section className="fury-sales">
          <strong aria-hidden="true">{targets.label}</strong>
          <span className="fury-sr">{targets.spoken}</span>
          <p>{bill.payoff}</p>
        </section>
        <section className="fury-phrase">
          <CountStrip
            figure={figure}
            round={{ mode: 'ready' }}
            intro={explanation(figure)}
          />
          <p className="fury-bank-note">
            Use Practice speed, even on fast songs.
          </p>
          <p className="fury-rest-note">
            Keeps your SPECIAL · Move rests{' '}
            {Math.round(STEP * COMMAND_REST_TICKS)}s
          </p>
        </section>
        <footer>
          <MenuButton ref={resume} className="fury-back" onClick={back}>
            Back
          </MenuButton>
          <MenuButton ref={learn} className="fury-learn" onClick={practice}>
            Practice
          </MenuButton>
        </footer>
      </div>
    </dialog>
  );
}

/** The same half-beat used by title Practice transfers into every fight. */
export function NewMove(props: LessonProps) {
  const [mode, setMode] = useState<'fresh' | 'practice' | 'back'>('fresh');
  if (mode === 'practice')
    return (
      <FuryMoves
        host={props.host}
        audio={props.kit.audio}
        art={props.kit.art}
        earned={props.page}
        rehearsalAt={props.page - 1}
        beat={trackBeat(TITLE_TRACK, 1)}
        onBack={() => setMode('back')}
      />
    );
  return (
    <LessonPage
      lesson={props}
      returning={mode === 'back'}
      practice={() => setMode('practice')}
    />
  );
}
