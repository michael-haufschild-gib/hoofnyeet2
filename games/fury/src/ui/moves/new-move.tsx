import { useLayoutEffect, useRef, useState } from 'react';
import type { PreparedHost } from '../../../../../packages/host/src/index';
import { FOOTWORK_BILL } from '../../content/footwork';
import type { FuryKit } from '../../game';
import { PRESS_MS, CHORD_MS, type FootFigure } from '../../sim/footwork';
import { commandRestTicks } from '../../sim/types/footwork';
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
  host: PreparedHost;
  kit: Pick<FuryKit, 'art' | 'audio'>;
  page: number;
  stop: number;
  figure: FootFigure;
  back: () => void;
}

function explanation(figure: FootFigure) {
  if (figure.beginner)
    return figure.side === -1
      ? 'HOOF twice. POWER, then SPECIAL.'
      : 'YEET twice. POWER, then SPECIAL.';
  if (figure.notes.some((n) => n.key.length > 1))
    return 'Stacked pair? Both within ' + CHORD_MS + ' ms.';
  return 'One button per box. Finish on SPECIAL.';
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
            Each next press within {PRESS_MS} ms.
          </p>
          <p className="fury-rest-note">
            Keeps your SPECIAL · Reuse after{' '}
            {Math.round(STEP * commandRestTicks(lesson.stop))}s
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

/** Open the new move directly in Practice and return to its award. */
export function NewMove(props: LessonProps) {
  const [mode, setMode] = useState<'fresh' | 'practice' | 'back'>('fresh');
  if (mode === 'practice')
    return (
      <FuryMoves
        host={props.host}
        audio={props.kit.audio}
        art={props.kit.art}
        earned={props.page}
        stop={props.stop}
        rehearsalAt={props.page - 1}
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
