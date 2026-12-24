import test from 'node:test'; import assert from 'node:assert/strict'; import { moves, MOST } from '../src/moves.mjs';
const T = new Map(['Ada Marlow', 'The Glass Night', 'Κήπος', 'Heat'].map((t, i) => [t, i])), of = async (s, size = 7) => { const b = new TextEncoder().encode(s), l = []; for (let i = 0; i < b.length; i += size) l.push(b.subarray(i, i + size)); return moves(l, T); };
test('moves: only links between pages that count, the most used first, also when a letter is cut in two', async () => {
  const { all, read } = await of('Ada_Marlow\tHeat\tlink\t12\nother-search\tHeat\texternal\t900\nAda_Marlow\tThe_Glass_Night\tlink\t300\nAda_Marlow\tNobody\tlink\t99\nHeat\tAda_Marlow\tother\t50\nAda_Marlow\tAda_Marlow\tlink\t70\nHeat\tΚήπος\tlink\t11');
  assert.equal(read, 7); assert.deepEqual([...all], [[0, [[1, 300], [3, 12]]], [3, [[2, 11]]]]);
});
test('moves: a page keeps its most used ones, wherever they stand in the file', async () => {
  const many = new Map(Array.from({ length: 900 }, (_, i) => [`P ${i}`, i])), text = Array.from({ length: 899 }, (_, i) => `P_0\tP_${i + 1}\tlink\t${10 + ((i * 7) % 899)}`).join('\n'), { all } = await moves([new TextEncoder().encode(text)], many), l = all.get(0);
  assert.equal(l.length, MOST); assert.deepEqual(l.map(x => x[1]), Array.from({ length: MOST }, (_, k) => 10 + 898 - k));
});
test('moves: titles with quotation marks, as they are or as the file may write them', async () => {
  const T = new Map(['"Weird Al" Yankovic', 'UHF (film)', '"Heroes" (album)'].map((t, i) => [t, i])), of = s => moves([new TextEncoder().encode(s)], T);
  for (const t of ['"Weird_Al"_Yankovic', '"\\"Weird_Al\\"_Yankovic"', '"""Weird_Al""_Yankovic"']) assert.deepEqual([...(await of(`UHF_(film)\t${t}\tlink\t40\n${t}\tUHF_(film)\tlink\t30\n`)).all], [[1, [[0, 40]]], [0, [[1, 30]]]], t);
});
