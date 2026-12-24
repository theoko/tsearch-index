// One short record for each article, the same from a line of Wikimedia's weekly file and from the answer of its API.
// [title, opening text, Wikidata number, standing, links, other names with "|" between them, page number, time of the last edit in seconds, words of the body, what it is in a few words]
import { tidy, terms, words } from '../web/terms.js';
export const LINKS = 48, NAMES = 100, BODY = 48, KINDS = 16;
export const T = 0, B = 1, ITEM = 2, KNOWN = 3, TO = 4, ALSO = 5, ID = 6, TIME = 7, MORE = 8, SAYS = 9;
const SPACE = /^[A-Za-z_ ]{2,20}:(?=\S)/, SKIP = /\(disambiguation\)|\(αποσαφήνιση\)/i, REDIRECT = /\b(?:page|title|this) is a redirect\b/i, SPOKEN = /listen|pronounced|\/.*\/|IPA/;
/** Many pages about places begin with where they are: "Συντεταγμένες: 39°17′50″N 21°45′9″E / 39.29722°N 21.75250°E / 39.29722; 21.75250 Η Λίμνη Πλαστήρα είναι …". That is no sentence, and neither is a word about the letters that a page is written in. */
export const plain = s => s.replace(/(?:Coordinates|Συντεταγμένες):?\s*[-−]?\d{1,3}(?:\.\d+)?°[^;]{0,120};\s*[-−]?\d{1,3}(?:\.\d+)?\s*/gu, '').replace(/^\s*This (?:article|page|section) contains [^.]{3,90}\.\s+(?:Without proper rendering support, you may see [^.]{3,160}\.\s+)?/, '');
const cut = s => { if (s.length <= 720) return s; const x = s.slice(0, 720), i = Math.max(x.lastIndexOf('. '), x.lastIndexOf('; ')); return i > 300 ? x.slice(0, i + 1) : x.replace(/\s+\S*$/, '') + '…'; };
const shout = s => /\p{Lu}.*\p{Lu}|\p{Lu}\d/u.test(s) && !/\p{Ll}/u.test(s) && s.replace(/[^\p{L}\p{N}]/gu, '').length <= 6;
/** Other names of a page from the redirects that lead to it, short ones first. Editors of Wikipedia have made one for nearly every way in which people ask for a page: "Baking soda", "Ringing in the ears". */
export function otherNames(title, list, max = NAMES) {
  const seen = new Set([words(title).join(' ')]), out = []; for (const s of list) { const w = words(s), k = w.join(' '); if (!k || seen.has(k) || s.length > 60 || w.length > 9 || /[()|#]/.test(s)) continue; seen.add(k); out.push([s, (shout(s) ? 0 : 10) + w.length * 2 + s.length / 10]); }
  return out.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).slice(0, max).map(x => x[0]);
}
const stems = new Map(), stem = w => { let t = stems.get(w); if (t === undefined) { if (stems.size > 2e5) stems.clear(); stems.set(w, t = terms(w)[0] || ''); } return t; };
/** The words that a page says most often and that its opening does not have, the most frequent first. The cases of a Greek word count as one. */
export function bodyWords(text, opening, max = BODY) { const had = new Set(terms(opening)), n = new Map(); for (const w of words(text)) { const t = stem(w); if (t.length < 3 || had.has(t) || /^\d+$/.test(t)) continue; const x = n.get(t); if (x) x[1]++; else n.set(t, [w, 1]); } return [...n.values()].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, max).map(x => x[0]).join(' '); }
// Categories that say something about the text of the page and not about its subject.
const UPKEEP = /^(?:all |articles?\b|cs1|short desc|use |webarch|wiki|pages?\b|commons|coordinates|good articles|featured|harv|infobox|templates?\b|engvar|accuracy|living people|redirect|dynamic|official|vague|incomplete|isbn|source attr|λήμμα|σελίδ|όλα |πρότυπ|άρθρα|προβλημ|επέκταση|εν ζωή|χρήση |αγαθά|καλά λήμ|προβεβλ|ακαθόρ)|\b(?:births|deaths|stubs?|articles|pages|wikipedia|wikidata)\b|(?:γεννήσεις|θάνατοι|λήμματα|βικιπαίδεια|wikidata)/i;
/** What the page is in a few words: the short description that editors gave it, and its categories. */
export function kinds(d) { const said = /\{\{\s*short description\s*\|\s*(?:1\s*=\s*)?([^{}|]{3,160})/i.exec((d.source_text || '').slice(0, 3000))?.[1].trim() || d.description || '', l = (d.category || []).map(c => String(c).replace(/^[^:]{3,12}:/, '').replace(/_/g, ' ')).filter(c => c.length < 90 && !UPKEEP.test(c)).slice(0, KINDS); return [/^none$/i.test(said) ? '' : said, ...l].filter(Boolean).join(' | '); }
/** How well known a page is: its share of all page views, and how many pages lead to it. */
export const known = d => Math.sqrt((d.popularity_score || 1e-10) * (1 + (d.incoming_links || 0)));
/** `d`: a document of Wikipedia's search index. Gives a record, or a word that says why there is none. */
export function record(d) {
  if ((d.namespace ?? 0) !== 0 || !d.title) return 'other'; if (d.wikibase_item === 'Q5296') return 'main page'; if (SKIP.test(d.title)) return 'disambiguation';
  // The weekly file has a line for each redirect as well. Many have a text of their own, which only says that they are one.
  if (/^\s*#[^\s\[:]+\s*:?\s*\[\[/.test((d.source_text || '').slice(0, 200)) || REDIRECT.test((d.opening_text || d.text || '').slice(0, 1000))) return 'redirect';
  const b = cut(tidy(plain((d.opening_text || d.text || '').slice(0, 3000)).replace(/\s*\([^()]*\)/g, x => (SPOKEN.test(x) ? '' : x)))); if (b.length < 60) return 'short';
  // Links to other spaces of the wiki are left out. Of a very long list every n-th is kept, so that one page does not outweigh a hundred.
  let to = (d.outgoing_link || []).filter(x => !SPACE.test(x)).map(x => x.replace(/_/g, ' ')); if (to.length > LINKS) { const l = to; to = Array.from({ length: LINKS }, (_, i) => l[Math.floor(i * l.length / LINKS)]); }
  return [d.title, b, Number(String(d.wikibase_item || '').slice(1)) || 0, +known(d).toPrecision(5), to, otherNames(d.title, (d.redirect || []).filter(r => !r.namespace).map(r => r.title)).join('|'), d.page_id || 0, Math.floor(Date.parse(d.timestamp) / 1000) || 0, bodyWords((d.text || '').slice(0, 60000), d.title + ' ' + b), kinds(d)];
}
