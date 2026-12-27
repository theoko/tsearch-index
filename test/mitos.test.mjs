// The register of procedures of the Greek state, with made-up procedures and a register that answers like the real one.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Register, blocks, clean, lasts, facts, record, make, read, load, save, address } from '../src/mitos.mjs';
const PAGE = (t, more = '', kind = 'Εξωστρεφής') => `{{process
|process_official_title=${t}
|process_alternative_titles=Βγάζω ${t.toLowerCase()}, Ανανέωση
|process_description=Αφορά την έκδοση που ζητά όποιος έχει χάσει το παλιό.<br />
Γίνεται σε κάθε δήμο.
|process_deadline_duration=P5D
|process_type=${kind}
|process_provided_to=Έλληνες υπήκοοι
|process_application_submission_type=Κατάθεση (δια ζώσης, ή ταχυδρομικά), Κατάθεση (email)
${more}}}
{{process conditions
|process_conditions_name=Να είναι ''ενήλικος''.
}}
{{process evidences cost
|process_evidence_cost_description=Για ενήλικες
|process_evidence_cost_min=80
|process_evidence_cost_max=80
}}
{{process evidences cost
|process_evidence_cost_description=Για παιδιά
|process_evidence_cost_min=12.5
|process_evidence_cost_max=20
}}
{{process evidences
|process_evidence_alternative=Όχι
|process_evidence_description=Δελτίο ταυτότητας.
|process_evidence_related_process=Βεβαίωση δράκου
}}
{{process evidences
|process_evidence_alternative=Ναι
|process_evidence_description=Διαβατήριο
}}
{{process provision digital locations
|process_provision_digital_location_url=https://www.example.gr/aitisi
}}
`;
test('a page is read block by block, also when a value has several lines', () => {
  const l = blocks(PAGE('Κάρτα δράκου')); assert.deepEqual(l.map(b => b.name), ['process', 'process conditions', 'process evidences cost', 'process evidences cost', 'process evidences', 'process evidences', 'process provision digital locations']); assert.match(l[0].process_description, /παλιό\.<br \/>\nΓίνεται/); assert.equal(clean(l[0].process_description), 'Αφορά την έκδοση που ζητά όποιος έχει χάσει το παλιό. Γίνεται σε κάθε δήμο.'); assert.equal(clean("* [https://a.gr η σελίδα] και [[ΔΔ:Άλλη|άλλη]] '''τώρα'''"), 'η σελίδα και άλλη τώρα');
});
test('times are said in words', () => { assert.deepEqual(['P5D', 'P1M', 'PT30M', 'P1Y6M', 'P1DT2H', '', undefined, 'P', 'nonsense'].map(lasts), ['5 ημέρες', '1 μήνας', '30 λεπτά', '1 χρόνος και 6 μήνες', '1 ημέρα και 2 ώρες', '', '', '', '']); });
test('cost, time, papers and the place online stand apart, and nothing is said that the register does not say', () => {
  assert.deepEqual(facts(blocks(PAGE('Κάρτα δράκου'))), ['Κόστος: 80 € (Για ενήλικες), 12,5 € έως 20 € (Για παιδιά)', 'Χρόνος: 5 ημέρες', 'Αίτηση: Κατάθεση (δια ζώσης, ή ταχυδρομικά), Κατάθεση (email)', 'Χρειάζονται: Δελτίο ταυτότητας, και άλλα κατά περίπτωση', 'Ηλεκτρονικά: https://www.example.gr/aitisi']);
  assert.deepEqual(facts(blocks('{{process\n|process_description=Κάτι.\n}}')), []); assert.deepEqual(facts(blocks('{{process\n|process_estimated_implementation_duration_min=P1M\n|process_estimated_implementation_duration_max=P2M\n}}')), ['Χρόνος: 1 μήνας έως 2 μήνες']);
});
test('a record has an address, and what offices do among themselves has none', () => {
  const r = record('ΔΔ:Κάρτα δράκου', '2026-12-27', PAGE('Κάρτα δράκου')); assert.equal(r.t, 'Κάρτα δράκου'); assert.equal(decodeURIComponent(r.url), 'https://mitos.gov.gr/index.php/ΔΔ:Κάρτα_δράκου'); assert.equal(r.el, 1); assert.deepEqual(r.also, ['Βγάζω κάρτα δράκου', 'Ανανέωση']); assert.match(r.more, /ενήλικος/); assert.equal(record('ΔΔ:Μέσα', '2026-12-27', PAGE('Μέσα', '', 'Εσωστρεφής')), 'inside'); assert.equal(record('ΔΔ:Τίποτα', '2026-12-27', 'κείμενο'), 'no procedure'); assert.match(address('ΔΔ:Α/Β?Γ'), /%2F.*%3F/);
  const { out, n } = make(new Map([['ΔΔ:Κάρτα δράκου', ['2026-12-27', PAGE('Κάρτα δράκου')]], ['ΔΔ:Βεβαίωση δράκου', ['2026-12-27', PAGE('Βεβαίωση δράκου')]], ['ΔΔ:Μέσα', ['2026-12-27', PAGE('Μέσα', '', 'Εσωστρεφής')]]])); assert.deepEqual(n, { inside: 1, kept: 2 }); assert.ok(out.find(x => x.t === 'Βεβαίωση δράκου').pop > out.find(x => x.t === 'Κάρτα δράκου').pop, 'the one that others need is better known'); assert.equal('names' in out[0], false);
});
/** A register that gives two titles at a time. */
const host = (pages, changes = []) => { const asked = []; let busy = 1; return { asked, ask: async u => { const p = new URL(u).searchParams, q = Object.fromEntries(p), ok = j => ({ ok: true, status: 200, json: async () => j }); asked.push(q.list || q.page); if (busy-- > 0) return { ok: false, status: 503 };
  if (q.list === 'allpages') { const l = [...pages.keys()], i = +(q.apcontinue || 0); return ok({ query: { allpages: l.slice(i, i + 2).map(title => ({ title })) }, ...(i + 2 < l.length && { continue: { apcontinue: i + 2 } }) }); } if (q.list === 'recentchanges') return ok({ query: { recentchanges: changes.filter(x => x.timestamp >= q.rcend) } }); return ok(pages.has(q.page) ? { parse: { wikitext: pages.get(q.page) } } : { error: { code: 'missingtitle', info: 'no' } }); } }; };
