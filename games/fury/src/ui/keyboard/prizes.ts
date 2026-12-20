import { useMemo, type KeyboardEvent } from 'react';
import { keyboardActions, steerFuryMenu } from '../../input';
import { useKeyLayout, useTouchLabels } from './context';

function reserved(event: KeyboardEvent<HTMLElement>) {
  return (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey
  );
}

/** Follow the same enabled controls as the directional pad. Leave native activation on a focused button alone. */
export function arrowMenu(event: KeyboardEvent<HTMLElement>) {
  if (reserved(event)) return;
  const { key, currentTarget } = event;
  if (key === 'ArrowRight' || key === 'ArrowDown') return step(event, 1);
  if (key === 'ArrowLeft' || key === 'ArrowUp') return step(event, -1);
  if (key === 'Enter' && event.target === currentTarget) step(event, 0);
}

function step(event: KeyboardEvent<HTMLElement>, direction: -1 | 0 | 1) {
  event.preventDefault();
  if (!event.repeat) steerFuryMenu(event.currentTarget, direction);
}

function ticketCode(event: KeyboardEvent<HTMLElement>) {
  if (/^Digit[1-4]$/u.test(event.code)) return event.code.slice(-1);
  if (/^Numpad[1-4]$/u.test(event.code) && event.key === event.code.slice(-1))
    return event.key;
  return undefined;
}

function takeCard(event: KeyboardEvent<HTMLElement>, digit: string) {
  const card =
    event.currentTarget.querySelectorAll<HTMLButtonElement>('button.fury-perk')[
      Number(digit) - 1
    ];
  if (!card) return;
  event.preventDefault();
  if (!event.repeat) card.click();
}

/** A number bound to a combat action must never pick loot as the fight ends. */
export function usePrizeKeys() {
  const layout = useKeyLayout(true);
  const touch = useTouchLabels();
  const bound = useMemo(() => keyboardActions(layout), [layout]);
  const shortcut = (index: number) =>
    touch || bound['Digit' + (index + 1)] ? undefined : String(index + 1);
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    const digit = ticketCode(event);
    if (!digit) return arrowMenu(event);
    if (!reserved(event) && !bound[event.code]) takeCard(event, digit);
  }
  return { keyDown, shortcut };
}
