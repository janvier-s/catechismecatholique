// tests/unit/chains-select.test.ts
import { describe, it, expect } from 'vitest';
import {
	selectMembers,
	trimWeakEnd,
	tierOf,
	buildCandidates,
	PARAMS
} from '../../scripts/chains/select.ts';
import type { Graph } from '../../scripts/chains/graph.ts';

function graphOf(edges: Record<string, number>): Graph {
	const adj = new Map<number, Map<number, number>>();
	for (const [key, w] of Object.entries(edges)) {
		const [a, b] = key.split('|').map(Number) as [number, number];
		if (!adj.has(a)) adj.set(a, new Map());
		if (!adj.has(b)) adj.set(b, new Map());
		adj.get(a)!.set(b, w);
		adj.get(b)!.set(a, w);
	}
	return {
		adj,
		weight: (a, b) => adj.get(a)?.get(b) ?? 0,
		neighbours: (n) => [...(adj.get(n)?.keys() ?? [])].sort((a, b) => a - b),
		degree: (n) => adj.get(n)?.size ?? 0,
		nodes: () => [...adj.keys()].sort((a, b) => a - b)
	};
}

describe('selectMembers', () => {
	it('grows from the seed through linked candidates', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6 });
		const got = selectMembers(1, new Set([1, 2, 3, 4]), g, new Set());
		expect(got.sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
	});

	it('never leaves the scope', () => {
		const g = graphOf({ '1|2': 6, '2|99': 6 });
		expect(selectMembers(1, new Set([1, 2]), g, new Set())).not.toContain(99);
	});

	it('stops at MAXLEN', () => {
		const edges: Record<string, number> = {};
		for (let i = 1; i < 20; i++) edges[`${i}|${i + 1}`] = 6;
		const scope = new Set(Array.from({ length: 20 }, (_, i) => i + 1));
		expect(selectMembers(1, scope, graphOf(edges), new Set())).toHaveLength(PARAMS.MAXLEN);
	});

	it('rejects a candidate whose best link is below MINEDGE', () => {
		const g = graphOf({ '1|2': 6, '2|3': 1 });
		expect(selectMembers(1, new Set([1, 2, 3]), g, new Set())).not.toContain(3);
	});

	it('discounts already-used paragraphs so chains spread out', () => {
		// 3 and 4 are equally linked to the growing set, but 3 is used.
		const g = graphOf({ '1|2': 6, '2|3': 8, '2|4': 6 });
		const got = selectMembers(1, new Set([1, 2, 3, 4]), g, new Set([3]));
		expect(got[2]).toBe(4);
	});
});

describe('trimWeakEnd', () => {
	it('amputates a final step far below the running mean', () => {
		const g = graphOf({ '1|2': 20, '2|3': 20, '3|4': 20, '4|5': 2 });
		expect(trimWeakEnd([1, 2, 3, 4, 5], g)).toEqual([1, 2, 3, 4]);
	});

	it('keeps a final step that holds up', () => {
		const g = graphOf({ '1|2': 20, '2|3': 20, '3|4': 20, '4|5': 18 });
		expect(trimWeakEnd([1, 2, 3, 4, 5], g)).toEqual([1, 2, 3, 4, 5]);
	});

	it('never trims below MINLEN', () => {
		const g = graphOf({ '1|2': 20, '2|3': 1, '3|4': 1 });
		expect(trimWeakEnd([1, 2, 3, 4], g)).toHaveLength(PARAMS.MINLEN);
	});

	it('trims from whichever end is weaker, when bestOrder puts the bottleneck near the head', () => {
		// bestOrder's orientation is a lexicographic tie-break, not a reading
		// the content justifies: the walk [1,2,3,4,5,6] has its weak step
		// (2-3) right after the MINLEN floor, so a tail-only trim can never
		// reach it. Trimmed from the other end instead, [6,5,4,3] keeps only
		// the strong steps.
		const g = graphOf({ '1|2': 12, '2|3': 2, '3|4': 12, '4|5': 12, '5|6': 12 });
		expect(trimWeakEnd([1, 2, 3, 4, 5, 6], g)).toEqual([6, 5, 4, 3]);
	});
});

