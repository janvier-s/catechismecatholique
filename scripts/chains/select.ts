// scripts/chains/select.ts
import type { Graph } from './graph.ts';
import { W_CROSS_REF } from './graph.ts';
import { bestOrder, pathEdges } from './order.ts';
import type { Candidate, Tier } from './types.ts';

export const PARAMS = {
	MINLEN: 4,
	MAXLEN: 10,
	MINEDGE: 2,
	/** Keep extending while the next step holds at least this share of the running mean. */
	DECAY: 0.5,
	TOP_PER_THEME: 2,
	JACCARD_LOCAL: 0.6,
	JACCARD_GLOBAL: 0.75
} as const;

/** Already-used paragraphs stay eligible but are discounted, so chains spread. */
const REUSE_PENALTY = 0.35;

/**
 * Grow a member set from a seed, staying inside `scope`.
 *
 * Selection and ordering are deliberately separate steps: this picks *which*
 * paragraphs belong together, and `bestOrder` decides how to walk them. Doing
 * both at once produces greedy walks that look plausible and read badly.
 */
export function selectMembers(
	seed: number,
	scope: Set<number>,
	g: Graph,
	used: Set<number>
): number[] {
	const chosen = [seed];
	const inChain = new Set([seed]);

	while (chosen.length < PARAMS.MAXLEN) {
		let best: number | null = null;
		let bestScore = 0;
		// Iterate the scope in ascending order so ties resolve deterministically.
		for (const cand of [...scope].sort((a, b) => a - b)) {
			if (inChain.has(cand)) continue;
			let total = 0;
			let strongest = 0;
			for (const m of chosen) {
				const w = g.weight(m, cand);
				total += w;
				if (w > strongest) strongest = w;
			}
			if (strongest < PARAMS.MINEDGE) continue;
			const score = total * (used.has(cand) ? REUSE_PENALTY : 1);
			if (score > bestScore) {
				bestScore = score;
				best = cand;
			}
		}
		if (best === null) break;
		chosen.push(best);
		inChain.add(best);
	}
	return chosen;
}

/**
 * Cut a weak tail off a walk.
 *
 * Measured on the corpus, this does *not* reduce drift on its own — drift sat
 * at 17-23% for every decay value tried. Its real job is to amputate a single
 * weak final step so the chain promotes into a higher quality tier (median
 * weakest link 3 before, 8 after). The per-theme pruning is what carries the
 * drift reduction.
 */
export function trimTail(path: number[], g: Graph): number[] {
	const edges = pathEdges(path, g);
	if (edges.length === 0) return path;

	let sum = edges[0]!;
	let count = 1;
	let keep = 2;
	for (let i = 1; i < edges.length; i++) {
		if (edges[i]! < PARAMS.DECAY * (sum / count)) break;
		sum += edges[i]!;
		count++;
		keep++;
	}
	return path.slice(0, Math.max(keep, Math.min(PARAMS.MINLEN, path.length)));
}

/** Provenance rank. A label for the reader — never a filter (spec décision 9). */
export function tierOf(edges: number[]): Tier {
	const all = edges.every((w) => w >= W_CROSS_REF);
	if (all) return 'magisterial';
	const none = edges.every((w) => w < W_CROSS_REF);
	return none ? 'scriptural' : 'mixed';
}

function overlap(a: number[], b: number[]): number {
	const setA = new Set(a);
	const shared = b.filter((x) => setA.has(x)).length;
	return shared / Math.min(a.length, b.length);
}

function toCandidate(themeSlug: string, themeName: string, path: number[], g: Graph): Candidate {
	const edges = pathEdges(path, g);
	return {
		themeSlug,
		themeName,
		path,
		edges,
		minEdge: Math.min(...edges),
		meanEdge: edges.reduce((a, b) => a + b, 0) / edges.length,
		tier: tierOf(edges)
	};
}

/** Rank by weakest link, then mean weight, then length. */
function byQuality(a: Candidate, b: Candidate): number {
	return b.minEdge - a.minEdge || b.meanEdge - a.meanEdge || b.path.length - a.path.length;
}

export function buildCandidates(
	themes: Map<string, { name: string; paragraphs: number[] }>,
	g: Graph
): Candidate[] {
	const pooled: Candidate[] = [];

	for (const slug of [...themes.keys()].sort()) {
		const theme = themes.get(slug)!;
		const scope = new Set(theme.paragraphs);
		// Seed from "gateway" paragraphs: the strongest weighted degree
		// *within the theme*, which keeps the walk from wandering out.
		const inThemeDegree = (p: number): number => {
			let s = 0;
			for (const [n, w] of g.adj.get(p) ?? []) if (scope.has(n)) s += w;
			return s;
		};
		const seeds = [...scope].sort((a, b) => inThemeDegree(b) - inThemeDegree(a) || a - b);

		const used = new Set<number>();
		const local: Candidate[] = [];
		for (const seed of seeds) {
			if (used.has(seed) && local.length > 0) continue;
			const members = selectMembers(seed, scope, g, used);
			if (members.length < PARAMS.MINLEN) continue;
			const ordered = bestOrder(members, g, { minEdge: PARAMS.MINEDGE, minLen: PARAMS.MINLEN });
			if (!ordered) continue;
			const path = trimTail(ordered, g);
			if (path.length < PARAMS.MINLEN) continue;
			if (local.some((c) => overlap(c.path, path) > PARAMS.JACCARD_LOCAL)) continue;
			for (const p of path) used.add(p);
			local.push(toCandidate(slug, theme.name, path, g));
		}

		local.sort(byQuality);
		pooled.push(...local.slice(0, PARAMS.TOP_PER_THEME));
	}

	// Global dedupe, best-first so the survivor of a near-duplicate pair is
	// always the stronger chain.
	const kept: Candidate[] = [];
	for (const c of [...pooled].sort(byQuality)) {
		if (kept.some((k) => overlap(k.path, c.path) > PARAMS.JACCARD_GLOBAL)) continue;
		kept.push(c);
	}
	return kept;
}
