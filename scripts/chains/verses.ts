import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { frToDataset, DATASET_FILE_TO_CODE } from './book-codes.ts';

/** Canonical verse key, e.g. `"Jn 3:16"`. Dataset book codes, not French. */
export type VerseKey = string;

// A citation spanning more than ~40 verses is a chapter gesture, not a
// pinpoint; expanding it in full would flood the graph with weak edges.
const MAX_SPAN = 40;

const REF_RE = /^\s*((?:[1-3]\s*)?[A-Za-zÀ-ÿ]+)\s*(\d+)\s*[:,]\s*(\d+)(?:\s*-\s*(\d+))?/;

/** Parse one `bible_refs` string into canonical verse keys. */
export function parseBibleRef(text: string): VerseKey[] {
	const m = REF_RE.exec(text);
	if (!m) return [];
	const book = frToDataset(m[1]!);
	if (!book) return [];
	const chapter = Number(m[2]);
	const from = Number(m[3]);
	const to = m[4] ? Number(m[4]) : from;
	const out: VerseKey[] = [];
	for (let v = from; v <= Math.min(to, from + MAX_SPAN); v++) out.push(`${book} ${chapter}:${v}`);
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
