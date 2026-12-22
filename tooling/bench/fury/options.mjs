import { parseArgs } from 'node:util';

const SCREENS = {
  phone: [390, 844, 2, true],
  mini: [320, 568, 2, true],
  side: [844, 390, 2, true],
  tablet: [768, 1024, 2, true],
  desktop: [1280, 720, 1, false],
};
const FLAGS = [
  'scenario',
  'reference',
  'net',
  'graphics',
  'engine',
  'screen',
  'runs',
  'hz',
  'display-hz',
  'device',
  'power-mode',
  'cpu',
  'cache',
  'seconds',
];

/** The launch paths use real keyboard and touch delivery as well as tick-exact recordings. */
export function benchHelp(mode) {
  return [
    'pnpm bench:' +
      mode +
      ' --scenario ' +
      (mode === 'launch' ? 'first,live' : 'double-thumb-stop11') +
      ' --device dev-machine --power-mode normal',
    '  --screen phone|mini|side|tablet|desktop  --engine chromium|firefox|webkit',
    '  --cache pair|cold|warm  --runs 1  --hz 60  --seconds 10',
    '  --display-hz 120  Display rate for the next-stage input proxy. Defaults to --hz.',
    '  --net local|fast|slow  --cpu 1  --graphics default|metal  --trace  --check',
    '  --reference path/to/scenarios.json  Require a matching input log and opening.',
    '  --recovery  Check cancellation and a failed picture download in separate cold tabs.',
    '  Use the stem of a Fury golden as a scenario. first and live start the tutorial.',
    '  For a full 24-stop run use pnpm bench:play --scenario tour --trace.',
    '  Results go in a new output/bench-fury folder. See tooling/bench/fury/README.md.',
  ].join('\n');
}

function positive(raw, flag, limit) {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > limit)
    throw new Error('--' + flag + ' must be an integer from 1 to ' + limit);
  return value;
}

function oneOf(value, options, flag) {
  if (!options.includes(value))
    throw new Error('--' + flag + ' must be one of ' + options.join(', '));
  return value;
}

function screens(which) {
  const screen = oneOf(which, Object.keys(SCREENS), 'screen');
  const [width, height, deviceScaleFactor, hasTouch] = SCREENS[screen];
  return {
    screen,
    touch: hasTouch,
    context: { viewport: { width, height }, deviceScaleFactor, hasTouch },
  };
}

function networkFlags({
  engine = 'chromium',
  net = 'local',
  cpu: rate = '1',
  graphics = 'default',
}) {
  oneOf(engine, ['chromium', 'webkit', 'firefox'], 'engine');
  oneOf(net, ['local', 'fast', 'slow'], 'net');
  const cpu = positive(rate, 'cpu', 100);
  if (engine !== 'chromium' && (cpu !== 1 || net !== 'local'))
    throw new Error('CDP network and CPU profiles require Chromium');
  oneOf(graphics, ['default', 'metal'], 'graphics');
  if (
    graphics === 'metal' &&
    (engine !== 'chromium' || process.platform !== 'darwin')
  )
    throw new Error('The Metal backend requires Chromium on macOS');
  return { engine, net, cpu, graphics };
}

function selectedPaths(name, launch) {
  const names = (name ?? (launch ? 'first,live' : 'double-thumb-stop11')).split(
    ',',
  );
  if (new Set(names).size !== names.length || names.includes(''))
    throw new Error('Supply different, nonempty scenario names');
  return names;
}

function label(value, flag) {
  const word = value.trim();
  if (!word) throw new Error('--' + flag + ' must name the observed setting');
  return word;
}

function runSeconds(value, launch) {
  if (value !== undefined) return positive(value, 'seconds', 3600);
  return launch ? 10 : null;
}

/** Validate the browser profile before building the player or opening any result directory. */
export function profileOptions(mode, argv) {
  oneOf(mode, ['launch', 'play'], 'mode');
  const options = Object.fromEntries(
    FLAGS.map((name) => [name, { type: 'string' }]),
  );
  const { values: v } = parseArgs({
    args: argv.filter((x) => x !== '--'),
    options: {
      ...options,
      recovery: { type: 'boolean' },
      trace: { type: 'boolean' },
      check: { type: 'boolean' },
    },
  });
  const launch = mode === 'launch';
  const names = selectedPaths(v.scenario, launch);
  const hz = positive(v.hz ?? 60, 'hz', 1000);
  const displayHz = positive(v['display-hz'] ?? hz, 'display-hz', 1000);
  if (displayHz < hz) throw new Error('--display-hz cannot be below --hz');
  return {
    mode,
    reference:
      v.reference === undefined ? null : label(v.reference, 'reference'),
    ...networkFlags(v),
    names,
    device: label(v.device ?? 'local', 'device'),
    powerMode: label(v['power-mode'] ?? 'unknown', 'power-mode'),
    seconds: runSeconds(v.seconds, launch),
    cache: oneOf(
      v.cache ?? (launch ? 'pair' : 'cold'),
      ['cold', 'pair', 'warm'],
      'cache',
    ),
    runs: positive(v.runs ?? 1, 'runs', 1000),
    hz,
    displayHz,
    recovery: Boolean(v.recovery),
    trace: Boolean(v.trace),
    check: Boolean(v.check),
    ...screens(v.screen ?? 'phone'),
  };
}
