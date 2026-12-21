import { createContext, useContext } from 'react';
import type { LifecyclePort } from '../../../../../packages/core/src/index';
import type { PlatformInput } from '../../../../../packages/platform/src/index';
import { useSignal } from '../../../../../packages/react/src/index';
import type { FuryKeyboard } from '../../keyboard';
import { FACTORY_KEYS, type BoundKey } from '../../save/keyboard';

/** One layout for the title, the first lesson, Practice, and every resumed run. */
export const KeyboardPage = createContext<{
  keyboard: FuryKeyboard;
  input: PlatformInput;
  mobile: boolean;
  lifecycle: LifecyclePort;
} | null>(null);

/** Even on the first keystroke after a controller, the reader of input needs the real keys. */
export function useKeyLayout(forInput = false) {
  const owner = useContext(KeyboardPage)?.keyboard;
  const keys = useSignal(owner?.layout ?? null);
  const pad = useSignal(owner?.pad ?? null);
  return !forInput && pad ? FACTORY_KEYS : (keys ?? FACTORY_KEYS);
}

/** A paired controller takes over the legends until the next direct tap. */
export function useTouchLabels() {
  const page = useContext(KeyboardPage);
  const pad = useSignal(page?.keyboard.pad ?? null);
  return page?.mobile === true && !pad;
}

/** A reader announcing punctuation may skip arrow symbols entirely. */
export function spokenCap({ code, label }: BoundKey) {
  if (code.startsWith('Arrow')) return code.slice(5).toLowerCase() + ' arrow';
  if (code.startsWith('Numpad')) return 'number pad ' + label.slice(1);
  return label;
}
