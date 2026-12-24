// What a page is tied to. Its links say it, but a record keeps only a part of them, and most lead to what everybody knows. The names that stand in the opening of a page say more: the opening of Matt Damon names Good Will Hunting and Ben Affleck.
const WORD = /[\p{L}\p{N}](?:[\p{L}\p{N}'’–-]|\.(?=\p{L}))*/gu, BIG = /^[\p{Lu}\p{N}]/u, LONGEST = 7;
/** The names in a text, in their order. `find(s)` gives the page that is called just so, or -1; of several that begin at the same word the longest counts. A name of one word can be many things ("Heat", "Alien"), so it comes with `sure` false. Returns [[page, sure], …]. */
export function mentions(text, find) {
  const l = [...text.matchAll(WORD)].map(m => [m.index, m.index + m[0].length, BIG.test(m[0])]), out = [], had = new Set();
  for (let i = 0; i < l.length; i++) { if (!l[i][2]) continue; for (let k = Math.min(LONGEST, l.length - i); k; k--) { const s = text.slice(l[i][0], l[i + k - 1][1]); if (/[.!?;:]\s/.test(s.replace(/(?<=(?:^|[\s.])\p{Lu})\. /gu, ' '))) continue; const p = find(s); if (p < 0) continue; if (!had.has(p)) { had.add(p); out.push([p, k > 1]); } i += k - 1; break; } }
  return out;
}
const MANY = 300;
/** Where readers go on from a page. `rows` as src/moves.mjs writes them, one for each page and Wikipedia, `find(title)` gives a page or -1, with "el:" before a Greek title. Returns next(i, max), best first.
 * What counts is the share of those who go on from the page, in each Wikipedia by itself: the Greek one has far fewer readers, and says more about Greek things. A share of a few readers counts less.
 * A page to which everybody goes from everywhere counts a little less, so that Athens leads to its own places before it leads to the general ones. */
export async function onward(rows, find, n) {
  const all = new Map(), come = new Float64Array(n); for await (const [t, ...r] of rows) { const i = find(t), l = []; if (i < 0) continue; let sum = 50; for (let k = 0; k < r.length; k += 2) { const j = find(r[k]); if (j >= 0 && j !== i) { l.push([j, r[k + 1]]); sum += r[k + 1]; come[j] += r[k + 1]; } } if (!l.length) continue; let m = all.get(i); if (!m) all.set(i, m = new Map()); for (const [j, c] of l) m.set(j, (m.get(j) || 0) + c / sum); }
  return Object.assign((i, max) => [...(all.get(i) || [])].map(([j, c]) => [j, c / come[j] ** 0.25]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max).map(x => x[0]), { size: all.size });
}
/** What each page is tied to most. The links of page i are to[from[i]] … to[from[i + 1] - 1], `pr` is the standing of the pages, `texts(i)` gives [[text, find], …].
 * Looked at are the pages that it leads to or names, and the best known of those that lead to it. A tie is worth more when the two share others, and rare ones above all, when each leads to the other, and when the opening of one names the other. What everything leads to, a year or a country, says little.
 * The powers were measured on 2026-12-24 by where the readers of the English Wikipedia go on: of 4,500 pages the best twelve held 23, 31 and 36 of 100 such steps (pages of the first 3,000, up to 50,000, the rest), where the best known links alone held 9, 11 and 14. Among powers that did equally well those were taken that leave years and countries out of the Greek pages.
 * Returns near(i, max), best first. */
export function ties({ n, from, to, pr, texts }) {
  const at = new Float64Array(n + 1), named = new Float64Array(n + 1), back = new Uint32Array(n), mine = new Int32Array(n).fill(-1); let lead = new Uint32Array(to.length * 2 + 16), said = new Uint32Array(1 << 20), a = 0, s = 0; const more = (l, k) => { if (k < l.length) return l; const x = new Uint32Array(l.length * 2); x.set(l); return x; };
  for (let i = 0; i < n; i++) { at[i] = a; named[i] = s; mine[i] = i; const put = p => { mine[p] = i; back[p]++; lead = more(lead, a); lead[a++] = p; }; for (let j = from[i]; j < from[i + 1]; j++) if (mine[to[j]] !== i) put(to[j]);
    // The name of one word counts when the page also leads there.
    for (const [t, find] of texts(i)) if (t) for (const [p, sure] of mentions(t, find)) { if (p === i || (!sure && mine[p] !== i)) continue; if (mine[p] !== i) put(p); said = more(said, s); said[s++] = p; } } at[n] = a; named[n] = s;
  // Who leads to a page, the best known first and no more than MANY.
  const has = new Float64Array(n + 1); for (let i = 0; i < n; i++) has[i + 1] = has[i] + Math.min(back[i], MANY); const by = new Uint32Array(has[n]), used = new Uint32Array(n); for (const i of Uint32Array.from({ length: n }, (_, i) => i).sort((x, y) => pr[y] - pr[x] || x - y)) for (let j = at[i]; j < at[i + 1]; j++) { const x = lead[j]; if (used[x] < MANY) by[has[x] + used[x]++] = i; }
  const rare = Float32Array.from(back, x => 1 / Math.log(3 + x)), worth = Float64Array.from(back, (x, p) => (pr[p] + 1e-9) ** 0.4 / (10 + x) ** 0.5), names = (i, p) => { for (let j = named[i]; j < named[i + 1]; j++) if (said[j] === p) return true; return false; }; mine.fill(0); const seen = new Int32Array(n); let turn = 0;
  return (i, max) => { const l = []; turn++; for (let j = at[i]; j < at[i + 1]; j++) { l.push(lead[j]); mine[lead[j]] = seen[lead[j]] = turn; } for (let j = has[i]; j < has[i + 1]; j++) if (seen[by[j]] !== turn) { l.push(by[j]); seen[by[j]] = turn; }
    const out = l.map(p => { let c = 0, there = false; for (let j = at[p]; j < at[p + 1]; j++) { const x = lead[j]; if (x === i) there = true; else if (mine[x] === turn) c += rare[x]; } return [p, (0.1 + 4 * c / Math.sqrt(1 + at[p + 1] - at[p])) * (there && mine[p] === turn ? 2 : 1) * (names(i, p) ? 3 : 1) * (there && names(p, i) ? 2 : 1) * worth[p]]; });
    return out.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max).map(x => x[0]); };
}
