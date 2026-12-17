/**
 * Run as a child process by loader-failures.test.ts, since node:test fails
 * any test that has an uncaught error: loads the farm group with a progress
 * callback that throws, then prints the report and the uncaught errors as
 * one JSON line.
 */
import { live, loaderOver, servedMedia, settle } from './fixture.ts';

const uncaught: string[] = [];
process.on('uncaughtException', (error) => uncaught.push(error.message));
const report = await loaderOver(servedMedia())
  .load('farm', {
    owner: {},
    signal: live(),
    progress: (settled) => {
      throw new Error(`progress ${settled} broke`);
    },
  })
  .then(
    (value) => value,
    (error: unknown) => ({ rejected: String(error) }),
  );
await settle();
process.stdout.write(JSON.stringify({ report, uncaught }));
