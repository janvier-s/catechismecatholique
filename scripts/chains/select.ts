// scripts/chains/select.ts
import type { Graph } from './graph.ts';
import { bestOrder, pathEdges } from './order.ts';
import type { Candidate, LinkKind, Tier } from './types.ts';

export const PARAMS = {
	MINLEN: 4,
	MAXLEN: 10,
	MINEDGE: 2,
	/** Keep extending while the next step holds at least this share of the running mean. */
	DECAY: 0.5,
	TOP_PER_THEME: 2,
	OVERLAP_LOCAL: 0.6,
	OVERLAP_GLOBAL: 0.75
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
 * Cut a weak tail off a walk, scanning from the given end.
 *
 * Measured on the corpus, this does *not* reduce drift on its own — drift sat
 * at 17-23% for every decay value tried. Its real job is to amputate a single
 * weak final step so the chain promotes into a higher quality tier (median
 * weakest link 3 before, 8 after). The per-theme pruning is what carries the
 * drift reduction.
 */
function trimOneEnd(path: number[], g: Graph): number[] {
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

function lexLess(a: number[], b: number[]): boolean {
	for (let i = 0; i < a.length && i < b.length; i++) {
		if (a[i] !== b[i]) return a[i]! < b[i]!;
	}
	return a.length < b.length;
}

/**
 * Trim the weaker end of a walk.
 *
 * `bestOrder`'s orientation is a lexicographic canonical tie-break, not a
 * reading the content justifies (spec §3.2) — a mid-path bottleneck can just
 * as easily land near the head as the tail. Trimming only the tail then hits
 * the MINLEN floor while the bottleneck is still inside the kept span,
 * amputating the good steps behind it and keeping the weak one. Trimming
 * both orientations and keeping the better result fixes that regardless of
 * which way `bestOrder` happened to point the walk.
 */
export function trimWeakEnd(path: number[], g: Graph): number[] {
	if (path.length < 2) return path;

	const forward = trimOneEnd(path, g);
	const backward = trimOneEnd([...path].reverse(), g);

	const fq = toCandidateQuality(forward, g);
	const bq = toCandidateQuality(backward, g);

	if (fq.minEdge !== bq.minEdge) return fq.minEdge > bq.minEdge ? forward : backward;
	if (fq.meanEdge !== bq.meanEdge) return fq.meanEdge > bq.meanEdge ? forward : backward;
	if (forward.length !== backward.length)
		return forward.length > backward.length ? forward : backward;
	return lexLess(forward, backward) ? forward : backward;
}

function toCandidateQuality(path: number[], g: Graph): { minEdge: number; meanEdge: number } {
	const edges = pathEdges(path, g);
	return {
		minEdge: Math.min(...edges),
		meanEdge: edges.reduce((a, b) => a + b, 0) / edges.length
	};
}

/** The link kinds of each consecutive step along a walk. */
function pathKinds(path: number[], g: Graph): Set<LinkKind>[] {
	const out: Set<LinkKind>[] = [];
	for (let i = 0; i + 1 < path.length; i++) out.push(g.kinds(path[i]!, path[i + 1]!));
	return out;
}

/**
 * Provenance rank, from the *nature* of each step. A label for the reader —
 * never a filter (spec décision 9), and never a function of edge weight.
 *
 * Weight is not a proxy for provenance: `bump` sums 4 per directly shared
 * verse, 1 per linked verse and 6 per CEC cross-ref into one number, so a
 * purely scriptural pair sharing two verses weighs 8 and passes any
 * cross-ref threshold. Ranking on weight labelled 75 of 85 published chains
 * "magistérielle" — i.e. told the reader every link was a cross-reference of
 * the Catechism itself — when 343 of 508 steps had no cross-ref at all.
 */
export function tierOf(steps: Set<LinkKind>[]): Tier {
	// `[].every(...)` is vacuously true, which would otherwise report the
	// strongest rank — magisterial — for a path with no evidence at all.
	if (steps.length === 0) throw new Error('tierOf: cannot rank a chain with no edges');
	if (steps.every((k) => k.has('cross-ref'))) return 'magisterial';
	if (steps.every((k) => !k.has('cross-ref'))) return 'scriptural';
	return 'mixed';
}

/**
 * Overlap coefficient — |A ∩ B| / min(|A|, |B|) — deliberately not Jaccard
 * (|A ∩ B| / |A ∪ B|). Chains are paths of very unequal length (4-10), and
 * the redundancy that matters here is containment: a short chain wholly
 * inside a longer one. That scores 1.0 under overlap, which is what a
 * dedupe should catch, but only ~0.4 under Jaccard, which would let a chain
 * the reader has already read end to end resurface under a second theme.
 */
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
		tier: tierOf(pathKinds(path, g))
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

		// Generate every candidate this theme's seeds reach *before* deduping,
		// so the survivor of a near-duplicate pair is picked by quality rather
		// than by which seed happened to run first — the same reason the
		// global pass below sorts before it dedupes. `used` is marked for
		// every generated candidate, survivor or not: the reuse discount is
		// about where a walk has already been, not about what got published.
		const used = new Set<number>();
		const generated: Candidate[] = [];
		for (const seed of seeds) {
			if (used.has(seed)) continue;
			const members = selectMembers(seed, scope, g, used);
			if (members.length < PARAMS.MINLEN) continue;
			const ordered = bestOrder(members, g, { minEdge: PARAMS.MINEDGE, minLen: PARAMS.MINLEN });
			if (!ordered) continue;
			const path = trimWeakEnd(ordered, g);
			if (path.length < PARAMS.MINLEN) continue;
			for (const p of path) used.add(p);
			generated.push(toCandidate(slug, theme.name, path, g));
		}

		generated.sort(byQuality);
		const local: Candidate[] = [];
		for (const c of generated) {
			if (local.some((k) => overlap(k.path, c.path) > PARAMS.OVERLAP_LOCAL)) continue;
			local.push(c);
		}
		pooled.push(...local.slice(0, PARAMS.TOP_PER_THEME));
	}

	// Global dedupe, best-first so the survivor of a near-duplicate pair is
	// always the stronger chain.
	const kept: Candidate[] = [];
	for (const c of [...pooled].sort(byQuality)) {
		if (kept.some((k) => overlap(k.path, c.path) > PARAMS.OVERLAP_GLOBAL)) continue;
		kept.push(c);
	}
	return kept;
}
