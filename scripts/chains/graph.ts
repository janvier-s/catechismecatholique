import { parseBibleRef, expandVerses, type CrossRefIndex, type VerseKey } from './verses.ts';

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

export interface Graph {
	adj: Map<number, Map<number, number>>;
	weight(a: number, b: number): number;
	neighbours(n: number): number[];
	degree(n: number): number;
	nodes(): number[];
}

function bump(adj: Map<number, Map<number, number>>, a: number, b: number, w: number): void {
	let ma = adj.get(a);
	if (!ma) adj.set(a, (ma = new Map()));
	let mb = adj.get(b);
	if (!mb) adj.set(b, (mb = new Map()));
	ma.set(b, (ma.get(b) ?? 0) + w);
	mb.set(a, (mb.get(a) ?? 0) + w);
}

/** Pair up every paragraph sharing a verse, at `weight` per shared verse. */
function addVerseEdges(
	adj: Map<number, Map<number, number>>,
	byParagraph: Map<number, Set<VerseKey>>,
	weight: number
): void {
	const citers = new Map<VerseKey, number[]>();
	for (const [n, verses] of byParagraph) {
		for (const v of verses) {
			let list = citers.get(v);
			if (!list) citers.set(v, (list = []));
			list.push(n);
		}
	}
	for (const list of citers.values()) {
		if (list.length < 2 || list.length > MAX_VERSE_GROUP) continue;
		list.sort((a, b) => a - b);
		for (let i = 0; i < list.length; i++) {
			for (let j = i + 1; j < list.length; j++) bump(adj, list[i]!, list[j]!, weight);
		}
	}
}

export function buildGraph({ paragraphs, crossRefIndex }: GraphInput): Graph {
	const adj = new Map<number, Map<number, number>>();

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

	addVerseEdges(adj, expanded, W_LINKED_VERSE);
	addVerseEdges(adj, direct, W_DIRECT_VERSE - W_LINKED_VERSE);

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
		}
	}

	return {
		adj,
		weight: (a, b) => adj.get(a)?.get(b) ?? 0,
		neighbours: (n) => [...(adj.get(n)?.keys() ?? [])].sort((a, b) => a - b),
		degree: (n) => adj.get(n)?.size ?? 0,
		nodes: () => [...adj.keys()].sort((a, b) => a - b)
	};
}
