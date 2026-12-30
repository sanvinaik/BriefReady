import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ mode: 'parallel' });

const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
const bakery = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /A bakery/ }).click();
};
const accessible = async (page: Page) => {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([]);
};

test('paste to copy, and a refresh loses nothing', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('/');
  await page.getByLabel('Your client’s message').fill('We need a 5-page website. Something modern. We need it by 15 January.');
  await page.getByRole('button', { name: 'Read the message' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2 of 13 decisions confirmed');

  await tab(page, 'Brief');
  await page.getByRole('button', { name: 'Fill in Budget' }).click();
  await page.getByLabel('Budget').fill('Agreed on the phone');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Edited by you')).toBeVisible();
  await tab(page, 'Checklist');
  await page.getByRole('checkbox').first().check();

  await page.reload();
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('1 filled in by you');

  await tab(page, 'Brief');
  await page.getByRole('button', { name: 'Copy brief' }).click();
  await expect(page.getByText('Copied')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('Deadline: “by 15 January” (from the client)');
  expect(copied).toContain('Budget: Agreed on the phone (added by us)');
  await tab(page, 'Questions');
  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.getByText('Copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Hi! [\s\S]*\n1\. /);
  expect(problems).toEqual([]);
});

test('findings and phrases point at each other, by mouse and keyboard', async ({ page }) => {
  await bakery(page);
  await page.getByRole('button', { name: '“by 15 January”' }).click();
  await expect(page.getByRole('button', { name: 'by 15 January: clear' })).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Questions');
  await page.getByRole('button', { name: 'modern: unclear' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '“modern”' })).toHaveAttribute('aria-pressed', 'true');
});

test('pasted HTML is shown, never run, and the page cannot reach the network', async ({ page }) => {
  await page.goto('/');
  const text = 'We need a blog <img src=x onerror="window.hacked=1"> by 15 January';
  await page.getByLabel('Your client’s message').fill(text);
  await page.getByRole('button', { name: 'Read the message' }).click();
  await expect(page.locator('.words')).toHaveText(text);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
  expect(await page.evaluate(() => fetch('/icon.svg').then(() => 'sent', () => 'blocked'))).toBe('blocked');
});

test('empty box, blocked copying, damaged save and clearing', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('once')) { localStorage.setItem('briefready.session.v1', '{"message":5}'); sessionStorage.setItem('once', '1'); }
    navigator.clipboard.writeText = () => Promise.reject(new Error('blocked'));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Read the message' }).click();
  await expect(page.getByText('There’s nothing to read yet')).toBeVisible();
  await page.getByRole('button', { name: /A bakery/ }).click();
  await tab(page, 'Questions');
  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.getByLabel('Text to copy')).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear everything' }).click();
  await expect(page.getByLabel('Your client’s message')).toHaveValue('');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

const reply = async (page: Page, question: string | RegExp, text: string) => {
  await page.getByRole('button', { name: question }).click();
  await page.getByLabel('What they said').fill(text);
  await page.getByRole('button', { name: /Check their answer|Save their reply/ }).click();
};

test('three clear answers fill three fields, "maybe in March" doesn’t, and a refresh loses nothing', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Your client’s message').fill('We need a 5-page website for our bakery.');
  await page.getByRole('button', { name: 'Read the message' }).click();
  await tab(page, 'Questions');
  await reply(page, /answer to “When does/, 'maybe in March');
  await expect(page.getByText('the question stays open')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('1 of 13 decisions confirmed');
  await reply(page, /answer to “You said “maybe in March”/, '15 March');
  await reply(page, /answer to “What budget/, '₹40,000');
  await reply(page, /answer to “Do you already have a domain/, 'Yes');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('4 of 13 decisions confirmed');
  await tab(page, 'Brief');
  await expect(page.getByText('Answer to “What budget have you set aside for this?”')).toBeVisible();
  await tab(page, 'Questions');
  await page.getByRole('button', { name: 'Remove the answer “Yes”' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('3 of 13 decisions confirmed');
});

test('follow-ups, formats and rewording', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /yoga/ }).click();
  await tab(page, 'Questions');
  await reply(page, /answer to “What can people book/, 'Classes, and Meera');
  await tab(page, 'Brief');
  await expect(page.getByText('Classes, and Meera')).toBeVisible();
  await tab(page, 'Questions');
  const box = page.getByLabel('Message to send');
  await page.getByRole('radio', { name: 'Email' }).check();
  await expect(box).toHaveValue(/^Subject: /);
  await box.fill('My own words');
  await page.getByRole('radio', { name: 'Plain list' }).check();
  await expect(box).toHaveValue(/^1\. /);
  await page.reload();
  await page.getByRole('radio', { name: 'Email' }).check();
  await expect(box).toHaveValue('My own words');
  await page.getByRole('button', { name: 'Undo my changes' }).click();
  await expect(box).toHaveValue(/^Subject: /);
});

test('an unused sentence can be added to a field', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Your client’s message').fill('We need a blog. Our gran drew the logo in 1962.');
  await page.getByRole('button', { name: 'Read the message' }).click();
  await page.getByLabel(/Add “Our gran/).selectOption('Branding');
  await expect(page.getByText('In Branding', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('1 filled in by you');
});

for (const [size, width] of [['laptop', 1280], ['phone', 375]] as const) {
  test(`every screen passes axe and fits on a ${size}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await accessible(page);
    await page.getByRole('button', { name: /yoga/ }).click();
    await tab(page, 'Questions');
    await reply(page, /answer to “Can you share/, 'not sure');
    await page.getByRole('button', { name: /answer to “What should happen/ }).click();
    for (const name of ['Questions', 'Review', 'Brief', 'Checklist']) {
      await tab(page, name);
      await accessible(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
