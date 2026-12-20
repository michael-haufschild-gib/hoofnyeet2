import { createContext, useContext, type ComponentPropsWithRef } from 'react';
import type { FuryMenuSound } from '../../audio/menu';

/** The host lives across screens. A crash before it boots has no device to play through. */
export const ButtonAudio = createContext<FuryMenuSound | null>(null);

/** Native button activation gives touch, keyboard, mouse and readers a single answer. */
export function MenuButton({
  onClick,
  onKeyDown,
  ...props
}: Omit<ComponentPropsWithRef<'button'>, 'type'>) {
  const sound = useContext(ButtonAudio);
  return (
    <button
      {...props}
      type="button"
      onKeyDown={(event) => {
        // Enter can still be down when a new menu moves focus to its first action.
        if (event.repeat && (event.key === 'Enter' || event.key === ' '))
          event.preventDefault();
        else onKeyDown?.(event);
      }}
      onClick={(event) => {
        // WebKit leaves a clicked opener unfocused. Give the native dialog a return target.
        if (props['aria-haspopup'] === 'dialog')
          event.currentTarget.focus({ preventScroll: true });
        onClick?.(event);
        if (!event.defaultPrevented) sound?.press();
      }}
    />
  );
}
