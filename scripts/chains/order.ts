// scripts/chains/order.ts
import type { Graph } from './graph.ts';

export interface OrderOptions {
	minEdge: number;
	minLen: number;
}

/** Weights of each consecutive step along a path. */
export function pathEdges(path: number[], g: Graph): number[] {
	const out: number[] = [];
	for (let i = 0; i + 1 < path.length; i++) out.push(g.weight(path[i]!, path[i + 1]!));
	return out;
}

// Members are capped at 10 (spec §3.3), so 2^10 x 10 states is trivial and
// we can afford the exact answer instead of a heuristic.
const MAX_MEMBERS = 10;

interface State {
	total: number;
	minEdge: number;
	parent: number;
}

/**
 * Compare two candidate walks lexicographically: weakest link first, then
 * total weight. This is the rule that makes a chain trustworthy — a path
 * may not buy a high total by tolerating one broken step in the middle.
 */
function better(a: State, b: State | undefined): boolean {
	if (!b) return true;
	if (a.minEdge !== b.minEdge) return a.minEdge > b.minEdge;
	return a.total > b.total;
}

/**
 * Exact maximum-weight Hamiltonian path over `members`, or over the largest
 * reachable subset when some members cannot be linked in.
 *
 * Returns null when no path reaches `minLen`. Members are sorted before the
 * search so the result depends only on the set, never on argument order.
 */
export function bestOrder(members: number[], g: Graph, opts: OrderOptions): number[] | null {
	const nodes = [...new Set(members)].sort((a, b) => a - b);
	const n = nodes.length;
	if (n < 2 || n < opts.minLen) return null;
	if (n > MAX_MEMBERS) throw new Error(`bestOrder: ${n} members exceeds the cap of ${MAX_MEMBERS}`);

	const full = 1 << n;
	// dp[mask * n + last] = best walk covering `mask` and ending at `last`.
	const dp = new Array<State | undefined>(full * n).fill(undefined);
	for (let i = 0; i < n; i++) {
		dp[(1 << i) * n + i] = { total: 0, minEdge: Number.POSITIVE_INFINITY, parent: -1 };
	}

	for (let mask = 1; mask < full; mask++) {
		for (let i = 0; i < n; i++) {
			if ((mask & (1 << i)) === 0) continue;
			const cur = dp[mask * n + i];
			if (!cur) continue;
			for (let j = 0; j < n; j++) {
				if (mask & (1 << j)) continue;
				const w = g.weight(nodes[i]!, nodes[j]!);
				if (w < opts.minEdge) continue;
				const next: State = {
					total: cur.total + w,
					minEdge: Math.min(cur.minEdge, w),
					parent: i
				};
				const slot = (mask | (1 << j)) * n + j;
				if (better(next, dp[slot])) dp[slot] = next;
			}
		}
	}

	// Prefer the longest walk; among equals, the lexicographic winner.
	let bestMask = -1;
	let bestLast = -1;
	let bestLen = 0;
	let bestState: State | undefined;
	for (let mask = 1; mask < full; mask++) {
		const len = popcount(mask);
		if (len < opts.minLen || len < bestLen) continue;
		for (let i = 0; i < n; i++) {
			const s = dp[mask * n + i];
			if (!s) continue;
			if (len > bestLen) {
				bestLen = len;
				bestState = s;
				bestMask = mask;
				bestLast = i;
			} else if (better(s, bestState)) {
				bestState = s;
				bestMask = mask;
				bestLast = i;
			} else if (bestState && mask === bestMask && sameScore(s, bestState)) {
				// Orientation tie: a walk and its reverse cover the same
				// member set (same mask) and land on identical (minEdge,
				// total) — `better()` can't distinguish them, and which one
				// wins would otherwise depend on DP iteration order. Chain
				// member order freezes at human approval (spec §5.1), so the
				// choice must be deterministic before that point rather than
				// an accident of loop order. We canonicalise by preferring
				// the lexicographically smaller reconstructed path, which
				// also tends to favour reading the Catechism forward.
				//
				// This only fixes orientation. It does NOT guarantee the
				// globally lexicographically-smallest path among all tied
				// optima — ties between *predecessors* inside the DP above
				// are still resolved by iteration order, and that residual
				// non-determinism-in-derivation doesn't affect orientation
				// or the final result's stability, so it's left alone.
				const candidate = reconstruct(dp, nodes, n, mask, i);
				const current = reconstruct(dp, nodes, n, bestMask, bestLast);
				if (lexLess(candidate, current)) {
					bestState = s;
					bestMask = mask;
					bestLast = i;
				}
			}
		}
	}
	if (bestMask < 0) return null;

	return reconstruct(dp, nodes, n, bestMask, bestLast);
}

function sameScore(a: State, b: State): boolean {
	return a.minEdge === b.minEdge && a.total === b.total;
}

function lexLess(a: number[], b: number[]): boolean {
	for (let i = 0; i < a.length && i < b.length; i++) {
		if (a[i] !== b[i]) return a[i]! < b[i]!;
	}
	return a.length < b.length;
}

function reconstruct(
	dp: (State | undefined)[],
	nodes: number[],
	n: number,
	mask: number,
	last: number
): number[] {
	const out: number[] = [];
	let m = mask;
	let i = last;
	while (i >= 0) {
		out.push(nodes[i]!);
		const parent = dp[m * n + i]!.parent;
		m ^= 1 << i;
		i = parent;
	}
	return out.reverse();
}

function popcount(x: number): number {
	let c = 0;
	let v = x;
	while (v) {
		v &= v - 1;
		c++;
	}
	return c;
}
