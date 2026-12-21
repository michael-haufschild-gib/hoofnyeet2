import {
  type Json,
  signal,
  type LifecyclePort,
  type Visibility,
} from '@kiln/core';
import type { FixtureMount } from '../../../../testkit/src/index.ts';
import { holdShellControls, webPlatform } from '../../../src/index.ts';

const mount: FixtureMount = (root) => {
  const state = signal<Visibility>('visible');
  const lifecycle: LifecyclePort = {
    get visibility() {
      return state.get();
    },
    on: (listen) => state.subscribe(listen),
  };
  const release = holdShellControls(lifecycle);
  const page = webPlatform(root, { lifecycle });
  const keys: Json[] = [];
  page.input.bind({ keys: { KeyF: 'L' }, pause: ['Escape'] });
  page.input.onAction((action) => keys.push(action));
  const ticket = document.createElement('dialog');
  const picker = document.createElement('input');
  picker.type = 'number';
  picker.value = '129';
  const next = document.createElement('button');
  next.textContent = 'Up a level';
  next.onclick = () => picker.stepUp();
  ticket.append(picker, next);
  root.append(ticket);
  return {
    open: () => {
      ticket.showModal();
      picker.focus();
    },
    hide: () => state.set('hidden'),
    show: () => state.set('visible'),
    moves: () => keys,
    dispose: () => {
      release();
      page.dispose();
    },
  };
};
export default mount;
