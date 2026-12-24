// What a page is tied to. Its links say it, but a record keeps only a part of them, and most lead to what everybody knows. The names that stand in the opening of a page say more: the opening of Matt Damon names Good Will Hunting and Ben Affleck.
const WORD = /[\p{L}\p{N}](?:[\p{L}\p{N}'’–-]|\.(?=\p{L}))*/gu, BIG = /^[\p{Lu}\p{N}]/u, LONGEST = 7;
/** The names in a text, in their order. `find(s)` gives the page that is called just so, or -1; of several that begin at the same word the longest counts. A name of one word can be many things ("Heat", "Alien"), so it comes with `sure` false. Returns [[page, sure], …]. */
export function mentions(text, find) {
  const l = [...text.matchAll(WORD)].map(m => [m.index, m.index + m[0].length, BIG.test(m[0])]), out = [], had = new Set();
  for (let i = 0; i < l.length; i++) { if (!l[i][2]) continue; for (let k = Math.min(LONGEST, l.length - i); k; k--) { const s = text.slice(l[i][0], l[i + k - 1][1]); if (/[.!?;:]\s/.test(s.replace(/(?<=(?:^|[\s.])\p{Lu})\. /gu, ' '))) continue; const p = find(s); if (p < 0) continue; if (!had.has(p)) { had.add(p); out.push([p, k > 1]); } i += k - 1; break; } }
  return out;
}
/** What each page is tied to most. The links of page i are to[from[i]] … to[from[i + 1] - 1], `pr` is the standing of the pages, `texts(i)` gives [[text, find], …].
 * A tie is worth more when the two pages share others, and rare ones above all, when each leads to the other, and when the opening names it. What everything leads to, a year or a country, says little. The powers were chosen on the pages of 500,000 by eye: src/ties.mjs has no other measure.
 * Returns near(i, max), best first. */
export function ties({ n, from, to, pr, texts }) {
  const at = new Float64Array(n + 1), named = new Float64Array(n + 1), back = new Uint32Array(n), mine = new Int32Array(n).fill(-1); let lead = new Uint32Array(to.length * 2 + 16), said = new Uint32Array(1 << 20), a = 0, s = 0; const more = (l, k) => { if (k < l.length) return l; const x = new Uint32Array(l.length * 2); x.set(l); return x; };
  for (let i = 0; i < n; i++) { at[i] = a; named[i] = s; mine[i] = i; const put = p => { mine[p] = i; back[p]++; lead = more(lead, a); lead[a++] = p; }; for (let j = from[i]; j < from[i + 1]; j++) if (mine[to[j]] !== i) put(to[j]);
    // The name of one word counts when the page also leads there.
    for (const [t, find] of texts(i)) if (t) for (const [p, sure] of mentions(t, find)) { if (p === i || (!sure && mine[p] !== i)) continue; if (mine[p] !== i) put(p); said = more(said, s); said[s++] = p; } } at[n] = a; named[n] = s; mine.fill(-1);
  const rare = Float32Array.from(back, x => 1 / Math.log(3 + x)), worth = Float64Array.from(back, (x, p) => (pr[p] + 1e-9) ** 0.3 / (10 + x) ** 0.35);
  return (i, max) => { const l = lead.subarray(at[i], at[i + 1]), names = new Set(said.subarray(named[i], named[i + 1])); for (const p of l) mine[p] = i;
    const out = Array.from(l, p => { let c = 0, both = 1; for (let j = at[p]; j < at[p + 1]; j++) { const x = lead[j]; if (x === i) both = 2; else if (mine[x] === i) c += rare[x]; } return [p, (0.1 + 4 * c / Math.sqrt(1 + at[p + 1] - at[p])) * both * (names.has(p) ? 2 : 1) * worth[p]]; });
    return out.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max).map(x => x[0]); };
}
