import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { webMedia } from '../src/index.ts';

/** A local server: /ok answers four bytes, /slow never answers, the rest 404. */
async function serve(): Promise<{
  server: Server;
  base: string;
  seen: string[];
}> {
  const seen: string[] = [];
  const server = createServer((request, response) => {
    seen.push(request.url ?? '');
    if (request.url === '/slow') return;
    if (request.url === '/ok') response.end(Buffer.from([1, 2, 3, 4]));
    else response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port =
    typeof address === 'object' && address !== null ? address.port : 0;
  return { server, base: `http://127.0.0.1:${port}`, seen };
}

void test('webMedia().fetch resolves a local server response whatever its status, and rejects with an AbortError when aborted mid-request', async (t) => {
  const { server, base, seen } = await serve();
  t.after(() => server.close());
  const media = webMedia();
  const ok = await media.fetch(`${base}/ok`, new AbortController().signal);
  assert.deepEqual(
    [ok.status, [...new Uint8Array(await ok.arrayBuffer())]],
    [200, [1, 2, 3, 4]],
  );
  const missing = await media.fetch(
    `${base}/missing`,
    new AbortController().signal,
  );
  assert.deepEqual([missing.status, missing.ok], [404, false]);
  const stop = new AbortController();
  const slow = media.fetch(`${base}/slow`, stop.signal);
  while (!seen.includes('/slow'))
    await new Promise((resolve) => setImmediate(resolve));
  stop.abort();
  await assert.rejects(slow, { name: 'AbortError' });
  server.closeAllConnections();
});
