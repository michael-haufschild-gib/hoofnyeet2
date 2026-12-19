import { defineCatalog } from '../../../packages/assets/src/index';

/** Fury shares one file loader for versioned pictures and recordings. Host groups stay empty. */
export const FURY_CATALOG = defineCatalog({
  images: {},
  sounds: {},
  fonts: {},
  groups: {},
  sizes: {},
});
