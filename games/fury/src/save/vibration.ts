import type { SaveSchema } from '../../../../packages/core/src/index';

/** Physical feedback belongs to this device, even in Free Play. */
export type VibrationSetting = { enabled: boolean };

/** A separate preference keeps the campaign, sound mix and keyboard untouched. */
export const VIBRATION_SAVE: SaveSchema<VibrationSetting> = {
  key: 'hoof-and-yeet:fury:vibration',
  version: 1,
  fresh: () => ({ enabled: true }),
  parse(raw) {
    if (raw && typeof raw === 'object' && 'enabled' in raw)
      return { enabled: raw.enabled !== false };
    return VIBRATION_SAVE.fresh();
  },
  migrate: {},
};
