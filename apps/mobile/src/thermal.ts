import type { PluginListenerHandle } from '@capacitor/core';
import { signal, type ThermalState } from '@kiln/core';

type Reading = { sequence: number; state: ThermalState; saving: boolean };

/** Native owns foreground registration. A late opening reply can follow a newer event. */
export type ThermalBridge = {
  addListener(
    event: 'thermalChange',
    hear: (value: Reading) => void,
  ): Promise<PluginListenerHandle>;
  start(): Promise<Reading>;
  stop(): Promise<void>;
};

const known = new Set<ThermalState>([
  'nominal',
  'fair',
  'moderate',
  'serious',
  'critical',
]);

/** One optional observer per installed page, shared by successive game hosts. */
export class MobileThermal {
  readonly state = signal<ThermalState>('unknown');
  readonly powerSaving = signal(false);
  private latest = -1;
  private closed = false;
  private opened = false;
  private release?: () => Promise<void>;

  private receive = (value: Reading) => {
    if (this.closed || !value || !Number.isSafeInteger(value.sequence)) return;
    if (value.sequence <= this.latest) return;
    this.latest = value.sequence;
    this.powerSaving.set(value.saving === true);
    this.state.set(known.has(value.state) ? value.state : 'unknown');
  };

  async open(device: ThermalBridge) {
    if (this.closed || this.opened) return;
    this.opened = true;
    try {
      const listener = await device.addListener('thermalChange', this.receive);
      if (this.closed) {
        await listener.remove();
        return;
      }
      this.release = async () => {
        await Promise.allSettled([listener.remove(), device.stop()]);
      };
      this.receive(await device.start());
    } catch {
      if (this.closed) return;
      this.state.set('unknown');
      this.powerSaving.set(false);
      await this.close();
    }
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    await this.release?.();
  }
}
