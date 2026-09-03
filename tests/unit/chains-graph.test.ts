import { describe, it, expect } from 'vitest';
import { buildGraph } from '../../scripts/chains/graph.ts';
import type { CrossRefIndex } from '../../scripts/chains/verses.ts';

const NO_XREFS: CrossRefIndex = new Map();

function para(cross_refs: string[] = [], refs: string[] = []) {
	return { cross_refs, bible_refs: refs.map((text) => ({ text })) };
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