test('all is read once, and later only what is new or changed', async () => {
  const pages = new Map(['Α', 'Β', 'Γ', 'Δ', 'Ε'].map(t => ['ΔΔ:' + t, PAGE(t)])), h = host(pages), R = new Register({ ask: h.ask, pause: 0 }), said = []; const one = await read(R, new Map(), { today: '2026-12-20', say: s => said.push(s) }); assert.equal(one.size, 5); assert.deepEqual(h.asked.filter(x => x === 'recentchanges'), []);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mitos-')), f = path.join(dir, 'pages.gz'); test.after(() => fs.rmSync(dir, { recursive: true, force: true })); save(f, one); assert.deepEqual(load(f), one); assert.equal(load(path.join(dir, 'none')).size, 0);
  pages.delete('ΔΔ:Ε'); pages.set('ΔΔ:Β', PAGE('Β νέο')); pages.set('ΔΔ:Ζ', PAGE('Ζ')); const g = host(pages, [{ title: 'ΔΔ:Β', timestamp: '2026-12-26T10:00:00Z' }, { title: 'ΔΔ:Α', timestamp: '2026-12-10T10:00:00Z' }]), two = await read(new Register({ ask: g.ask, pause: 0 }), load(f), { today: '2026-12-27', say: () => {} });
  assert.deepEqual([...two.keys()].sort(), ['ΔΔ:Α', 'ΔΔ:Β', 'ΔΔ:Γ', 'ΔΔ:Δ', 'ΔΔ:Ζ'].sort()); assert.match(two.get('ΔΔ:Β')[1], /Β νέο/); assert.equal(two.get('ΔΔ:Β')[0], '2026-12-27'); assert.equal(two.get('ΔΔ:Α')[0], '2026-12-20'); assert.deepEqual(g.asked.filter(x => /^ΔΔ/.test(x)).sort(), ['ΔΔ:Β', 'ΔΔ:Ζ'].sort());
  await assert.rejects(read(new Register({ ask: host(new Map([['ΔΔ:Α', PAGE('Α')]])).ask, pause: 0 }), one, { say: () => {} }), /1 procedures and 5 before/); await assert.rejects(new Register({ ask: async () => ({ ok: false, status: 403 }), pause: 0 }).titles(), /answered 403/);
});
