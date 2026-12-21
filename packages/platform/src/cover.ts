import type { LifecyclePort } from '@kiln/core';

function holdDialog(modal: HTMLDialogElement) {
  const before = modal.getAttribute('closedby');
  const inert = modal.inert;
  modal.inert = true;
  modal.setAttribute('closedby', 'none');
  return () => {
    modal.inert = inert;
    if (before === null) modal.removeAttribute('closedby');
    else modal.setAttribute('closedby', before);
  };
}

// A modal window escapes its inert ancestors and can open during a device hold.
function coverDialogs(
  root: HTMLElement,
  dialogs: Map<HTMLDialogElement, () => void>,
) {
  for (const modal of root.querySelectorAll('dialog[open]')) {
    if (modal instanceof HTMLDialogElement && !dialogs.has(modal))
      dialogs.set(modal, holdDialog(modal));
  }
}

function holdOpen() {
  const root = document.body;
  const inert = root.inert;
  const dialogs = new Map<HTMLDialogElement, () => void>();
  const active = document.activeElement;
  // A number field still consumes a native arrow until the next style update.
  if (active instanceof HTMLElement) active.blur();
  const hold = () => coverDialogs(root, dialogs);
  const monitor = new MutationObserver(hold);
  const cancel = (event: Event) => {
    // Older webviews can still request modal dismissal while the app is covered.
    if (!(event.target instanceof HTMLDialogElement)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  };
  root.addEventListener('cancel', cancel, true);
  monitor.observe(root, {
    childList: true,
    subtree: true,
    attributeFilter: ['open'],
  });
  hold();
  root.inert = true;
  return () => {
    monitor.disconnect();
    root.removeEventListener('cancel', cancel, true);
    for (const unlock of dialogs.values()) unlock();
    root.inert = inert;
    if (active instanceof HTMLElement && active.isConnected)
      active.focus({ preventScroll: true });
  };
}

/** Block page controls while a native or embedded host covers a still-visible document. */
export function holdShellControls(lifecycle: LifecyclePort) {
  let unlock: (() => void) | undefined;
  const sync = () => {
    if (lifecycle.visibility === 'hidden') unlock ??= holdOpen();
    else {
      unlock?.();
      unlock = undefined;
    }
  };
  const off = lifecycle.on(sync);
  sync();
  return () => {
    off();
    unlock?.();
  };
}
