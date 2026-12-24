#!/usr/bin/env node
// How long a visitor waits on the published site: a browser with nothing in its cache types a search and presses Enter, on a good and on a slow connection. Pictures as lines in the log, as shots.mjs does.
// Usage: node src/live.mjs <folder of the site> <folder of an index> <address of the page> <search, with + for spaces> …
import { createRequire } from 'node:module'; import path from 'node:path';
const [, , where, ...all] = process.argv.slice(2), { chromium } = createRequire(path.resolve('package.json'))('playwright-core'), browser = await chromium.launch({ channel: 'chrome' });
const LINES = { 'good, 10 Mbit and 60 ms': [10, 60, 1], 'slow phone, 4 Mbit and 150 ms': [4, 150, 4] }, median = l => [...l].sort((a, b) => a - b)[l.length >> 1]; let shot = 0;
for (const [name, [mbit, latency, cpu]] of Object.entries(LINES)) {
  const phone = cpu > 1, first = [], cold = [], warm = [], sizes = [];
  for (const [n, q] of all.map(x => x.replaceAll('+', ' ')).entries()) {
    const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 860 } }), page = await context.newPage(), cdp = await context.newCDPSession(page); let bytes = 0;
    page.on('pageerror', e => { console.log(`${name} | ${q} | ERROR ${e.message}`); process.exitCode = 1; }); await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', e => (bytes += e.encodedDataLength)); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: mbit * 125e3, uploadThroughput: mbit * 40e3 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.goto(where); await page.waitForSelector('#q-home'); await page.waitForTimeout(4000);
    const search = async (q, box) => { await page.evaluate(() => document.querySelectorAll('.meta, .result').forEach(x => (x.dataset.old = 1))); await page.fill(box, ''); await page.type(box, q, { delay: 90 }); const had = bytes, t = Date.now(); await page.press(box, 'Enter'); const near = await page.waitForSelector('.result:not([data-old])', { timeout: 30000 }).then(() => Date.now() - t, () => null); const far = await page.waitForFunction(() => [...document.querySelectorAll('.meta:not([data-old])')].some(x => /The best of|did not answer/.test(x.textContent)), null, { timeout: 45000, polling: 30 }).then(() => Date.now() - t, () => null); return { near, far, kB: Math.round((bytes - had) / 1e3), said: await page.evaluate(() => [...document.querySelectorAll('.meta')].map(x => x.textContent).join(' // ') + ' :: ' + [...document.querySelectorAll('.result h2 > a:first-child')].slice(0, 3).map(x => x.textContent).join(' | ')) }; };
    const a = await search(q, '#q-home'); console.log(`${name} | ${q} | first ${a.near} ms, all pages ${a.far} ms, ${a.kB} kB after Enter | ${a.said}`);
    if (n < 2) { await page.waitForTimeout(1500); const s = (await page.screenshot({ type: 'jpeg', quality: 62 })).toString('base64'); for (let i = 0; i < s.length; i += 8000) console.log(`S${shot} ${s.slice(i, i + 8000)}`); shot++; }
    const b = await search(all[(n + 1) % all.length].replaceAll('+', ' '), '#q-res'); console.log(`${name} | then ${all[(n + 1) % all.length].replaceAll('+', ' ')} | first ${b.near} ms, all pages ${b.far} ms, ${b.kB} kB after Enter`);
    first.push(a.near ?? 3e4); cold.push(a.far ?? 45e3); warm.push(b.far ?? 45e3); sizes.push(b.kB); await context.close();
  }
  console.log(`${name}: half of the searches show their first pages within ${median(first)} ms and the pages of the large index within ${median(cold)} ms, the second search within ${median(warm)} ms; the slowest took ${Math.max(...cold, ...warm)} ms; ${median(sizes)} kB for a search`);
}
await browser.close();
