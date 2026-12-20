import { describe, it, expect } from 'vitest';
import { buildGraph, MAX_XREF_RANGE } from '../../scripts/chains/graph.ts';
import type { CrossRefIndex } from '../../scripts/chains/verses.ts';

const NO_XREFS: CrossRefIndex = new Map();

function para(cross_refs: string[] = [], refs: string[] = []) {
	return { cross_refs, verse_refs: refs };
}

describe('buildGraph', () => {
	it('weights a CEC cross-ref at 6', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'])],
				[2, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(6);
	});

	it('counts a cross-ref once even when both paragraphs declare it', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'])],
				[2, para(['1'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(6);
	});

	it('is undirected', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'])],
				[2, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(2, 1)).toBe(6);
	});

	it('weights a directly shared verse at 4', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 3:16'])],
				[2, para([], ['Jn 3:16'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(4);
	});

	it('accumulates weight across several shared verses', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 3:16', 'Jn 3:17'])],
				[2, para([], ['Jn 3:16', 'Jn 3:17'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(8);
	});

	it('weights a verse shared only through the dataset at 1', () => {
		const idx: CrossRefIndex = new Map([['Jn 10:30', new Set(['Gen 1:1'])]]);
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 10:30'])],
				[2, para([], ['Gn 1:1'])]
			]),
			crossRefIndex: idx
		});
		// §2 cites Gen 1:1 directly; §1 reaches it only via expansion, so the
		// pair shares one expanded verse and nothing direct.
		expect(g.weight(1, 2)).toBe(1);
	});

	it('sums a cross-ref and a shared verse on the same pair', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'], ['Jn 3:16'])],
				[2, para([], ['Jn 3:16'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(10);
	});

	it('ignores sponge verses shared by more than 12 paragraphs', () => {
		const paragraphs = new Map<number, ReturnType<typeof para>>();
		for (let n = 1; n <= 13; n++) paragraphs.set(n, para([], ['Jn 3:16']));
		const g = buildGraph({ paragraphs, crossRefIndex: NO_XREFS });
		expect(g.weight(1, 2)).toBe(0);
	});

	it('keeps a verse shared by exactly 12 paragraphs', () => {
		const paragraphs = new Map<number, ReturnType<typeof para>>();
		for (let n = 1; n <= 12; n++) paragraphs.set(n, para([], ['Jn 3:16']));
		const g = buildGraph({ paragraphs, crossRefIndex: NO_XREFS });
		expect(g.weight(1, 2)).toBe(4);
	});

	it('drops cross-refs pointing outside the corpus', () => {
		const g = buildGraph({
			paragraphs: new Map([[1, para(['99999'])]]),
			crossRefIndex: NO_XREFS
		});
		expect(g.degree(1)).toBe(0);
	});

	it('reports 0 for an absent edge', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para()],
				[2, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(0);
	});

	it('returns neighbours in ascending order for determinism', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[5, para(['9', '3'])],
				[3, para()],
				[9, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.neighbours(5)).toEqual([3, 9]);
	});
});

// 69 of the corpus's 3 146 `cross_refs` entries are ranges ("128-130"),
// not bare numbers. Reading each with a bare parseInt kept only the first
// paragraph of every span and silently dropped 1 440 paragraph-links.
describe('buildGraph cross-ref ranges', () => {
	const corpus = (entries: string[], upTo = 40) => {
		const paragraphs = new Map<number, ReturnType<typeof para>>([[1, para(entries)]]);
		for (let n = 2; n <= upTo; n++) paragraphs.set(n, para());
		return { paragraphs, crossRefIndex: NO_XREFS };
	};

	it('links every paragraph in a range, not just the first', () => {
		const g = buildGraph(corpus(['5-7']));
		expect(g.neighbours(1)).toEqual([5, 6, 7]);
		for (const n of [5, 6, 7]) {
			expect(g.weight(1, n)).toBe(6);
			expect([...g.kinds(1, n)]).toEqual(['cross-ref']);
		}
	});

	it('keeps a range exactly at the width cap', () => {
		const g = buildGraph(corpus([`5-${5 + MAX_XREF_RANGE - 1}`]));
		expect(g.degree(1)).toBe(MAX_XREF_RANGE);
	});

	// A span this wide is a "see this whole part" gesture with no pinpoint
	// meaning -- the same case MAX_VERSE_GROUP handles on the verse side.
	// Dropped whole rather than truncated: truncation invents one precise
	// link where the source stated a span.
	it('drops a range wider than the cap entirely, rather than truncating it', () => {
		const g = buildGraph(corpus([`5-${5 + MAX_XREF_RANGE}`]));
		expect(g.degree(1)).toBe(0);
	});

	it('skips the citing paragraph when a range spans it', () => {
		const g = buildGraph(corpus(['1-3']));
		expect(g.neighbours(1)).toEqual([2, 3]);
	});

	it('still counts a pair once when a range and a bare ref agree', () => {
		const g = buildGraph(corpus(['5-6', '5']));
		expect(g.weight(1, 5)).toBe(6);
	});

	it('drops the part of a range that falls outside the corpus', () => {
		const g = buildGraph(corpus(['38-42']));
		expect(g.neighbours(1)).toEqual([38, 39, 40]);
	});

	// No such entry exists in the corpus today -- which is exactly what was
	// said about ranges before they were measured.
	it.each(['12a', '1,2', '128 - 130', '-5', '', 'voir 12'])(
		'refuses to guess at the malformed cross-ref %o',
		(bad) => {
			expect(() => buildGraph(corpus([bad]))).toThrow(/cross-ref/i);
		}
	);
});

// The weight of an edge says how strongly two paragraphs are tied; it does
// not say *what* ties them, because weights accumulate across signals. The
// provenance rank shown to the reader is a claim about the nature of the
// link, so the graph records the kinds alongside the weight.
describe('buildGraph link kinds', () => {
	it('marks a CEC cross-ref as such', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'])],
				[2, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect([...g.kinds(1, 2)]).toEqual(['cross-ref']);
	});

	it('marks a directly shared verse as a shared verse', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 3:16'])],
				[2, para([], ['Jn 3:16'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect([...g.kinds(1, 2)]).toEqual(['shared-verse']);
	});

	it('marks a verse shared only through the dataset as a linked verse', () => {
		const idx: CrossRefIndex = new Map([['Jn 10:30', new Set(['Gen 1:1'])]]);
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 10:30'])],
				[2, para([], ['Gn 1:1'])]
			]),
			crossRefIndex: idx
		});
		expect([...g.kinds(1, 2)]).toEqual(['linked-verse']);
	});

	// The defect this whole mechanism exists to prevent: two paragraphs
	// sharing two verses weigh 8, above W_CROSS_REF, with no cross-ref
	// between them at all. A weight test cannot tell the two apart.
	it('never invents a cross-ref from an edge heavy with shared verses', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 3:16', 'Jn 3:17'])],
				[2, para([], ['Jn 3:16', 'Jn 3:17'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(8);
		expect(g.kinds(1, 2).has('cross-ref')).toBe(false);
		expect([...g.kinds(1, 2)]).toEqual(['shared-verse']);
	});

	it('records every kind that contributed to the same edge', () => {
		const idx: CrossRefIndex = new Map([['Jn 10:30', new Set(['Gen 1:1'])]]);
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'], ['Jn 3:16', 'Jn 10:30'])],
				[2, para([], ['Jn 3:16', 'Gn 1:1'])]
			]),
			crossRefIndex: idx
		});
		expect([...g.kinds(1, 2)].sort()).toEqual(['cross-ref', 'linked-verse', 'shared-verse']);
	});

	it('is undirected, and reports no kinds for an absent edge', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'])],
				[2, para()],
				[3, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect([...g.kinds(2, 1)]).toEqual(['cross-ref']);
		expect(g.kinds(1, 3).size).toBe(0);
	});
});
