import test from 'node:test'; import assert from 'node:assert/strict'; import { mentions, ties } from '../src/ties.mjs';
const NAMES = ['Stone Harbour', 'Ada Marlow', 'The Glass Night', 'Heat', 'J. K. Pell', 'U.S. state', 'Harbour', 'Ada'], find = s => NAMES.indexOf(s), said = t => mentions(t, find).map(([p, sure]) => NAMES[p] + (sure ? '' : '?'));
test('names in an opening: the longest one counts, each once, in their order', () => {
  assert.deepEqual(said('She was born in Stone Harbour and played with Ada Marlow in The Glass Night (1997). Ada Marlow left Stone Harbour.'), ['Stone Harbour', 'Ada Marlow', 'The Glass Night']);
  assert.deepEqual(said('J. K. Pell wrote about a U.S. state.'), ['J. K. Pell', 'U.S. state']);
});
test('names in an opening: small letters, two sentences and one word alone are no sure names', () => {
  assert.deepEqual(said('the glass night of stone harbour'), []); assert.deepEqual(said('It ends in Stone. Harbour is another word.'), ['Harbour?']); assert.deepEqual(said('Heat rises.'), ['Heat?']); assert.deepEqual(said(''), []);
});
test('ties: what the opening names and what shares its ties comes before what everybody leads to', () => {
  // 0 the actor, 1 a film that the opening names, 2 a friend who shares two films, 3 a country that all lead to, 4 a word that no link confirms, 5 another film, 6 … others
  const n = 40, to = [[3, 2, 5], [0, 2, 3], [0, 1, 5, 3], [], [3], [0, 2, 3]], from = [0]; for (let i = 0; i < n; i++) { to[i] ||= [3]; from.push(from[i] + to[i].length); } const pr = Array.from({ length: n }, (_, i) => (i === 3 ? 1 : 0.01)), who = ['Ada Marlow', 'The Glass Night', 'Bo Pell', 'Freeland', 'Heat'], f = s => who.indexOf(s);
  const near = ties({ n, from, to: Uint32Array.from(to.flat()), pr, texts: i => [[i === 0 ? 'Ada Marlow is known for The Glass Night and for Heat. She lives in Freeland.' : 'A page.', f]] }), l = near(0, 12);
  assert.deepEqual([...l].sort((a, b) => a - b), [1, 2, 3, 5]); assert.equal(l[0], 1); assert.equal(l.at(-1), 3); assert.deepEqual(near(0, 2).length, 2); assert.deepEqual(near(4, 12), [3]); assert.deepEqual(near(3, 12), []);
});
