/**
 * Prints busyScene's hashes as JSON from a fresh process, so a test can
 * compare a second WebAssembly instance with its own.
 */

import { loadPhysics } from '../../src/index.ts';
import { busyScene } from './scene.ts';

process.stdout.write(JSON.stringify(busyScene(await loadPhysics())));
