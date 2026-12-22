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
import { MobileThermal, type ThermalBridge } from './thermal.ts';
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
type Motor = Pick<typeof Haptics, 'impact'> & {
  available(): Promise<{ supported: boolean }>;
};
const files = registerPlugin<ProfileFile>('FuryProfile');
const focus = registerPlugin<FocusDevice>('FuryFocus');
const thermal = registerPlugin<ThermalBridge>('FuryThermal');
const motor = registerPlugin<Motor>('FuryHaptics');

const styles = {
  light: ImpactStyle.Light,
  medium: ImpactStyle.Medium,
  heavy: ImpactStyle.Heavy,
};

async function motorState(): Promise<'supported' | 'none' | 'unknown'> {
  try {
    const capability = await motor.available();
    return capability?.supported === true ? 'supported' : 'none';
  } catch {
    return 'unknown';
  }
}

async function nativeImpact(android: boolean): Promise<Impact | null> {
  if (!Capacitor.isPluginAvailable('FuryHaptics')) return null;
  if (!android && !Capacitor.isPluginAvailable('Haptics')) return null;
  if ((await motorState()) !== 'supported') return null;
  const provider = android ? motor : Haptics;
  return (size) => provider.impact({ style: styles[size] });
}

function listenBack(life: MobileLife, back: MobileBack) {
  return App.addListener('backButton', () => {
    if (life.visibility === 'visible')
      void back.request().catch(() => back.cancel());
  });
}

async function observe(
  life: MobileLife,
  sound: MobileSound,
  heat: MobileThermal,
  listen: (h: PluginListenerHandle) => void,
) {
  if (Capacitor.isPluginAvailable('FuryThermal')) void heat.open(thermal);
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
  const heat = new MobileThermal();
  const listeners: PluginListenerHandle[] = [];
  let disposed = false;
  const listen = (handle: PluginListenerHandle) => {
    if (disposed) void handle.remove();
    else listeners.push(handle);
  };
  const close = async () => {
    disposed = true;
    sound.dispose();
    await Promise.allSettled([
      heat.close(),
      ...listeners.splice(0).map((handle) => handle.remove()),
    ]);
  };
  try {
    const [game, snapshot, impact] = await Promise.all([
      import('@game/fury'),
      files.load(),
      nativeImpact(os === 'android'),
      observe(life, sound, heat, listen),
    ]);
    const { generation, records } = snapshot;
    if (typeof generation !== 'string' || generation.length === 0)
      throw new Error('Missing profile identity.');
    const mirror = game.openFuryProfile(
      { commit: (job) => files.commit({ ...job, generation }) },
      records,
      'mobile',
    );
    const back = new MobileBack(mirror, () => App.minimizeApp());
    if (os === 'android') listen(await listenBack(life, back));
    const device = {
      thermal: heat.state,
      powerSaving: heat.powerSaving,
      life,
      sound,
      back,
      impact,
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
