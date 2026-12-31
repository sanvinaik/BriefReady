import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ mode: 'parallel' });

const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
const bakery = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /A bakery/ }).click();
};
const accessible = async (page: Page) => {
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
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
  await page.getByRole('button', { name: 'Save', exact: true }).click();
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
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto('/');
    await fits();
    await accessible(page);
    await page.getByRole('button', { name: /yoga/ }).click();
    await tab(page, 'Questions');
    await reply(page, /answer to “Can you share/, 'not sure');
    await page.getByRole('button', { name: /answer to “What should happen/ }).click();
    await page.getByRole('button', { name: 'Make the link' }).click();
    for (const name of ['Questions', 'Review', 'Brief', 'Checklist', 'Guess check', 'Changes']) {
      await tab(page, name);
      if (name === 'Review') await page.getByRole('button', { name: '“No blog”' }).click();
      if (name === 'Guess check') {
        await page.getByLabel('Your draft').fill('We will build 9 pages and a blog in two weeks, with a contact form.');
        await page.getByRole('button', { name: 'Check my draft' }).click();
      }
      if (name === 'Brief') await page.getByRole('button', { name: 'Make the approval link' }).click();
      if (name === 'Changes') {
        await page.getByLabel('Their new message').fill('We need 9 pages now, and a shop. No contact form. Could we add a blog?');
        await page.getByRole('button', { name: 'See what changed' }).click();
      }
      await accessible(page);
      await fits();
    }
    await tab(page, 'Questions');
    const link = (await page.getByRole('link', { name: 'Open it' }).getAttribute('href'))!;
    await page.getByRole('button', { name: 'All briefs' }).click();
    await accessible(page);
    await fits();
    await page.goto(link);
    await page.getByRole('textbox').first().fill('Fifteen');
    await accessible(page);
    await fits();
  });
}

