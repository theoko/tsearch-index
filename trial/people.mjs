// What the shelf of questions brings for questions that people typed into Google, and how much of each question it has: to see from where on it helps.
// Usage: node trial/people.mjs <shelf.json> <folder with the index> [questions.json=test/asked.json] [from=0] [how many=200]
import fs from 'node:fs'; import path from 'node:path'; import { fromDisk } from '../src/hour.mjs'; import { Shelf } from '../web/index.js';
const [json, dir, file = 'test/asked.json', from = 0, many = 200] = process.argv.slice(2), s = JSON.parse(fs.readFileSync(json)), at = fs.existsSync(path.join(dir, 'head.json')) ? dir : path.join(dir, fs.readdirSync(dir).find(f => /^(questions|public)-\d/.test(f))), S = new Shelf(s, '', () => fromDisk(at)); await S.start();
const all = JSON.parse(fs.readFileSync(file)), l = (all.asked || all).map(x => x.q || x).slice(+from, +from + +many), rows = []; for (const q of l) { const [x, ...more] = await S.search(q); rows.push([q, x, more.filter(m => m.same)]); }
const f = v => v.toFixed(2); rows.sort((a, b) => (b[1]?.same || 0) - (a[1]?.same || 0) || (b[1]?.title || 0) + (b[1]?.about || 0) - (a[1]?.title || 0) - (a[1]?.about || 0)); for (const [q, x, more] of rows) console.log(x ? `${x.same ? 'SAME' : '    '} ${f(x.title)} ${f(x.about)} ${f(x.said)} ${f(x.score)} ${x.votes} | ${q} | ${x.t} | ${x.b.slice(0, 90)}${more.map(m => `\n       also ${f(m.score)} ${m.votes} | ${m.t}`).join('')}` : `nothing | ${q}`);

console.log(`${rows.filter(r => r[1]?.same).length} of ${rows.length} would be shown`);
