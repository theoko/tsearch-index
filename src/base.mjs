#!/usr/bin/env node
// Makes a large index: files, map, and what the hourly run needs to know about its pages.
// Usage: node src/base.mjs <out folder> <en.gz> <el.gz> [moves.gz, or nothing] [sites.gz]   writes <out>/<name>/… to publish and <out>/rows.gz for the hourly run.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { buildIndex } from './build.mjs'; import { map } from './map.mjs'; import { ofRecords } from './source.mjs'; import { lines, writer } from './top.mjs'; import { sites as read } from './sites.mjs';
async function* rows(file) { for await (const l of lines([file])) yield JSON.parse(l); }
export async function makeBase({ out, name, en, el, moves, sites, say = console.log }) {
  const dir = path.join(out, name), { head, order, seconds } = await buildIndex(ofRecords([en], [el]), dir, { say, moves: moves ? rows(moves) : null, sites: await read(sites) }), W = writer(path.join(out, 'rows.gz')); for (const o of order.old) await W.put(order.keep[o]); await W.end(); order.keep = null;
  const { layout, links, ...picture } = await map(order, dir, say);
  const size = fs.readdirSync(dir).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0); say(JSON.stringify({ ...head, stand: undefined, seconds: Math.round(seconds), MB: Math.round(size / 1e6), files: fs.readdirSync(dir).length, rssMB: Math.round(process.memoryUsage().rss / 1e6) })); say(JSON.stringify(picture)); say(layout.labels.slice(0, 60).map(l => `${order.name[order.old[l.page]]} ${l.size}`).join(' | ')); return { head, dir, size };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const [out, en, el, moves, sites] = process.argv.slice(2); await makeBase({ out, name: process.env.NAME, en, el, moves, sites }); }
