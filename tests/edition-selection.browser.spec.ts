import { expect, test } from '@playwright/test';

test('selected edition and Pidgin follow the passage into another chapter', async ({ page }) => {
  await page.route('**/api/reader-translation', async route => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { available: true } });
      return;
    }
    const { bookId, chapter, verse, tone } = route.request().postDataJSON();
    await route.fulfill({ json: [{ number: verse, text: `${tone} ${bookId} ${chapter}:${verse}` }] });
  });
  await page.goto('#/read/GEN/1?verse=1&edition=eng-web');
  const language = page.getByRole('combobox', { name: 'Reading language' });
  await expect(language.locator('option').nth(4)).toHaveText('Nigerian Pidgin');
  await expect(language.locator('option').evaluateAll(options => options.slice(1, 5).map(option => option.textContent)))
    .resolves.toEqual(['English', 'Deutsch', 'Yorùbá', 'Nigerian Pidgin']);
  const tone = page.getByRole('combobox', { name: 'English tone' });
  for (const id of ['yor', 'deu1912', 'eng-web']) {
    await language.selectOption(id);
    await expect(page).toHaveURL(new RegExp('edition=' + id));
    await expect(page.locator('#verse-1 [data-source-run]').first()).toBeVisible();
    await expect(language).toHaveValue(id);
  }
  await tone.selectOption('gen-z');
  await expect(page).toHaveURL(/edition=adigun-edition/);
  await expect(tone).toHaveValue('gen-z');
  await page.getByRole('button', { name: 'Select verse 2', exact: true }).click();
  await expect(language).toHaveValue('eng-web');
  await language.selectOption('pcm');
  await expect(page.getByText('pcm GEN 1:2')).toBeVisible();
  await page.getByRole('button', { name: 'Next chapter', exact: true }).click();
  await expect(language).toHaveValue('pcm');
  await expect(page.getByText('pcm GEN 2:1')).toBeVisible();
  await page.goto('#/read/EXO/1');
  await expect(language).toHaveValue('pcm');
  await expect(page.getByText('pcm EXO 1:1')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Bible version' })).toHaveCount(0);
  await language.selectOption('eng-web');
  await expect(language).toHaveValue('eng-web');
  await expect(page.getByText('pcm EXO 1:1')).toHaveCount(0);
});

test('Parallel Versions displays the selected verse from each version', async ({ page }) => {
  await page.goto('#/read/GEN/1?verse=2&edition=eng-web');
  await page.getByRole('button', { name: 'Parallel versions', exact: true }).click();
  await expect(page).toHaveURL(/#\/compare\/GEN\/1/);
  const panes = page.locator('.edition-pane');
  await expect(panes).toHaveCount(2);
  await expect(panes.nth(0).locator('sup').first()).toHaveText('2');
  await expect(panes.nth(1).locator('sup').first()).toHaveText('2');
  await page.getByRole('combobox', { name: 'Version 2', exact: true }).selectOption('adigun-edition');
  await expect(panes.nth(1).getByRole('heading')).toHaveText('Adigun Edition');
  await page.getByRole('button', { name: 'Select verse 3', exact: true }).click();
  await expect(panes.nth(1).locator('sup').first()).toHaveText('3');
  await expect(page.getByText('Review coverage', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next chapter', exact: true }).click();
  await expect(page).toHaveURL(/#\/compare\/GEN\/2/);
  await expect(panes.nth(1).locator('sup').first()).toHaveText('1');
});

test('the edition catalog prioritizes installed editions and omits acquisition notes', async ({ page }) => {
  await page.goto('#/editions/GEN/1?edition=eng-web');
  const titles = page.getByRole('region', { name: 'Installed Bible editions' }).getByRole('heading', { level: 2 });
  await expect(titles.nth(0)).toContainText('World English Bible');
  await expect(titles.nth(1)).toHaveText('Adigun Edition');
  await expect(titles.nth(2)).toContainText('Luther');
  await expect(titles.nth(3)).toContainText(/Yor|Bibeli/i);
  await expect(titles.filter({ hasText: 'Nigerian Pidgin' })).toHaveCount(0);
  await expect(page.getByText('Language content availability', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Acquisition inventory', { exact: true })).toHaveCount(0);
});

test('the sources page keeps publisher links and removes internal coverage and rights metadata', async ({ page }) => {
  await page.goto('#/sources/GEN/1?edition=eng-web');
  const source = page.getByRole('article', { name: /World English Bible.*source details/ }).first();
  await expect(source.getByRole('link', { name: /publisher source/ })).toBeVisible();
  await expect(source.getByRole('link', { name: /license/ }).first()).toBeVisible();
  await expect(page.getByText('Availability by reading choice', { exact: true })).toHaveCount(0);
  await expect(page.getByText('How interpretation is reviewed', { exact: true })).toHaveCount(0);
  await expect(source.getByRole('table')).toHaveCount(0);
  await expect(page.getByText(/no source annotation coverage is claimed/i)).toHaveCount(0);
});

test('public navigation omits the editorial workbench and acquisition notes', async ({ page }) => {
  await page.goto('#/tools/GEN/1?edition=eng-web');
  await expect(page.getByRole('heading', { name: 'Study tools', exact: true })).toBeVisible();
  await expect(page.getByText('Coverage and editorial workbench', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open command palette' }).click();
  await page.getByRole('searchbox', { name: 'Find a command' }).fill('editorial workbench');
  await expect(page.getByRole('button', { name: /Coverage and editorial workbench/ })).toHaveCount(0);
  await page.goto('#/settings/GEN/1?edition=eng-web');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await expect(page.getByText(/documented acquisition and permission checks/)).toHaveCount(0);
  if (process.env.ADIGUN_EDITORIAL_PREVIEW !== 'true') {
    await page.goto('#/editorial-workbench/GEN/1?edition=eng-web');
    await expect(page.getByRole('heading', { name: 'Study tools', exact: true })).toBeVisible();
    await expect(page.getByText('Coverage and editorial workbench', { exact: true })).toHaveCount(0);
  }
});

test('retry keeps the same mode and revisiting a translated passage uses its result', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/reader-translation', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { available: true } });
    const { tone, verse } = route.request().postDataJSON();
    if (++attempts === 1) return route.fulfill({ status: 429 });
    return route.fulfill({ json: [{ number: verse, text: `Translation ${tone} ${verse}` }] });
  });
  await page.goto('#/read/GEN/1?verse=1&edition=eng-web');
  const language = page.getByRole('combobox', { name: 'Reading language' });
  await language.selectOption('pcm');
  await page.getByRole('button', { name: 'Retry translation' }).click();
  await expect(page.getByText('Translation pcm 1')).toBeVisible();
  await page.getByRole('button', { name: 'Select verse 2', exact: true }).click();
  await expect(page.getByText('Translation pcm 2')).toBeVisible();
  await page.getByRole('button', { name: 'Select verse 1', exact: true }).click();
  await expect(page.getByText('Translation pcm 1')).toBeVisible();
  expect(attempts).toBe(3);
  await expect(language).toHaveValue('pcm');
  await expect(page.getByText('Source annotation coverage', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Context coverage:', { exact: false })).toHaveCount(0);
});
