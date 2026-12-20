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

// Members are capped at 10 (spec §3.3). A single Held-Karp pass over 2^10 x
// 10 states is trivial, and we run up to ~C(10,2)+1 of them (see
// `bestOrder`'s threshold loop) — still trivial, and exact rather than a
// heuristic: see the threshold-decomposition technique below.
const MAX_MEMBERS = 10;

interface TotalState {
	total: number;
	parent: number;
}

/**
 * Exact maximum-total Held-Karp over `nodes`, restricted to edges with
 * weight >= `threshold`. Maximising a single additive quantity like `total`
 * is the one case where keeping a single best state per (mask, last) is a
 * sound prune: any continuation adds the same available edges regardless of
 * which tied predecessor produced the mask, so the higher-total predecessor
 * can never lose later. That soundness is exactly what tracking (minEdge,
 * total) together in one pass would lack — two states at the same
 * (mask, last) can have minEdge_A > minEdge_B but total_A < total_B, and
 * whichever the single-state prune discards might have been the one a later
 * shared edge (clamping both to the same final minEdge) needed. `bestOrder`
 * below works around that by running this sound single-quantity DP once per
 * candidate bottleneck instead.
 */
function maxTotalDp(nodes: number[], g: Graph, threshold: number): (TotalState | undefined)[] {
	const n = nodes.length;
	const full = 1 << n;
	const w: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
	for (let i = 0; i < n; i++) {
		for (let j = 0; j < n; j++) {
			if (i === j) continue;
			const raw = g.weight(nodes[i]!, nodes[j]!);
			if (raw >= threshold) w[i]![j] = raw;
		}
	}

	const dp = new Array<TotalState | undefined>(full * n).fill(undefined);
	for (let i = 0; i < n; i++) dp[(1 << i) * n + i] = { total: 0, parent: -1 };

	for (let mask = 1; mask < full; mask++) {
		for (let i = 0; i < n; i++) {
			if ((mask & (1 << i)) === 0) continue;
			const cur = dp[mask * n + i];
			if (!cur) continue;
			for (let j = 0; j < n; j++) {
				if (mask & (1 << j)) continue;
				const wij = w[i]![j]!;
				if (wij === 0) continue;
				const total = cur.total + wij;
				const slot = (mask | (1 << j)) * n + j;
				const existing = dp[slot];
				if (!existing || total > existing.total) dp[slot] = { total, parent: i };
			}
		}
	}
	return dp;
}

/**
 * Exact best walk over `members`, or over the largest reachable subset when
 * some members cannot be linked in — maximising length first, then the
 * weakest link (minEdge), then total weight, then a canonical orientation.
 *
 * Returns null when no walk reaches `minLen`. Members are sorted before the
 * search so the result depends only on the set, never on argument order.
 *
 * Exactness technique — threshold decomposition, run in two stages:
 *
 * 1. The longest reachable length depends only on which edges clear the
 *    `minEdge` floor, not on how high above the floor the eventual
 *    bottleneck lands. `maxTotalDp` filtered at exactly `minEdge` finds that
 *    length exactly, because total-maximisation alone is a sound DP (see its
 *    doc comment).
 * 2. A walk's bottleneck is always the weight of one of its own edges, so
 *    the only candidate values for the best achievable minEdge, at that
 *    length, are the graph's own distinct edge weights. Testing them from
 *    highest to lowest and re-running `maxTotalDp` filtered at each is
 *    exact: the first threshold `t` that still admits a walk of the target
 *    length must be the true bottleneck, because if the winning walk needed
 *    no edge weighing exactly `t` it would already have been found (using
 *    only edges strictly above `t`) at the threshold tested just before it.
 *    Once `t` is fixed, every edge the DP used is >= t, so total-maximising
 *    among walks of that length at that threshold is exactly the (minEdge,
 *    total) lexicographic optimum.
 */
export function bestOrder(members: number[], g: Graph, opts: OrderOptions): number[] | null {
	const nodes = [...new Set(members)].sort((a, b) => a - b);
	const n = nodes.length;
	if (n < 2 || n < opts.minLen) return null;
	if (n > MAX_MEMBERS) throw new Error(`bestOrder: ${n} members exceeds the cap of ${MAX_MEMBERS}`);

	const full = 1 << n;

	// Stage 1: longest reachable length, using only the minEdge floor.
	const floorDp = maxTotalDp(nodes, g, opts.minEdge);
	let bestLen = 0;
	for (let mask = 1; mask < full; mask++) {
		const len = popcount(mask);
		if (len <= bestLen || len < opts.minLen) continue;
		for (let i = 0; i < n; i++) {
			if (floorDp[mask * n + i]) {
				bestLen = len;
				break;
			}
		}
	}
	if (bestLen === 0) return null;

	// Stage 2: candidate bottlenecks are the graph's own edge weights, plus
	// `minEdge` itself as a floor so the search always terminates at a
	// threshold whose edge set is identical to `floorDp`'s (there are no
	// edges strictly between minEdge and the lowest edge weight actually
	// present, by construction), guaranteeing stage 1's `bestLen` is found.
	const weights = new Set<number>([opts.minEdge]);
	for (let i = 0; i < n; i++) {
		for (let j = i + 1; j < n; j++) {
			const w = g.weight(nodes[i]!, nodes[j]!);
			if (w >= opts.minEdge) weights.add(w);
		}
	}
	const thresholds = [...weights].sort((a, b) => b - a);

	for (const t of thresholds) {
		const dp = maxTotalDp(nodes, g, t);
		let bestMask = -1;
		let bestLast = -1;
		let bestTotal = -Infinity;
		for (let mask = 1; mask < full; mask++) {
			if (popcount(mask) !== bestLen) continue;
			for (let i = 0; i < n; i++) {
				const s = dp[mask * n + i];
				if (!s) continue;
				if (s.total > bestTotal) {
					bestTotal = s.total;
					bestMask = mask;
					bestLast = i;
				} else if (s.total === bestTotal && mask === bestMask) {
					// Orientation tie: a walk and its reverse cover the same
					// member set (same mask) and land on identical total at
					// this threshold — `better()`-style total comparison
					// can't distinguish them, and which one wins would
					// otherwise depend on DP iteration order. Chain member
					// order freezes at human approval (spec §5.1), so the
					// choice must be deterministic before that point rather
					// than an accident of loop order. We canonicalise by
					// preferring the lexicographically smaller reconstructed
					// path, which also tends to favour reading the
					// Catechism forward. This only fixes orientation — it
					// does not chase the globally lexicographically-smallest
					// path among all tied optima; ties between predecessors
					// inside the DP above are still resolved by iteration
					// order, and that residual doesn't affect orientation.
					const candidate = reconstruct(dp, nodes, n, mask, i);
					const current = reconstruct(dp, nodes, n, bestMask, bestLast);
					if (lexLess(candidate, current)) {
						bestMask = mask;
						bestLast = i;
					}
				}
			}
		}
		if (bestMask >= 0) return reconstruct(dp, nodes, n, bestMask, bestLast);
	}

	// Unreachable: `thresholds` always includes opts.minEdge, whose filtered
	// edge set is identical to `floorDp`'s, so that iteration is guaranteed
	// to find a match given `bestLen` was established above.
	return null;
}

function lexLess(a: number[], b: number[]): boolean {
	for (let i = 0; i < a.length && i < b.length; i++) {
		if (a[i] !== b[i]) return a[i]! < b[i]!;
	}
	return a.length < b.length;
}

function reconstruct(
	dp: (TotalState | undefined)[],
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
