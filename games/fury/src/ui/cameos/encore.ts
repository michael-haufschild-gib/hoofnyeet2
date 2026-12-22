// The mugshot's pin-up entrance has a separate, finite clock.
function loops(print: HTMLElement) {
  return print
    .getAnimations({ subtree: true })
    .filter((track) => track.effect?.getTiming().iterations === Infinity);
}

// The mugshot changes cells in steps. Rejoin it to the original nod on the
// next action without skipping any of the nod's motion.
function rejoinFace(photo: HTMLElement) {
  const [nod, face] = loops(photo);
  if (nod?.playState === 'paused' && face?.playState === 'running')
    face.currentTime = nod.currentTime;
}

// On a busy display, leave a late turn alone until the next wrap.
function canRest(lead: HTMLElement, turns: number) {
  if (turns < 3) return false;
  const [cue] = loops(lead);
  const phase = cue?.effect?.getComputedTiming().progress;
  return typeof phase === 'number' && (phase < 0.02 || phase > 0.98);
}

function resumePortrait(print: HTMLElement, lead: HTMLElement) {
  if (!print.hasAttribute('data-resting')) return;
  if (lead === print) rejoinFace(print);
  delete print.dataset.resting;
}

function watchTurns(
  print: HTMLElement,
  lead: HTMLElement,
  options: AddEventListenerOptions,
) {
  let turns = 0;
  const wake = () => {
    if (!turns) return;
    turns = 0;
    resumePortrait(print, lead);
  };
  const turn = (event: AnimationEvent) => {
    if (lead === print && event.animationName !== 'fury-fidget') return;
    if (event.type === 'animationstart') return wake();
    turns += 1;
    if (canRest(lead, turns)) print.dataset.resting = '';
  };
  lead.addEventListener('animationstart', turn, options);
  lead.addEventListener('animationiteration', turn, options);
  return wake;
}

/** Rest the accompanying gestures after three uninterrupted performances. */
export function watchPortrait(print: HTMLElement | null) {
  const room = print?.closest('.fury-results, .fury-perks, .fury-sheet');
  if (!print || !room) return undefined;
  const detail = print.querySelector<HTMLElement>('[data-accent]');
  const scope = new AbortController();
  const options = { signal: scope.signal, capture: true, passive: true };
  const wake = watchTurns(print, detail ?? print, options);
  // Pad navigation already moves focus. Never take over the room's controls.
  for (const kind of [
    'focusin',
    'keydown',
    'click',
    'pointerdown',
    'pointermove',
    'scroll',
  ])
    room.addEventListener(kind, wake, options);
  return () => scope.abort();
}
