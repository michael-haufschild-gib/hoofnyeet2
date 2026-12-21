import { App } from '@capacitor/app';
import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { FuryServices } from '@game/fury';
import type {
  ProfileChange,
  ProfileRecord,
  ProfileWriter,
} from '@kiln/platform';
import { onDevice, type Impact } from './device.ts';
import { MobileSound, type FocusSnapshot, type OutputLease } from './focus.ts';
import { MobileBack, MobileLife } from './lifecycle.ts';

type ProfileFile = {
  load(): Promise<{ generation: string; records: ProfileRecord[] }>;
  commit(
    job: ProfileChange & { generation: string },
  ): ReturnType<ProfileWriter['commit']>;
};
type FocusDevice = OutputLease & {
  getState(): Promise<FocusSnapshot>;
  addListener(
    name: 'focusChange',
    hear: (value: FocusSnapshot) => void,
  ): Promise<PluginListenerHandle>;
};
const files = registerPlugin<ProfileFile>('FuryProfile');
const focus = registerPlugin<FocusDevice>('FuryFocus');

const styles = {
  light: ImpactStyle.Light,
  medium: ImpactStyle.Medium,
  heavy: ImpactStyle.Heavy,
};
const impact: Impact = (size) => Haptics.impact({ style: styles[size] });

async function observe(
  life: MobileLife,
  sound: MobileSound,
  listen: (h: PluginListenerHandle) => void,
) {
  listen(await App.addListener('appStateChange', life.state));
  listen(await focus.addListener('focusChange', sound.receive));
  await Promise.all([
    life.initial(() => App.getState()),
    focus.getState().then(sound.receive),
  ]);
}

function runtime() {
  const platform = Capacitor.getPlatform();
  const scheme = platform === 'ios' ? 'capacitor:' : 'https:';
  const local = location.protocol === scheme && location.host === 'localhost';
  if (!local || (platform !== 'ios' && platform !== 'android'))
    throw new Error('Expected the installed player.');
  return platform;
}

/** Register device signals before reading snapshots. The full profile resolves before the game owns a page. */
export async function openMobile() {
  const os = runtime();
  const life = new MobileLife();
  const sound = new MobileSound(focus, life.interrupt);
  const listeners: PluginListenerHandle[] = [];
  let disposed = false;
  const listen = (handle: PluginListenerHandle) => {
    if (disposed) void handle.remove();
    else listeners.push(handle);
  };
  const close = async () => {
    disposed = true;
    sound.dispose();
    await Promise.allSettled(
      listeners.splice(0).map((handle) => handle.remove()),
    );
  };
  try {
    const [game, snapshot] = await Promise.all([
      import('@game/fury'),
      files.load(),
      observe(life, sound, listen),
    ]);
    const { generation, records } = snapshot;
    if (typeof generation !== 'string' || generation.length === 0)
      throw new Error('Missing profile identity.');
    const mirror = game.openFuryProfile(
      { commit: (job) => files.commit({ ...job, generation }) },
      records,
    );
    const back = new MobileBack(mirror, () => App.minimizeApp());
    if (os === 'android')
      listen(
        await App.addListener('backButton', () => {
          if (life.visibility === 'visible')
            void back.request().catch(() => back.cancel());
        }),
      );
    const device = {
      life,
      sound,
      back,
      impact,
      haptics: Capacitor.isPluginAvailable('Haptics'),
    };
    const services: FuryServices = {
      createPlatform: (container) => onDevice(container, mirror, device),
      prefersReducedData: () => false,
      onSystemBack: back.subscribe,
      sound,
    };
    return { game, services, mirror, close };
  } catch (e) {
    await close();
    throw e;
  }
}
