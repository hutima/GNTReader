// Real mobile Chromium against a production build, with pinned Swete files
// mirrored into dist/lxx/ (see the PR validation workflow).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const url = 'http://127.0.0.1:4173/';
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], { stdio: 'inherit' });
let browser;
try {
  for (let i=0; i<80; i++) {
    try { if ((await fetch(url)).ok) break; } catch { /* wait for server */ }
    if (i === 79) throw new Error('Preview did not start');
    await new Promise(resolve => setTimeout(resolve,250));
  }
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await context.addInitScript(() => {
    localStorage.setItem('gr:tutorialSeen','on');
    if (!localStorage.getItem('gr:lastRef')) {
      localStorage.setItem('gr:lastRef',JSON.stringify({ testament:'ot', edition:'lxx', bookNum:1, chapter:1 }));
      localStorage.setItem('gr:displayMode','original');
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const pageErrors=[];
  page.on('pageerror', error=>pageErrors.push(String(error)));
  await page.goto(url);
  async function checkBook(name, opening) {
    const chapter=page.locator('#ch-1');
    await chapter.getByRole('heading',{name:name+' 1',exact:true}).waitFor();
    await page.getByRole('tab',{name:'Original',exact:true}).tap();
    await chapter.locator('.token').first().waitFor();
    assert.match(await chapter.locator('.verse').first().innerText(),opening);
    assert.equal(await chapter.locator('.under').count(),0);
    await page.getByRole('tab',{name:'Both',exact:true}).tap();
    const gloss=chapter.locator('.token-stack .under').first();
    await gloss.waitFor();
    await page.getByText('Dictionary glosses (not a translation)',{exact:false}).waitFor();
    await gloss.tap();
    const detail=page.getByRole('dialog',{name:'Word details'});
    await detail.waitFor();
    await detail.getByText('Dictionary gloss',{exact:true}).waitFor();
    await detail.getByText('Reference',{exact:true}).waitFor();
    await detail.getByRole('button',{name:'Close details'}).tap();
    await page.getByRole('tab',{name:'Gloss',exact:true}).tap();
    await chapter.locator('.token-gloss').first().waitFor();
    assert.equal(await chapter.locator('.under').count(),0);
    await page.getByRole('tab',{name:'Both',exact:true}).tap();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'page overflows mobile viewport');
    console.log('PASS '+name+' mobile Original/Both/Gloss, dictionary panel, native opening');
  }
  await checkBook('Genesis',/Ἐν\s+ἀρχῇ/u);
  async function chooseBook(name) {
    await page.locator('.title-button').tap();
    const picker=page.getByRole('dialog',{name:'Choose book and chapter'});
    await picker.getByRole('tab',{name:'Greek OT (LXX)'}).tap();
    await picker.getByRole('button',{name,exact:true}).tap();
    await picker.getByRole('button',{name:'1',exact:true}).tap();
  }
  await chooseBook('Psalms');
  await checkBook('Psalms',/Μακάριος/u);
  await chooseBook('Jeremiah');
  await checkBook('Jeremiah',/Τὸ/u);
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await page.reload();
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  await page.locator('#ch-1 .token-stack .under').first().waitFor();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('heading',{name:'Jeremiah 1',exact:true}).waitFor();
  await page.locator('#ch-1 .token-stack .under').first().waitFor();
  await page.getByRole('tab',{name:'Original',exact:true}).tap();
  assert.match(await page.locator('#ch-1 .verse').first().innerText(),/Τὸ/u);
  assert.deepEqual(pageErrors,[]);
  console.log('PASS offline reload preserves Greek and bundled glosses');
} finally {
  await browser?.close();
  server.kill();
}
