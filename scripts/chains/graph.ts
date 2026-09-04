import { parseBibleRef, expandVerses, type CrossRefIndex, type VerseKey } from './verses.ts';
import type { LinkKind } from './types.ts';

export const W_CROSS_REF = 6;
export const W_DIRECT_VERSE = 4;
export const W_LINKED_VERSE = 1;

// A verse cited by more than this many paragraphs is a "sponge" (Jn 3:16
// and friends). Pairing every citer with every other would add thousands
// of edges that say nothing more specific than "both are about the faith".
export const MAX_VERSE_GROUP = 12;

export interface GraphInput {
	// `verse_refs` is every reference string the paragraph carries, from
	// `bible_refs` and from the bible-typed entries of `magisterial_refs`
	// alike -- the loader merges the two, since a reference cited inside a
	// citation block counts exactly as much as one in the body.
	paragraphs: Map<number, { cross_refs: string[]; verse_refs: string[] }>;
	crossRefIndex: CrossRefIndex;
}

type WeightAdj = Map<number, Map<number, number>>;
type KindAdj = Map<number, Map<number, Set<LinkKind>>>;

export interface Graph {
	adj: WeightAdj;
	weight(a: number, b: number): number;
	/**
	 * Which signals built this edge. Deliberately separate from `weight`:
	 * weights accumulate across signals, so no weight threshold can recover
	 * the nature of a link — two paragraphs sharing two verses weigh 8, past
	 * W_CROSS_REF, with no cross-ref between them. The provenance rank shown
	 * to the reader is a claim about nature, so it reads this, never weight.
	 */
	kinds(a: number, b: number): Set<LinkKind>;
	neighbours(n: number): number[];
	degree(n: number): number;
	nodes(): number[];
}

function bump(adj: WeightAdj, a: number, b: number, w: number): void {
	let ma = adj.get(a);
	if (!ma) adj.set(a, (ma = new Map()));
	let mb = adj.get(b);
	if (!mb) adj.set(b, (mb = new Map()));
	ma.set(b, (ma.get(b) ?? 0) + w);
	mb.set(a, (mb.get(a) ?? 0) + w);
}

function mark(kinds: KindAdj, a: number, b: number, kind: LinkKind): void {
	let ka = kinds.get(a);
	if (!ka) kinds.set(a, (ka = new Map()));
	let kb = kinds.get(b);
	if (!kb) kinds.set(b, (kb = new Map()));
	let sa = ka.get(b);
	if (!sa) ka.set(b, (sa = new Set()));
	let sb = kb.get(a);
	if (!sb) kb.set(a, (sb = new Set()));
	sa.add(kind);
	sb.add(kind);
}

/**
 * Pair up every paragraph sharing a verse, at `weight` per shared verse.
 *
 * `kindFor` names the signal a given shared verse represents, or returns
 * null when this pass should add weight without claiming a kind — which is
 * how the expanded pass avoids reporting `linked-verse` for a verse both
 * paragraphs actually cite outright. The two passes exist for the weight
 * arithmetic (see `buildGraph`); the kinds must describe the data, not the
 * arithmetic.
 */
function addVerseEdges(
	adj: WeightAdj,
	kinds: KindAdj,
	byParagraph: Map<number, Set<VerseKey>>,
	weight: number,
	kindFor: (a: number, b: number, v: VerseKey) => LinkKind | null
): void {
	const citers = new Map<VerseKey, number[]>();
	for (const [n, verses] of byParagraph) {
		for (const v of verses) {
			let list = citers.get(v);
			if (!list) citers.set(v, (list = []));
			list.push(n);
		}
	}
	for (const [verse, list] of citers) {
		if (list.length < 2 || list.length > MAX_VERSE_GROUP) continue;
		list.sort((a, b) => a - b);
		for (let i = 0; i < list.length; i++) {
			for (let j = i + 1; j < list.length; j++) {
				const a = list[i]!;
				const b = list[j]!;
				bump(adj, a, b, weight);
				const kind = kindFor(a, b, verse);
				if (kind) mark(kinds, a, b, kind);
			}
		}
	}
}

export function buildGraph({ paragraphs, crossRefIndex }: GraphInput): Graph {
	const adj: WeightAdj = new Map();
	const kinds: KindAdj = new Map();

	// Verse sets, direct and expanded. The expanded set is a superset of the
	// direct one, so applying W_LINKED_VERSE across expanded and then
	// (W_DIRECT_VERSE - W_LINKED_VERSE) across direct lands a directly
	// shared verse on 4 and a merely linked one on 1, in two passes.
	const direct = new Map<number, Set<VerseKey>>();
	for (const [n, p] of paragraphs) {
		const set = new Set<VerseKey>();
		for (const ref of p.verse_refs) for (const v of parseBibleRef(ref)) set.add(v);
		if (set.size > 0) direct.set(n, set);
	}
	const expanded = new Map<number, Set<VerseKey>>();
	for (const [n, set] of direct) expanded.set(n, expandVerses(set, crossRefIndex));

	addVerseEdges(adj, kinds, expanded, W_LINKED_VERSE, (a, b, v) =>
		direct.get(a)?.has(v) && direct.get(b)?.has(v) ? null : 'linked-verse'
	);
	addVerseEdges(adj, kinds, direct, W_DIRECT_VERSE - W_LINKED_VERSE, () => 'shared-verse');

	// The catechism's own cross-refs, last and strongest. Deduplicated by
	// unordered pair so a reciprocal declaration still counts once.
	const seen = new Set<string>();
	for (const [from, p] of paragraphs) {
		for (const raw of p.cross_refs) {
			const to = Number.parseInt(raw, 10);
			if (!Number.isFinite(to) || to === from || !paragraphs.has(to)) continue;
			const key = `${Math.min(from, to)}|${Math.max(from, to)}`;
			if (seen.has(key)) continue;
			seen.add(key);
			bump(adj, from, to, W_CROSS_REF);
			mark(kinds, from, to, 'cross-ref');
		}
	}

	return {
		adj,
		weight: (a, b) => adj.get(a)?.get(b) ?? 0,
		kinds: (a, b) => kinds.get(a)?.get(b) ?? new Set(),
		neighbours: (n) => [...(adj.get(n)?.keys() ?? [])].sort((a, b) => a - b),
		degree: (n) => adj.get(n)?.size ?? 0,
		nodes: () => [...adj.keys()].sort((a, b) => a - b)
	};
}
