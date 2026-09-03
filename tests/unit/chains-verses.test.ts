import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseBibleRef, loadCrossRefIndex, expandVerses } from '../../scripts/chains/verses.ts';

describe('parseBibleRef', () => {
	it('parses a single verse', () => {
		expect(parseBibleRef('Jn 3:16')).toEqual(['Jn 3:16']);
	});

	it('expands a verse range', () => {
		expect(parseBibleRef('Lc 1:28-31')).toEqual(['Lk 1:28', 'Lk 1:29', 'Lk 1:30', 'Lk 1:31']);
	});

	it('accepts a comma as the chapter/verse separator', () => {
		expect(parseBibleRef('Rm 8, 15')).toEqual(['Rom 8:15']);
	});

	it('resolves Sagesse to Wis, not to the Song of Songs', () => {
		expect(parseBibleRef('Sg 9:1')).toEqual(['Wis 9:1']);
	});

	it('returns nothing for an unknown book rather than guessing', () => {
		expect(parseBibleRef('Zzz 1:1')).toEqual([]);
	});

	it('caps a runaway range at 41 verses', () => {
		expect(parseBibleRef('Ps 119:1-176')).toHaveLength(41);
	});
});

describe('loadCrossRefIndex', () => {
	function fixture(): string {
		const dir = mkdtempSync(join(tmpdir(), 'xrefs-'));
		writeFileSync(
			join(dir, '50-John.json'),
			JSON.stringify([
				{ chapter: 10, verse: 30, targets: [{ book: 'Jn', chapter: 1, verse: 1 }] },
				{ chapter: 1, verse: 1, targets: [{ book: 'Gen', chapter: 1, verse: 1, verse_end: 2 }] }
			])
		);
		return dir;
	}

	it('indexes a source verse to its targets', () => {
		const idx = loadCrossRefIndex(fixture());
		expect([...idx.get('Jn 10:30')!]).toEqual(['Jn 1:1']);
	});

	it('expands verse_end ranges in targets', () => {
		const idx = loadCrossRefIndex(fixture());
		expect([...idx.get('Jn 1:1')!].sort()).toEqual(['Gen 1:1', 'Gen 1:2']);
	});

	// Spec §5: a silent empty result here would wipe the whole section, so
	// unlike DIDACHE_SOURCE_DIR this must fail loudly.
	it('throws when the directory does not exist', () => {
		expect(() => loadCrossRefIndex('/nonexistent/xrefs')).toThrow(/CROSSREFS_SOURCE_DIR/);
	});

	it('throws when the directory holds no book files', () => {
		const empty = mkdtempSync(join(tmpdir(), 'xrefs-empty-'));
		mkdirSync(join(empty, 'sub'), { recursive: true });
		expect(() => loadCrossRefIndex(empty)).toThrow(/no book files/);
	});

	// A .json file whose stem isn't in DATASET_FILE_TO_CODE must not be
	// silently skipped -- that would turn a total lookup failure into an
	// empty-but-green index.
	it('throws when a .json file has an unrecognised book stem', () => {
		const dir = mkdtempSync(join(tmpdir(), 'xrefs-unknown-'));
		writeFileSync(join(dir, 'Nope.json'), JSON.stringify([]));
		expect(() => loadCrossRefIndex(dir)).toThrow(/Unrecognised book file/);
	});
});

describe('expandVerses', () => {
	it('keeps the direct verses and adds their targets', () => {
		const idx = new Map([['Jn 10:30', new Set(['Gen 1:1'])]]);
		const out = expandVerses(new Set(['Jn 10:30']), idx);
		expect([...out].sort()).toEqual(['Gen 1:1', 'Jn 10:30']);
	});

	it('does not expand transitively past one hop', () => {
		const idx = new Map([
			['A 1:1', new Set(['B 1:1'])],
			['B 1:1', new Set(['C 1:1'])]
		]);
		const out = expandVerses(new Set(['A 1:1']), idx);
		expect(out.has('C 1:1')).toBe(false);
	});
});
