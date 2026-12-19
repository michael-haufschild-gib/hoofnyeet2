import { crop, MidwayPress } from './studio.mjs';

const p = new MidwayPress(19);
await p.plate();
// The gilded rigging is much easier to follow at double size, relative to the ship's top left.
const rig = '<g transform="translate(594 192) scale(0.5)">';
const hull =
  'M33 559 L127 622 L135 638 L150 606 Q127 570 153 559 Q186 552 184 603 L190 647 L228 643 L245 674 L374 701 L356 640 L346 581 Q386 551 454 550 L700 553 L854 580 Q939 638 825 699 L802 711 L793 763 L821 763 L844 752 L863 721 L889 708 L902 673 L963 646 L986 616 L961 549 L947 435 L966 274 L994 257 L1025 226 Q1029 197 1069 182 L1062 160 L1079 132 L1097 167 L1094 181 Q1130 192 1139 221 L1180 230 L1210 252 L1220 288 L1238 276 L1235 247 L1244 239 L1247 280 L1260 288 L1258 307 L1232 304 L1222 300 L1212 528 L1194 607 L1173 652 L1149 685 L1146 718 L1108 774 L1087 806 L1083 849 L1060 864 L1042 934 L296 934 L243 833 Q205 832 212 787 L182 803 L175 782 L188 765 L162 730 Q119 726 139 656 L99 643 L96 624 Z';
const sails =
  'M174 565 L217 533 Q198 581 214 615 L176 595Z M232 526 L304 496 Q283 563 310 612 Q252 596 228 630 Q218 572 232 526 Z M327 480 Q415 411 439 375 Q370 455 419 548 Q345 533 327 480Z M462 414 Q453 360 484 331 L601 265 Q565 314 591 357 Q536 349 462 414Z M464 423 L596 359 Q562 422 610 487 Q520 468 448 535 Q436 491 464 423 Z M448 540 Q541 497 615 490 L596 551 L436 554 Z';
const lines =
  'M265 411 L265 518 M530 211 L530 308 M530 350 L530 391 M1079 126 V160 M902 537 L897 733 M931 451 L979 648 M931 451 L951 648 M931 451 L990 642 M932 455 L919 670 M1087 728 L1204 728 M1220 327 L1243 301 M1210 503 Q1261 700 1102 734 M611 259 L466 327 M526 278 L313 487 M449 428 L301 491 M613 351 L446 430 M628 488 L428 543 M447 373 L226 528 M233 507 L302 676 M270 610 L285 692 M265 614 L260 681 M263 609 L243 693 M303 609 L350 693 M263 409 L268 554 M474 325 L392 414 M889 724 L880 677 M902 640 L906 492 L939 466 M176 603 L113 624 M654 793 L541 774 M267 662 L587 746';
const ropes =
  'M228 656 L250 646 L256 678 L235 676Z M255 499 L265 476 L274 500Z M518 285 L530 258 L541 286Z M837 760 L838 711 L827 716 L838 696 L851 711 L845 727 L845 760Z M926 614 L962 660 L934 683Z M588 764 L705 664 L778 683 L787 773 L713 793Z M865 746 L871 705 L881 756Z M555 568 L469 575 L488 562 L506 532Z';
const rails =
  'M186 658 L478 733 L802 778 L866 769 L865 802 L324 753 L167 709Z M882 704 L980 638 L963 726L894 758Z M953 665 L964 600 L992 650 L1026 592 L1063 649 L1084 612 L1085 689 Z';
const figure = await crop(
  p.picture,
  [598, 237, 640, 430],
  rig +
    '<path d="' +
    ropes +
    '"/><path d="' +
    hull +
    '"/><path d="' +
    sails +
    '"/><path d="' +
    rails +
    '"/>' +
    '<path fill="none" stroke="white" stroke-width="3.1" d="' +
    lines +
    '"/></g>',
);
await p.put('hull', figure);
await p.detail(
  'lid',
  [902, 247, 184, 241],
  rig +
    '<path d="M679 558 C589 422 663 224 801 158 L831 135 L862 144 C1027 168 978 476 860 558 L850 576 L770 574 Z"/></g>',
);
await p.detail(
  'hinge',
  [767, 467, 251, 65],
  rig +
    '<path d="M349 585 Q401 534 780 565 L851 575 L837 620 L472 648 L351 642Z"/></g>',
);
await p.detail(
  'mast',
  [1130, 193, 8, 72],
  '<path stroke="white" stroke-width="2.2" d="M1133.5 195 V261"/>',
);
const wind = await crop(
  p.picture,
  [1134, 213, 112, 44],
  rig +
    '<path d="M1081 50 Q1106 47 1131 70 Q1150 72 1172 88 Q1192 100 1219 91 Q1247 83 1272 100 L1295 112 Q1284 116 1260 105 Q1236 97 1206 117 Q1178 126 1156 110 Q1127 105 1099 102 L1081 112Z"/></g>',
);
const cloth = await wind.png().toBuffer();
await p.put('wind', await crop(cloth, [0, 0, 56, 44]));
await p.put('fly', await crop(cloth, [56, 0, 56, 44]));
await p.detail(
  'chain',
  [1214, 360, 13, 40],
  '<path stroke="white" stroke-width="6.8" d="M1220 359 L1220.5 400"/>',
);
await p.detail(
  'handle',
  [1207, 447, 28, 48],
  rig +
    '<path fill="none" stroke="white" stroke-width="5" d="M1237 577 L1248 514 H1258 L1272 579"/><ellipse cx="1256" cy="581" rx="19" ry="20"/></g>',
);
await p.cast('roll', 'aftershock', 3, 2);
await p.cast('plunger', 'bathers', 2, 0);
await p.detail(
  'wake',
  [878, 651, 208, 20],
  '<ellipse cx="982" cy="661" rx="103" ry="5.2"/>',
);
const plume = await crop(
  'assets/source-art/arcade/places/place-18.png',
  [1049, 605, 113, 45],
  'M1051 642 L1089 625 L1102 632 L1120 615 L1114 633 L1158 620 L1141 640 L1089 648Z',
);
await p.put('plume', plume);
await p.detail(
  'port',
  [867, 602, 24, 23],
  '<path d="M869 623Q871 604 878 607Q886 609 889 623Z"/>',
);
await p.finish();
