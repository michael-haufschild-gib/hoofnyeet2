import { useEffect, useState, type ComponentProps } from 'react';
import type { PreparedHost } from '../../../../../packages/host/src/index';
import { reloadNeeded } from '../../modules';
import { useLoadRetry } from '../fury-crash';
import { MenuButton } from '../paper/button';
import { TicketWindow } from '../start/gate';

// Keep the styles in the shell. A retried module import can skip a missing stylesheet.
import './book.css';
import './practice.css';
import './studio.css';

type Guide = typeof import('./handbook');
type Entry = ComponentProps<Guide['MovePages']>;

let manual: Guide | undefined;

/** Load on demand at the title or ahead of the first lesson at a fight's loading gate. */
export async function prepareMoveBook() {
  manual ??= await import('./handbook');
  return manual;
}

function MissingBook({
  host,
  retry,
}: {
  host: PreparedHost | null;
  retry: () => void;
}) {
  const { offline, label, button } = useLoadRetry(host, retry);
  return (
    <>
      <p role="alert">
        {offline
          ? 'Still offline. Your moves are safe.'
          : 'Couldn’t open the book. Your moves are safe.'}
      </p>
      <MenuButton className="fury-button fury-play" {...button}>
        {label}
      </MenuButton>
    </>
  );
}

function bookIssue(error: unknown) {
  return reloadNeeded(error) ? 'reload' : 'retry';
}

function useMoveBook() {
  const [book, show] = useState<Guide | 'retry' | 'reload' | null>(
    manual ?? null,
  );
  useEffect(() => {
    if (book) return undefined;
    let open = true;
    void prepareMoveBook()
      .catch(bookIssue)
      .then((state) => {
        if (open) show(state);
      });
    return () => {
      open = false;
    };
  }, [book]);
  return { book, retry: () => show(null) };
}

/** Carry one title request across retries. A prepared level opens straight to its chosen page. */
export function FuryMoves(props: Entry) {
  const { book, retry } = useMoveBook();
  if (book && typeof book === 'object') return <book.MovePages {...props} />;
  if (props.art) throw new Error('The fight did not prepare the move book.');
  return (
    <TicketWindow label="Move book" back={props.onBack}>
      <h2>Moves</h2>
      {book ? (
        <MissingBook
          host={book === 'reload' ? props.host : null}
          retry={retry}
        />
      ) : (
        <p>
          <output>Digging up the evidence…</output>
        </p>
      )}
    </TicketWindow>
  );
}