const answerOnPhone = async (page: Page, answer: (phone: Page) => Promise<void>) => {
  const link = (await page.getByRole('link', { name: 'Open it' }).getAttribute('href'))!;
  const phone = await page.context().newPage();
  await phone.setViewportSize({ width: 375, height: 800 });
  await phone.goto(link);
  await answer(phone);
  const href = (await phone.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href'))!;
  expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
  await phone.close();
  return decodeURIComponent(href.split('text=')[1]!);
};
const addReply = async (page: Page, text: string) => {
  await page.getByLabel('Paste the whole message').fill(text);
  await page.getByRole('button', { name: 'Read their reply' }).click();
};

test('the whole demo: blurry site, taps on a phone, sharp site, then the draft', async ({ page }) => {
  const problems: string[] = [];
  page.context().on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await bakery(page);
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toContainText('2 of 13 decisions confirmed 3 unclear, 8 missing');
  await expect(page.locator('.site .tab.solid')).toHaveCount(5);
  await expect(page.locator('.site .tab.dashed')).toHaveText('Blog');
  await expect(page.locator('.look.dashed')).toBeVisible();
  await expect(page.locator('.words-part.blank')).toBeVisible();

  await tab(page, 'Questions');
  await page.getByRole('button', { name: 'Make the link' }).click();
  await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible();
  const reply = await answerOnPhone(page, async (phone) => {
    await phone.getByRole('radio', { name: 'Now' }).check();
    await phone.getByRole('radio', { name: 'Big and bold' }).check();
    await phone.getByLabel('Who will write the text?').fill('I will write it');
    await phone.reload();
    await expect(phone.getByText('3 of 8 answered')).toBeVisible();
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  await addReply(page, `[14:02] Priya: ${reply}`);
  await expect(page.getByText('BriefReady can’t prove who sent a reply')).toBeVisible();
  await expect(h1).toContainText('2 of 13');
  await page.getByRole('button', { name: 'Add these answers' }).click();
  await expect(h1).toContainText('3 of 13 decisions confirmed 0 unclear, 8 missing, 2 picked by client');
  await expect(page.locator('.site .tab.named.solid')).toHaveText('Blog');
  await expect(page.locator('.look.solid .layout.bold')).toBeVisible();
  await expect(page.locator('.words-part.solid')).toBeVisible();

  await page.reload();
  await expect(h1).toContainText('2 picked by client');
  await addReply(page, reply);
  await expect(page.getByText('You’ve already added this reply.')).toBeVisible();
  await tab(page, 'Brief');
  await expect(page.getByText('Picked by client', { exact: true })).toHaveCount(2);

  await tab(page, 'Guess check');
  await page.getByRole('button', { name: 'Try a sample draft' }).click();
  await expect(page.locator('.draft .claim.none')).toHaveText([/fully responsive/, /we will write the text/, /two weeks/, /₹45,000/, /three months/, /free support/]);
  await page.reload();
  await expect(page.getByRole('heading', { name: '6 of 10 claims have no matching quote' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('a label explains itself, and lights up the words behind it', async ({ page }) => {
  await bakery(page);
  await page.getByRole('button', { name: '“Maybe a blog later”' }).click();
  await expect(page.getByText('“Maybe” shows the client hasn’t decided, so “blog” can’t be confirmed.')).toBeVisible();
  await expect(page.locator('.words .trigger')).toHaveText('Maybe');
});

test('damaged links and replies say so, and change nothing', async ({ page }) => {
  await page.goto('/#ask=1.nonsense');
  await expect(page.getByRole('heading', { name: 'This link isn’t complete' })).toBeVisible();
  await page.goto('/');
  await bakery(page);
  await tab(page, 'Questions');
  await page.getByRole('button', { name: 'Make the link' }).click();
  const reply = await answerOnPhone(page, (phone) => phone.getByRole('radio', { name: 'Later' }).check());
  await addReply(page, reply.slice(0, -2));
  await expect(page.getByText('Part of the reply code is missing or changed')).toBeVisible();
  await addReply(page, 'Sounds good, thanks!');
  await expect(page.getByText('There’s no reply code in this text')).toBeVisible();

  // The same reply in another brief points back to the right one.
  await page.getByRole('button', { name: 'All briefs' }).click();
  await page.getByRole('button', { name: /One short line/ }).click();
  await tab(page, 'Questions');
  await page.getByRole('button', { name: 'Make the link' }).click();
  await addReply(page, reply);
  await expect(page.getByText('This reply belongs to another brief')).toBeVisible();
  await page.getByRole('button', { name: 'Open it', exact: true }).click();
  await addReply(page, reply);
  await page.getByRole('button', { name: 'Add these answers' }).click();
  await tab(page, 'Brief');
  await expect(page.getByText('not in this project for now')).toBeVisible();
});

test('history keeps every brief, and never overwrites one', async ({ page }) => {
  await bakery(page);
  await page.getByRole('button', { name: 'All briefs' }).click();
  await page.getByRole('button', { name: /yoga/ }).click();
  await page.getByRole('button', { name: 'Edit message' }).click();
  await page.getByLabel('Your client’s message').fill('Build a shop website.');
  await page.getByRole('button', { name: 'Make this a separate brief' }).click();
  await page.getByRole('button', { name: 'All briefs' }).click();
  const rows = page.locator('.history li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Build a shop website.');
  await expect(rows.nth(1)).toContainText('yoga studio');
  await expect(rows.nth(2)).toContainText('2 confirmed, 3 unclear, 8 missing');

  await rows.nth(2).getByRole('button', { name: /Rename/ }).click();
  await page.getByLabel('Name of this brief').fill('Priya’s bakery');
  await page.keyboard.press('Enter');
  await page.reload();
  await page.getByRole('button', { name: 'Duplicate Priya’s bakery' }).click();
  await expect(rows).toHaveCount(4);
  await page.getByRole('button', { name: 'Delete Priya’s bakery', exact: true }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(rows).toHaveCount(4);
  await page.getByRole('button', { name: 'Delete Priya’s bakery', exact: true }).click();
  await page.getByRole('button', { name: 'Delete it' }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole('button', { name: /^Priya’s bakery \(copy\)/ }).click();
  await expect(page.locator('.words')).toContainText('5-page website');
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear everything' }).click();
  await expect(rows).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('work from the first release opens, and full storage is reported', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('once')) return;
    sessionStorage.setItem('once', '1');
    localStorage.setItem('briefready.session.v1', JSON.stringify({ draft: 'We need a blog.', message: 'We need a blog.', edits: { budget: 'Agreed' }, ticked: [], tab: 'review' }));
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('1 filled in by you');
  expect(await page.evaluate(() => localStorage.getItem('briefready.session.v1'))).toBeNull();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('1 filled in by you');
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await tab(page, 'Brief');
  await expect(page.getByText('couldn’t save your work')).toBeVisible();
});

test('without built-in AI the option is off and explained', async ({ page }) => {
  await page.addInitScript(() => { Reflect.deleteProperty(window, 'LanguageModel'); });
  await bakery(page);
  await expect(page.getByLabel('Use AI to suggest things the rules missed')).toBeDisabled();
  await expect(page.getByText('This browser has no built-in AI model')).toBeVisible();
});

test('AI only suggests exact quotes, and they count as the user’s edit', async ({ page }) => {
  await page.addInitScript(() => {
    const reply = JSON.stringify([{ quote: 'Our gran drew the logo', decision: 'branding' }, { quote: 'They want a shop', decision: 'features' }]);
    Object.defineProperty(window, 'LanguageModel', { configurable: true, value: {
      availability: async () => 'available',
      create: async () => ({ prompt: async () => reply, destroy: () => {} }),
    } });
  });
  await page.goto('/');
  await page.getByLabel('Your client’s message').fill('We need a blog. Our gran drew the logo in 1962.');
  await page.getByRole('button', { name: 'Read the message' }).click();
  const box = page.getByLabel('Use AI to suggest things the rules missed');
  await expect(box).not.toBeChecked();
  await box.check();
  await page.getByRole('button', { name: 'Look through unused sentences' }).click();
  await expect(page.getByText('Suggested by AI, for Branding')).toBeVisible();
  await expect(page.getByText('They want a shop')).toHaveCount(0);
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toContainText('1 of 13 decisions confirmed 0 unclear, 12 missing');
  await page.getByRole('button', { name: 'Add to Branding' }).click();
  await expect(h1).toContainText('1 of 13 decisions confirmed 0 unclear, 11 missing, 1 filled in by you');
  await page.reload();
  await expect(box).toBeChecked();
});

test('a later message shows what changed, then joins the brief as a question', async ({ page }) => {
  await bakery(page);
  await tab(page, 'Changes');
  await page.getByRole('button', { name: 'Try a sample message' }).click();
  await expect(page.getByRole('heading', { name: '3 things are different' })).toBeVisible();
  await expect(page.locator('.effect.changed li')).toContainText('“8 pages”');
  await expect(page.locator('.effect.changed .before')).toContainText('“5-page website”');
  const h1 = page.getByRole('heading', { level: 1 });
  await expect(h1).toContainText('2 of 13');
  await page.reload();
  await page.getByRole('button', { name: 'Add it to the brief' }).click();
  await expect(page.getByText('“5-page website” and “8 pages” don’t agree')).toBeVisible();
  await expect(page.locator('.words')).toContainText('Hi again!');
  await tab(page, 'Changes');
  await expect(page.getByLabel('Their new message')).toHaveValue('');
});

test('a chat export keeps only the client, and other files are refused', async ({ page }) => {
  await page.goto('/');
  const file = page.locator('input[type=file]');
  await file.setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(page.getByText('That kind of file can’t be read')).toBeVisible();
  await file.setInputFiles({ name: 'chat.txt', mimeType: 'text/plain', buffer: Buffer.from('12/03/26, 2:02 pm - Priya: We need 5 pages\n12/03/26, 2:03 pm - Sam: Do you want a blog?\n12/03/26, 2:05 pm - Priya: We need it by 15 January') });
  await expect(page.getByText('That kind of file can’t be read')).toHaveCount(0);
  await page.getByRole('button', { name: 'Priya', exact: true }).click();
  await expect(page.getByLabel('Your client’s message')).toHaveValue('We need 5 pages\nWe need it by 15 January');
  await expect(page.locator('.so-far')).toContainText('2 clear');
});

test('the client approves one version, and a change undoes it', async ({ page }) => {
  const problems: string[] = [];
  page.context().on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await bakery(page);
  await tab(page, 'Brief');
  await page.getByRole('button', { name: 'Make the approval link' }).click();
  const href = (await page.getByRole('link', { name: 'See what they’ll see' }).getAttribute('href'))!;
  const phone = await page.context().newPage();
  await phone.setViewportSize({ width: 375, height: 800 });
  await phone.goto(href);
  await expect(phone.getByText('“5-page website”')).toBeVisible();
  await phone.getByRole('radio', { name: 'Change something' }).check();
  await expect(phone.getByRole('link', { name: 'Send on WhatsApp' })).toHaveCount(0);
  await phone.getByLabel('What should change?').fill('Make it 6 pages');
  await accessible(phone);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await phone.getByRole('radio', { name: 'Yes, it’s right' }).check();
  const sent = decodeURIComponent((await phone.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href'))!.split('text=')[1]!);
  await phone.close();

  await page.getByLabel('Paste the message they sent back').fill('Looks good');
  await page.getByRole('button', { name: 'Check their approval' }).click();
  await expect(page.getByText('There’s no approval code')).toBeVisible();
  await page.getByLabel('Paste the message they sent back').fill(sent);
  await page.getByRole('button', { name: 'Check their approval' }).click();
  await expect(page.locator('.stamp')).toContainText('Approved by client');
  await page.reload();
  await expect(page.locator('.stamp')).toBeVisible();
  await page.getByRole('button', { name: 'Fill in Budget' }).click();
  await page.getByLabel('Budget').fill('₹45,000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.stamp')).toHaveCount(0);
  await expect(page.getByText('The brief has changed since your client approved it')).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('heading', { level: 1, name: 'Website brief' })).toBeVisible();
  for (const hidden of ['.top', '.side', '.tabs', '.approve']) await expect(page.locator(hidden)).toBeHidden();
  expect(problems).toEqual([]);
});

test('moving around animates, and quick clicks still land on the right screen', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await bakery(page);
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-move');
  const moving = await page.evaluate(async () => {
    const buttons = [...document.querySelectorAll<HTMLElement>('.tabs button')];
    buttons[2]!.click();
    const kind = document.documentElement.dataset.move;
    const sliding = () => document.getAnimations().some((a) => (a.effect as KeyframeEffect).pseudoElement?.includes('(panel)'));
    const end = performance.now() + 3000;
    while (!sliding() && performance.now() < end) await new Promise((r) => requestAnimationFrame(r));
    const panel = sliding();
    for (const b of [1, 4, 0, 3]) buttons[b]!.click();
    return { kind, panel };
  });
  expect(moving).toEqual({ kind: 'next', panel: true });
  await expect(page.getByRole('navigation').locator('[aria-current]')).toHaveText('Checklist');
  await expect(page.locator('html')).not.toHaveAttribute('data-move');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.evaluate(() => {
    document.querySelector<HTMLElement>('.tabs button')!.click();
    return [document.documentElement.dataset.move, document.querySelector('.tabs [aria-current]')!.textContent];
  })).toEqual([undefined, 'Review']);
  expect(problems).toEqual([]);
});
