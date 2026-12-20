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
import {
  FACTORY_KEYS,
  KEY_ROWS,
  MOUSE_MENU,
  mouseLabel,
  sameKeyboard,
} from '../../save/keyboard';
import { MenuButton } from '../paper/button';
import { MOVE_CALLS } from '../moves/rehearsal';
import { KeyboardPage, spokenCap } from './context';
import { chooseMouse, captureKey, type KeyEdit } from './edit';

type Page = NonNullable<ContextType<typeof KeyboardPage>>;

type SetEdit = Dispatch<SetStateAction<KeyEdit>>;

interface RowProps {
  edit: KeyEdit;
  change: SetEdit;
  power: boolean;
}

function MouseChoice({
  edit,
  change,
  power,
  pad,
}: RowProps & { pad: (typeof KEY_ROWS)[number] }) {
  const value = edit.keys.mouse[pad];
  const pick = (next: unknown) =>
    change(chooseMouse(edit.keys, pad, next, power));
  return (
    <select
      aria-label={MOVE_CALLS[pad].name + ' mouse'}
      value={value}
      onChange={(event) => {
        const chosen = event.currentTarget.value;
        pick(chosen === 'wheel' ? chosen : Number(chosen));
      }}
      onMouseDown={(event) => {
        if (event.button < 3) return;
        event.preventDefault();
        pick(event.button);
      }}
      onMouseUp={(event) => {
        if (event.button >= 3) event.preventDefault();
      }}
      onAuxClick={(event) => event.preventDefault()}
    >
      {MOUSE_MENU.map((button) => (
        <option key={button} value={button}>
          {mouseLabel(button)}
        </option>
      ))}
      {typeof value === 'number' && value > 4 && (
        <option value={value}>{mouseLabel(value)}</option>
      )}
    </select>
  );
}

function Rows({ edit, change, power }: RowProps) {
  const { keys } = edit;
  return (
    <div className="fury-key-rows">
      {KEY_ROWS.filter((pad) => power || pad !== 'P').map((pad) => {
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
            <MouseChoice pad={pad} edit={edit} power={power} change={change} />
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
  return 'Pick a key or mouse control. Press extra buttons over the mouse menu.';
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

function listen(
  event: KeyboardEvent,
  edit: KeyEdit,
  change: SetEdit,
  power: boolean,
) {
  if (edit.mode !== 'capture') return;
  const picked = captureKey(edit, event.nativeEvent, power);
  if (!picked) return;
  if (event.code !== 'Tab') event.preventDefault();
  event.stopPropagation();
  change(picked);
}

function Sheet({
  page,
  power,
  close,
}: {
  page: Page;
  power: boolean;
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
        message: 'Swapped. Save to keep your changes.',
      });
    close(keyboard.save(edit.keys) !== 'ok');
  };
  return (
    <dialog
      ref={dialog}
      className="fury-controls fury-keyboard"
      aria-label="Keyboard & mouse"
      data-kiln-arrows=""
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        back();
      }}
      onKeyDownCapture={(event) => listen(event, edit, change, power)}
    >
      <div className="fury-poster">
        <h2>Keyboard & mouse</h2>
        <Rows power={power} edit={edit} change={change} />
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
            {edit.mode === 'swap' ? 'Swap' : 'Save controls'}
          </MenuButton>
        </div>
        <MenuButton
          className="fury-back"
          aria-label="Close settings"
          onClick={() => close()}
        >
          ×
        </MenuButton>
      </div>
    </dialog>
  );
}

/** Only a title or paused poster opens the editor, while the arena is unbound. */
export function KeyboardSettings({ power }: { power: boolean }) {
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
        Keyboard & mouse
      </MenuButton>
      {mode === 'open' && (
        <Sheet
          page={page}
          power={power}
          close={(local) => show(local ? 'local' : 'closed')}
        />
      )}
      {mode === 'local' && (
        <output>Couldn’t save. Controls work until this page closes.</output>
      )}
    </>
  );
}
