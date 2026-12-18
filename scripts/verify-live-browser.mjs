import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { decodeSourceJsonBytes } from '../src/source-codec.ts';
import {runOptionalAILiveCheck} from './optional-live-check.mjs';

const readAdigunFile = async path => JSON.parse(await readFile(
  new URL(`../data/editions/adigun-edition/${path}`, import.meta.url), 'utf8',
));
const expectedEdition = await readAdigunFile('manifest.json');

const deployedUrl = process.env.ADIGUN_DEPLOYED_URL;
const expectedCommit = process.env.ADIGUN_EXPECTED_COMMIT;
if (!deployedUrl || !/^[a-f0-9]{40}$/.test(expectedCommit || '')) {
  throw new Error('A deployed URL and exact source commit are required.');
}
const deployed = new URL(deployedUrl);
if (deployed.protocol !== 'https:' || deployed.hostname !== 'adigun-aibible.hephzibahbehulah.com' || deployed.pathname !== '/') {
  throw new Error('Unexpected public application URL: ' + deployed.href);
}

await mkdir('test-results/live-smoke', { recursive: true });
const browser = await chromium.launch({ headless: true });

try {
  for (const { name, viewport } of [
    { name: 'desktop', viewport: { width: 1440, height: 900 } },
    { name: 'mobile', viewport: { width: 390, height: 844 } },
  ]) {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    const page = await context.newPage();
    try {
      // A release receipt and HTTP 200 cannot prove the JavaScript actually rendered.
      const receiptResponse = await context.request.get(new URL('build-info.json', deployed).href, {
        headers: { 'Cache-Control': 'no-cache' },
        timeout: 30_000,
      });
      if (!receiptResponse.ok()) throw new Error('Public build receipt HTTP ' + receiptResponse.status());
      const receipt = await receiptResponse.json();
      if (receipt.sourceCommit !== expectedCommit) {
        throw new Error('Live source revision differs from the deployed commit: ' + receipt.sourceCommit);
      }
      if (name === 'desktop') {
        const internalPrompt = await context.request.get(new URL('docs/Adigun-AiBible_Codex_Master_Prompt.txt', deployed).href);
        assert.ok([404, 410].includes(internalPrompt.status()), 'The internal project prompt URL must be removed from production');
        const notice = await context.request.get(expectedEdition.edition.licenseUrl);
        assert.ok(notice.ok(), `Public Adigun notice HTTP ${notice.status()}`);
        const expectedNotice = await readFile(new URL('../data/editions/adigun-edition/NOTICE.txt', import.meta.url), 'utf8');
        assert.equal(await notice.text(), expectedNotice, 'The public Adigun notice differs from the release');
      }

      const home = await page.goto(deployed.href, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      if (!home?.ok()) throw new Error('Public homepage did not return HTTP 2xx.');
      await page.locator('.aic-screen').waitFor({state:'visible',timeout:45_000});
      await page.waitForFunction(()=>document.querySelector('.aic-background')?.currentTime > 0.1);
      await page.getByRole('button',{name:'Native source preview',exact:true}).click();
      await page.locator('#root > *').first().waitFor({ state: 'visible', timeout: 45_000 });
      const homeText = (await page.locator('#root').innerText()).trim();
      if (homeText.length < 20 || await page.locator('#app-recovery-title').count()) {
        throw new Error('The homepage did not render the normal application interface.');
      }

      const reader = new URL(deployed.href);
      reader.hash = '/read/GEN/1?verse=1&edition=eng-web';
      // This is a same-document hash navigation; the successful homepage response
      // above covers HTTP status, while the verse assertion below covers the reader.
      await page.goto(reader.href, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      await page.waitForFunction(
        () => document.querySelector('#verse-1 > p')?.textContent?.toLowerCase().includes('beginning') === true,
        undefined,
        { timeout: 45_000 },
      );
      if (await page.locator('#app-recovery-title').count()) {
        throw new Error('The public reader displayed the failure-recovery interface.');
      }
      console.log(JSON.stringify({ viewport: name, url: reader.href, sourceCommit: expectedCommit, rendered: true }));

      const language = page.getByRole('combobox', { name: 'Reading language' });
      const firstVerse = page.locator('#verse-1 [data-source-run]');
      for (const id of ['yor', 'deu1912', 'eng-web']) {
        const bookPath = id === 'eng-web' ? 'data/books/GEN.json' : `data/editions/${id}/books/GEN.json`;
        const source = JSON.parse(await readFile(new URL(`../${bookPath}`, import.meta.url), 'utf8'));
        await language.selectOption(id);
        await expect(page.getByRole('combobox', { name: 'Bible version' })).toHaveValue(id);
        await expect(firstVerse).toHaveText(source.chapters[0].verses[0].text, { timeout: 45_000 });
      }
      const tone = page.getByRole('combobox', { name: 'English tone' });
      await tone.selectOption('gen-z');
      await expect(language).toHaveValue('eng-web');
      await expect(tone).toHaveValue('gen-z');
      const genesis = await readAdigunFile('books/GEN.json');
      await expect(firstVerse).toHaveText(genesis.chapters[0].verses[0].text, { timeout: 45_000 });
      const optionalAI=await runOptionalAILiveCheck(process.env.ADIGUN_VERIFY_OPTIONAL_AI,async()=>{
        await language.selectOption('pcm');
        await expect(page.getByRole('region', { name: 'Nigerian Pidgin passage' }).locator('[lang="pcm"] p'))
          .toHaveText(/^1\s+\S/, { timeout: 45_000 });
      });
      console.log(JSON.stringify({viewport:name,optionalAI}));
      await language.selectOption('eng-web');
      await expect(tone).toHaveValue('standard');

      if (expectedEdition.edition.scope === 'full-bible') {
        const manifestUrl = new URL('data/editions/adigun-edition/manifest.json', deployed);
        const response = await context.request.get(manifestUrl.href, {
          headers: { 'Cache-Control': 'no-cache' }, timeout: 30_000,
        });
        assert.ok(response.ok(), `Public Adigun manifest HTTP ${response.status()}`);
        assert.deepEqual(await response.json(), expectedEdition, 'Public Adigun manifest differs from the release');

        if (name === 'desktop') {
          const books = [];
          for (let start = 0; start < expectedEdition.books.length; start += 8) {
            const batch = expectedEdition.books.slice(start, start + 8);
            books.push(...await Promise.all(batch.map(async ({ id }) => {
              const url = new URL(`books/${id}.json`, manifestUrl);
              const payload = await context.request.get(url.href, { timeout: 30_000 });
              assert.ok(payload.ok(), `Public Adigun ${id} HTTP ${payload.status()}`);
              return decodeSourceJsonBytes(await payload.body());
            })));
          }
          const sourceHash = expectedEdition.sourceManifestSha256;
          const digest = createHash('sha256').update(JSON.stringify({ sourceHash, books })).digest('hex');
          assert.equal(digest, expectedEdition.edition.sha256, 'Public Adigun book payloads differ from the release');
        }

        const first = expectedEdition.books[0];
        const last = expectedEdition.books.at(-1);
        for (const { book, chapterNumber, final } of [
          { book: first, chapterNumber: 1, final: false },
          { book: last, chapterNumber: last.chapters, final: true },
        ]) {
          const content = await readAdigunFile(`books/${book.id}.json`);
          const chapter = content.chapters[chapterNumber - 1];
          const verse = final ? chapter.verses.at(-1) : chapter.verses[0];
          reader.hash = `/read/${book.id}/${chapterNumber}?verse=${verse.number}&edition=adigun-edition`;
          await page.goto(reader.href, { waitUntil: 'domcontentloaded', timeout: 30_000 });
          await expect(page.getByRole('heading', { name: `${book.name} ${chapterNumber}`, exact: true })).toBeVisible({ timeout: 45_000 });
          await expect(page.locator(`#verse-${verse.number} [data-source-run]`)).toHaveText(verse.text, { timeout: 45_000 });
        }
        await expect(page.getByRole('button', { name: 'Next chapter' })).toBeDisabled();
        console.log(JSON.stringify({ viewport: name, edition: expectedEdition.edition.id, totals: expectedEdition.totals, rendered: true }));
      }
    } finally {
      await page.screenshot({ path: 'test-results/live-smoke/' + name + '.png', fullPage: true, timeout: 10_000 }).catch(() => {});
      await context.close();
    }
  }
} finally {
  await browser.close();
}
