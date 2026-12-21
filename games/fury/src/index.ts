import type { DeviceClass } from '../../../packages/core/src/index';
import { BOOT_SCHEMA } from '../../../packages/host/src/index';
import {
  readProfile,
  type ProfileWriter,
  type ProfileRecord,
} from '../../../packages/platform/src/index';
import { FURY_SAVE } from './save/save';
import { KEYBOARD_SAVE } from './save/keyboard';
import { VIBRATION_SAVE } from './save/vibration';
// The game this page shows. fury.css comes after the sheets Fury's screens
// import themselves, so its rules win ties with theirs.
export { FuryApp } from './ui/fury-app';
export type { FuryServices } from './launch';
export { FURY_SAVE };
import './ui/fury.css';

/** All installed editions open one protected campaign with independent boot and input settings. */
export function openFuryProfile(
  writer: ProfileWriter,
  records: readonly ProfileRecord[],
  device: DeviceClass = 'desktop',
) {
  return readProfile(writer, records, FURY_SAVE, [
    BOOT_SCHEMA.key,
    KEYBOARD_SAVE.key,
    ...(device === 'mobile' ? [VIBRATION_SAVE.key] : []),
  ]);
}

export { SaveIssue } from './ui/start/profile';
