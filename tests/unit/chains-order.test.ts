// tests/unit/chains-order.test.ts
import { describe, it, expect } from 'vitest';
import { bestOrder, pathEdges } from '../../scripts/chains/order.ts';
import type { Graph } from '../../scripts/chains/graph.ts';

/** Build a Graph from an explicit `"a|b": weight` edge table. */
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

const OPTS = { minEdge: 2, minLen: 4 };

describe('bestOrder', () => {
	it('returns a path visiting every member of a simple chain', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6 });
		expect(bestOrder([1, 2, 3, 4], g, OPTS)).toEqual([1, 2, 3, 4]);
	});

	it('reorders members so consecutive pairs are linked', () => {
		// Passed in numeric order, but numeric order [1,2,3,4] isn't even a
		// valid walk here — there is no 1-2 edge. The two valid orientations
		// of the actual path are 3-1-4-2 and its reverse 2-4-1-3; they tie
		// exactly on (minEdge, total), so the lexicographic tie-break picks
		// the smaller one, 2-4-1-3.
		const g = graphOf({ '3|1': 6, '1|4': 6, '4|2': 6 });
		const path = bestOrder([1, 2, 3, 4], g, OPTS);
		expect(path).toEqual([2, 4, 1, 3]);
	});

	it('never emits a consecutive pair below minEdge', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6, '1|4': 1 });
		const path = bestOrder([1, 2, 3, 4], g, OPTS)!;
		for (const w of pathEdges(path, g)) expect(w).toBeGreaterThanOrEqual(2);
	});

	// The lexicographic objective. Route A has more total weight but a weak
	// link; route B is worse on the sum and better on the weakest step. The
	// reader who hits one bad step stops trusting the whole chain, so B wins.
	it('maximises the weakest link before the total weight', () => {
		// 3-1-2-4 scores 9/30/9 — total 48, weakest link 9.
		// 1-2-3-4 would score 30/9/2 — a bigger first step, but a broken last one.
		const g = graphOf({ '1|2': 30, '2|3': 9, '3|4': 2, '1|3': 9, '2|4': 9 });
		const path = bestOrder([1, 2, 3, 4], g, OPTS)!;
		expect(Math.min(...pathEdges(path, g))).toBe(9);
	});

	it('breaks weakest-link ties on total weight', () => {
		const g = graphOf({ '1|2': 5, '2|3': 5, '3|4': 9, '1|4': 5, '4|2': 5 });
		const path = bestOrder([1, 2, 3, 4], g, OPTS)!;
		expect(pathEdges(path, g).reduce((a, b) => a + b, 0)).toBe(19);
	});

	it('prefers a longer path over a shorter one', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6, '4|5': 6 });
		expect(bestOrder([1, 2, 3, 4, 5], g, OPTS)).toHaveLength(5);
	});

	it('drops a member it cannot reach rather than inventing a step', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6, '5|9': 6 });
		const path = bestOrder([1, 2, 3, 4, 5], g, OPTS)!;
		expect(path).toEqual([1, 2, 3, 4]);
	});

	// A walk and its reverse are the same chain read in opposite directions,
	// so they tie exactly on (minEdge, total) — `better()` alone can't pick
	// one. Orientation must still be deterministic, since chain member order
	// freezes at human approval and can't be re-derived from iteration order
	// afterwards. The canonical choice is the lexicographically smaller path.
	it('resolves a forward/reverse orientation tie by picking the lexicographically smaller path', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6 });
		expect(bestOrder([1, 2, 3, 4], g, OPTS)).toEqual([1, 2, 3, 4]);
		expect(bestOrder([4, 3, 2, 1], g, OPTS)).toEqual([1, 2, 3, 4]);
	});

	it('returns null when no path reaches minLen', () => {
		const g = graphOf({ '1|2': 6 });
		expect(bestOrder([1, 2], g, OPTS)).toBeNull();
	});

	it('returns null for a single member', () => {
		expect(bestOrder([1], graphOf({}), OPTS)).toBeNull();
	});

	it('is deterministic across repeated runs', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6, '1|3': 6, '2|4': 6 });
		const first = bestOrder([1, 2, 3, 4], g, OPTS);
		for (let i = 0; i < 5; i++) expect(bestOrder([1, 2, 3, 4], g, OPTS)).toEqual(first);
	});

	it('is deterministic regardless of input member order', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6, '1|3': 6, '2|4': 6 });
		expect(bestOrder([4, 3, 2, 1], g, OPTS)).toEqual(bestOrder([1, 2, 3, 4], g, OPTS));
	});

	it('handles the maximum of 10 members', () => {
		const edges: Record<string, number> = {};
		for (let i = 1; i < 10; i++) edges[`${i}|${i + 1}`] = 6;
		const path = bestOrder([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], graphOf(edges), OPTS)!;
		expect(path).toHaveLength(10);
	});
});
