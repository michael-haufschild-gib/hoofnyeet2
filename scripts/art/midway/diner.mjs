import { MidwayPress } from './studio.mjs';

const p = new MidwayPress(20);
await p.plate();
const booth = '<g transform="translate(535 193)">';
const chrome =
  'M17 154 Q17 134 41 129 C103 26 287 33 492 68 C664 91 746 126 790 165 L803 241 C703 244 600 259 466 258 C229 249 23 208 17 154 Z';
const handle =
  'M466 45 Q463 34 471 26 C460 5 488 7 494 26 L521 30 C530 9 559 30 545 46 C560 64 529 85 518 58 L515 79 L496 77 L498 55 Q479 78 466 45Z';
await p.detail(
  'cloche',
  [545, 200, 804, 266],
  booth + '<path d="' + chrome + '"/><path d="' + handle + '"/></g>',
);
await p.detail(
  'strut',
  [964, 526, 60, 26],
  '<path d="M965 535 H1023 V549 H965Z"/>',
);
await p.detail(
  'check',
  [1316, 347, 71, 70],
  booth +
    '<path d="M783 163 Q793 157 812 177 L833 191 L843 207 L850 219 L802 225 Q810 183 783 163Z"/></g>',
);
await p.detail(
  'fold',
  [1331, 411, 80, 73],
  booth +
    '<path d="M801 220 L851 216 L855 244 L872 278 L867 282 L858 271 L859 292 Q841 296 841 263 L813 280 Z"/></g>',
);
await p.detail(
  'counter',
  [607, 506, 714, 70],
  booth +
    '<path d="M74 352 L391 343 Q403 322 428 326 Q447 324 463 340 L784 331 V379 H74Z"/></g>',
);
await p.cast('ketchup', 'cinders', 0, 1);
await p.cast('mustard', 'cinders', 0, 2);
await p.cast('grin', 'cinders', 1, 1);
await p.cast('cry', 'cinders', 1, 2);
await p.cast('spritz', 'cinders', 2, 1);
await p.cast('limb', 'cinders', 2, 2);
await p.cast('pickle', 'diner', 2, 1, 192);
await p.cast('roller', 'bathroom', 3, 0);
await p.cast('gold', 'lunch', 3, 0);
await p.cast('tray', 'lunch', 1, 0);
await p.finish();
