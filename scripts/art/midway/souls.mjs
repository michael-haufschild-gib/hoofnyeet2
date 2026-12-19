import sharp from 'sharp';
import { frontWheel } from './bearing.mjs';
import { MidwayPress } from './studio.mjs';

const p = new MidwayPress(30);
const plane = [1003.5, 535.5, 93.5, 0, -7, 125];

// The left sector exposes a complete spoke and tooth. Fold the beveled edge either side
// of its oblique spoke, with the tooth repeating three times for every spoke.
function repeat(u, v, r) {
  const count = r > 0.65 ? 18 : 6;
  const step = (2 * Math.PI) / count;
  const diff = Math.atan2(v, u) - Math.PI;
  const arc = diff - Math.round(diff / step) * step;
  const phi = count === 18 ? arc : Math.abs(arc);
  const dx = -r * Math.cos(phi);
  const taper = Math.max(0, 1 - Math.abs(arc) * 2.15);
  const dy =
    -r * Math.sin(phi) + (count === 18 ? 0 : taper * (0.092 + 0.206 * dx));
  return [dx, dy];
}
await p.put('spokes', await frontWheel(p.picture, 356, plane, repeat));
const shade =
  '<svg xmlns="http://www.w3.org/2000/svg" width="194" height="256">' +
  '<defs><linearGradient id="metal"><stop offset="0" stop-color="#5098bf" stop-opacity=".19"/>' +
  '<stop offset=".22" stop-color="#5098bf" stop-opacity="0"/>' +
  '<stop offset=".61" stop-color="#4265a1" stop-opacity=".59"/>' +
  '<stop offset="1" stop-color="#15457b" stop-opacity=".78"/></linearGradient></defs>' +
  '<ellipse cx="97" cy="128" rx="93.5" ry="125" transform="skewX(-3) translate(7 0)" fill="url(#metal)"/></svg>';
await p.put('shade', sharp(Buffer.from(shade)));
const cut = (d) =>
  '<path transform="translate(758 315) scale(.333333)" d="' + d + '"/>';
await p.detail(
  'hub',
  [980, 503, 66, 74],
  cut(
    'M696 695 Q694 631 735 610 Q791 579 830 650 L859 691 L829 747 L797 771 C738 804 698 762 696 695Z',
  ),
);
await p.detail(
  'shell',
  [842, 395, 278, 269],
  cut(
    'M289 625 Q304 434 402 316 L393 382 L439 396 L401 477 L325 516 L334 573 L383 579 L367 637 L398 688 L420 678 L461 727 L483 733 L480 836 Q521 867 525 911 L487 914 L487 973 Q448 992 310 785 L257 757 L257 643 L289 641 Z M864 279 L866 305 L926 358 L895 421 L860 455 L883 523 L858 555 L827 552 L803 583 L817 685 L873 728 L851 769 L817 773 L777 798 L774 850 L759 890 L724 900 L705 951 Q661 981 617 965 L510 983 L514 1045 L881 1045 L990 883 Q1187 569 963 278 L874 253 Z',
  ),
);
await p.detail(
  'horn',
  [771, 334, 119, 94],
  cut(
    'M48 76 L97 137 L117 187 L208 242 L296 278 L322 265 L346 266 L361 240 L392 207 L378 319 L263 337 L149 318 L49 216Z',
  ),
);
await p.detail(
  'vapor',
  [798, 353, 92, 55],
  cut(
    'M128 173 Q173 220 238 183 Q212 223 278 204 Q322 181 381 138 Q364 196 298 220 Q199 283 128 173Z',
  ),
);
await p.detail(
  'veil',
  [891, 320, 84, 97],
  cut(
    'M407 133 Q468 -11 551 61 Q579 94 527 171 Q502 221 607 262 Q523 255 487 213 Q469 167 489 110 Q497 46 407 133Z',
  ),
);
await p.detail(
  'mist',
  [905, 399, 58, 76],
  cut('M589 255 Q657 281 518 398 L503 464 Q439 400 504 367 Q569 312 589 255Z'),
);
await p.detail(
  'fall',
  [790, 559, 38, 55],
  cut(
    'M102 741 L118 815 L116 753 L132 758 L136 834 L149 751 L182 755 L167 769 L162 886 L153 818 L139 868 L128 815 L119 851 Z',
  ),
);
await p.detail(
  'cascade',
  [923, 576, 43, 65],
  cut('M502 917 L546 800 L570 880 L614 926 L590 967 L546 887 L556 977 Z'),
);
await p.cast('wings', 'brunch', 2, 0);
await p.cast('spirit', 'wound', 2, 1);
await p.cast('belly', 'wound', 1, 1);
await p.cast('halo', 'wound', 3, 1);
await p.finish();
