// Optional Playwright acceptance suite. Uses local files under the Pages prefix
// by default. SONG_READING_URL can point to the deployed directory instead.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { plainText } from '../dist/japanese-song-reading/core.js';
import { songs } from '../dist/japanese-song-reading/songs/index.js';

const playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const engine = process.env.SONG_READING_ENGINE || 'chromium';
const remote = process.env.SONG_READING_URL;
const base = new URL(remote || 'https://reader.local.test/demo-app/dist/japanese-song-reading/');
const root = new URL('../dist/japanese-song-reading/', import.meta.url);

async function run(browser, width, height) {
  const mobile = width < 960;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text());
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
      errors.push('Unexpected request ' + url.href);
      return route.abort();
    }
    if (remote) return route.continue();
    const path = url.pathname.slice(base.pathname.length) || 'index.html';
    const file = new URL(path, root);
    assert.ok(file.href.startsWith(root.href));
    return route.fulfill({ path: fileURLToPath(file) });
  });
  const el = selector => page.locator(selector);
  const press = locator => mobile ? locator.tap() : locator.click();
  const visible = selector => el(selector + ':visible').count();
  const noOverflow = async () => {
    const overflow = await page.evaluate(() => {
      const nodes = [document.documentElement, ...document.querySelectorAll(
        '.reader-header-row, .reader-aids, .lyric-row, .japanese, .translation, #study-body, .word, button'
      )];
      return nodes.filter(n => n.clientWidth && n.scrollWidth > n.clientWidth + 1).map(n => n.id || n.className || n.tagName);
    });
    assert.deepEqual(overflow, []);
  };

  await page.goto(base.href);
  const picks = el('#lyrics .pick');
  await picks.first().waitFor();
  assert.match(await page.title(), /Japanese Song Reading/);
  assert.equal(await visible('#companion'), mobile ? 0 : 1);
  assert.ok(await visible('.pick rt'));
  assert.equal(await visible('#lyrics .translation'), 0);
  assert.equal(await el('audio, video, iframe, vite-error-overlay, nextjs-portal').count(), 0);
  if (!mobile) {
    await picks.first().focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await picks.nth(1).getAttribute('aria-current'), 'true');
    await page.keyboard.press('Enter');
    assert.ok(await el('#study-body').evaluate(n => n === document.activeElement));
    await page.keyboard.press('Escape');
    assert.ok(await picks.nth(1).evaluate(n => n === document.activeElement));
  }
  await press(el('#kana'));
  assert.equal(await visible('rt'), 0);
  await press(el('#translations'));
  assert.equal(await visible('#lyrics .translation'), songs[0].stanzas.flat().length);
  assert.equal(await visible('rt'), 0);
  await press(el('#kana'));
  assert.ok(await visible('.pick rt'));
  const middle = picks.nth(16);
  const before = await middle.evaluate(node => {
    // Scroll past the title first, so we measure the toolbar in its sticky position.
    node.scrollIntoView({ block: 'center' });
    const edge = document.querySelector('.reader-aids').getBoundingClientRect().bottom;
    window.scrollBy(0, node.getBoundingClientRect().top - edge - 4);
    return node.getBoundingClientRect().top;
  });
  await press(el('#translations'));
  assert.ok(Math.abs((await middle.boundingBox()).y - before) <= 2, 'reading position moved on toggle');
  await page.evaluate(() => window.scrollTo(0, 0));
  await press(el('.lyric-row .peek').nth(1));
  assert.equal(await visible('#lyrics .translation'), 1);
  assert.ok(await el('#translation-2').isVisible());
  await press(el('#marks'));
  assert.match(await el('.pick mark').first().evaluate(n => getComputedStyle(n).textDecorationLine), /underline/);
  await noOverflow();

  for (const song of songs) {
    await el('#song').selectOption(song.id);
    const expected = song.stanzas.map(stanza => stanza.map(l => plainText(l.jp)));
    const original = await el('.stanza').evaluateAll(groups => groups.map(group =>
      [...group.querySelectorAll('.japanese')].map(node => {
        const copy = node.cloneNode(true);
        copy.querySelectorAll('rt').forEach(r => r.remove());
        return copy.textContent;
      })
    ));
    assert.deepEqual(original, expected);
    assert.deepEqual(await el('#lyrics .translation').allTextContents(), song.stanzas.flat().map(l => l.zh));
    await press(el('#question-link'));
    assert.equal(await el('#position').textContent(), song.questionLine + ' / ' + expected.flat().length);
    if (mobile) {
      assert.ok(await el('#study-sheet').isVisible());
      await press(el('#close'));
    }
    await press(picks.first());
    assert.ok(await el('#previous').isDisabled());
    for (const [i, line] of song.stanzas.flat().entries()) {
      if (i) await press(el('#next'));
      const lesson = await el('#study-body').evaluate(node => {
        const copy = node.cloneNode(true);
        copy.querySelectorAll('rt').forEach(r => r.remove());
        const text = id => copy.querySelector('#' + id).textContent;
        return [text('excerpt'), text('excerpt-zh'), text('syntax'), text('note'),
          text('contrast'), text('example-jp'), text('example-zh'), copy.querySelectorAll('dt').length];
      });
      assert.deepEqual(lesson, [plainText(line.jp), line.zh, line.syntax, line.note, line.contrast,
        plainText(line.example[0]), line.example[1], line.words.length]);
      assert.equal(await picks.nth(i).getAttribute('aria-current'), 'true');
      await noOverflow();
    }
    assert.ok(await el('#next').isDisabled());
    await press(el('#previous'));
    await press(el('#peek-line'));
    assert.ok(await el('#excerpt-zh').isVisible());
    await press(el('#peek-example'));
    assert.ok(await el('#example-zh').isVisible());
    if (mobile) {
      await page.keyboard.press('Escape');
      await el('#study-sheet').waitFor({ state: 'hidden' });
      await page.waitForFunction(() => document.activeElement.matches('.pick[aria-current]'));
    } else {
      await press(el('#toggle-study'));
      assert.ok(await el('#companion').isHidden());
      await press(el('#toggle-study'));
      assert.ok(await el('#companion').isVisible());
    }
  }

  assert.equal(new URL(page.url()).searchParams.get('song'), songs.at(-1).id);
  await press(el('summary'));
  await press(el('#larger'));
  await press(el('#larger'));
  await el('#theme').selectOption('dark');
  await page.keyboard.press('Escape');
  assert.equal(await el('#settings').getAttribute('open'), null);
  await press(el('#translations'));
  await page.reload();
  await picks.first().waitFor();
  assert.equal(await el('#song').inputValue(), songs.at(-1).id);
  assert.equal(await el('html').getAttribute('data-theme'), 'dark');
  assert.equal(await el('html').getAttribute('data-size'), '3');
  assert.equal(await visible('#lyrics .translation'), songs.at(-1).stanzas.flat().length);
  await noOverflow();
  await press(picks.nth(19));
  await noOverflow();
  if (mobile) await press(el('#close'));
  await page.goBack();
  await page.waitForFunction(first => document.querySelector('#song').value === first, songs[0].id);
  await page.goForward();
  await page.waitForFunction(last => document.querySelector('#song').value === last, songs.at(-1).id);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage disabled'); } });
  });
  await page.goto(base.href + '?song=unknown');
  await picks.first().waitFor();
  assert.equal(await el('#song').inputValue(), songs[0].id);
  await press(el('#translations'));
  assert.equal(await visible('#lyrics .translation'), songs[0].stanzas.flat().length);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS', engine, width + 'x' + height, 'lyrics, notes, navigation, preferences and layout');
}

const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH || undefined });
try {
  for (const [width, height] of [[1440, 960], [390, 844], [320, 568]]) {
    await run(browser, width, height);
  }
} finally {
  await browser.close();
}
