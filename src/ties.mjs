// What a page is tied to. Its links say it, but a record keeps only a part of them, and most lead to what everybody knows. The names that stand in the opening of a page say more: the opening of Matt Damon names Good Will Hunting and Ben Affleck.
const WORD = /[\p{L}\p{N}](?:[\p{L}\p{N}'’–-]|\.(?=\p{L}))*/gu, BIG = /^[\p{Lu}\p{N}]/u, LONGEST = 7;
/** The names in a text, in their order. `find(s)` gives the page that is called just so, or -1; of several that begin at the same word the longest counts. A name of one word can be many things ("Heat", "Alien"), so it comes with `sure` false. Returns [[page, sure], …]. */
export function mentions(text, find) {
  const l = [...text.matchAll(WORD)].map(m => [m.index, m.index + m[0].length, BIG.test(m[0])]), out = [], had = new Set();
  for (let i = 0; i < l.length; i++) { if (!l[i][2]) continue; for (let k = Math.min(LONGEST, l.length - i); k; k--) { const s = text.slice(l[i][0], l[i + k - 1][1]); if (/[.!?;:]\s/.test(s.replace(/(?<=(?:^|[\s.])\p{Lu})\. /gu, ' '))) continue; const p = find(s); if (p < 0) continue; if (!had.has(p)) { had.add(p); out.push([p, k > 1]); } i += k - 1; break; } }
  return out;
}
/** The pages that say most about a page, best first. `own`: the pages it leads to, `said`: those that its opening names, `back(p)`: does that page lead here or name this one, `worth(p)`: how much a page says about what leads to it. */
export function nearest({ own, said, back, worth }, max) { const l = new Map(); for (const p of own) l.set(p, 1); for (const [p, sure] of said) if (sure || l.has(p) || back(p)) l.set(p, SAID); return [...l].map(([p, by]) => [p, by * (back(p) ? BACK : 1) * worth(p)]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max).map(x => x[0]); }
const SAID = 6, BACK = 3;
