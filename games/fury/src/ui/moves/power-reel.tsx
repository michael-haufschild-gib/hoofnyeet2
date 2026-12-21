import { useLayoutEffect, useRef, useState } from 'react';
import type { PreparedHost } from '../../../../../packages/host/src/index';
import { FOOTWORK_BILL } from '../../content/footwork';
import type { FuryKit } from '../../game';
import { FOOTWORK, type FootCode } from '../../sim/footwork';
import { MenuButton } from '../paper/button';
import { usePracticeRoom } from './use-practice-room';
import './power-reel.css';

interface ReelProps {
  host: PreparedHost;
  kit: Pick<FuryKit, 'art' | 'audio'>;
  code: FootCode;
  earned: number;
  returning: boolean;
}

type Ticket = 'Play' | 'Stop' | 'Replay';

function useReel({ host, kit, code, earned, returning }: ReelProps) {
  const { room, retry } = usePracticeRoom({
    host,
    audio: kit.audio,
    art: kit.art,
    earned,
  });
  const screen = useRef<HTMLButtonElement>(null);
  const first = host.platform.caps.motion === 'reduced' ? 'Play' : 'Stop';
  const [label, choose] = useState<Ticket>(returning ? 'Replay' : first);
  const mark = FOOTWORK.find((move) => move.code === code);
  useLayoutEffect(() => {
    const node = screen.current;
    if (!node || !mark || typeof room === 'string') return undefined;
    const watching = label === 'Stop';
    if (watching) room.perform(mark.code, mark.side, () => choose('Replay'));
    const fit = () =>
      room.place(node.getBoundingClientRect(), watching ? undefined : mark);
    fit();
    const off = host.platform.viewport.subscribe(fit);
    // A short phone can scroll the ticket without changing the viewport.
    const sheet = node.closest('dialog');
    sheet?.addEventListener('scroll', fit, true);
    return () => {
      off();
      sheet?.removeEventListener('scroll', fit, true);
      room.stop();
    };
  }, [host, label, mark, room]);
  return { room, retry, screen, label, choose };
}

function Door({ retry, state }: { retry: () => void; state: string }) {
  return (
    <div className="fury-reel-door">
      {state === 'failed' ? (
        <MenuButton onClick={retry}>Retry preview</MenuButton>
      ) : (
        <output>
          {state === 'loading' ? 'Setting the stage…' : 'Preview unavailable'}
        </output>
      )}
    </div>
  );
}

/** The paused arena supplies its own canvas through a transparent window in the medal. */
export function PowerReel(props: ReelProps) {
  const { room, retry, screen, label, choose } = useReel(props);
  return (
    <div className="fury-power-reel">
      {typeof room !== 'string' ? (
        <MenuButton
          ref={screen}
          className="fury-reel-screen"
          aria-label={label + ' ' + FOOTWORK_BILL[props.code].name}
          onClick={(event) => {
            event.preventDefault();
            choose(label === 'Stop' ? 'Replay' : 'Stop');
          }}
        >
          <span data-playing={label === 'Stop' || undefined}>{label}</span>
        </MenuButton>
      ) : (
        <Door state={room} retry={retry} />
      )}
    </div>
  );
}
