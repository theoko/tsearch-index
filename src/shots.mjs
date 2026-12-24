#!/usr/bin/env node
// Pictures of the site with the newest index, as lines in the log, to look at the pages before they are published.
// Usage: node src/shots.mjs <folder of the site> <folder of an index> <desk|phone>:<path>[@<how often to zoom in>] …
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import { reader } from './hour.mjs';
const [site, index, ...items] = process.argv.slice(2), out = fs.mkdtempSync(path.join(os.tmpdir(), 'shots-')), head = JSON.parse(fs.readFileSync(path.join(index, 'head.json'))), { chromium } = createRequire(path.resolve('package.json'))('playwright-core');
fs.mkdirSync(path.join(out, 'b')); fs.symlinkSync(path.resolve(index), path.join(out, 'b/one')); fs.writeFileSync(path.join(out, 'now.json'), JSON.stringify({ format: head.format, reader: reader(out), at: new Date().toISOString().slice(0, 16) + 'Z', pages: head.pages, waiting: 0, large: { path: 'b/one/', head } }));
const server = spawn(process.execPath, [new URL('serve.mjs', import.meta.url).pathname, site, out, '8123'], { stdio: 'inherit' }); await new Promise(r => setTimeout(r, 1500)); const browser = await chromium.launch({ channel: 'chrome' });
for (const [n, item] of items.entries()) {
  const [, kind, where, zoom = 0] = /^(\w+):(.*?)(?:@(\d+))?$/.exec(item), page = await browser.newPage(kind === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 860 } }); page.on('pageerror', e => console.log(`${item} ERROR ${e.message}`)); const t = Date.now();
  await page.goto('http://127.0.0.1:8123' + where); if (/all\.html/.test(where)) { await page.waitForTimeout(5000); for (let k = 0; k < +zoom; k++) { await page.$eval('#zin', b => b.click()); await page.waitForTimeout(1200); } await page.waitForTimeout(1500); console.log(`${item} | ${await page.evaluate(() => document.querySelector('#stats')?.textContent)}`); }
  else { await page.waitForFunction(() => /The best of|did not answer/.test(document.querySelector('.meta')?.textContent || ''), null, { timeout: 15000 }).catch(() => console.log(`${item} no answer`)); console.log(`${item} | ${Date.now() - t} ms | ${await page.evaluate(() => [...document.querySelectorAll('.meta')].map(x => x.textContent).join(' // ') + ' :: ' + [...document.querySelectorAll('.result h2 > a:first-child')].slice(0, 5).map(x => x.textContent).join(' | '))}`); await page.waitForTimeout(1500); }
  const s = (await page.screenshot({ type: 'jpeg', quality: 62 })).toString('base64'); for (let i = 0; i < s.length; i += 8000) console.log(`S${n} ${s.slice(i, i + 8000)}`); await page.close();
}
await browser.close(); server.kill();
