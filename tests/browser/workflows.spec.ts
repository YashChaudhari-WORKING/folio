import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const browserErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  browserErrors.set(page, []);
  page.on('pageerror', (error) => browserErrors.get(page)!.push(error.message));
});
test.afterEach(async ({ page }) => {
  expect(browserErrors.get(page), 'Unexpected browser errors').toEqual([]);
});

async function start(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'New document', exact: true })).toBeEnabled();
}
async function switchAccount(page: Page, name: string) {
  await page.getByRole('button', { name: /^Switch demo account/ }).click();
  await page.getByRole('button', { name: new RegExp(name + '.*Switch') }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}

test('create, format, save, reopen, export, and search', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await page.getByRole('textbox', { name: 'Document title' }).fill('A thoughtful product plan');
  const editor = page.getByRole('textbox', { name: 'Document content' });
  await editor.click();
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.type('A useful beginning');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Small, focused, and ready to share.');
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  const url = page.url();
  await page.reload();
  await expect(editor.locator('strong')).toHaveText('A useful beginning');
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue(
    'A thoughtful product plan',
  );
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  expect((await downloadPromise).suggestedFilename()).toBe('A thoughtful product plan.html');
  await page.getByRole('button', { name: 'Back to documents', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search documents' }).fill('thoughtful product');
  await expect(
    page.getByRole('button', { name: 'Open A thoughtful product plan', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Open Design principles', exact: true }),
  ).not.toBeVisible();
  await page.goto(url);
  await expect(editor).toContainText('Small, focused, and ready to share.');
});

test('share as viewer, verify read-only, upgrade to editor, and revoke', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await page.getByRole('textbox', { name: 'Document title' }).fill('Sharing that works');
  await page.getByRole('textbox', { name: 'Document content' }).fill('A real shared document.');
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  const documentUrl = page.url();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await page.getByRole('combobox', { name: 'Teammate to share with' }).selectOption('nina');
  await page.getByRole('combobox', { name: 'Permission for teammate' }).selectOption('viewer');
  await page.getByRole('dialog').getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Access for Nina Patel' })).toHaveValue('viewer');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await switchAccount(page, 'Nina Patel');
  await page.getByRole('button', { name: 'Open Sharing that works', exact: true }).click();
  await expect(page.getByText('You have view-only access.', { exact: false })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toHaveAttribute(
    'contenteditable',
    'false',
  );
  await expect(page.getByRole('button', { name: 'Bold', exact: true })).toBeDisabled();
  await switchAccount(page, 'Maya Chen');
  await page.goto(documentUrl);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await page.getByRole('combobox', { name: 'Access for Nina Patel' }).selectOption('editor');
  await expect(page.getByRole('combobox', { name: 'Access for Nina Patel' })).toBeEnabled();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await switchAccount(page, 'Nina Patel');
  await page.goto(documentUrl);
  await expect(page.getByRole('textbox', { name: 'Document content' })).toHaveAttribute(
    'contenteditable',
    'true',
  );
  await page.getByRole('textbox', { name: 'Document content' }).fill('Nina made this clearer.');
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await switchAccount(page, 'Maya Chen');
  await page.goto(documentUrl);
  await expect(page.getByRole('textbox', { name: 'Document content' })).toContainText(
    'Nina made this clearer.',
  );
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await page.getByRole('combobox', { name: 'Access for Nina Patel' }).selectOption('remove');
  await expect(page.getByRole('combobox', { name: 'Access for Nina Patel' })).not.toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await switchAccount(page, 'Nina Patel');
  await page.goto(documentUrl);
  await expect(page.getByRole('heading', { name: 'This page isn’t available.' })).toBeVisible();
});

test('imports Markdown and preserves structure', async ({ page }) => {
  await start(page);
  await page.getByLabel('Import a text or Markdown file').setInputFiles({
    name: 'Research notes.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Research notes\n\n- **A useful finding**\n- A question worth asking'),
  });
  const editor = page.getByRole('textbox', { name: 'Document content' });
  await expect(editor.locator('h1')).toHaveText('Research notes');
  await expect(editor.locator('ul li')).toHaveCount(2);
  await expect(editor.locator('strong')).toHaveText('A useful finding');
  await page.reload();
  await expect(editor.locator('ul li')).toHaveCount(2);
});

test('surfaces failed saves, keeps the draft, and supports retry', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toBeVisible();
  await page.route('**/api/documents/*', async (route) => {
    if (route.request().method() === 'PUT')
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'A temporary connection issue.' }),
      });
    return route.continue();
  });
  await page.getByRole('textbox', { name: 'Document content' }).fill('Keep this thought safe.');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Your latest changes haven’t saved.' }),
  ).toBeVisible();
  await page.unroute('**/api/documents/*');
  await page.getByRole('button', { name: 'Retry save', exact: true }).click();
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toHaveText(
    'Keep this thought safe.',
  );
});

test('conflicting tabs cannot silently overwrite each other', async ({ page, context }) => {
  await start(page);
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole('textbox', { name: 'Document content' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Document content' }).fill('The first tab saved this.');
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await other
    .getByRole('textbox', { name: 'Document content' })
    .fill('The second tab has a different thought.');
  await expect(other.getByText('Let’s keep everyone’s work safe.', { exact: true })).toBeVisible();
  await expect(other.getByRole('textbox', { name: 'Document content' })).toHaveText(
    'The second tab has a different thought.',
  );
  await other.getByRole('button', { name: 'Load latest', exact: true }).click();
  await other.getByRole('button', { name: 'Load latest version', exact: true }).click();
  await expect(other.getByRole('textbox', { name: 'Document content' })).toHaveText(
    'The first tab saved this.',
  );
  await other.close();
});

test('server saves still work when optional browser storage is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['getItem', 'setItem', 'removeItem']) {
      Object.defineProperty(Storage.prototype, name, {
        value: () => {
          throw new Error('Storage disabled');
        },
        configurable: true,
      });
    }
  });
  await start(page);
  await page.getByRole('button', { name: 'New document', exact: true }).click();
  await page.getByRole('textbox', { name: 'Document content' }).fill('Still saved to Postgres.');
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toHaveText(
    'Still saved to Postgres.',
  );
});

test('desktop and phone layouts stay usable without horizontal overflow', async ({ page }) => {
  await start(page);
  await page.evaluate(() => document.fonts.ready);
  await mkdir('delivery/screenshots', { recursive: true });
  await page.screenshot({ path: 'delivery/screenshots/workspace-desktop.png', fullPage: true });
  await page
    .getByRole('button', { name: 'Open A little space for big ideas', exact: true })
    .click();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toBeVisible();
  await page.screenshot({ path: 'delivery/screenshots/editor-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByText('People with access', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'delivery/screenshots/sharing-desktop.png' });
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBeTruthy();
  await page.screenshot({
    path: 'delivery/screenshots/editor-mobile.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Back to documents', exact: true }).click();
  await expect(page.getByRole('button', { name: 'New document', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBeTruthy();
  await page.screenshot({
    path: 'delivery/screenshots/workspace-mobile.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Switch demo account/ })).toBeVisible();
});
