// Run from the repository root after npm run build.
// ROMANS_XML=/path/to/06-romans.xml CHROMIUM_PATH=/path/to/chromium node docs/verification/poetry-layout.mjs
// Uses a local MACULA Lowfat Romans file for a reproducible check.
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const baseUrl = 'http://127.0.0.1:4324/';
const preview = spawn('node', [
  'node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1',
  '--port', '4324', '--strictPort',
], { stdio: 'ignore' });

async function verifyPoetry() {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      if ((await fetch(baseUrl)).ok) break;
    } catch {
      // Wait for the preview server to start.
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--no-sandbox'],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true,
    });
    await context.addInitScript(() => {
      localStorage.setItem('gr:lastRef', JSON.stringify({ testament: 'gnt', bookNum: 6, chapter: 3 }));
      localStorage.setItem('gr:tutorialSeen', 'on');
      localStorage.setItem('gr:displayMode', 'both');
    });
    await context.route('**/gnt/06-romans.xml', route => route.fulfill({
      path: path.resolve(process.env.ROMANS_XML),
      contentType: 'application/xml',
    }));
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.locator('#v-3-11').waitFor();
    await page.evaluate(() => document.fonts.ready);

    for (const width of [320, 402, 1200]) {
      await page.setViewportSize({ width, height: 874 });
      const words = await page.locator('#v-3-11').evaluate(verse => {
        const surfaces = verse.querySelectorAll('.token-stack > .grc, .token-stack > .under');
        return Array.from(surfaces, surface => {
          const range = document.createRange();
          range.selectNodeContents(surface);
          const text = range.getBoundingClientRect();
          const box = surface.getBoundingClientRect();
          return {
            word: surface.textContent,
            indent: getComputedStyle(surface).textIndent,
            shift: text.x - box.x,
          };
        });
      });
      assert(words.length > 10, 'Expected Greek and gloss words in Both mode');
      for (const word of words) {
        assert.equal(parseFloat(word.indent), 0, `${word.word} inherited the poetry indent`);
        assert(Math.abs(word.shift) < 1, `${word.word} shifted outside its word box`);
      }
      console.log(`PASS ${width}px: Greek and gloss text stay within their word boxes`);
    }
  } finally {
    await browser.close();
  }
}

verifyPoetry().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => preview.kill());
