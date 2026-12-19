import { crop, MidwayPress } from './studio.mjs';

const p = new MidwayPress(17);
await p.detail(
  'crust',
  [807, 297, 208, 144],
  'M810 307 L854 299 L864 311 L875 305 L890 309 L895 320 L903 330 L900 335 L890 339 L906 353 L917 350 L932 354 L939 361 L942 372 L957 381 L958 391 L977 399 L1013 407 V439 H810 Z',
);
await p.detail(
  'lip',
  [900, 412, 146, 108],
  'M902 471 Q961 468 1043 478 V517 H902Z',
);
await p.cast('toast', 'bereaved', 0, 1);
await p.cast('face', 'bereaved', 1, 1);
await p.cast('sleeve', 'bereaved', 2, 1);
await p.cast('boot', 'bereaved', 3, 1);
await p.detail('line', [883, 496, 20, 5]);
await p.detail('pole', [924, 519, 8, 58]);
const flag = await crop(
  'assets/source-art/arcade/places/place-19.png',
  [1131, 210, 118, 44],
  'M1136 219 Q1144 210 1165 223 Q1189 242 1208 237 Q1227 237 1246 249 Q1226 251 1216 249 Q1198 249 1180 243 Q1158 236 1136 233Z',
);
await p.put('pennant', flag);
await p.detail(
  'droplet',
  [987, 416, 20, 34],
  '<ellipse cx="997" cy="433" rx="6.75" ry="15.5"/>',
);
await p.cast('splat', 'lunch', 3, 0);
await p.detail(
  'glint',
  [986, 337, 32, 32],
  '<ellipse cx="1002" cy="352" rx="12.5" ry="10" transform="rotate(34 1002 352)"/>',
);
await p.detail(
  'pool',
  [942, 368, 50, 26],
  '<path d="M943 372 Q955 363 964 378 Q972 389 989 389 L989 393 H961 Q959 380 943 378Z"/>',
);
await p.finish();
