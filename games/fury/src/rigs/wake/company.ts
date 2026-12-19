import { BLACKTIE } from './blacktie';
import { BOARDWALK } from './boardwalk';
import { DAVY } from './davy';
import { DEEPEND } from './deepend';
import { FREEZER } from './freezer';
import { GRIDDLE } from './griddle';
import { LASTBITE } from './lastbite';
import { NEXTOFKIN } from './nextofkin';
import { PALL } from './pall';
import { POACHED } from './poached';
import { ROTISSERIE } from './rotisserie';
import { STALLS } from './stalls';

/** Twelve funeral processions, with three traveling idiots in each. */
export const WAKE_PLAYERS = {
  ...PALL,
  ...LASTBITE,
  ...BOARDWALK,
  ...FREEZER,
  ...POACHED,
  ...DEEPEND,
  ...DAVY,
  ...GRIDDLE,
  ...ROTISSERIE,
  ...STALLS,
  ...NEXTOFKIN,
  ...BLACKTIE,
};
