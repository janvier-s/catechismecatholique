import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { FR_TO_DATASET, frToDataset, DATASET_FILE_TO_CODE } from './book-codes.ts';

/** Canonical verse key, e.g. `"Jn 3:16"`. Dataset book codes, not French. */
export type VerseKey = string;

// A citation spanning more than ~40 verses is a chapter gesture, not a
// pinpoint; expanding it in full would flood the graph with weak edges.
const MAX_SPAN = 40;

// Books the dataset stores as a single chapter. In these, `Jude 3` and
// `Phm 16` are verse numbers, not chapter numbers -- the citation simply has
// no chapter to give. Verified against the dataset: every entry in
// 64-Philemon, 70-2_John, 71-3_John, 72-Jude and 38-Obadiah has chapter 1.
const ONE_CHAPTER = new Set(['Phlm', '2Jn', '3Jn', 'Jd', 'Ob']);

// Anchoring on the known sigla, longest first, is what lets the scan start
// mid-string. A generic `[A-Za-zÀ-ÿ]+` would swallow the prose that wraps
// most citation-block references -- `voir 1 Co 15:26` parses as book `voir`
// chapter 1, and the real reference is never reached. Matching `1 Co` before
// `Co` is likewise required, and the letter guards keep `Ps` out of
// `Psaume 23`. Case-sensitivity is deliberate: it keeps the French verb
// `est` from resolving to Esther.
const SIGLA = Object.keys(FR_TO_DATASET).sort((a, b) => b.length - a.length);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
const REF_RE = new RegExp(
	`(?<!\\p{L})(${SIGLA.map(escape).join('|')})(?!\\p{L})\\s*(\\d+)` +
		`(?:\\s*[:,]\\s*(\\d+)(?:\\s*-\\s*(\\d+))?)?`,
	'gu'
);

/**
 * Parse a reference string into canonical verse keys.
 *
 * Handles every reference shape the corpus actually contains, in either
 * `bible_refs` (`Lc 1:28-31`) or the bible-typed entries of
 * `magisterial_refs`, which wrap the reference in prose: `voir Jn 14:26`,
 * `le lépreux : voir Mc 1:40-41`, `« Le Verbe s'est fait chair » : Jn 1:14`.
 * A string may carry more than one reference, so all of them are returned.
 *
 * Chapter-only references (`Ga 5`, `voir Rm 12-15`) are dropped deliberately:
 * like an over-long span they are a chapter gesture, not a pinpoint, and
 * expanding one would flood the graph with weak edges. 65 occurrences.
 */
export function parseBibleRef(text: string): VerseKey[] {
	const out: VerseKey[] = [];
	const seen = new Set<VerseKey>();
	const push = (key: VerseKey) => {
		if (!seen.has(key)) {
			seen.add(key);
			out.push(key);
		}
	};
	REF_RE.lastIndex = 0;
	let m: RegExpExecArray | null;
	while ((m = REF_RE.exec(text))) {
		const book = frToDataset(m[1]!);
		if (!book) continue;
		if (m[3] === undefined) {
			if (ONE_CHAPTER.has(book)) push(`${book} 1:${Number(m[2])}`);
			continue;
		}
		const chapter = Number(m[2]);
		const from = Number(m[3]);
		const to = m[4] ? Number(m[4]) : from;
		// `Ep 5:21-6` runs to 6:9 in the next chapter, so the tail is a
		// chapter number, not a verse. Dropped, like any other span too wide
		// to pinpoint -- not left to fall out of `to < from` arithmetic.
		if (to < from) continue;
		for (let v = from; v <= Math.min(to, from + MAX_SPAN); v++) push(`${book} ${chapter}:${v}`);
	}
	return out;
}

export type CrossRefIndex = Map<VerseKey, Set<VerseKey>>;

interface RawEntry {
	chapter: number;
	verse: number;
	targets?: { book: string; chapter: number; verse: number; verse_end?: number }[];
}

/**
 * Load the friar's dataset into a verse → verses index.
 *
 * Fails loudly on a missing or empty directory, and on any book file whose
 * stem isn't recognised. Spec §5 singles this out: `DIDACHE_SOURCE_DIR` is
 * allowed to degrade silently, but a silent empty (or silently partial)
 * index here would erase chains in the section behind a green build.
 */
export function loadCrossRefIndex(dir: string): CrossRefIndex {
	if (!existsSync(dir)) {
		throw new Error(
			`CROSSREFS_SOURCE_DIR does not exist: ${dir}\n` +
				`The chain extractor cannot run without the cross-reference dataset.`
		);
	}
	const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
	if (files.length === 0) {
		throw new Error(`CROSSREFS_SOURCE_DIR contains no book files: ${dir}`);
	}
	const idx: CrossRefIndex = new Map();
	for (const file of files) {
		const code = DATASET_FILE_TO_CODE[file.replace(/\.json$/, '')];
		if (!code) {
			throw new Error(`Unrecognised book file in CROSSREFS_SOURCE_DIR: ${file}`);
		}
		const entries = JSON.parse(readFileSync(join(dir, file), 'utf8')) as RawEntry[];
		for (const e of entries) {
			const key = `${code} ${e.chapter}:${e.verse}`;
			let set = idx.get(key);
			if (!set) idx.set(key, (set = new Set()));
			for (const t of e.targets ?? []) {
				const end = t.verse_end ?? t.verse;
				for (let v = t.verse; v <= Math.min(end, t.verse + MAX_SPAN); v++) {
					set.add(`${t.book} ${t.chapter}:${v}`);
				}
			}
		}
	}
	return idx;
}

/** A paragraph's directly cited verses plus their one-hop cross-references. */
export function expandVerses(direct: Set<VerseKey>, idx: CrossRefIndex): Set<VerseKey> {
	const out = new Set(direct);
	for (const v of direct) for (const t of idx.get(v) ?? []) out.add(t);
	return out;
}
