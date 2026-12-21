import type { FramePort, HapticsPort } from '@kiln/core';
import { webPlatform, type ProfileMirror, type Platform } from '@kiln/platform';
import type { MobileSound } from './focus.ts';
import type { MobileLife, MobileBack } from './lifecycle.ts';

/** A native impulse never schedules subsequent vibrations after a pause. */
export type Impact = (size: 'light' | 'medium' | 'heavy') => Promise<void>;

const lockout = { light: 120, medium: 120, heavy: 200 };

function strength(first: number) {
  if (first >= 30) return 'heavy';
  return first >= 14 ? 'medium' : 'light';
}

function firstPulse(pattern: Parameters<HapticsPort['pulse']>[0]) {
  return typeof pattern === 'number' ? pattern : (pattern[0] ?? 0);
}

/** Coalesce rapid contacts into one impulse. Big events can preempt a kick. */
export function impulses(
  frames: Pick<FramePort, 'now'>,
  fire: Impact,
  ready: () => boolean,
): HapticsPort {
  let available = true;
  const due = { light: 0, medium: 0, heavy: 0 };
  return {
    pulse(pattern) {
      if (!available || !ready()) return;
      const first = firstPulse(pattern);
      if (first <= 0) return;
      const now = frames.now();
      const size = strength(first);
      if (now < due[size]) return;
      due.light = now + lockout[size];
      due.medium = due.light;
      if (size === 'heavy') due.heavy = now + 120;
      void fire(size).catch(() => {
        available = false;
      });
    },
  };
}

type Device = {
  readonly life: MobileLife;
  readonly sound: MobileSound;
  readonly back: MobileBack;
  readonly impact: Impact;
  readonly haptics: boolean;
};

/** The same pointer, frame and viewport owners handle touch, resize and rotation on web and native. */
export function onDevice(
  container: HTMLElement,
  kv: ProfileMirror,
  device: Device,
): Platform {
  const { sound, life, back } = device;
  const page = webPlatform(container, { kv, lifecycle: life });
  let active = false;
  const showing = () => page.lifecycle.visibility === 'visible';
  const off = page.input.onGesture(() => {
    if (!showing()) return;
    active = true;
    back.cancel();
    sound.gesture();
  });
  const listen = page.lifecycle.on((event) => {
    if (event === 'focus' || event === 'blur') return;
    back.cancel();
    sound.setActive(showing());
  });
  sound.setActive(showing());
  const caps = { ...page.caps };
  if (device.haptics) caps.vibration = 'supported';
  return {
    ...page,
    caps,
    deviceClass: 'mobile',
    haptics: device.haptics
      ? impulses(page.frames, device.impact, () => active && showing())
      : page.haptics,
    dispose() {
      off();
      listen();
      sound.setActive(false);
      back.cancel();
      page.dispose();
    },
  };
}
