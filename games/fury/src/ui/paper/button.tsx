import { createContext, useContext, type ComponentPropsWithRef } from 'react';
import type { FuryMenuSound } from '../../audio/menu';

/** The host lives across screens. A crash before it boots has no device to play through. */
export const ButtonAudio = createContext<FuryMenuSound | null>(null);

/** Native button activation gives touch, keyboard, mouse and readers a single answer. */
export function MenuButton({
  onClick,
  ...props
}: Omit<ComponentPropsWithRef<'button'>, 'type'>) {
  const sound = useContext(ButtonAudio);
  return (
    <button
      {...props}
      type="button"
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) sound?.press();
      }}
    />
  );
}
