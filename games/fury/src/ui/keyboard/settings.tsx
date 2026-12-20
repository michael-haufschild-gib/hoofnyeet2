import {
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ContextType,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { FACTORY_KEYS, KEY_ROWS, sameKeyboard } from '../../save/keyboard';
import { MenuButton } from '../paper/button';
import { MOVE_CALLS } from '../moves/rehearsal';
import { KeyboardPage, spokenCap } from './context';
import { captureKey, type KeyEdit } from './edit';

type Page = NonNullable<ContextType<typeof KeyboardPage>>;

type SetEdit = Dispatch<SetStateAction<KeyEdit>>;

function Rows({ edit, change }: { edit: KeyEdit; change: SetEdit }) {
  const { keys } = edit;
  return (
    <div className="fury-key-rows">
      {KEY_ROWS.map((pad) => {
        const name = MOVE_CALLS[pad].name;
        return (
          <fieldset key={pad} data-move={name} aria-label={name}>
            <strong>{name}</strong>
            {keys[pad].map((key, index) => {
              const selected =
                edit.mode !== 'idle' &&
                edit.slot.pad === pad &&
                edit.slot.index === index;
              return (
                <MenuButton
                  key={index}
                  aria-label={name + ' key ' + spokenCap(key)}
                  aria-pressed={selected}
                  onClick={() =>
                    change({ mode: 'capture', slot: { pad, index }, keys })
                  }
                >
                  {key.label}
                </MenuButton>
              );
            })}
          </fieldset>
        );
      })}
    </div>
  );
}

function instruction(edit: KeyEdit) {
  if (edit.message) return edit.message;
  if (edit.mode === 'capture')
    return (
      'Press a key for ' + MOVE_CALLS[edit.slot.pad].name + '. Esc cancels.'
    );
  return 'Pick a key to replace. The first in each row appears in Moves.';
}

function useSheet(lifecycle: Page['lifecycle'], change: SetEdit) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    const leave = lifecycle.on((event) => {
      if (event === 'blur' || event === 'hidden' || event === 'pagehide')
        change((current) =>
          current.mode === 'idle'
            ? current
            : { mode: 'idle', keys: current.keys },
        );
    });
    return () => {
      leave();
      node?.close();
    };
  }, [lifecycle, change]);

  return dialog;
}

function listen(event: KeyboardEvent, edit: KeyEdit, change: SetEdit) {
  if (edit.mode !== 'capture') return;
  const picked = captureKey(edit, event.nativeEvent);
  if (!picked) return;
  if (event.code !== 'Tab') event.preventDefault();
  event.stopPropagation();
  change(picked);
}

function Sheet({
  page,
  close,
}: {
  page: Page;
  close: (local?: boolean) => void;
}) {
  const { keyboard } = page;
  const [edit, change] = useState<KeyEdit>(() => ({
    mode: 'idle',
    keys: keyboard.layout.get(),
  }));
  const dialog = useSheet(page.lifecycle, change);
  const back = () =>
    edit.mode === 'idle' ? close() : change({ mode: 'idle', keys: edit.keys });
  const save = () => {
    if (edit.mode === 'swap')
      return change({
        mode: 'idle',
        keys: edit.proposal,
        message: 'Keys swapped. Save to keep them.',
      });
    close(keyboard.save(edit.keys) !== 'ok');
  };
  return (
    <dialog
      ref={dialog}
      className="fury-controls fury-keyboard"
      aria-label="Keyboard settings"
      data-kiln-arrows=""
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        back();
      }}
      onKeyDownCapture={(event) => listen(event, edit, change)}
    >
      <div className="fury-poster">
        <h2>Keyboard settings</h2>
        <Rows edit={edit} change={change} />
        <output>{instruction(edit)}</output>
        <div className="fury-key-nav">
          <MenuButton onClick={back}>
            {edit.mode === 'swap' ? 'Cancel swap' : 'Cancel'}
          </MenuButton>
          <MenuButton
            disabled={
              edit.mode !== 'idle' || sameKeyboard(edit.keys, FACTORY_KEYS)
            }
            onClick={() =>
              change({
                mode: 'idle',
                keys: FACTORY_KEYS,
                message: 'Defaults restored. Save to keep them.',
              })
            }
          >
            Restore defaults
          </MenuButton>
          <MenuButton disabled={edit.mode === 'capture'} onClick={save}>
            {edit.mode === 'swap' ? 'Swap keys' : 'Save keys'}
          </MenuButton>
        </div>
        <MenuButton
          className="fury-back"
          aria-label="Close keyboard settings"
          onClick={() => close()}
        >
          ×
        </MenuButton>
      </div>
    </dialog>
  );
}

/** Only a title or paused poster opens the editor, while the arena is unbound. */
export function KeyboardSettings() {
  const page = useContext(KeyboardPage);
  const [mode, show] = useState<'closed' | 'open' | 'local'>('closed');
  if (!page) return null;
  return (
    <>
      <MenuButton
        className="fury-key-only fury-key-switch"
        aria-haspopup="dialog"
        onClick={() => show('open')}
      >
        Keyboard settings
      </MenuButton>
      {mode === 'open' && (
        <Sheet
          page={page}
          close={(local) => show(local ? 'local' : 'closed')}
        />
      )}
      {mode === 'local' && (
        <output>Couldn’t save. Keys work until this page closes.</output>
      )}
    </>
  );
}
