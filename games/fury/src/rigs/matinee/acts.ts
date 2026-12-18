import { ORGAN_CART } from './organ-cart';
import { FATHER_FLOSS } from './floss';
import { CONCESSION } from './concession';
import { FROSTBITE } from './frostbite';
import { LUNAR_BLENDER } from './blender';
import { SOUL_TOASTER } from './toaster';
import { SHITBEARD } from './shitbeard';
import { MAITRE_DEAD } from './maitre';
import { MERRY_WIDOW } from './widow';
import { MOURNING_DOVE } from './dove';
import { LAST_RITES } from './rites';
import { BLUE_BASTARD } from './blue';

/** The twelve principal mourners at the fried egg's funeral. */
export const MATINEE = {
  organCart: ORGAN_CART,
  floss: FATHER_FLOSS,
  popcorn: CONCESSION,
  frostbite: FROSTBITE,
  blender: LUNAR_BLENDER,
  toasterBoss: SOUL_TOASTER,
  shitbeard: SHITBEARD,
  maitre: MAITRE_DEAD,
  widow: MERRY_WIDOW,
  dove: MOURNING_DOVE,
  rites: LAST_RITES,
  blueSun: BLUE_BASTARD,
} as const;
