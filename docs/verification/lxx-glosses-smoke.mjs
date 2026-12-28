// Real mobile Chromium against a production build, with pinned Swete and Matthew XML
// mirrored into dist/ (see the PR validation workflow).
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
    assert.equal(await page.getByText('Dictionary glosses (not a translation)',{exact:false}).count(),0);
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
  const detail = page.getByRole('dialog', { name: 'Word details' });
  async function checkGenesisBrackets() {
    const verse = page.locator('#v-1-22');
    const restored = verse.locator('.token').filter({ has: page.getByText('θ[εὸς', { exact: true }) });
    await page.getByRole('tab', { name: 'Original', exact: true }).tap();
    await restored.waitFor();
    assert.equal(await restored.count(), 1);
    assert.equal(await verse.locator('.verse-num').textContent(), '22');
    assert.match(await verse.locator(':scope > .grc').textContent(), /θ\[εὸς λέγων\]/u);
    assert.equal(await page.locator('#v-1-23 .token').getByText('ἐγέ]νετο', { exact: true }).count(), 1);

    await page.getByRole('tab', { name: 'Both', exact: true }).tap();
    assert.equal(await restored.locator('.under').count(), 1);
    assert.equal(await verse.locator('.token').filter({ has: page.getByText('θα]λάσσαις', { exact: true }) })
      .locator('.under').count(), 1);
    const restoredIndex = await restored.evaluate(element =>
      [...element.closest('.verse').querySelectorAll('.token')].indexOf(element));
    await page.getByRole('tab', { name: 'Gloss', exact: true }).tap();
    const gloss = verse.locator('.token').nth(restoredIndex).locator('.token-gloss');
    assert.equal(await gloss.count(), 1);
    await gloss.tap();
    await detail.getByText('Genesis 1:22', { exact: true }).waitFor();
    await detail.getByText('masculine nominative singular', { exact: true }).waitFor();
    await detail.getByRole('region', { name: 'Also in the Greek NT' }).getByText(/G2316 ·/u).waitFor();
    await detail.getByRole('button', { name: 'Close details' }).tap();
    await page.getByRole('tab', { name: 'Both', exact: true }).tap();
  }
  await checkGenesisBrackets();
  await page.locator('#v-1-10 .token').filter({ hasText: 'συστήματα' })
    .getByText('collection', { exact: true }).waitFor();
  await page.locator('#v-1-11 .token').filter({ hasText: 'καθ’' })
    .getByText('according to', { exact: true }).waitFor();
  console.log('PASS restored Genesis words preserve brackets and have one gloss and one tap target');
  const article = page.locator('#v-1-1 .token-stack').filter({ hasText: 'τὸν' });
  await article.getByText('the', { exact: true }).tap();
  await detail.getByText(/the\/this\/who/u).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await page.getByRole('tab', { name: 'Gloss', exact: true }).tap();
  assert.equal(await page.locator('#v-1-1 .token-gloss').getByText('the/this/who', { exact: true }).count(), 0);
  await page.getByRole('tab', { name: 'Both', exact: true }).tap();
  await page.locator('#v-1-1 .token').getByText('Ἐν', { exact: true }).tap();
  const reviewed = detail.getByRole('region', { name: 'Also in the Greek NT' });
  await reviewed.getByText(/G1722 · 2,737 verified occurrences/u).waitFor();
  assert.equal(await reviewed.getByText('NT word study', { exact: true }).count(), 0);
  await detail.getByRole('button', { name: 'Close details' }).tap();
  async function openCrosswalk() {
    await page.locator('#v-1-1 .token').getByText('ἀρχῇ', { exact: true }).tap();
    const section = detail.getByRole('region', { name: 'Also in the Greek NT' });
    await section.getByText(/G746 · 55 occurrences/u).waitFor();
    await detail.getByText('Genesis 1:1', { exact: true }).waitFor();
    return section;
  }
  async function followCrosswalk(section) {
    await section.getByRole('button', { name: 'Matthew 19:4', exact: true }).tap();
    await detail.waitFor({ state: 'hidden' });
    await page.getByRole('heading', { name: 'Matthew 19', exact: true }).waitFor();
    const occurrence = page.locator('#v-19-4').getByText('ἀρχῆς', { exact: true });
    await occurrence.waitFor();
    await page.waitForFunction(() => {
      const target = document.querySelector('#v-19-4')?.getBoundingClientRect();
      return target && target.top >= 0 && target.bottom <= innerHeight;
    });
    return occurrence;
  }
  await page.getByRole('button', { name: 'Hebrew', exact: true }).tap();
  await page.locator('#v-1-1 .hbo').first().waitFor();
  await page.getByRole('button', { name: 'Greek (LXX)', exact: true }).tap();
  await page.getByRole('tab', { name: 'Original', exact: true }).tap();
  await page.locator('#v-1-1 .token').getByText(/^ἐπο[ίί]ησεν$/u).tap();
  await detail.getByRole('region', { name: 'Also in the Greek NT' })
    .getByText(/G4160 · 568 verified occurrences/u).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await page.locator('#v-1-2 .token').getByText('ἦν', { exact: true }).tap();
  const family = detail.getByRole('region', { name: 'Also in the Greek NT' });
  await family.getByText(/G1510 · 2,458 occurrences/u).waitFor();
  await family.getByText(/Includes 16 Strong’s entries/u).waitFor();
  await family.getByText('NT word study', { exact: true }).tap();
  await family.getByText('2,458×', { exact: true }).waitFor();
  await family.getByRole('button', { name: 'Matthew 1:18', exact: true }).tap();
  await detail.waitFor({ state: 'hidden' });
  await page.locator('#v-1-18').getByText('ἦν', { exact: true }).waitFor();
  console.log('PASS inflection family count, combined NT word study and link to a non-primary Strong’s bucket');
  await chooseBook('Genesis');
  await page.getByRole('heading', { name: 'Genesis 1', exact: true }).waitFor();
  const section = await openCrosswalk();
  await section.getByText('NT word study', { exact: true }).tap();
  await section.getByText('Gloss distribution', { exact: true }).waitFor();
  const occurrence = await followCrosswalk(section);
  await occurrence.tap();
  await detail.getByRole('region', { name: 'Word study', exact: true }).getByRole('heading', { name: 'Gloss distribution' }).waitFor();
  assert.equal(await detail.getByRole('region', { name: 'Also in the Greek NT' }).count(), 0);
  await detail.getByRole('button', { name: 'Close details' }).tap();
  console.log('PASS Hebrew/Greek switch, matched and withheld links, NT word study and exact verse navigation');
  async function chooseBook(name, chapter = 1) {
    await page.locator('.title-button').tap();
    const picker=page.getByRole('dialog',{name:'Choose book and chapter'});
    await picker.getByRole('tab',{name:'Greek OT (LXX)'}).tap();
    await picker.getByRole('button',{name,exact:true}).tap();
    await picker.getByRole('button',{name:String(chapter),exact:true}).tap();
  }
  await chooseBook('Jonah');
  await checkBook('Jonah', /Καὶ\s+ἐγένετο/u);
  const command = page.locator('#v-1-2 .token-stack').filter({ hasText: 'Ἀνάστηθι' });
  await command.getByText('to arise', { exact: true }).tap();
  await detail.getByText('Jonah 1:2', { exact: true }).waitFor();
  await detail.getByText('aorist imperative active 2nd singular', { exact: true }).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  const prophet = page.locator('#v-1-1 .token-stack').filter({ hasText: 'Ἰωνᾶν' });
  await prophet.getByText('Jonah', { exact: true }).tap();
  await detail.getByText('Jonah 1:1', { exact: true }).waitFor();
  await detail.getByText('masculine accusative singular', { exact: true }).waitFor();
  await detail.getByText('— GNT Reader', { exact: true }).waitFor();
  const prophetLinks = detail.getByRole('region', { name: 'Also in the Greek NT' });
  await prophetLinks.getByText(/G2495 · 9 verified occurrences/u).waitFor();
  await prophetLinks.getByRole('button', { name: 'Matthew 12:39', exact: true }).tap();
  await detail.waitFor({ state: 'hidden' });
  await page.locator('#v-12-39 .token').getByText('Ἰωνᾶ', { exact: true }).waitFor();

  await chooseBook('Jonah', 2);
  await page.getByRole('tab', { name: 'Original', exact: true }).tap();
  await page.locator('#v-2-1 .token').getByText('κήτει', { exact: true }).tap();
  await detail.getByText('Jonah 2:1', { exact: true }).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await page.locator('#v-2-5 .token').getByText('ναὸν', { exact: true }).waitFor();
  for (const [label, firstWord] of [[5, 'καὶ'], [8, 'ἐν'], [10, 'ἐγὼ']]) {
    const verse = page.locator('#v-2-' + label);
    assert.equal(await verse.locator('.verse-num').textContent(), String(label));
    assert.ok((await verse.locator('.grc').first().textContent()).trimStart().startsWith(firstWord));
  }
  await page.getByRole('button', { name: 'Hebrew', exact: true }).tap();
  await page.locator('#v-2-1 .hbo').first().waitFor();
  await page.getByRole('button', { name: 'Greek (LXX)', exact: true }).tap();
  await page.locator('#v-2-1 .token').getByText('κήτει', { exact: true }).waitFor();
  await chooseBook('Jonah', 4);
  await page.locator('#v-4-11 .token').getByText('Νινευὴ', { exact: true }).tap();
  await detail.getByText('Jonah 4:11', { exact: true }).waitFor();
  assert.equal(await detail.getByRole('region', { name: 'Also in the Greek NT' }).count(), 0);
  await detail.getByRole('button', { name: 'Close details' }).tap();
  console.log('PASS Jonah native references, Hebrew round trip, editorial parsing and gloss, and verified NT occurrence');
  await chooseBook('Nahum');
  await checkBook('Nahum', /Λῆμμα\s+Νινευή/u);
  const oracle = page.locator('#v-1-1 .token-stack').filter({ hasText: 'Λῆμμα' });
  await oracle.getByText('oracle', { exact: true }).tap();
  await detail.getByText('Nahum 1:1', { exact: true }).waitFor();
  await detail.getByText('— GNT Reader', { exact: true }).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();

  await chooseBook('Nahum', 2);
  await page.getByRole('tab', { name: 'Original', exact: true }).tap();
  const nahumOpening = page.locator('#v-2-1');
  await nahumOpening.locator('.token').getByText('Συντετέλεσται', { exact: true }).tap();
  assert.equal(await nahumOpening.locator('.verse-num').textContent(), '1');
  assert.ok((await nahumOpening.locator(':scope > .grc').textContent()).trimStart().startsWith('Συντετέλεσται'));
  await detail.getByText('Nahum 2:1', { exact: true }).waitFor();
  await detail.getByText('perfect indicative middle/passive 3rd singular', { exact: true }).waitFor();
  await detail.getByRole('region', { name: 'Also in the Greek NT' }).getByText(/G4931 · 6 occurrences/u).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();

  async function waitForNahumAnchor(selector) {
    await page.waitForFunction((selector) => {
      const verse = document.querySelector(selector);
      const scroller = verse?.closest('.reader');
      if (!verse || !scroller) return false;
      const target = verse.getBoundingClientRect();
      const viewport = scroller.getBoundingClientRect();
      return target.top >= viewport.top && target.bottom <= viewport.bottom;
    }, selector);
  }
  await page.getByRole('button', { name: 'Hebrew', exact: true }).tap();
  await page.locator('#v-2-1 .hbo').getByText('מְבַשֵּׂר֙', { exact: true }).waitFor();
  await waitForNahumAnchor('#v-2-1');
  await page.getByRole('button', { name: 'Greek (LXX)', exact: true }).tap();
  const messenger = page.locator('#v-1-15 .token').getByText('εὐαγγελιζομένου', { exact: true });
  await messenger.waitFor();
  await waitForNahumAnchor('#v-1-15');
  await messenger.tap();
  await detail.getByText('Nahum 1:15', { exact: true }).waitFor();
  await detail.getByRole('region', { name: 'Also in the Greek NT' })
    .getByText(/G2097 · 54 verified occurrences/u).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await chooseBook('Nahum', 2);
  await page.locator('#v-2-3 .token').getByText('Ἰσραήλ', { exact: true }).tap();
  const israelLinks = detail.getByRole('region', { name: 'Also in the Greek NT' });
  await israelLinks.getByText(/G2474 · 67 verified occurrences/u).waitFor();
  await israelLinks.getByRole('button', { name: 'Matthew 2:6', exact: true }).tap();
  await detail.waitFor({ state: 'hidden' });
  await page.locator('#v-2-6 .token').getByText('Ἰσραήλ', { exact: true }).waitFor();
  console.log('PASS Nahum native verse label, parsing, NT occurrence and Hebrew messenger boundary');
  await chooseBook('Habakkuk');
  await checkBook('Habakkuk', /Τὸ\s+λῆμμα/u);
  await chooseBook('Habakkuk', 2);
  await page.getByRole('tab', { name: 'Original', exact: true }).tap();
  await page.locator('#v-2-4 .token').getByText('πίστεως', { exact: true }).tap();
  await detail.getByText('Habakkuk 2:4', { exact: true }).waitFor();
  await detail.getByText('feminine genitive singular', { exact: true }).waitFor();
  await detail.getByRole('region', { name: 'Also in the Greek NT' }).getByText(/G4102 ·/u).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await page.getByRole('tab', { name: 'Both', exact: true }).tap();
  await page.locator('#v-2-5 .token').getByText('arrogant', { exact: true }).tap();
  await detail.getByText('Contextual gloss', { exact: true }).waitFor();
  await detail.getByText('Unverified', { exact: true }).waitFor();
  await detail.getByRole('link', { name: 'Brenton LXX, Habakkuk 2:5' }).waitFor();
  assert.equal(await detail.getByRole('region', { name: 'Also in the Greek NT' }).count(), 0);
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await page.getByRole('tab', { name: 'Original', exact: true }).tap();
  await chooseBook('Habakkuk', 3);
  const prayer = page.locator('#v-3-1 .token').getByText('Προσευχὴ', { exact: true });
  await prayer.waitFor();
  const habVerse = page.locator('#v-3-3');
  assert.equal(await habVerse.locator('.verse-num').textContent(), '3');
  assert.match(await habVerse.locator(':scope > .grc').textContent(), /^ὁ θεὸς/u);
  await habVerse.locator('.token').getByText(/^δι[άά]ψαλμα$/u).waitFor();
  await page.getByRole('button', { name: 'Hebrew', exact: true }).tap();
  const hebrewPrayer = page.locator('#v-3-1 .hbo').first();
  await hebrewPrayer.waitFor();
  assert.equal((await hebrewPrayer.textContent()).normalize('NFD').replace(/\p{M}/gu, ''), 'תפלה');
  await page.getByRole('button', { name: 'Greek (LXX)', exact: true }).tap();
  await prayer.waitFor();
  console.log('PASS Habakkuk Hebrew/Greek prayer opening, single verse label, marker, parse and NT link');
  await chooseBook('Zephaniah');
  await checkBook('Zephaniah', /Λόγος\s+Κυρίου/u);
  await page.locator('#v-1-1 .token-stack').filter({ hasText: 'Σοφονίαν' })
    .getByText('Zephaniah', { exact: true }).tap();
  await detail.getByText('Zephaniah 1:1', { exact: true }).waitFor();
  await detail.getByText('masculine accusative singular', { exact: true }).waitFor();
  await detail.getByText('— GNT Reader', { exact: true }).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await page.getByRole('tab', { name: 'Original', exact: true }).tap();
  await page.locator('#v-1-1 .token').getByText('Λόγος', { exact: true }).tap();
  const zephaniahLinks = detail.getByRole('region', { name: 'Also in the Greek NT' });
  await zephaniahLinks.getByText(/G3056 ·/u).waitFor();
  await zephaniahLinks.getByRole('button', { name: 'Matthew 5:32', exact: true }).tap();
  await detail.waitFor({ state: 'hidden' });
  await page.locator('#v-5-32 .token').getByText('λόγου', { exact: true }).waitFor();

  await chooseBook('Zephaniah', 3);
  const zephaniahGreek = page.locator('#ch-3 .verse-num');
  await zephaniahGreek.last().waitFor();
  assert.deepEqual(await zephaniahGreek.allTextContents(),
    Array.from({ length: 20 }, (_, i) => String(i + 1)).filter(label => label !== '13'));
  assert.doesNotMatch(await page.locator('#v-3-12 > .grc').textContent(), /¹³/u);
  await page.locator('#v-3-12 .token').getByText('κατάλοιποι', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Hebrew', exact: true }).tap();
  const nineveh = page.locator('#v-2-15 .hbo').first();
  await nineveh.waitFor();
  assert.equal((await nineveh.textContent()).normalize('NFD').replace(/\p{M}/gu, ''), 'זאת');
  await page.locator('.title-button').tap();
  const zephaniahHebrewPicker = page.getByRole('dialog', { name: 'Choose book and chapter' });
  await zephaniahHebrewPicker.getByRole('tab', { name: 'Hebrew OT', selected: true }).waitFor();
  await zephaniahHebrewPicker.getByRole('button', { name: 'Zephaniah', exact: true }).tap();
  await zephaniahHebrewPicker.getByRole('button', { name: '3', exact: true }).tap();
  await page.locator('#v-3-1 .hbo').first().waitFor();
  await page.getByRole('button', { name: 'Greek (LXX)', exact: true }).tap();
  await page.locator('#v-3-2 .token').getByText('περιστερά', { exact: true }).waitFor();
  await page.waitForFunction(() => {
    const verse = document.querySelector('#v-3-2')?.getBoundingClientRect();
    return verse && verse.top >= 0 && verse.top < innerHeight / 2;
  });
  console.log('PASS Zephaniah native labels, parsing, NT occurrence, and Hebrew/Greek anchors');
  await chooseBook('Baruch');
  await checkBook('Baruch', /Καὶ\s+οὗτοι/u);
  await page.locator('#v-1-1 .token').getByText('λόγοι', { exact: true }).tap();
  await detail.getByText('Baruch 1:1', { exact: true }).waitFor();
  await detail.getByText('masculine nominative/vocative plural', { exact: true }).waitFor();
  await detail.getByRole('region', { name: 'Also in the Greek NT' }).getByText(/G3056 ·/u).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await page.getByRole('button', { name: 'Hebrew', exact: true }).tap();
  const noCounterpart = page.getByRole('dialog', { name: 'Choose book and chapter' });
  await noCounterpart.getByRole('tab', { name: 'Hebrew OT', selected: true }).waitFor();
  assert.equal(await noCounterpart.getByRole('button', { name: 'Baruch', exact: true }).count(), 0);
  await noCounterpart.getByRole('tab', { name: 'Greek OT (LXX)' }).tap();
  await noCounterpart.getByRole('button', { name: 'Psalms', exact: true }).tap();
  await noCounterpart.getByRole('button', { name: '1', exact: true }).tap();
  console.log('PASS Baruch Swete reference, parsing, NT link, and Hebrew picker fallback');
  await checkBook('Psalms',/Μακάριος/u);
  await chooseBook('Genesis', 13);
  const contextualVerb = page.locator('#v-13-2 .token').filter({ hasText: 'ἢν' });
  await contextualVerb.getByText('was', { exact: true }).tap();
  await detail.getByText('Unverified', { exact: true }).waitFor();
  await detail.getByRole('link', { name: 'Open LXX, Genesis 13:2' }).waitFor();
  assert.equal(await detail.getByRole('region', { name: 'Also in the Greek NT' }).count(), 0);
  await detail.getByRole('button', { name: 'Close details' }).tap();
  console.log('PASS Open LXX contextual gloss, attribution, and unverified parsing');
  await chooseBook('Jeremiah');
  await checkBook('Jeremiah',/Τὸ/u);
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await page.reload();
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  await page.locator('#ch-1 .token-stack .under').first().waitFor();
  async function openLexicon() {
    await page.getByRole('button', { name: 'Settings', exact: true }).press('Enter');
    await page.getByRole('button', { name: 'Browse Strong’s lexicon' }).press('Enter');
    const lexicon = page.getByRole('dialog', { name: 'Strong’s lexicon' });
    const combined = lexicon.getByRole('button', { name: 'LXX + NT', exact: true });
    // Activate the native button without depending on the sheet's changing
    // height as the Strong's results load.
    if (await combined.getAttribute('aria-pressed') !== 'true') await combined.press('Enter');
    await lexicon.getByRole('button', { name: 'LXX + NT', exact: true, pressed: true }).waitFor();
    return lexicon;
  }
  const lexicon = await openLexicon();
  await lexicon.getByRole('searchbox', { name: 'Greek lemma' }).fill('αρχη');
  await lexicon.getByText('ἀρχή · Shared', { exact: true }).tap();
  await lexicon.getByRole('heading', { name: 'Greek NT · 55 occurrences' }).waitFor();
  await lexicon.getByRole('heading', { name: /^Swete LXX · \d+ annotated occurrences$/u }).waitFor();
  await lexicon.getByRole('button', { name: 'Baruch 3:26', exact: true }).waitFor();
  await lexicon.getByRole('button', { name: 'Genesis 1:1', exact: true }).press('Enter');
  await lexicon.waitFor({ state: 'hidden' });
  await page.getByRole('heading', { name: 'Genesis 1', exact: true }).waitFor();
  const separate = await openLexicon();
  await separate.getByRole('searchbox', { name: 'Greek lemma' }).fill('πᾶς');
  await separate.getByText('πᾶς · LXX only', { exact: true }).first().tap();
  await separate.getByText(/NT identity unresolved/u).first().waitFor();
  await separate.getByLabel('Corpus').selectOption('nt');
  await separate.getByText('πᾶς · NT only', { exact: true }).first().waitFor();
  await page.locator('.sheet-backdrop').tap({ position: { x: 5, y: 5 } });
  await separate.waitFor({ state: 'hidden' });
  await chooseBook('Jeremiah');
  await context.setOffline(true);
  await chooseBook('Habakkuk');
  await page.getByRole('heading', { name: 'Habakkuk 1', exact: true }).waitFor();
  await page.reload();
  await checkBook('Habakkuk', /Τὸ\s+λῆμμα/u);
  console.log('PASS cached Habakkuk text and glosses reopen offline');
  await chooseBook('Zephaniah');
  await page.getByRole('heading', { name: 'Zephaniah 1', exact: true }).waitFor();
  await page.reload();
  await checkBook('Zephaniah', /Λόγος\s+Κυρίου/u);
  console.log('PASS cached Zephaniah text and glosses reopen offline');
  await chooseBook('Nahum');
  await page.getByRole('heading', { name: 'Nahum 1', exact: true }).waitFor();
  await page.reload();
  await checkBook('Nahum', /Λῆμμα\s+Νινευή/u);
  await oracle.getByText('oracle', { exact: true }).tap();
  await detail.getByText('Nahum 1:1', { exact: true }).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  console.log('PASS cached Nahum reopens offline with editorial glosses and parsing');
  await chooseBook('Jonah');
  await page.getByRole('heading', { name: 'Jonah 1', exact: true }).waitFor();
  await page.reload();
  await checkBook('Jonah', /Καὶ\s+ἐγένετο/u);
  await command.getByText('to arise', { exact: true }).tap();
  await detail.getByText('Jonah 1:2', { exact: true }).waitFor();
  await detail.getByRole('button', { name: 'Close details' }).tap();
  await chooseBook('Baruch');
  await checkBook('Baruch', /Καὶ\s+οὗτοι/u);
  await chooseBook('Jeremiah');
  await page.getByRole('heading', { name: 'Jeremiah 1', exact: true }).waitFor();
  await page.reload();
  await page.getByRole('heading',{name:'Jeremiah 1',exact:true}).waitFor();
  await page.locator('#ch-1 .token-stack .under').first().waitFor();
  await page.getByRole('tab',{name:'Original',exact:true}).tap();
  assert.match(await page.locator('#ch-1 .verse').first().innerText(),/Τὸ/u);
  const offlineLexicon = await openLexicon();
  await offlineLexicon.getByRole('searchbox', { name: 'Greek lemma' }).fill('ἀρχή');
  await offlineLexicon.getByText('ἀρχή · Shared', { exact: true }).tap();
  await offlineLexicon.getByRole('button', { name: 'Genesis 1:1', exact: true }).tap();
  await page.getByRole('heading', { name: 'Genesis 1', exact: true }).waitFor();
  console.log('PASS combined lexicon Greek search, unresolved entries and cached Swete links offline');
  await page.reload();
  await page.locator('#v-1-22 .token').first().waitFor();
  await checkGenesisBrackets();
  console.log('PASS cached Genesis reopens offline with bracketed glosses and morphology');
  await chooseBook('Genesis');
  await page.getByRole('heading', { name: 'Genesis 1', exact: true }).waitFor();
  await followCrosswalk(await openCrosswalk());
  assert.deepEqual(pageErrors,[]);
  console.log('PASS bundled lexical links navigate offline to a cached NT verse');

  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await desktop.addInitScript(() => {
    localStorage.setItem('gr:tutorialSeen', 'on');
    localStorage.setItem('gr:lastRef', JSON.stringify({ testament: 'ot', edition: 'lxx', bookNum: 1, chapter: 1 }));
  });
  const desktopPage = await desktop.newPage();
  await desktopPage.goto(url);
  await desktopPage.locator('#v-1-1 .token').getByText('ἀρχῇ', { exact: true }).click();
  await desktopPage.getByRole('complementary', { name: 'Word details' })
    .getByRole('button', { name: 'Matthew 19:4', exact: true }).waitFor();
  await desktop.close();
  console.log('PASS crosswalk details in desktop side panel');
  console.log('PASS offline reload preserves Greek and bundled glosses');
} finally {
  await browser?.close();
  server.kill();
}