describe('tierOf', () => {
	it('calls a chain magisterial when every step is a CEC cross-ref', () => {
		expect(tierOf([6, 6, 12])).toBe('magisterial');
	});

	it('calls a chain scriptural when no step reaches cross-ref weight', () => {
		expect(tierOf([4, 5, 4])).toBe('scriptural');
	});

	it('calls a chain mixed when the steps disagree', () => {
		expect(tierOf([6, 4, 6])).toBe('mixed');
	});

	it('refuses to label an edgeless path rather than default to magisterial', () => {
		// [].every(...) is vacuously true, so without a guard this would
		// silently report the strongest provenance rank for no evidence at all.
		expect(() => tierOf([])).toThrow();
	});
});

describe('buildCandidates', () => {
	const themes = new Map([
		['alpha', { name: 'Alpha', paragraphs: [1, 2, 3, 4, 5] }],
		['beta', { name: 'Beta', paragraphs: [10, 11, 12, 13] }]
	]);
	const g = graphOf({
		'1|2': 6,
		'2|3': 6,
		'3|4': 6,
		'4|5': 6,
		'10|11': 6,
		'11|12': 6,
		'12|13': 6
	});

	it('produces a candidate per theme', () => {
		const out = buildCandidates(themes, g);
		expect(out.map((c) => c.themeSlug).sort()).toEqual(['alpha', 'beta']);
	});

	it('records walk order, not numeric order', () => {
		const shuffled = new Map([['t', { name: 'T', paragraphs: [1, 2, 3, 4] }]]);
		const gg = graphOf({ '3|1': 6, '1|4': 6, '4|2': 6 });
		// bestOrder (Task 4) breaks the walk/reverse-walk tie by preferring the
		// lexicographically smaller reconstructed path: [2,4,1,3] < [3,1,4,2].
		expect(buildCandidates(shuffled, gg)[0]!.path).toEqual([2, 4, 1, 3]);
	});

	it('keeps at most TOP_PER_THEME chains per theme', () => {
		const edges: Record<string, number> = {};
		for (let i = 1; i < 30; i++) edges[`${i}|${i + 1}`] = 6;
		const wide = new Map([
			['wide', { name: 'Wide', paragraphs: Array.from({ length: 30 }, (_, i) => i + 1) }]
		]);
		const out = buildCandidates(wide, graphOf(edges));
		expect(out.length).toBeLessThanOrEqual(PARAMS.TOP_PER_THEME);
	});

	it('keeps the better of two overlapping per-theme chains, not whichever seed ran first', () => {
		// A worse chain reachable from the highest-degree seed overlaps enough
		// with a stronger chain from a later seed that only one can survive.
		// Deduping in generation order would keep the first (weaker) one and
		// throw away the better one; sorting by quality first keeps the
		// stronger chain instead.
		const edges: Record<string, number> = {
			'1|5': 2,
			'2|3': 6,
			'2|5': 6,
			'2|6': 6,
			'3|8': 4,
			'4|8': 2,
			'4|11': 6,
			'7|10': 4,
			'7|11': 6,
			'9|11': 6
		};
		const gg = graphOf(edges);
		const themes = new Map([['t', { name: 'T', paragraphs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }]]);
		const out = buildCandidates(themes, gg);
		expect(out.some((c) => c.path.join(',') === '1,5,2,3,8')).toBe(false);
		expect(out.some((c) => c.path.join(',') === '5,2,3,8' && c.minEdge === 4)).toBe(true);
	});

	it('drops a global near-duplicate of an existing chain', () => {
		const dup = new Map([
			['a', { name: 'A', paragraphs: [1, 2, 3, 4] }],
			['b', { name: 'B', paragraphs: [1, 2, 3, 4] }]
		]);
		const gg = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6 });
		expect(buildCandidates(dup, gg)).toHaveLength(1);
	});

	it('emits every consecutive pair above MINEDGE', () => {
		for (const c of buildCandidates(themes, g)) {
			for (let i = 0; i + 1 < c.path.length; i++) {
				expect(g.weight(c.path[i]!, c.path[i + 1]!)).toBeGreaterThanOrEqual(PARAMS.MINEDGE);
			}
		}
	});

	it('is deterministic', () => {
		expect(buildCandidates(themes, g)).toEqual(buildCandidates(themes, g));
	});

	it('never drops a scriptural chain — the tier labels, it does not filter', () => {
		const scriptural = new Map([['s', { name: 'S', paragraphs: [1, 2, 3, 4] }]]);
		const gg = graphOf({ '1|2': 4, '2|3': 4, '3|4': 4 });
		const out = buildCandidates(scriptural, gg);
		expect(out).toHaveLength(1);
		expect(out[0]!.tier).toBe('scriptural');
	});
});
