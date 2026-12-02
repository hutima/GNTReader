// Run after npm run build with playwright-core available.
// HEBREW_LOWFAT=/path/to/WLC/lowfat CHROMIUM_PATH=/path/to/chromium node docs/verification/hebrew-poetry.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const preview = spawn('node', ['node_modules/vite/bin/vite.js', 'preview',
  '--host', '127.0.0.1', '--port', '4325', '--strictPort'], { stdio: 'ignore' });
(async () => {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      if ((await fetch('http://127.0.0.1:4325/')).ok) break;
    } catch {
      // Wait for the preview server to start.
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  try {
    for (const [bookNum, chapter, verseNum] of [[19, 1, 1], [19, 3, 2], [18, 3, 3], [23, 1, 2]]) {
      const context = await browser.newContext({ viewport: { width: 320, height: 844 }, hasTouch: true, isMobile: true });
      await context.addInitScript(({ bookNum, chapter }) => {
        localStorage.setItem('gr:lastRef', JSON.stringify({ testament: 'ot', bookNum, chapter }));
        localStorage.setItem('gr:tutorialSeen', 'on');
        localStorage.setItem('gr:readingScale', '1.8');
      }, { bookNum, chapter });
      await context.route('**/*-lowfat.xml', route => route.fulfill({
        path: path.resolve(process.env.HEBREW_LOWFAT, route.request().url().split('/').pop()),
        contentType: 'application/xml',
      }));
      await context.route('**/BrownDriverBriggs.xml', route => route.fulfill({ status: 404 }));
      await context.route('**/LexicalIndex.xml', route => route.fulfill({ status: 404 }));
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      await page.goto('http://127.0.0.1:4325/', { waitUntil: 'domcontentloaded' });
      const verse = page.locator(`#v-${chapter}-${verseNum}`);
      await verse.scrollIntoViewIfNeeded();
      for (const mode of ['Original', 'Both', 'Gloss']) {
        await page.getByRole('tab', { name: mode, exact: true }).click();
        const result = await verse.evaluate(el => [...el.querySelectorAll('.poetry-line')].map(line => {
          const rule = getComputedStyle(line, '::before');
          const first = line.querySelector('.token').getBoundingClientRect();
          const words = [...line.querySelectorAll('.token')].map(token => token.getBoundingClientRect());
          const wrapped = words.find(rect => rect.top > first.top + 8);
          return {
            direction: getComputedStyle(line).direction,
            leftRule: parseFloat(rule.left), rightRule: parseFloat(rule.right),
            hangingRight: wrapped ? first.right - wrapped.right : null,
            hangingLeft: wrapped ? wrapped.left - first.left : null,
            wordCount: words.length,
            surfaces: [...line.querySelectorAll('.token-stack > .hbo, .token-stack > .under')].map(face => {
              const range = document.createRange();
              range.selectNodeContents(face);
              return { indent: getComputedStyle(face).textIndent, shift: range.getBoundingClientRect().left - face.getBoundingClientRect().left };
            }),
          };
        }));
        assert(result.length >= 2, JSON.stringify(result));
        for (const line of result) {
          assert.equal(line.direction, mode === 'Gloss' ? 'ltr' : 'rtl');
          assert.equal(mode === 'Gloss' ? line.leftRule : line.rightRule, 0, JSON.stringify(line));
          assert(line.surfaces.every(face => parseFloat(face.indent) === 0 && Math.abs(face.shift) < 1), JSON.stringify(line));
        }
        console.log(`PASS book ${bookNum} ${chapter}:${verseNum} ${mode}: ${result.length} lines, rule follows reading direction`);
      }
      await page.getByRole('tab', { name: 'Original', exact: true }).click();
      await verse.locator('.token').first().click();
      await page.getByRole('dialog', { name: 'Word details' }).waitFor();
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => preview.kill());
