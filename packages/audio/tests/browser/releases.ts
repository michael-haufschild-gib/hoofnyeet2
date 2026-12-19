import {
  Applier,
  Mixer,
  type MixBuffer,
  type VoicePlan,
} from '../../src/index.ts';

const RATE = 48_000;
const MODES = ['steal', 'mute', 'pause', 'stop'] as const;
type Cut = (typeof MODES)[number];

/** Schedule on real Web Audio nodes before rendering, including browsers without offline suspend. */
async function motor(
  buffer: MixBuffer,
  latencyS: number,
  mode: Cut | 'normal' | 'fast',
  cutS = 0,
  timing: 'live' | 'offline' = 'offline',
) {
  const rate = mode === 'fast' ? 2 : 1;
  const out = new OfflineAudioContext(
    1,
    Math.ceil((buffer.duration / rate + 0.04) * RATE),
    RATE,
  );
  const device = {
    currentTime: 0,
    sampleRate: RATE,
    destination: out.destination,
    createGain: () => out.createGain(),
    createBufferSource: () => out.createBufferSource(),
    createWaveShaper: () => out.createWaveShaper(),
    createDynamicsCompressor: () => out.createDynamicsCompressor(),
  };
  const mixer = new Mixer(device, timing);
  mixer.latencyS = latencyS;
  const applier = new Applier(device, mixer, () => buffer, {
    sfx: 1,
    ui: 1,
    music: 1,
  });
  const plan: VoicePlan = {
    key: 'blades',
    cue: 'spin',
    sound: 'turn',
    gain: 0.65,
    offsetS: 0,
    whenS: latencyS,
    priority: 1,
    rate,
    bus: 'sfx',
  };
  applier.play(plan);
  device.currentTime = cutS;
  if (mode === 'stop') applier.stop();
  if (mode === 'mute') mixer.mute('sfx', 'muted');
  if (mode === 'pause') mixer.fadeDevice(true);
  if (mode === 'steal')
    applier.play({
      ...plan,
      key: 'next',
      priority: 3,
      whenS: cutS + latencyS,
      gain: 0,
    });
  return (await out.startRendering()).getChannelData(0);
}

/** Cut at a loud sample where losing a block before the fade would be audible. */
function loudest(pcm: Float32Array) {
  let at = RATE / 5;
  for (let i = at; i < RATE / 2; i++) {
    if (Math.abs(pcm[i] ?? 0) > Math.abs(pcm[at] ?? 0)) at = i;
  }
  return at;
}

/** Deviation from the original waveform times the expected 5 ms release, through the limiter. */
function deviation(dry: Float32Array, out: Float32Array, at: number) {
  const width = RATE * 0.005;
  let error = 0;
  for (let i = at - width * 2; i < at + width * 4; i++) {
    const gain = Math.max(0, Math.min(1, 1 - (i - at) / width));
    error = Math.max(error, Math.abs((out[i] ?? 0) - (dry[i] ?? 0) * gain));
  }
  return error;
}

function finalSample(pcm: Float32Array) {
  for (let i = pcm.length - 1; i >= 0; i--) {
    const level = Math.abs(pcm[i] ?? 0);
    if (level > 1e-6) return level;
  }
  return 0;
}

/** Compare the delivered waveform on every stop path and a natural double-speed finish. */
export async function bladeReleases(buffer: MixBuffer, latencyS: number) {
  const normal = await motor(buffer, latencyS, 'normal');
  const at = loudest(normal);
  const errors = [];
  const liveErrors = [];
  for (const mode of MODES) {
    const cutS = at / RATE - latencyS;
    const out = await motor(buffer, latencyS, mode, cutS);
    errors.push(deviation(normal, out, at));
    // On the device, the control message can arrive after two render blocks.
    // Hold the original signal through both, then deliver the same release.
    const live = await motor(buffer, latencyS, mode, cutS, 'live');
    liveErrors.push(deviation(normal, live, at + 256));
  }
  const fast = await motor(buffer, latencyS, 'fast');
  return {
    loud: Math.abs(normal[at] ?? 0),
    errors,
    liveErrors,
    endings: [finalSample(normal), finalSample(fast)],
    fastPeak: Math.abs(fast[loudest(fast)] ?? 0),
  };
}
