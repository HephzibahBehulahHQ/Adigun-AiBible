import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { test } from 'node:test';
import { translateReadingPassage } from '../cloudflare/reader-translation.mjs';

test('the Pidgin Worker translates the pinned source from a production transport envelope', async () => {
  const bytes = await readFile(new URL('../data/books/GEN.json', import.meta.url));
  const sourceVerse = JSON.parse(bytes).chapters[0].verses[0];
  const url = new URL('https://example.test/api/reader-translation');
  const request = new Request(url, {
    method: 'POST',
    headers: { origin: url.origin, 'content-type': 'application/json' },
    body: JSON.stringify({ bookId: 'GEN', chapter: 1, verse: 1, tone: 'pcm' }),
  });
  const expected = [{ number: 1, text: 'For beginning, God make heaven and earth.' }];
  const response = await translateReadingPassage(request, {
    ASSETS: { fetch: async asset => {
      assert.equal(asset.pathname, '/data/books/GEN.json');
      return Response.json({
        kind: 'adigun.source-envelope', version: 1, encoding: 'gzip-base64',
        decodedBytes: bytes.length, decodedSha256: createHash('sha256').update(bytes).digest('hex'),
        payload: gzipSync(bytes).toString('base64'),
      });
    } },
    TRANSLATION_LIMITER: { limit: async () => ({ success: true }) },
    AI: { run: async (_model, options) => {
      assert.deepEqual(JSON.parse(options.messages[1].content), [{ number: 1, text: sourceVerse.text }]);
      return { response: { verses: expected } };
    } },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), expected);
});
