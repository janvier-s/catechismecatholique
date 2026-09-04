# Chaînes thématiques du CEC — Implementation Plan (v1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a standalone `/chaines` section — a Thompson-style chain reference over CEC paragraphs — plus a dev-only review tool that freezes approved chains into versioned source data, and a study-panel sub-tab pointing into the section.

**Architecture:** An offline extractor (`scripts/chains/`) builds a weighted paragraph graph from three signals, selects member sets greedily inside each theme, and orders each set with an exact Held–Karp maximum-weight Hamiltonian path under a lexicographic objective (weakest link first, then total weight). Candidates get AI-generated titles, are reviewed by hand in a dev-only route, and freeze into `src/lib/data/chains/chains.json`. A `prepare-data` step fans that single source file out into three build artifacts under `static/data/cec/chains/`. The reader-facing section mirrors `/glossaire`'s route shape and payload split; the study panel tab renders no chain content of its own.

**Tech Stack:** SvelteKit 2 · Svelte 5 (runes only) · TypeScript strict · Tailwind 3 · tsx for scripts · vitest (node env) · Playwright · adapter-cloudflare

**Spec:** `docs/superpowers/specs/2026-09-02-chaines-thematiques-design.md`

---

## Global Constraints

Every task's requirements implicitly include this section.

- **Svelte 5 runes only.** `compilerOptions.runes: true` is set globally; `$state` / `$derived` / `$effect`, never `export let` or legacy stores-as-state.
- **TypeScript strict.** `npm run check` must pass with zero errors before any commit.
- **Walk order, never numeric order.** Every consecutive pair in a chain must carry a real edge of weight ≥ 2. Sorting a chain's members by paragraph number is a defect, not a display preference. (Spec décision 1.)
- **The build never reads `$CROSSREFS_SOURCE_DIR`.** `prepare-data.ts` depends only on `chains.json`, which is committed. (Spec décision 8.)
- **The extractor fails loudly** when `$CROSSREFS_SOURCE_DIR` is missing — a non-zero exit with an explicit message, never a silent empty result. This deliberately differs from `DIDACHE_SOURCE_DIR`, which degrades silently. (Spec §5.)
- **Provenance tier is a label, never a filter.** `'magisterial' | 'mixed' | 'scriptural'` is displayed to the reader; no code path may drop a chain because of it. (Spec décision 9.)
- **Frozen identity.** Once approved, a chain's `id`, `slug`, members and member order never change. Title corrections do not rename slugs. (Spec §5.1.)
- **Extraction parameters** (spec §3.3): MINLEN 4, MAXLEN 10, MINEDGE 2, decay 0.5 × running mean, top 2 chains per theme, Jaccard dedupe 0.6 intra-theme / 0.75 global.
- **Edge weights** (spec §3.1): CEC `cross_ref` = 6 (once per pair); each directly shared verse = 4; each verse shared only via the friar's dataset = 1. Weights accumulate across shared verses. Verse groups spanning more than 12 paragraphs are ignored.
- **French user-facing copy.** All labels, headings and empty states in French, matching the register of `static/data/cec/ai/`.
- **Generated `static/data/cec/chains/*.json` are committed.** CI sets `SKIP_PREPARE_DATA=true` and builds from committed static data.

## Resolved spec ambiguities

Three points where the spec was under-determined or factually wrong about the codebase. These resolutions are binding for this plan.

1. **§7 says the four routes are "prérendues, comme `glossaire`".** `/glossaire` declares no `prerender` and is SSR'd on Cloudflare at runtime, so the two halves conflict. **Resolution:** prerender the four `/chaines` routes (148 frozen pages, all-static data — prerendering is strictly better), and rely on SvelteKit's link crawler to discover `[slug]` and `c/[cluster]` from `/chaines/toutes` and `/chaines`. No `entries()` generator is needed.
2. **§6 says "l'action serveur écrit `chains.json`".** This repo contains no `+page.server.ts` at all, and `adapter-cloudflare` cannot host `node:fs`, so a form action would either break the build or ship dead server code. **Resolution:** the review route writes through a **Vite dev-only middleware** registered in `configureServer`, which by construction never exists in a production build. This also makes the §10 "404 in production" test a structural guarantee rather than a runtime check.
3. **§8's artifacts depend on `chains.json`, which does not exist until the human review runs.** **Resolution:** `chains.json` is created empty in Task 7 (`{"version":1,"chains":[]}`) and committed. Every downstream task is developed and tested against fixtures, so Tasks 8–11 are not blocked on the review pass.

## Sequencing note

Between **Task 7** and **Task 8** sits the human review pass — reading and approving 148 chains. That is the long pole of the project and is not a code task. Tasks 8–11 build against fixtures and an empty `chains.json`, so they can proceed in parallel with the review; the section simply renders nothing until approvals land.

---

## File Structure

**Extraction — `scripts/chains/` (offline, never runs at build)**

| File | Responsibility |
| --- | --- |
| `types.ts` | Shared extractor types: `Edge`, `Candidate`, `ChainRecord` |
| `book-codes.ts` | French CEC sigla → friar-dataset book codes. Home of the `Sg` trap. |
| `verses.ts` | Parse reference strings (`bible_refs` **and** bible-typed `magisterial_refs`) into verse keys; expand a paragraph's verse set through the cross-ref dataset |
| `graph.ts` | Build the weighted undirected graph from the three signals |
| `order.ts` | Exact Held–Karp max-weight Hamiltonian path, lexicographic objective |
| `select.ts` | Greedy member selection, decay trim, Jaccard dedupe, per-theme pruning |
| `extract.ts` | CLI entry point — reads sources, orchestrates, writes `candidates.json` |
| `titles.ts` | Claude API title + description generation |

**Data**

| File | Responsibility |
| --- | --- |
| `src/lib/data/chains/candidates.json` | Extractor output; regenerated freely |
| `src/lib/data/chains/chains.json` | **Source of truth.** Frozen, hand-approved, versioned |

**Build**

| File | Responsibility |
| --- | --- |
| `scripts/prepare/chains.ts` | `chains.json` → `index.json` + `<slug>.json` + `by-paragraph.json` |
| `scripts/prepare-data.ts` | Wire the step in (modify) |

**Review (dev only)**

| File | Responsibility |
| --- | --- |
| `vite-plugins/chains-review.ts` | Dev middleware: `POST /__chains/save` |
| `vite.config.ts` | Register the plugin (modify) |
| `src/routes/dev/chaines/+page.ts` | 404 outside dev |
| `src/routes/dev/chaines/+page.svelte` | Review UI |

**Reader-facing**

| File | Responsibility |
| --- | --- |
| `src/lib/data/types.ts` | Chain types (modify) |
| `src/lib/data/loaders.ts` | `loadChainsIndex` / `loadChain` / `loadChainsByParagraph` (modify) |
| `src/lib/components/chains/ChainWalk.svelte` | Renders a chain in walk order with per-step provenance |
| `src/routes/chaines/+page.{svelte,ts}` | Landing, grouped by cluster |
| `src/routes/chaines/toutes/+page.{svelte,ts}` | Full list |
| `src/routes/chaines/[slug]/+page.{svelte,ts}` | One chain — the real destination |
| `src/routes/chaines/c/[cluster]/+page.{svelte,ts}` | One cluster |
| `src/lib/components/panels/TabChains.svelte` | Panel tab — pointers only |
| `src/lib/stores/studyPanel.ts` | Add `'chains'` to `PanelTab` (modify) |
| `src/lib/components/panels/StudyPanel.svelte` | Wire the tab (modify) |

---

## Task 1: Book code map

The friar's dataset keys books by English-derived codes; the CEC uses French sigla. `Sg` means Sagesse (Wisdom) in French and Song of Songs in the dataset — a silent, destructive collision if the map is ever rebuilt carelessly. This task exists mainly to pin that down with a test.

**Files:**
- Create: `scripts/chains/book-codes.ts`
- Test: `tests/unit/chains-books.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `FR_TO_DATASET: Record<string, string>` (French sigle → dataset code), `DATASET_FILE_TO_CODE: Record<string, string>` (dataset filename stem → dataset code), `frToDataset(sigle: string): string | null` (whitespace-normalising lookup).

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/chains-books.test.ts
import { describe, it, expect } from 'vitest';
import { FR_TO_DATASET, DATASET_FILE_TO_CODE, frToDataset } from '../../scripts/chains/book-codes.ts';

describe('chains book codes', () => {
	// The whole reason this file exists. French `Sg` is Sagesse (Wisdom);
	// the dataset's `Sg` is Song of Songs, which is `Ct` in French. Mapping
	// `Sg` to `Sg` would silently rewire every Wisdom citation to the
	// Song of Songs and poison the graph without any error surfacing.
	it('maps French Sg to Wis, never to the dataset Sg', () => {
		expect(frToDataset('Sg')).toBe('Wis');
		expect(frToDataset('Ct')).toBe('Sg');
	});

	it('normalises whitespace in multi-token sigla', () => {
		expect(frToDataset('1 Co')).toBe('1Cor');
		expect(frToDataset('1  Co')).toBe('1Cor');
	});

	it('returns null for an unknown sigle rather than guessing', () => {
		expect(frToDataset('Zzz')).toBeNull();
	});

	it('covers 67 French sigla', () => {
		expect(Object.keys(FR_TO_DATASET)).toHaveLength(67);
	});

	it('every French sigle maps onto a real dataset book code', () => {
		const known = new Set(Object.values(DATASET_FILE_TO_CODE));
		for (const [fr, code] of Object.entries(FR_TO_DATASET)) {
			expect(known, `${fr} -> ${code}`).toContain(code);
		}
	});

	it('covers all 73 dataset files', () => {
		expect(Object.keys(DATASET_FILE_TO_CODE)).toHaveLength(73);
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-books.test.ts`
Expected: FAIL — cannot resolve `scripts/chains/book-codes.ts`.

- [ ] **Step 3: Write the implementation**

```ts
// scripts/chains/book-codes.ts
// French CEC sigla → book codes used by the Catholic cross-reference
// dataset. Validated against the corpus: 0 unresolved books across 3,915
// analysable references.
//
// DANGER — `Sg`. In French, `Sg` is Sagesse (Wisdom) and the Song of Songs
// is `Ct`. In the dataset, `Sg` IS the Song of Songs. Mapping `Sg` → `Sg`
// therefore rewires every Wisdom citation to the Song of Songs, silently,
// with no error anywhere downstream. `tests/unit/chains-books.test.ts`
// guards this pair specifically. Never regenerate this table mechanically.
export const FR_TO_DATASET: Record<string, string> = {
	Jn: 'Jn', Mt: 'Mt', Lc: 'Lk', Rm: 'Rom', '1 Co': '1Cor', Mc: 'Mk',
	Ac: 'Acts', Gn: 'Gen', Ep: 'Eph', He: 'Heb', Ps: 'Ps', Ap: 'Rev',
	Is: 'Is', Ex: 'Ex', '1 Jn': '1Jn', Ga: 'Gal', '2 Co': '2Cor', Col: 'Col',
	Dt: 'Dt', '1 P': '1Pt', Ph: 'Phil', '1 Tm': '1Tim', Jr: 'Jer', Jc: 'Jas',
	Sg: 'Wis', '1 Th': '1Thes', '2 Tm': '2Tim', Ez: 'Ez', Os: 'Hos', Si: 'Sir',
	'1 R': '1Kgs', '2 P': '2Pt', Tt: 'Ti', Pr: 'Prv', Lv: 'Lev', Za: 'Zec',
	Tb: 'Tb', Nb: 'Nm', '1 S': '1Sm', '2 Th': '2Thes', Ml: 'Mal', Am: 'Am',
	Dn: 'Dn', '2 S': '2Sm', Jb: 'Jb', '2 M': '2Mc', Ct: 'Sg', Jl: 'Jl',
	So: 'Zep', Jude: 'Jd', Jg: 'Jgs', Jon: 'Jon', Jos: 'Jos', Ne: 'Neh',
	'2 R': '2Kgs', Mi: 'Mi', '2 Jn': '2Jn', Lm: 'Lam', Ba: 'Bar', '2 Ch': '2Chr',
	Phm: 'Phlm', Esd: 'Ezr', Jdt: 'Jdt', Est: 'Est', '3 Jn': '3Jn',
	'1 Ch': '1Chr', Qo: 'Ecc', '1 M': '1Mc'
};

// Dataset filename stem (e.g. `SongOfSongs.json`) → its book code.
export const DATASET_FILE_TO_CODE: Record<string, string> = {
	'1Chronicles': '1Chr', '1Corinthians': '1Cor', '1John': '1Jn', '1Kings': '1Kgs',
	'1Maccabees': '1Mc', '1Peter': '1Pt', '1Samuel': '1Sm', '1Thessalonians': '1Thes',
	'1Timothy': '1Tim', '2Chronicles': '2Chr', '2Corinthians': '2Cor', '2John': '2Jn',
	'2Kings': '2Kgs', '2Maccabees': '2Mc', '2Peter': '2Pt', '2Samuel': '2Sm',
	'2Thessalonians': '2Thes', '2Timothy': '2Tim', '3John': '3Jn', Acts: 'Acts',
	Amos: 'Am', Baruch: 'Bar', Colossians: 'Col', Daniel: 'Dn', Deuteronomy: 'Dt',
	Ecclesiastes: 'Ecc', Ephesians: 'Eph', Esther: 'Est', Exodus: 'Ex', Ezekiel: 'Ez',
	Ezra: 'Ezr', Galatians: 'Gal', Genesis: 'Gen', Habakkuk: 'Hb', Haggai: 'Hg',
	Hebrews: 'Heb', Hosea: 'Hos', Isaiah: 'Is', James: 'Jas', Jeremiah: 'Jer',
	Job: 'Jb', Joel: 'Jl', John: 'Jn', Jonah: 'Jon', Joshua: 'Jos', Jude: 'Jd',
	Judges: 'Jgs', Judith: 'Jdt', Lamentations: 'Lam', Leviticus: 'Lev', Luke: 'Lk',
	Malachi: 'Mal', Mark: 'Mk', Matthew: 'Mt', Micah: 'Mi', Nahum: 'Na',
	Nehemiah: 'Neh', Numbers: 'Nm', Obadiah: 'Ob', Philemon: 'Phlm',
	Philippians: 'Phil', Proverbs: 'Prv', Psalms: 'Ps', Revelation: 'Rev',
	Romans: 'Rom', Ruth: 'Ru', Sirach: 'Sir', SongOfSongs: 'Sg', Titus: 'Ti',
	Tobit: 'Tb', Wisdom: 'Wis', Zechariah: 'Zec', Zephaniah: 'Zep'
};

/** Look up a French sigle, tolerating irregular internal whitespace. */
export function frToDataset(sigle: string): string | null {
	const key = sigle.replace(/\s+/g, ' ').trim();
	return FR_TO_DATASET[key] ?? null;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/chains-books.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/chains/book-codes.ts tests/unit/chains-books.test.ts
git commit -m "feat(chains): map French sigla to the cross-reference dataset

Pins the Sg collision with a test: French Sg is Sagesse (Wis), while the
dataset's Sg is the Song of Songs (French Ct). Mapping Sg to Sg would
silently rewire every Wisdom citation with nothing failing downstream."
```

---

## Task 2: Verse parsing and expansion

**Files:**
- Create: `scripts/chains/verses.ts`
- Test: `tests/unit/chains-verses.test.ts`

**Interfaces:**
- Consumes: `frToDataset`, `DATASET_FILE_TO_CODE` from Task 1.
- Produces:
  - `type VerseKey = string` — canonical `"Jn 3:16"`.
  - `parseBibleRef(text: string): VerseKey[]` — one ref string to its verse keys, capped at 41 verses.
  - `type CrossRefIndex = Map<VerseKey, Set<VerseKey>>`
  - `loadCrossRefIndex(dir: string): CrossRefIndex` — throws if `dir` is missing or empty.
  - `expandVerses(direct: Set<VerseKey>, idx: CrossRefIndex): Set<VerseKey>`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/chains-verses.test.ts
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
			join(dir, 'John.json'),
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-verses.test.ts`
Expected: FAIL — cannot resolve `scripts/chains/verses.ts`.

- [ ] **Step 3: Write the implementation**

```ts
// scripts/chains/verses.ts
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { frToDataset, DATASET_FILE_TO_CODE } from './book-codes.ts';

/** Canonical verse key, e.g. `"Jn 3:16"`. Dataset book codes, not French. */
export type VerseKey = string;

// A citation spanning more than ~40 verses is a chapter gesture, not a
// pinpoint; expanding it in full would flood the graph with weak edges.
const MAX_SPAN = 40;

// AMENDED after implementation. The sketch below anchored at `^` and matched
// a generic `[A-Za-zÀ-ÿ]+` as the book, which handles `bible_refs` but drops
// every reference wrapped in prose -- `voir Jn 14:26` parses `voir` as the
// book. That matters because the bible-typed entries of `magisterial_refs`
// are a second, required source (see §2 of the spec): 46 paragraphs, CEC 302
// among them, have an empty `bible_refs` and carry their only scriptural
// reference in a citation block. Shipped instead: a scan anchored on the 68
// known sigla longest-first, returning every reference in the string, with
// bare verses in one-chapter books (`Jude 3`) read as chapter 1 and
// chapter-only gestures (`Ga 5`, `Ep 5:21-6`) dropped. Corpus after the
// change: 1 231 paragraphs, 7 935 distinct verses (was 1 184 / 7 645).
// See `scripts/chains/verses.ts` for the shipped source.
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
 * Fails loudly on a missing or empty directory. Spec §5 singles this out:
 * `DIDACHE_SOURCE_DIR` is allowed to degrade silently, but a silent empty
 * here would erase every chain in the section with a green build.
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
		if (!code) continue;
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/chains-verses.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/chains/verses.ts tests/unit/chains-verses.test.ts
git commit -m "feat(chains): parse CEC bible refs and index the cross-reference dataset

loadCrossRefIndex throws on a missing or empty source directory rather
than returning an empty index, since a silent empty would erase the
whole section behind a green build."
```

---

## Task 3: Weighted graph

**Files:**
- Create: `scripts/chains/types.ts`, `scripts/chains/graph.ts`
- Test: `tests/unit/chains-graph.test.ts`

**Interfaces:**
- Consumes: `parseBibleRef`, `expandVerses`, `CrossRefIndex`, `VerseKey` from Task 2.
- Produces:
  - `interface GraphInput { paragraphs: Map<number, { cross_refs: string[]; verse_refs: string[] }>; crossRefIndex: CrossRefIndex }`
  - `interface Graph { adj: Map<number, Map<number, number>>; weight(a: number, b: number): number; neighbours(n: number): number[]; degree(n: number): number; nodes(): number[] }`
  - `buildGraph(input: GraphInput): Graph`
  - Constants `W_CROSS_REF = 6`, `W_DIRECT_VERSE = 4`, `W_LINKED_VERSE = 1`, `MAX_VERSE_GROUP = 12`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/chains-graph.test.ts
import { describe, it, expect } from 'vitest';
import { buildGraph } from '../../scripts/chains/graph.ts';
import type { CrossRefIndex } from '../../scripts/chains/verses.ts';

const NO_XREFS: CrossRefIndex = new Map();

function para(cross_refs: string[] = [], refs: string[] = []) {
	return { cross_refs, verse_refs: refs };
}

describe('buildGraph', () => {
	it('weights a CEC cross-ref at 6', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'])],
				[2, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(6);
	});

	it('counts a cross-ref once even when both paragraphs declare it', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'])],
				[2, para(['1'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(6);
	});

	it('is undirected', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'])],
				[2, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(2, 1)).toBe(6);
	});

	it('weights a directly shared verse at 4', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 3:16'])],
				[2, para([], ['Jn 3:16'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(4);
	});

	it('accumulates weight across several shared verses', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 3:16', 'Jn 3:17'])],
				[2, para([], ['Jn 3:16', 'Jn 3:17'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(8);
	});

	it('weights a verse shared only through the dataset at 1', () => {
		const idx: CrossRefIndex = new Map([['Jn 10:30', new Set(['Gen 1:1'])]]);
		const g = buildGraph({
			paragraphs: new Map([
				[1, para([], ['Jn 10:30'])],
				[2, para([], ['Gn 1:1'])]
			]),
			crossRefIndex: idx
		});
		// §2 cites Gen 1:1 directly; §1 reaches it only via expansion, so the
		// pair shares one expanded verse and nothing direct.
		expect(g.weight(1, 2)).toBe(1);
	});

	it('sums a cross-ref and a shared verse on the same pair', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para(['2'], ['Jn 3:16'])],
				[2, para([], ['Jn 3:16'])]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(10);
	});

	it('ignores sponge verses shared by more than 12 paragraphs', () => {
		const paragraphs = new Map<number, ReturnType<typeof para>>();
		for (let n = 1; n <= 13; n++) paragraphs.set(n, para([], ['Jn 3:16']));
		const g = buildGraph({ paragraphs, crossRefIndex: NO_XREFS });
		expect(g.weight(1, 2)).toBe(0);
	});

	it('keeps a verse shared by exactly 12 paragraphs', () => {
		const paragraphs = new Map<number, ReturnType<typeof para>>();
		for (let n = 1; n <= 12; n++) paragraphs.set(n, para([], ['Jn 3:16']));
		const g = buildGraph({ paragraphs, crossRefIndex: NO_XREFS });
		expect(g.weight(1, 2)).toBe(4);
	});

	it('drops cross-refs pointing outside the corpus', () => {
		const g = buildGraph({
			paragraphs: new Map([[1, para(['99999'])]]),
			crossRefIndex: NO_XREFS
		});
		expect(g.degree(1)).toBe(0);
	});

	it('reports 0 for an absent edge', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[1, para()],
				[2, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.weight(1, 2)).toBe(0);
	});

	it('returns neighbours in ascending order for determinism', () => {
		const g = buildGraph({
			paragraphs: new Map([
				[5, para(['9', '3'])],
				[3, para()],
				[9, para()]
			]),
			crossRefIndex: NO_XREFS
		});
		expect(g.neighbours(5)).toEqual([3, 9]);
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-graph.test.ts`
Expected: FAIL — cannot resolve `scripts/chains/graph.ts`.

- [ ] **Step 3: Write the implementation**

```ts
// scripts/chains/types.ts
export type Tier = 'magisterial' | 'mixed' | 'scriptural';
export type LinkKind = 'cross-ref' | 'shared-verse' | 'linked-verse';

export interface Candidate {
	themeSlug: string;
	themeName: string;
	path: number[];
	edges: number[];
	minEdge: number;
	meanEdge: number;
	tier: Tier;
	title?: string;
	description?: string;
}
```

```ts
// scripts/chains/graph.ts
import { parseBibleRef, expandVerses, type CrossRefIndex, type VerseKey } from './verses.ts';

export const W_CROSS_REF = 6;
export const W_DIRECT_VERSE = 4;
export const W_LINKED_VERSE = 1;

// A verse cited by more than this many paragraphs is a "sponge" (Jn 3:16
// and friends). Pairing every citer with every other would add thousands
// of edges that say nothing more specific than "both are about the faith".
export const MAX_VERSE_GROUP = 12;

export interface GraphInput {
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/chains-graph.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/chains/types.ts scripts/chains/graph.ts tests/unit/chains-graph.test.ts
git commit -m "feat(chains): build the weighted paragraph graph

Cross-ref 6, directly shared verse 4, dataset-linked verse 1, accumulated
per shared verse. Verses cited by more than 12 paragraphs are dropped as
sponges."
```

---

## Task 4: Held–Karp walk ordering

The heart of the system. A chain is a path, so the order it is read in must be one where every consecutive pair is genuinely linked. Maximising total weight alone permits an excellent chain with one broken step in the middle; maximising the **weakest link first** is what guarantees no step is a jump.

> **AMENDED after implementation — see `scripts/chains/order.ts` for the shipped source.** Two defects in the reference implementation below were found and fixed during execution; both are load-bearing, because member order freezes at approval and cannot be corrected afterwards.
>
> 1. **The DP was not exact.** Keeping one state per `(mask, last)` chosen by the lexicographic comparator is invalid pruning: a state with a higher `minEdge` but lower `total` can win the slot, and then a later shared edge clamps both candidates to the same `minEdge`, at which point the discarded higher `total` should have won. Fixed by **bottleneck-then-weight threshold decomposition** — for each distinct edge weight `t >= minEdge` descending, run a *total-only* Held–Karp over edges `>= t`. Maximising one additive quantity is correctly prunable, so each sub-DP is textbook-exact, and for the largest `t` admitting a path of length `>= minLen` its maximum-total member is the lexicographic optimum. Found by fuzzing against a brute-force oracle; every unit test passed before the fix.
> 2. **Orientation was under-determined.** On an undirected graph a path and its reverse score identically, so the winner depended on iteration order. Fixed by a **lexicographic tie-break on the reconstructed path**, third in precedence after `minEdge` and `total`.
>
> The seeded property test against an exhaustive oracle (`mulberry32`, 200 trials, n 4–7) and a regression test pinning the counterexample are both required, not optional.

**Files:**
- Create: `scripts/chains/order.ts`
- Test: `tests/unit/chains-order.test.ts`

**Interfaces:**
- Consumes: `Graph` from Task 3.
- Produces: `bestOrder(members: number[], g: Graph, opts: { minEdge: number; minLen: number }): number[] | null` — the best sub-path over `members`, at least `minLen` long, or `null` if none exists. `pathEdges(path: number[], g: Graph): number[]`.

- [ ] **Step 1: Write the failing test**

```ts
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
		// Passed in numeric order, but the actual path is 3-1-4-2.
		const g = graphOf({ '3|1': 6, '1|4': 6, '4|2': 6 });
		const path = bestOrder([1, 2, 3, 4], g, OPTS);
		expect(path).toEqual([3, 1, 4, 2]);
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-order.test.ts`
Expected: FAIL — cannot resolve `scripts/chains/order.ts`.

- [ ] **Step 3: Write the implementation**

```ts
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
			if (len > bestLen || better(s, bestState)) {
				bestLen = len;
				bestState = s;
				bestMask = mask;
				bestLast = i;
			}
		}
	}
	if (bestMask < 0) return null;

	const out: number[] = [];
	let mask = bestMask;
	let i = bestLast;
	while (i >= 0) {
		out.push(nodes[i]!);
		const parent = dp[mask * n + i]!.parent;
		mask ^= 1 << i;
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/chains-order.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/chains/order.ts tests/unit/chains-order.test.ts
git commit -m "feat(chains): order chain members by exact max-weight path

Held-Karp over at most 10 members with a lexicographic objective: the
weakest link first, total weight second. Maximising the total alone would
buy a strong chain that contains one broken step, which is exactly the
failure a reader notices."
```

---

## Task 5: Selection, trim, dedupe

> **AMENDED after implementation — `scripts/chains/select.ts` is the source of truth; the sketch below is superseded on three points.** Do not copy `trimTail` or `JACCARD_*` from it into a later task.
>
> 1. **`trimTail` → `trimWeakEnd`.** Trimming always from the tail is wrong, because `bestOrder` fixes orientation by a lexicographic tie-break: a bottleneck can land near the head, where the MINLEN floor makes it uncuttable, and the trim then amputates the healthy steps and keeps the weak one. On `1-2:12, 2-3:2, 3-4:12, 4-5:12, 5-6:12` the tail trim published `[1,2,3,4]` (weakest link 2, `mixed`) where the other end gives `[6,5,4,3]` (weakest link 12, `magisterial`). Shipped: trim both orientations, keep the better by (minEdge, meanEdge, length), tie-broken on the lexicographically smaller path. Fuzz confirms 0 improvable chains, down from 11.6 %.
> 2. **Per-theme dedupe is quality-first.** The sketch deduped in generation order, so the survivor of a near-duplicate pair was the earliest seed rather than the better chain — 1 293 of 1 500 fuzzed themes lost a chain to a worse one, and in 285 the suppressor was itself then dropped by the top-2 slice. Shipped: generate all candidates, mark `used` for each, then sort by quality, dedupe, slice — the same shape as the global pass.
> 3. **`JACCARD_LOCAL/GLOBAL` → `OVERLAP_LOCAL/GLOBAL`**, values unchanged. The function was always the overlap coefficient, and that is the correct measure (spec §3.3); only the names were wrong.
>
> Measured consequence, for Task 6: the trim fix costs about 4 % coverage and buys mean weakest link 3.38 → 3.68 and 44 % more `magisterial` chains. Spec §3.4's headline figures move **down**, and must be re-measured rather than asserted.

**Files:**
- Create: `scripts/chains/select.ts`
- Test: `tests/unit/chains-select.test.ts`

**Interfaces:**
- Consumes: `Graph` (Task 3), `bestOrder` / `pathEdges` (Task 4), `Candidate` / `Tier` (Task 3's `types.ts`).
- Produces:
  - `PARAMS = { MINLEN: 4, MAXLEN: 10, MINEDGE: 2, DECAY: 0.5, TOP_PER_THEME: 2, JACCARD_LOCAL: 0.6, JACCARD_GLOBAL: 0.75 }`
  - `selectMembers(seed: number, scope: Set<number>, g: Graph, used: Set<number>): number[]`
  - `trimTail(path: number[], g: Graph): number[]`
  - `tierOf(edges: number[]): Tier`
  - `buildCandidates(themes: Map<string, { name: string; paragraphs: number[] }>, g: Graph): Candidate[]`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/chains-select.test.ts
import { describe, it, expect } from 'vitest';
import { selectMembers, trimTail, tierOf, buildCandidates, PARAMS } from '../../scripts/chains/select.ts';
import type { Graph } from '../../scripts/chains/graph.ts';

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

describe('selectMembers', () => {
	it('grows from the seed through linked candidates', () => {
		const g = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6 });
		const got = selectMembers(1, new Set([1, 2, 3, 4]), g, new Set());
		expect(got.sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
	});

	it('never leaves the scope', () => {
		const g = graphOf({ '1|2': 6, '2|99': 6 });
		expect(selectMembers(1, new Set([1, 2]), g, new Set())).not.toContain(99);
	});

	it('stops at MAXLEN', () => {
		const edges: Record<string, number> = {};
		for (let i = 1; i < 20; i++) edges[`${i}|${i + 1}`] = 6;
		const scope = new Set(Array.from({ length: 20 }, (_, i) => i + 1));
		expect(selectMembers(1, scope, graphOf(edges), new Set())).toHaveLength(PARAMS.MAXLEN);
	});

	it('rejects a candidate whose best link is below MINEDGE', () => {
		const g = graphOf({ '1|2': 6, '2|3': 1 });
		expect(selectMembers(1, new Set([1, 2, 3]), g, new Set())).not.toContain(3);
	});

	it('discounts already-used paragraphs so chains spread out', () => {
		// 3 and 4 are equally linked to the growing set, but 3 is used.
		const g = graphOf({ '1|2': 6, '2|3': 8, '2|4': 6 });
		const got = selectMembers(1, new Set([1, 2, 3, 4]), g, new Set([3]));
		expect(got[2]).toBe(4);
	});
});

describe('trimTail', () => {
	it('amputates a final step far below the running mean', () => {
		const g = graphOf({ '1|2': 20, '2|3': 20, '3|4': 20, '4|5': 2 });
		expect(trimTail([1, 2, 3, 4, 5], g)).toEqual([1, 2, 3, 4]);
	});

	it('keeps a final step that holds up', () => {
		const g = graphOf({ '1|2': 20, '2|3': 20, '3|4': 20, '4|5': 18 });
		expect(trimTail([1, 2, 3, 4, 5], g)).toEqual([1, 2, 3, 4, 5]);
	});

	it('never trims below MINLEN', () => {
		const g = graphOf({ '1|2': 20, '2|3': 1, '3|4': 1 });
		expect(trimTail([1, 2, 3, 4], g)).toHaveLength(PARAMS.MINLEN);
	});
});

describe('tierOf', () => {
	it('calls a chain magisterial when every step is a CEC cross-ref', () => {
		expect(tierOf([6, 6, 12])).toBe('magisterial');
	});

	it('calls a chain scriptural when no step reaches cross-ref weight', () => {
		expect(tierOf([4, 5, 4])).toBe('scriptural');
	});

	it('calls a chain mixed when the steps disagree', () => {
		expect(tierOf([6, 4, 6])).toBe('mixed');
	});
});

describe('buildCandidates', () => {
	const themes = new Map([
		['alpha', { name: 'Alpha', paragraphs: [1, 2, 3, 4, 5] }],
		['beta', { name: 'Beta', paragraphs: [10, 11, 12, 13] }]
	]);
	const g = graphOf({
		'1|2': 6, '2|3': 6, '3|4': 6, '4|5': 6,
		'10|11': 6, '11|12': 6, '12|13': 6
	});

	it('produces a candidate per theme', () => {
		const out = buildCandidates(themes, g);
		expect(out.map((c) => c.themeSlug).sort()).toEqual(['alpha', 'beta']);
	});

	it('records walk order, not numeric order', () => {
		const shuffled = new Map([['t', { name: 'T', paragraphs: [1, 2, 3, 4] }]]);
		const gg = graphOf({ '3|1': 6, '1|4': 6, '4|2': 6 });
		expect(buildCandidates(shuffled, gg)[0]!.path).toEqual([3, 1, 4, 2]);
	});

	it('keeps at most TOP_PER_THEME chains per theme', () => {
		const edges: Record<string, number> = {};
		for (let i = 1; i < 30; i++) edges[`${i}|${i + 1}`] = 6;
		const wide = new Map([
			['wide', { name: 'Wide', paragraphs: Array.from({ length: 30 }, (_, i) => i + 1) }]
		]);
		const out = buildCandidates(wide, graphOf(edges));
		expect(out.length).toBeLessThanOrEqual(PARAMS.TOP_PER_THEME);
	});

	it('drops a global near-duplicate of an existing chain', () => {
		const dup = new Map([
			['a', { name: 'A', paragraphs: [1, 2, 3, 4] }],
			['b', { name: 'B', paragraphs: [1, 2, 3, 4] }]
		]);
		const gg = graphOf({ '1|2': 6, '2|3': 6, '3|4': 6 });
		expect(buildCandidates(dup, gg)).toHaveLength(1);
	});

	it('emits every consecutive pair above MINEDGE', () => {
		for (const c of buildCandidates(themes, g)) {
			for (let i = 0; i + 1 < c.path.length; i++) {
				expect(g.weight(c.path[i]!, c.path[i + 1]!)).toBeGreaterThanOrEqual(PARAMS.MINEDGE);
			}
		}
	});

	it('is deterministic', () => {
		expect(buildCandidates(themes, g)).toEqual(buildCandidates(themes, g));
	});

	it('never drops a scriptural chain — the tier labels, it does not filter', () => {
		const scriptural = new Map([['s', { name: 'S', paragraphs: [1, 2, 3, 4] }]]);
		const gg = graphOf({ '1|2': 4, '2|3': 4, '3|4': 4 });
		const out = buildCandidates(scriptural, gg);
		expect(out).toHaveLength(1);
		expect(out[0]!.tier).toBe('scriptural');
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-select.test.ts`
Expected: FAIL — cannot resolve `scripts/chains/select.ts`.

- [ ] **Step 3: Write the implementation**

```ts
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/chains-select.test.ts`
Expected: PASS, 17 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/chains/select.ts tests/unit/chains-select.test.ts
git commit -m "feat(chains): select members, trim weak tails, dedupe

Selection is kept separate from ordering on purpose: doing both greedily
at once yields walks that look plausible and read badly. The tier is
computed as a label and never filters a chain out."
```

---

## Task 6: Extractor CLI and title generation

**Files:**
- Create: `scripts/chains/extract.ts`, `scripts/chains/titles.ts`
- Create: `src/lib/data/chains/.gitkeep`
- Modify: `package.json` (add two scripts)
- Test: `tests/unit/chains-extract.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 1–5.
- Produces: `loadCorpus(paragraphDir: string)`, `loadThemes(path: string)` from `extract.ts`; `generateTitles(candidates: Candidate[], texts: Map<number, string>): Promise<Candidate[]>` from `titles.ts`. Writes `src/lib/data/chains/candidates.json` as `{ generatedAt: string; params: typeof PARAMS; candidates: Candidate[] }`.

> **Before writing `titles.ts`, load the `claude-api` skill** for the current SDK surface and model ids. Do not write the API call from memory.

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/chains-extract.test.ts
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadCorpus, loadThemes } from '../../scripts/chains/extract.ts';

describe('loadCorpus', () => {
	it('reads paragraphs keyed by number', () => {
		const dir = mkdtempSync(join(tmpdir(), 'paras-'));
		writeFileSync(
			join(dir, '1.json'),
			JSON.stringify({
				corpus: 'ccc',
				number: 1,
				text_html: '<span>Dieu est <i>amour</i>.</span>',
				cross_refs: ['2'],
				bible_refs: [{ text: 'Jn 3:16' }]
			})
		);
		const { paragraphs, texts } = loadCorpus(dir);
		expect(paragraphs.get(1)!.cross_refs).toEqual(['2']);
		expect(paragraphs.get(1)!.verse_refs).toEqual(['Jn 3:16']);
		expect(texts.get(1)).toBe('Dieu est amour.');
	});

	// CEC 302 in miniature: the only bible reference sits in a citation
	// block, and `magisterial_refs` also carries non-bible entries.
	it('merges bible-typed magisterial_refs into verse_refs', () => {
		const dir = mkdtempSync(join(tmpdir(), 'paras-'));
		writeFileSync(
			join(dir, '302.json'),
			JSON.stringify({
				corpus: 'ccc',
				number: 302,
				text_html: '<span>La création.</span>',
				cross_refs: [],
				bible_refs: [],
				magisterial_refs: [
					{ type: 'bible', raw: 'Sg 8:1', idx: 1 },
					{ type: 'ccc', raw: '301', idx: 2 }
				]
			})
		);
		expect(loadCorpus(dir).paragraphs.get(302)!.verse_refs).toEqual(['Sg 8:1']);
	});

	it('strips markup and paragraph markers from the plain text', () => {
		const dir = mkdtempSync(join(tmpdir(), 'paras-'));
		writeFileSync(
			join(dir, '7.json'),
			JSON.stringify({
				corpus: 'ccc',
				number: 7,
				text_html: '<span>Voir §12 et  §13 <b>ici</b>.</span>',
				cross_refs: [],
				bible_refs: []
			})
		);
		expect(loadCorpus(dir).texts.get(7)).toBe('Voir et ici.');
	});
});

describe('loadThemes', () => {
	it('inverts the paragraph-to-theme map into theme scopes', () => {
		const dir = mkdtempSync(join(tmpdir(), 'themes-'));
		const file = join(dir, 'paragraph-themes.json');
		writeFileSync(
			file,
			JSON.stringify({
				'26': [{ name: 'Commandement', slug: 'commandement' }],
				'27': [
					{ name: 'Commandement', slug: 'commandement' },
					{ name: 'Prière', slug: 'priere' }
				]
			})
		);
		const themes = loadThemes(file);
		expect(themes.get('commandement')).toEqual({ name: 'Commandement', paragraphs: [26, 27] });
		expect(themes.get('priere')!.paragraphs).toEqual([27]);
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-extract.test.ts`
Expected: FAIL — cannot resolve `scripts/chains/extract.ts`.

- [ ] **Step 3: Write the extractor**

```ts
#!/usr/bin/env tsx
// scripts/chains/extract.ts
//
// Offline chain extraction. NEVER runs at build time (spec décision 8) —
// prepare-data.ts reads only the frozen chains.json.
//
//   CROSSREFS_SOURCE_DIR=/path/to/cross-refs-full npm run chains:extract
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCrossRefIndex } from './verses.ts';
import { buildGraph } from './graph.ts';
import { buildCandidates, PARAMS } from './select.ts';
import type { Candidate } from './types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');

export interface Corpus {
	paragraphs: Map<number, { cross_refs: string[]; verse_refs: string[] }>;
	texts: Map<number, string>;
}

export function loadCorpus(dir: string): Corpus {
	const paragraphs: Corpus['paragraphs'] = new Map();
	const texts = new Map<number, string>();
	for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
		const raw = JSON.parse(readFileSync(join(dir, file), 'utf8'));
		if (raw?.number == null) continue;
		const n = Number(raw.number);
		// Both reference fields, merged. `magisterial_refs` carries the
		// references cited inside citation blocks and is not optional: 46
		// paragraphs (CEC 302 among them, citing `Sg 8, 1`) have an empty
		// `bible_refs` and would otherwise take no scriptural edge at all.
		// Entries of other types (`ccc`, `source`, ...) are not verses.
		paragraphs.set(n, {
			cross_refs: raw.cross_refs ?? [],
			verse_refs: [
				...(raw.bible_refs ?? []).map((r: { text: string }) => r.text),
				...(raw.magisterial_refs ?? [])
					.filter((r: { type: string }) => r.type === 'bible')
					.map((r: { raw: string }) => r.raw)
			]
		});
		texts.set(
			n,
			String(raw.text_html ?? '')
				.replace(/<[^>]+>/g, '')
				.replace(/§\d+/g, '')
				.replace(/\s+/g, ' ')
				.trim()
		);
	}
	return { paragraphs, texts };
}

export function loadThemes(path: string): Map<string, { name: string; paragraphs: number[] }> {
	const raw = JSON.parse(readFileSync(path, 'utf8')) as Record<
		string,
		{ name: string; slug: string }[]
	>;
	const out = new Map<string, { name: string; paragraphs: number[] }>();
	for (const key of Object.keys(raw).sort((a, b) => Number(a) - Number(b))) {
		for (const t of raw[key]!) {
			let entry = out.get(t.slug);
			if (!entry) out.set(t.slug, (entry = { name: t.name, paragraphs: [] }));
			entry.paragraphs.push(Number(key));
		}
	}
	for (const entry of out.values()) entry.paragraphs.sort((a, b) => a - b);
	return out;
}

async function main(): Promise<void> {
	const sourceDir = process.env.CROSSREFS_SOURCE_DIR;
	if (!sourceDir) {
		console.error(
			'CROSSREFS_SOURCE_DIR is not set.\n' +
				'The chain extractor requires the Catholic cross-reference dataset:\n' +
				'  CROSSREFS_SOURCE_DIR=/path/to/cross-refs-full npm run chains:extract'
		);
		process.exit(1);
	}

	const start = performance.now();
	const crossRefIndex = loadCrossRefIndex(sourceDir); // throws loudly if absent
	const { paragraphs, texts } = loadCorpus(join(ROOT, 'static/data/cec/paragraphs'));
	const themes = loadThemes(join(ROOT, 'static/data/cec/paragraph-themes.json'));

	const graph = buildGraph({ paragraphs, crossRefIndex });
	let candidates: Candidate[] = buildCandidates(themes, graph);

	if (process.env.SKIP_TITLES !== 'true') {
		const { generateTitles } = await import('./titles.ts');
		candidates = await generateTitles(candidates, texts);
	}

	const outDir = join(ROOT, 'src/lib/data/chains');
	mkdirSync(outDir, { recursive: true });
	writeFileSync(
		join(outDir, 'candidates.json'),
		JSON.stringify({ generatedAt: new Date().toISOString(), params: PARAMS, candidates }, null, '\t')
	);

	const byTier = candidates.reduce<Record<string, number>>((acc, c) => {
		acc[c.tier] = (acc[c.tier] ?? 0) + 1;
		return acc;
	}, {});
	const covered = new Set(candidates.flatMap((c) => c.path));
	console.log(
		`chains: ${candidates.length} candidates, ${covered.size} paragraphs covered, ` +
			`tiers ${JSON.stringify(byTier)}, ${((performance.now() - start) / 1000).toFixed(1)}s`
	);
}

// Only run when invoked as a CLI, so the test can import loadCorpus/loadThemes.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()!)) {
	void main();
}
```

- [ ] **Step 4: Write the title generator**

Load the `claude-api` skill first. The prompt must obey spec §4: the extraction theme has no claim on the title — the best chain found under `Créateur` is actually about blessing → sacramental sign → Eucharist. Titles come from the member paragraphs' text only, and the theme name is deliberately not passed in.

```ts
// scripts/chains/titles.ts
//
// Generates a French title and one-sentence description per chain from the
// member paragraph text.
//
// The extraction theme is deliberately NOT passed to the model (spec §4):
// it is scaffolding for the search, and repeatedly it does not describe
// what the resulting chain is actually about. Register follows the existing
// commentary in static/data/cec/ai/.
import type { Candidate } from './types.ts';

const MODEL = 'claude-opus-5';
const CONCURRENCY = 4;
const EXCERPT = 600;

function promptFor(candidate: Candidate, texts: Map<number, string>): string {
	const steps = candidate.path
		.map((n, i) => `${i + 1}. §${n} — ${(texts.get(n) ?? '').slice(0, EXCERPT)}`)
		.join('\n\n');
	return `Voici une chaîne de paragraphes du Catéchisme de l'Église catholique, dans l'ordre de lecture :

${steps}

Donne un titre et une description à cette chaîne.

- Le titre : un syntagme nominal français, 2 à 6 mots, qui nomme le mouvement parcouru par la chaîne (et non le sujet du premier paragraphe seul).
- La description : une seule phrase française, 15 à 30 mots, disant ce que le lecteur parcourt d'un bout à l'autre.
- Registre : sobre, doctrinal, sans emphase ni adresse au lecteur.

Réponds uniquement par un objet JSON : {"title": "...", "description": "..."}`;
}

export async function generateTitles(
	candidates: Candidate[],
	texts: Map<number, string>
): Promise<Candidate[]> {
	const apiKey = process.env.ANTHROPIC_API_KEY;
	if (!apiKey) {
		throw new Error(
			'ANTHROPIC_API_KEY is not set. Set it, or pass SKIP_TITLES=true to extract without titles.'
		);
	}

	const out = [...candidates];
	let cursor = 0;
	async function worker(): Promise<void> {
		while (cursor < out.length) {
			const i = cursor++;
			const c = out[i]!;
			const { title, description } = await callModel(promptFor(c, texts), apiKey!);
			out[i] = { ...c, title, description };
			process.stdout.write(`\r  titles ${i + 1}/${out.length}`);
		}
	}
	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
	process.stdout.write('\n');
	return out;
}

async function callModel(
	prompt: string,
	apiKey: string
): Promise<{ title: string; description: string }> {
	const res = await fetch('https://api.anthropic.com/v1/messages', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'x-api-key': apiKey,
			'anthropic-version': '2023-06-01'
		},
		body: JSON.stringify({
			model: MODEL,
			max_tokens: 300,
			messages: [{ role: 'user', content: prompt }]
		})
	});
	if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
	const body = (await res.json()) as { content: { type: string; text?: string }[] };
	const text = body.content.find((b) => b.type === 'text')?.text ?? '';
	const match = /\{[\s\S]*\}/.exec(text);
	if (!match) throw new Error(`Unparseable title response: ${text.slice(0, 200)}`);
	return JSON.parse(match[0]) as { title: string; description: string };
}
```

- [ ] **Step 5: Add the npm scripts**

In `package.json`, after `"prepare-data"`:

```json
"chains:extract": "tsx scripts/chains/extract.ts",
"chains:extract:no-titles": "SKIP_TITLES=true tsx scripts/chains/extract.ts",
```

- [ ] **Step 6: Run the unit tests**

Run: `npx vitest run tests/unit/chains-extract.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 7: Run the real extraction without titles and sanity-check it**

```bash
CROSSREFS_SOURCE_DIR="/Users/Janvier/Documents/Bible n stuff/Bible/Catholic/EN/cross-refs-full" \
  npm run chains:extract:no-titles
```

Expected, matching the spike measurements in spec §3.4: **roughly 148 candidates** (accept 130–170; the exact count moves with tie-breaking), around **470 paragraphs covered**, and a tier split near `{"magisterial":63,"mixed":83,"scriptural":2}`. If the count lands far outside that band, stop and diff the parameters against §3.3 before proceeding.

- [ ] **Step 8: Verify the loud failure**

```bash
CROSSREFS_SOURCE_DIR=/nonexistent npm run chains:extract:no-titles; echo "exit=$?"
```
Expected: an explicit `CROSSREFS_SOURCE_DIR does not exist` message and `exit=1`. A zero exit or an empty output file is a defect.

- [ ] **Step 9: Generate the titles**

```bash
CROSSREFS_SOURCE_DIR="/Users/Janvier/Documents/Bible n stuff/Bible/Catholic/EN/cross-refs-full" \
  npm run chains:extract
```

Spot-check five titles against their chains. A title echoing the extraction theme rather than the walk is the failure mode to look for.

- [ ] **Step 10: Commit**

```bash
git add scripts/chains/extract.ts scripts/chains/titles.ts tests/unit/chains-extract.test.ts \
        package.json src/lib/data/chains/candidates.json
git commit -m "feat(chains): extractor CLI and AI title generation

The extraction theme is not passed to the title prompt: it is scaffolding
for the search and repeatedly fails to describe the resulting chain."
```

---

## Task 7: Review route (dev only)

**Files:**
- Create: `vite-plugins/chains-review.ts`
- Modify: `vite.config.ts`
- Create: `src/routes/dev/chaines/+page.ts`, `src/routes/dev/chaines/+page.svelte`
- Create: `src/lib/data/chains/chains.json` (empty seed)
- Test: `tests/unit/chains-review.test.ts`

**Interfaces:**
- Consumes: `Candidate` (Task 3), `candidates.json` (Task 6).
- Produces:
  - `interface ChainRecord { id: string; slug: string; title: string; description: string; cluster: GlossaryClusterId; tier: Tier; path: number[]; edges: number[]; approvedAt: string }`
  - `interface ChainsFile { version: 1; chains: ChainRecord[] }`
  - `mergeApproval(file: ChainsFile, record: ChainRecord): ChainsFile` — exported from `vite-plugins/chains-review.ts`, the freeze rule.
  - `slugify(title: string): string`, `uniqueSlug(title: string, taken: Set<string>): string`

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/chains-review.test.ts
import { describe, it, expect } from 'vitest';
import { mergeApproval, slugify, uniqueSlug } from '../../vite-plugins/chains-review.ts';
import type { ChainsFile, ChainRecord } from '../../vite-plugins/chains-review.ts';

function record(over: Partial<ChainRecord> = {}): ChainRecord {
	return {
		id: 'c-0001',
		slug: 'de-la-benediction-a-l-eucharistie',
		title: "De la bénédiction à l'Eucharistie",
		description: 'Une phrase.',
		cluster: 'liturgie',
		tier: 'magisterial',
		path: [1071, 1078, 1082, 1083],
		edges: [6, 6, 6],
		approvedAt: '2026-09-02T00:00:00.000Z',
		...over
	};
}

describe('slugify', () => {
	it('strips accents and punctuation', () => {
		expect(slugify("De la bénédiction à l'Eucharistie")).toBe('de-la-benediction-a-l-eucharistie');
	});

	it('collapses runs of separators', () => {
		expect(slugify('Dieu  —  Père,  Fils')).toBe('dieu-pere-fils');
	});
});

describe('uniqueSlug', () => {
	it('suffixes a collision instead of overwriting', () => {
		expect(uniqueSlug('Prière', new Set(['priere']))).toBe('priere-2');
	});

	it('leaves a free slug alone', () => {
		expect(uniqueSlug('Prière', new Set())).toBe('priere');
	});
});

describe('mergeApproval', () => {
	const empty: ChainsFile = { version: 1, chains: [] };

	it('appends a new approval', () => {
		expect(mergeApproval(empty, record()).chains).toHaveLength(1);
	});

	// Spec §5.1: the slug is the permanent public identity. A retitle is a
	// redirect, never a rename, so the URL cannot move under a reader.
	it('keeps the frozen slug when the title is corrected', () => {
		const before = mergeApproval(empty, record());
		const after = mergeApproval(before, record({ title: 'Titre corrigé' }));
		expect(after.chains).toHaveLength(1);
		expect(after.chains[0]!.slug).toBe('de-la-benediction-a-l-eucharistie');
		expect(after.chains[0]!.title).toBe('Titre corrigé');
	});

	it('never changes a frozen path or its order', () => {
		const before = mergeApproval(empty, record());
		const after = mergeApproval(before, record({ path: [9, 8, 7, 6], edges: [9, 9, 9] }));
		expect(after.chains[0]!.path).toEqual([1071, 1078, 1082, 1083]);
	});

	it('allows the cluster to be corrected', () => {
		const before = mergeApproval(empty, record());
		const after = mergeApproval(before, record({ cluster: 'priere' }));
		expect(after.chains[0]!.cluster).toBe('priere');
	});

	it('keeps chains ordered by id so the file diffs cleanly', () => {
		let file = mergeApproval(empty, record({ id: 'c-0009', slug: 'z' }));
		file = mergeApproval(file, record({ id: 'c-0002', slug: 'a' }));
		expect(file.chains.map((c) => c.id)).toEqual(['c-0002', 'c-0009']);
	});

	it('rejects a record whose consecutive members are not linked', () => {
		expect(() => mergeApproval(empty, record({ path: [1, 2, 3, 4], edges: [6, 0, 6] }))).toThrow(
			/edge/i
		);
	});

	it('rejects a path shorter than 4', () => {
		expect(() => mergeApproval(empty, record({ path: [1, 2, 3], edges: [6, 6] }))).toThrow(/length/i);
	});

	it('rejects an edges array that does not match the path', () => {
		expect(() => mergeApproval(empty, record({ edges: [6, 6] }))).toThrow(/edges/i);
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-review.test.ts`
Expected: FAIL — cannot resolve `vite-plugins/chains-review.ts`.

- [ ] **Step 3: Write the plugin**

```ts
// vite-plugins/chains-review.ts
//
// Dev-only endpoint backing /dev/chaines. Registered through `configureServer`,
// which Vite runs for `vite dev` and never for a build — so this code cannot
// reach the Cloudflare bundle by construction. That is deliberate: spec §6
// asks for a server action, but this repo has no +page.server.ts anywhere and
// adapter-cloudflare cannot host node:fs, so a form action would either break
// the build or ship dead code.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
// Single source for the tier union — re-exported so scripts/prepare/chains.ts
// can take it from here without reaching into the extractor.
import type { Tier } from '../scripts/chains/types.ts';
export type { Tier };

export interface ChainRecord {
	id: string;
	slug: string;
	title: string;
	description: string;
	/** A GlossaryClusterId, kept as a plain string here so this dev-only
	 *  plugin does not reach into $lib. The review dropdown constrains it. */
	cluster: string;
	tier: Tier;
	path: number[];
	edges: number[];
	approvedAt: string;
}

export interface ChainsFile {
	version: 1;
	chains: ChainRecord[];
}

const CHAINS_PATH = 'src/lib/data/chains/chains.json';
const MINLEN = 4;
const MINEDGE = 2;

export function slugify(title: string): string {
	return title
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

export function uniqueSlug(title: string, taken: Set<string>): string {
	const base = slugify(title);
	if (!taken.has(base)) return base;
	let n = 2;
	while (taken.has(`${base}-${n}`)) n++;
	return `${base}-${n}`;
}

function validate(record: ChainRecord): void {
	if (record.path.length < MINLEN) {
		throw new Error(`chain ${record.id}: path length ${record.path.length} is below ${MINLEN}`);
	}
	if (record.edges.length !== record.path.length - 1) {
		throw new Error(
			`chain ${record.id}: ${record.edges.length} edges for ${record.path.length} members`
		);
	}
	// A chain is a walk. Any step below MINEDGE means consecutive entries are
	// not actually linked, which is the one thing the format must never allow.
	const weak = record.edges.findIndex((w) => w < MINEDGE);
	if (weak >= 0) {
		throw new Error(
			`chain ${record.id}: edge ${weak} has weight ${record.edges[weak]}, below the minimum ${MINEDGE}`
		);
	}
}

/**
 * Fold one approval into the file.
 *
 * Re-approving an existing id updates only the editable fields. Identity
 * (slug), membership and order are frozen at first approval (spec §5.1) —
 * a retitle is served by a redirect, never by moving the URL.
 */
export function mergeApproval(file: ChainsFile, record: ChainRecord): ChainsFile {
	validate(record);
	const existing = file.chains.find((c) => c.id === record.id);
	const chains = existing
		? file.chains.map((c) =>
				c.id === record.id
					? {
							...c,
							title: record.title,
							description: record.description,
							cluster: record.cluster,
							approvedAt: record.approvedAt
						}
					: c
			)
		: [...file.chains, record];
	chains.sort((a, b) => a.id.localeCompare(b.id));
	return { version: 1, chains };
}

function readChains(root: string): ChainsFile {
	const path = join(root, CHAINS_PATH);
	if (!existsSync(path)) return { version: 1, chains: [] };
	return JSON.parse(readFileSync(path, 'utf8')) as ChainsFile;
}

function writeChains(root: string, file: ChainsFile): void {
	const path = join(root, CHAINS_PATH);
	mkdirSync(join(root, 'src/lib/data/chains'), { recursive: true });
	writeFileSync(path, JSON.stringify(file, null, '\t') + '\n');
}

export function chainsReview(): Plugin {
	return {
		name: 'chains-review',
		apply: 'serve',
		configureServer(server) {
			const root = server.config.root;

			server.middlewares.use('/__chains/save', (req, res) => {
				if (req.method !== 'POST') {
					res.statusCode = 405;
					res.end('POST only');
					return;
				}
				let body = '';
				req.on('data', (c) => (body += c));
				req.on('end', () => {
					try {
						const record = JSON.parse(body) as ChainRecord;
						const file = readChains(root);
						if (!record.slug) {
							record.slug = uniqueSlug(record.title, new Set(file.chains.map((c) => c.slug)));
						}
						const next = mergeApproval(file, record);
						writeChains(root, next);
						res.setHeader('content-type', 'application/json');
						res.end(JSON.stringify({ ok: true, approved: next.chains.length, slug: record.slug }));
					} catch (err) {
						res.statusCode = 400;
						res.setHeader('content-type', 'application/json');
						res.end(JSON.stringify({ ok: false, error: (err as Error).message }));
					}
				});
			});

			server.middlewares.use('/__chains/state', (_req, res) => {
				res.setHeader('content-type', 'application/json');
				res.end(JSON.stringify(readChains(root)));
			});
		}
	};
}
```

- [ ] **Step 4: Register the plugin**

In `vite.config.ts`, import and add it — `apply: 'serve'` already keeps it out of builds, and the explicit list documents the intent:

```ts
import { chainsReview } from './vite-plugins/chains-review.ts';
// ...
	plugins: [sveltekit(), chainsReview()],
```

- [ ] **Step 5: Seed the empty chains file**

```bash
mkdir -p src/lib/data/chains
printf '{\n\t"version": 1,\n\t"chains": []\n}\n' > src/lib/data/chains/chains.json
```

- [ ] **Step 6: Write the route guard**

```ts
// src/routes/dev/chaines/+page.ts
import { dev } from '$app/environment';
import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import candidatesFile from '$lib/data/chains/candidates.json';

// A review instrument, not a page. The endpoint it posts to lives in a Vite
// `apply: 'serve'` plugin and does not exist in a production build at all;
// this 404 keeps the route itself from rendering there.
export const prerender = false;
export const ssr = false;

export const load: PageLoad = async () => {
	if (!dev) throw error(404, 'Not found');
	const approved = await fetch('/__chains/state').then((r) => r.json());
	return { candidates: candidatesFile.candidates, approved };
};
```

- [ ] **Step 7: Write the review UI**

Requirements, from spec §6: render in **walk order** using the reader's French text; show each step's weight and provenance kind; edit title, description and cluster; keyboard approve / reject / next; a progress counter. Cluster options are the twelve `GlossaryClusterId` values.

```svelte
<!-- src/routes/dev/chaines/+page.svelte -->
<script lang="ts">
	import type { PageData } from './$types';

	const CLUSTERS = [
		'trinite', 'christ', 'esprit-saint', 'creation-homme', 'eglise', 'sacrements',
		'liturgie', 'morale', 'priere', 'ecriture', 'marie-saints', 'fins-dernieres'
	] as const;

	let { data }: { data: PageData } = $props();

	let index = $state(0);
	let approvedIds = $state<Set<string>>(new Set(data.approved.chains.map((c: { id: string }) => c.id)));
	let title = $state('');
	let description = $state('');
	let cluster = $state<string>('christ');
	let texts = $state<Record<number, string>>({});
	let saving = $state(false);
	let message = $state('');

	const current = $derived(data.candidates[index]);
	const chainId = $derived(current ? `c-${String(index + 1).padStart(4, '0')}` : '');

	// Reset the editable fields whenever the reviewed chain changes, and pull
	// the French text so the judgement is made on what the reader will see —
	// several calls during the spikes flipped once the text was read rather
	// than the paragraph numbers.
	$effect(() => {
		const c = current;
		if (!c) return;
		title = c.title ?? '';
		description = c.description ?? '';
		cluster = 'christ';
		void (async () => {
			const loaded: Record<number, string> = {};
			await Promise.all(
				c.path.map(async (n: number) => {
					const res = await fetch(`/data/cec/paragraphs/${n}.json`);
					const p = await res.json();
					loaded[n] = String(p.text_html).replace(/<[^>]+>/g, '');
				})
			);
			texts = loaded;
		})();
	});

	function kindOf(weight: number): string {
		if (weight >= 6) return 'renvoi du CEC';
		if (weight >= 4) return 'verset partagé';
		return 'verset lié';
	}

	async function approve() {
		if (!current || saving) return;
		saving = true;
		const res = await fetch('/__chains/save', {
			method: 'POST',
			body: JSON.stringify({
				id: chainId,
				slug: '',
				title,
				description,
				cluster,
				tier: current.tier,
				path: current.path,
				edges: current.edges,
				approvedAt: new Date().toISOString()
			})
		});
		const body = await res.json();
		message = body.ok ? `✓ ${body.slug}` : `✗ ${body.error}`;
		if (body.ok) approvedIds = new Set([...approvedIds, chainId]);
		saving = false;
		if (body.ok) next();
	}

	function next() {
		if (index < data.candidates.length - 1) index++;
	}
	function prev() {
		if (index > 0) index--;
	}

	function onKey(e: KeyboardEvent) {
		if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
		if (e.key === 'a') void approve();
		if (e.key === 'r' || e.key === 'j') next();
		if (e.key === 'k') prev();
	}
</script>

<svelte:window on:keydown={onKey} />

<div class="wrap">
	<header>
		<strong>{index + 1} / {data.candidates.length}</strong>
		<span>{approvedIds.size} approuvées</span>
		<span class="msg">{message}</span>
	</header>

	{#if current}
		<p class="meta">
			thème d'extraction <em>{current.themeName}</em> · rang {current.tier} · maillon faible {current.minEdge}
		</p>

		<label>Titre <input bind:value={title} /></label>
		<label>Description <textarea bind:value={description} rows="2"></textarea></label>
		<label>
			Grappe
			<select bind:value={cluster}>
				{#each CLUSTERS as c (c)}<option value={c}>{c}</option>{/each}
			</select>
		</label>

		<ol class="walk">
			{#each current.path as n, i (n)}
				<li>
					{#if i > 0}
						<p class="link">↓ poids {current.edges[i - 1]} · {kindOf(current.edges[i - 1])}</p>
					{/if}
					<p class="para"><b>§{n}</b> {texts[n] ?? '…'}</p>
				</li>
			{/each}
		</ol>

		<footer>
			<button onclick={prev}>← k</button>
			<button onclick={approve} disabled={saving}>Approuver (a)</button>
			<button onclick={next}>Passer (r) →</button>
		</footer>
	{/if}
</div>

<style>
	.wrap { max-width: 44rem; margin: 0 auto; padding: 2rem 1rem 6rem; }
	header { display: flex; gap: 1rem; align-items: baseline; margin-bottom: 1rem; }
	.msg { margin-left: auto; font-variant-numeric: tabular-nums; }
	.meta { color: var(--color-muted); font-size: 0.85rem; }
	label { display: block; margin: 0.5rem 0; }
	input, textarea, select { width: 100%; padding: 0.4rem; }
	.walk { list-style: none; padding: 0; margin: 1.5rem 0; }
	.link { color: var(--color-muted); font-size: 0.8rem; margin: 0.75rem 0; }
	.para { margin: 0; line-height: 1.6; }
	footer { display: flex; gap: 0.5rem; position: sticky; bottom: 0; padding: 1rem 0; background: var(--color-bg); }
	button { padding: 0.5rem 1rem; }
</style>
```

- [ ] **Step 8: Run the tests**

Run: `npx vitest run tests/unit/chains-review.test.ts`
Expected: PASS, 11 tests.

- [ ] **Step 9: Exercise the route by hand**

```bash
npm run dev
```
Open `http://localhost:5173/dev/chaines`. Approve one chain, confirm `src/lib/data/chains/chains.json` gains it, then re-approve the same chain with a different title and confirm the slug did **not** move.

- [ ] **Step 10: Commit**

```bash
git add vite-plugins/chains-review.ts vite.config.ts src/routes/dev/chaines \
        src/lib/data/chains/chains.json tests/unit/chains-review.test.ts
git commit -m "feat(chains): dev-only review route

Writes through a Vite apply:'serve' plugin rather than a form action: this
repo has no +page.server.ts and adapter-cloudflare cannot host node:fs, so
the endpoint provably cannot reach a production build. Slug, members and
order freeze at first approval; a retitle is a redirect, not a rename."
```

---

> ### Milestone: the review pass
>
> Not a code task. Read and approve the 148 chains through `/dev/chaines`, assigning a cluster to each. This is the long pole of the project — spec §7.1's dropdown is a real per-chain decision, not a rubber stamp. Tasks 8–11 build against fixtures and do not wait on it; the section simply renders whatever has been approved so far.

---

## Task 8: Build step

**Files:**
- Create: `scripts/prepare/chains.ts`
- Modify: `scripts/prepare-data.ts`
- Test: `tests/unit/chains-prepare.test.ts`

**Interfaces:**
- Consumes: `ChainsFile` / `ChainRecord` (Task 7).
- Produces: `buildChainArtifacts(file: ChainsFile, texts: Map<number, string>): { index: ChainsIndex; chains: Map<string, ChainDetail>; byParagraph: Record<number, ChainRef[]> }`.

Shapes, matching spec §8:

```ts
interface ChainsIndex {
	chains: { slug: string; title: string; description: string; cluster: string; length: number; tier: Tier }[];
	clusters: { id: string; count: number }[];
}
interface ChainStep {
	paragraph: number;
	text_html: string;
	linkFromPrevious?: { weight: number; kind: 'cross-ref' | 'shared-verse' | 'linked-verse' };
}
interface ChainDetail {
	slug: string; title: string; description: string; cluster: string; tier: Tier; steps: ChainStep[];
}
type ChainRef = { slug: string; position: number; length: number };
```

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/chains-prepare.test.ts
import { describe, it, expect } from 'vitest';
import { buildChainArtifacts } from '../../scripts/prepare/chains.ts';
import type { ChainsFile } from '../../vite-plugins/chains-review.ts';

const TEXTS = new Map([
	[10, '<span>Dix</span>'],
	[20, '<span>Vingt</span>'],
	[30, '<span>Trente</span>'],
	[40, '<span>Quarante</span>']
]);

const FILE: ChainsFile = {
	version: 1,
	chains: [
		{
			id: 'c-0001',
			slug: 'chaine-une',
			title: 'Chaîne une',
			description: 'Description une.',
			cluster: 'liturgie',
			tier: 'mixed',
			path: [10, 20, 30, 40],
			edges: [6, 4, 2],
			approvedAt: '2026-09-02T00:00:00.000Z'
		}
	]
};

describe('buildChainArtifacts', () => {
	it('lists each chain in the index with its length', () => {
		const { index } = buildChainArtifacts(FILE, TEXTS);
		expect(index.chains).toEqual([
			{
				slug: 'chaine-une',
				title: 'Chaîne une',
				description: 'Description une.',
				cluster: 'liturgie',
				length: 4,
				tier: 'mixed'
			}
		]);
	});

	it('counts chains per cluster', () => {
		const { index } = buildChainArtifacts(FILE, TEXTS);
		expect(index.clusters).toEqual([{ id: 'liturgie', count: 1 }]);
	});

	it('keeps steps in walk order', () => {
		const { chains } = buildChainArtifacts(FILE, TEXTS);
		expect(chains.get('chaine-une')!.steps.map((s) => s.paragraph)).toEqual([10, 20, 30, 40]);
	});

	it('inlines each step text so the page needs one request', () => {
		const { chains } = buildChainArtifacts(FILE, TEXTS);
		expect(chains.get('chaine-une')!.steps[1]!.text_html).toBe('<span>Vingt</span>');
	});

	it('leaves the first step without an inbound link', () => {
		const { chains } = buildChainArtifacts(FILE, TEXTS);
		expect(chains.get('chaine-une')!.steps[0]!.linkFromPrevious).toBeUndefined();
	});

	it('classifies link kinds by weight', () => {
		const { chains } = buildChainArtifacts(FILE, TEXTS);
		const steps = chains.get('chaine-une')!.steps;
		expect(steps[1]!.linkFromPrevious).toEqual({ weight: 6, kind: 'cross-ref' });
		expect(steps[2]!.linkFromPrevious).toEqual({ weight: 4, kind: 'shared-verse' });
		expect(steps[3]!.linkFromPrevious).toEqual({ weight: 2, kind: 'linked-verse' });
	});

	it('indexes each paragraph to its 1-based position', () => {
		const { byParagraph } = buildChainArtifacts(FILE, TEXTS);
		expect(byParagraph[30]).toEqual([{ slug: 'chaine-une', position: 3, length: 4 }]);
	});

	it('handles an empty chains file', () => {
		const { index, chains, byParagraph } = buildChainArtifacts({ version: 1, chains: [] }, TEXTS);
		expect(index.chains).toEqual([]);
		expect(index.clusters).toEqual([]);
		expect(chains.size).toBe(0);
		expect(byParagraph).toEqual({});
	});

	it('throws on a missing paragraph text rather than emitting a blank step', () => {
		expect(() => buildChainArtifacts(FILE, new Map())).toThrow(/§10/);
	});

	it('sorts clusters by descending count for a stable landing order', () => {
		const two: ChainsFile = {
			version: 1,
			chains: [
				FILE.chains[0]!,
				{ ...FILE.chains[0]!, id: 'c-0002', slug: 'b', cluster: 'priere' },
				{ ...FILE.chains[0]!, id: 'c-0003', slug: 'c', cluster: 'priere' }
			]
		};
		expect(buildChainArtifacts(two, TEXTS).index.clusters).toEqual([
			{ id: 'priere', count: 2 },
			{ id: 'liturgie', count: 1 }
		]);
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-prepare.test.ts`
Expected: FAIL — cannot resolve `scripts/prepare/chains.ts`.

- [ ] **Step 3: Write the implementation**

```ts
// scripts/prepare/chains.ts
// Fans the frozen chains.json out into the three artifacts the reader-facing
// section consumes. Reads nothing else — in particular never the external
// cross-reference dataset (spec décision 8).
import type { ChainsFile, Tier } from '../../vite-plugins/chains-review.ts';
import { W_CROSS_REF, W_DIRECT_VERSE } from '../chains/graph.ts';

export type LinkKind = 'cross-ref' | 'shared-verse' | 'linked-verse';

export interface ChainStep {
	paragraph: number;
	text_html: string;
	linkFromPrevious?: { weight: number; kind: LinkKind };
}

export interface ChainDetail {
	slug: string;
	title: string;
	description: string;
	cluster: string;
	tier: Tier;
	steps: ChainStep[];
}

export interface ChainsIndex {
	chains: {
		slug: string;
		title: string;
		description: string;
		cluster: string;
		length: number;
		tier: Tier;
	}[];
	clusters: { id: string; count: number }[];
}

export type ChainRef = { slug: string; position: number; length: number };

/** Report the dominant provenance of one step from its accumulated weight. */
function kindOf(weight: number): LinkKind {
	if (weight >= W_CROSS_REF) return 'cross-ref';
	if (weight >= W_DIRECT_VERSE) return 'shared-verse';
	return 'linked-verse';
}

export function buildChainArtifacts(
	file: ChainsFile,
	texts: Map<number, string>
): { index: ChainsIndex; chains: Map<string, ChainDetail>; byParagraph: Record<number, ChainRef[]> } {
	const chains = new Map<string, ChainDetail>();
	const byParagraph: Record<number, ChainRef[]> = {};
	const clusterCounts = new Map<string, number>();

	for (const c of file.chains) {
		const steps: ChainStep[] = c.path.map((paragraph, i) => {
			const text_html = texts.get(paragraph);
			if (text_html === undefined) {
				throw new Error(`chain ${c.slug}: no text for §${paragraph}`);
			}
			const step: ChainStep = { paragraph, text_html };
			if (i > 0) {
				const weight = c.edges[i - 1]!;
				step.linkFromPrevious = { weight, kind: kindOf(weight) };
			}
			return step;
		});

		chains.set(c.slug, {
			slug: c.slug,
			title: c.title,
			description: c.description,
			cluster: c.cluster,
			tier: c.tier,
			steps
		});

		c.path.forEach((p, i) => {
			(byParagraph[p] ??= []).push({ slug: c.slug, position: i + 1, length: c.path.length });
		});
		clusterCounts.set(c.cluster, (clusterCounts.get(c.cluster) ?? 0) + 1);
	}

	const index: ChainsIndex = {
		chains: file.chains.map((c) => ({
			slug: c.slug,
			title: c.title,
			description: c.description,
			cluster: c.cluster,
			length: c.path.length,
			tier: c.tier
		})),
		clusters: [...clusterCounts.entries()]
			.map(([id, count]) => ({ id, count }))
			.sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
	};

	return { index, chains, byParagraph };
}
```

- [ ] **Step 4: Wire it into `prepare-data.ts`**

Insert after the `paragraph-themes` step (around line 373), following the surrounding `logStep` / `writeFileSync` idiom. `paragraphs` is already in scope from line 176.

```ts
	logStep('building chains');
	{
		const { buildChainArtifacts } = await import('./prepare/chains.ts');
		const chainsFile = JSON.parse(
			readFileSync(join(ROOT, 'src/lib/data/chains/chains.json'), 'utf8')
		);
		const chainTexts = new Map<number, string>();
		for (const [n, p] of paragraphs) chainTexts.set(n, p.text_html);
		const { index, chains, byParagraph } = buildChainArtifacts(chainsFile, chainTexts);
		const chainsOut = join(OUT, 'cec/chains');
		mkdirSync(chainsOut, { recursive: true });
		writeFileSync(join(chainsOut, 'index.json'), JSON.stringify(index));
		writeFileSync(join(chainsOut, 'by-paragraph.json'), JSON.stringify(byParagraph));
		for (const [slug, detail] of chains) {
			writeFileSync(join(chainsOut, `${slug}.json`), JSON.stringify(detail));
		}
		logStep(`chains: ${index.chains.length} chains, ${Object.keys(byParagraph).length} paragraphs`);
	}
```

Confirm `mkdirSync` is among the `node:fs` imports at the top of the file; add it if not.

- [ ] **Step 5: Run the tests and the pipeline**

Run: `npx vitest run tests/unit/chains-prepare.test.ts`
Expected: PASS, 10 tests.

Run: `npm run prepare-data`
Expected: a `building chains` line, and `static/data/cec/chains/index.json` on disk (`{"chains":[],"clusters":[]}` while the review is still in progress).

- [ ] **Step 6: Commit**

```bash
git add scripts/prepare/chains.ts scripts/prepare-data.ts tests/unit/chains-prepare.test.ts \
        static/data/cec/chains
git commit -m "feat(chains): emit index, per-chain and by-paragraph artifacts

Reads only the frozen chains.json — never the external dataset, so the
build stays reproducible from committed data. Step text is inlined to
keep a chain page at one request, matching the glossary's tradeoff."
```

---

## Task 9: Types and loaders

**Files:**
- Modify: `src/lib/data/types.ts`, `src/lib/data/loaders.ts`
- Test: `tests/unit/chains-loaders.test.ts`

**Interfaces:**
- Consumes: the artifact shapes from Task 8.
- Produces, in `types.ts`: `ChainTier`, `ChainLinkKind`, `ChainStep`, `ChainDetail`, `ChainIndexEntry`, `ChainsIndex`, `ChainRef`. In `loaders.ts`: `loadChainsIndex(fetcher?)`, `loadChain(slug, fetcher?)`, `loadChainsByParagraph(fetcher?)`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/chains-loaders.test.ts
import { describe, it, expect, vi } from 'vitest';
import { loadChainsIndex, loadChain, loadChainsByParagraph } from '$lib/data/loaders';

function jsonFetch(payload: unknown) {
	return vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(payload) })) as unknown as typeof fetch;
}

describe('chain loaders', () => {
	it('loadChainsIndex reads the slim index', async () => {
		const f = jsonFetch({ chains: [], clusters: [] });
		await expect(loadChainsIndex(f)).resolves.toEqual({ chains: [], clusters: [] });
		expect(f).toHaveBeenCalledWith('/data/cec/chains/index.json');
	});

	it('loadChain reads one chain by slug', async () => {
		const f = jsonFetch({ slug: 'x', steps: [] });
		await loadChain('x', f);
		expect(f).toHaveBeenCalledWith('/data/cec/chains/x.json');
	});

	it('loadChain throws on 404 so the route can 404 in turn', async () => {
		const f = vi.fn(() => Promise.resolve({ ok: false, status: 404 })) as unknown as typeof fetch;
		await expect(loadChain('nope', f)).rejects.toThrow();
	});

	it('loadChainsByParagraph reads the paragraph index', async () => {
		const f = jsonFetch({ '30': [{ slug: 'x', position: 3, length: 4 }] });
		await expect(loadChainsByParagraph(f)).resolves.toEqual({
			'30': [{ slug: 'x', position: 3, length: 4 }]
		});
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/unit/chains-loaders.test.ts`
Expected: FAIL — `loadChainsIndex` is not exported.

- [ ] **Step 3: Add the types**

Append to `src/lib/data/types.ts`, after the glossary block:

```ts
// Thematic chains (Thompson-style). Built offline by scripts/chains/ and
// frozen into src/lib/data/chains/chains.json; fanned out by
// scripts/prepare/chains.ts.
export type ChainTier = 'magisterial' | 'mixed' | 'scriptural';
export type ChainLinkKind = 'cross-ref' | 'shared-verse' | 'linked-verse';

export interface ChainStep {
	paragraph: number;
	text_html: string;
	/** Absent on the first step. Every other step is a real link (weight ≥ 2). */
	linkFromPrevious?: { weight: number; kind: ChainLinkKind };
}

export interface ChainDetail {
	slug: string;
	title: string;
	description: string;
	cluster: GlossaryClusterId;
	tier: ChainTier;
	/** Walk order, never numeric order. */
	steps: ChainStep[];
}

export interface ChainIndexEntry {
	slug: string;
	title: string;
	description: string;
	cluster: GlossaryClusterId;
	length: number;
	tier: ChainTier;
}

export interface ChainsIndex {
	chains: ChainIndexEntry[];
	clusters: { id: GlossaryClusterId; count: number }[];
}

/** One paragraph's membership in a chain, 1-based. */
export interface ChainRef {
	slug: string;
	position: number;
	length: number;
}
```

- [ ] **Step 4: Add the loaders**

In `src/lib/data/loaders.ts`, add `ChainsIndex`, `ChainDetail` and `ChainRef` to the `./types` import list, then append after `loadGlossaryIndex`:

```ts
// Chains follow the glossary's payload split: index.json (~20-30 KB) serves
// the landing page, /toutes, /c/[cluster] and the study panel; a chain's own
// file is fetched only on its page.
export function loadChainsIndex(fetcher: Fetch = fetch): Promise<ChainsIndex> {
	return fetchJson<ChainsIndex>('/data/cec/chains/index.json', fetcher);
}

export function loadChain(slug: string, fetcher: Fetch = fetch): Promise<ChainDetail> {
	return fetchJson<ChainDetail>(`/data/cec/chains/${slug}.json`, fetcher);
}

let chainsByParagraphPromise: Promise<Record<number, ChainRef[]>> | null = null;
export function loadChainsByParagraph(
	fetcher: Fetch = fetch
): Promise<Record<number, ChainRef[]>> {
	if (!chainsByParagraphPromise) {
		chainsByParagraphPromise = fetchJson<Record<number, ChainRef[]>>(
			'/data/cec/chains/by-paragraph.json',
			fetcher
		);
	}
	return chainsByParagraphPromise;
}
```

- [ ] **Step 5: Run the tests and the type check**

Run: `npx vitest run tests/unit/chains-loaders.test.ts`
Expected: PASS, 4 tests.

Run: `npm run check`
Expected: zero errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/data/types.ts src/lib/data/loaders.ts tests/unit/chains-loaders.test.ts
git commit -m "feat(chains): chain types and loaders

Same payload split as the glossary: a slim index for every listing surface,
the full chain only on its own page."
```

---

## Task 10: The `/chaines` section

**Files:**
- Create: `src/lib/components/chains/ChainWalk.svelte`
- Create: `src/routes/chaines/+page.ts`, `+page.svelte`
- Create: `src/routes/chaines/toutes/+page.ts`, `+page.svelte`
- Create: `src/routes/chaines/[slug]/+page.ts`, `+page.svelte`
- Create: `src/routes/chaines/c/[cluster]/+page.ts`, `+page.svelte`
- Test: `tests/e2e/chaines.test.ts`

**Interfaces:**
- Consumes: `loadChainsIndex`, `loadChain` (Task 9).
- Produces: `ChainWalk.svelte` with props `{ steps: ChainStep[] }`.

- [ ] **Step 1: Write the failing e2e test**

```ts
// tests/e2e/chaines.test.ts
import { test, expect } from '@playwright/test';

test.describe('Chaînes', () => {
	test('landing renders and links to the full list', async ({ page }) => {
		await page.goto('/chaines');
		await expect(page.getByRole('heading', { level: 1 })).toContainText('Chaînes');
		await page.getByRole('link', { name: /toutes/i }).first().click();
		await expect(page).toHaveURL(/\/chaines\/toutes$/);
	});

	test('a chain page renders its steps in walk order', async ({ page }) => {
		await page.goto('/chaines/toutes');
		const first = page.locator('a.chain-card').first();
		const count = await page.locator('a.chain-card').count();
		test.skip(count === 0, 'no chains approved yet');
		await first.click();
		await expect(page.locator('li.chain-step')).not.toHaveCount(0);
		// Every step after the first must show the link that got the reader
		// there — that is what makes it a chain rather than a list.
		const steps = await page.locator('li.chain-step').count();
		await expect(page.locator('.chain-link')).toHaveCount(steps - 1);
	});

	test('an unknown chain 404s', async ({ page }) => {
		const res = await page.goto('/chaines/pas-une-chaine');
		expect(res?.status()).toBe(404);
	});

	test('the review route is not reachable in a production build', async ({ page }) => {
		const res = await page.goto('/dev/chaines');
		expect(res?.status()).toBe(404);
	});

	test('the review endpoint does not exist in a production build', async ({ request }) => {
		const res = await request.post('/__chains/save', { data: {} });
		expect(res.status()).not.toBe(200);
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test tests/e2e/chaines.test.ts`
Expected: FAIL — `/chaines` 404s.

- [ ] **Step 3: Write the shared walk component**

```svelte
<!-- src/lib/components/chains/ChainWalk.svelte -->
<script lang="ts">
	import type { ChainStep, ChainLinkKind } from '$lib/data/types';

	let { steps }: { steps: ChainStep[] } = $props();

	const LABELS: Record<ChainLinkKind, string> = {
		'cross-ref': 'renvoi du Catéchisme',
		'shared-verse': 'verset cité en commun',
		'linked-verse': 'versets liés'
	};
</script>

<!-- Walk order, never numeric order: consecutive entries are linked, which is
	 the whole point of a chain reference. Do not sort this list. -->
<ol class="chain-walk">
	{#each steps as step (step.paragraph)}
		<li class="chain-step">
			{#if step.linkFromPrevious}
				<p class="chain-link">
					<span aria-hidden="true">↓</span>
					{LABELS[step.linkFromPrevious.kind]}
				</p>
			{/if}
			<article>
				<a class="chain-num" href="/cec/{step.paragraph}">§{step.paragraph}</a>
				<div class="chain-text">{@html step.text_html}</div>
			</article>
		</li>
	{/each}
</ol>

<style>
	.chain-walk { list-style: none; padding: 0; margin: 0; }
	.chain-link {
		display: flex; gap: 0.5rem; align-items: center;
		margin: 1rem 0; font-family: var(--font-ui); font-size: 0.8rem;
		color: var(--color-muted);
	}
	.chain-step article { display: flex; gap: 0.75rem; }
	.chain-num {
		font-family: var(--font-ui); font-size: 0.85rem; font-variant-numeric: tabular-nums;
		color: var(--color-muted); text-decoration: none; flex: none;
	}
	.chain-num:hover { color: var(--color-accent); }
	.chain-text { line-height: 1.65; }
</style>
```

- [ ] **Step 4: Write the four routes**

```ts
// src/routes/chaines/+page.ts
import { loadChainsIndex } from '$lib/data/loaders';
import type { PageLoad } from './$types';

export const prerender = true;

export const load: PageLoad = async ({ fetch }) => {
	const idx = await loadChainsIndex(fetch);
	return { clusters: idx.clusters, total: idx.chains.length };
};
```

```svelte
<!-- src/routes/chaines/+page.svelte -->
<script lang="ts">
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Chaînes thématiques — Catéchisme de l'Église catholique</title>
	<meta
		name="description"
		content="Des suites ordonnées de paragraphes du Catéchisme, parcourues de maillon en maillon."
	/>
</svelte:head>

<div class="page">
	<h1>Chaînes thématiques</h1>
	<p class="intro">
		Une chaîne est une suite ordonnée de paragraphes où chaque pas est un lien réel — un renvoi du
		Catéchisme, ou un verset cité en commun. Elle se parcourt de maillon en maillon, non comme une
		liste. {data.total} chaînes couvrent une partie du Catéchisme ; l'absence de chaîne sur un
		paragraphe n'est pas un manque.
	</p>

	<a class="all-link" href="/chaines/toutes">Voir toutes les chaînes →</a>

	<ul class="clusters" role="list">
		{#each data.clusters as c (c.id)}
			<li>
				<a href="/chaines/c/{c.id}">
					<span>{c.id}</span>
					<span class="count">{c.count}</span>
				</a>
			</li>
		{/each}
	</ul>
</div>

<style>
	.page { max-width: 48rem; margin: 0 auto; padding: 2rem 1rem; }
	.intro { color: var(--color-muted); line-height: 1.7; }
	.all-link { display: inline-block; margin: 1rem 0; }
	.clusters { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0.5rem; list-style: none; padding: 0; }
	.clusters a { display: flex; justify-content: space-between; padding: 0.75rem; border: 1px solid var(--color-border); border-radius: 6px; text-decoration: none; color: var(--color-fg); }
	.clusters a:hover { border-color: var(--color-accent); color: var(--color-accent); }
	.count { color: var(--color-muted); font-variant-numeric: tabular-nums; }
</style>
```

```ts
// src/routes/chaines/toutes/+page.ts
import { loadChainsIndex } from '$lib/data/loaders';
import type { PageLoad } from './$types';

export const prerender = true;

export const load: PageLoad = async ({ fetch }) => {
	const idx = await loadChainsIndex(fetch);
	return {
		chains: [...idx.chains].sort((a, b) =>
			a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' })
		)
	};
};
```

```svelte
<!-- src/routes/chaines/toutes/+page.svelte -->
<script lang="ts">
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
</script>

<svelte:head><title>Toutes les chaînes — Catéchisme</title></svelte:head>

<div class="page">
	<h1>Toutes les chaînes</h1>
	<p class="count">{data.chains.length} chaînes</p>
	<ul role="list">
		{#each data.chains as c (c.slug)}
			<li>
				<a class="chain-card" href="/chaines/{c.slug}">
					<strong>{c.title}</strong>
					<span class="desc">{c.description}</span>
					<span class="meta">{c.length} paragraphes</span>
				</a>
			</li>
		{/each}
	</ul>
</div>

<style>
	.page { max-width: 48rem; margin: 0 auto; padding: 2rem 1rem; }
	.count { color: var(--color-muted); font-size: 0.85rem; }
	ul { list-style: none; padding: 0; display: grid; gap: 0.5rem; }
	.chain-card { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.85rem; border: 1px solid var(--color-border); border-radius: 6px; text-decoration: none; color: var(--color-fg); }
	.chain-card:hover { border-color: var(--color-accent); }
	.desc { color: var(--color-muted); font-size: 0.9rem; }
	.meta { color: var(--color-muted); font-size: 0.75rem; font-variant-numeric: tabular-nums; }
</style>
```

```ts
// src/routes/chaines/[slug]/+page.ts
import { error } from '@sveltejs/kit';
import { loadChain } from '$lib/data/loaders';
import type { PageLoad } from './$types';

export const prerender = true;

export const load: PageLoad = async ({ fetch, params }) => {
	try {
		return { chain: await loadChain(params.slug, fetch) };
	} catch {
		throw error(404, `Chaîne inconnue : ${params.slug}`);
	}
};
```

```svelte
<!-- src/routes/chaines/[slug]/+page.svelte -->
<script lang="ts">
	import ChainWalk from '$lib/components/chains/ChainWalk.svelte';
	import type { ChainTier } from '$lib/data/types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// Provenance is shown, never used to hide a chain (spec décision 9).
	const TIERS: Record<ChainTier, string> = {
		magisterial: 'Chaque maillon est un renvoi du Catéchisme lui-même.',
		mixed: 'Maillons mêlant renvois du Catéchisme et rapprochements par l’Écriture.',
		scriptural: 'Chaîne rapprochée par l’Écriture seule.'
	};
</script>

<svelte:head>
	<title>{data.chain.title} — Chaînes du Catéchisme</title>
	<meta name="description" content={data.chain.description} />
</svelte:head>

<div class="page">
	<nav class="crumb"><a href="/chaines">Chaînes</a></nav>
	<h1>{data.chain.title}</h1>
	<p class="desc">{data.chain.description}</p>
	<p class="tier">{TIERS[data.chain.tier]}</p>

	<ChainWalk steps={data.chain.steps} />

	<p class="attribution">
		Rapprochements bibliques établis à partir d'un jeu de renvois catholique fourni par son auteur.
	</p>
</div>

<style>
	.page { max-width: 44rem; margin: 0 auto; padding: 2rem 1rem 4rem; }
	.crumb { font-size: 0.85rem; margin-bottom: 1rem; }
	.desc { line-height: 1.7; }
	.tier { color: var(--color-muted); font-size: 0.85rem; margin-bottom: 2rem; }
	.attribution { margin-top: 3rem; color: var(--color-muted); font-size: 0.8rem; }
</style>
```

```ts
// src/routes/chaines/c/[cluster]/+page.ts
import { error } from '@sveltejs/kit';
import { loadChainsIndex } from '$lib/data/loaders';
import type { PageLoad } from './$types';

export const prerender = true;

export const load: PageLoad = async ({ fetch, params }) => {
	const idx = await loadChainsIndex(fetch);
	const cluster = idx.clusters.find((c) => c.id === params.cluster);
	if (!cluster) throw error(404, `Grappe inconnue : ${params.cluster}`);
	return {
		cluster,
		chains: idx.chains
			.filter((c) => c.cluster === cluster.id)
			.sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }))
	};
};
```

```svelte
<!-- src/routes/chaines/c/[cluster]/+page.svelte -->
<script lang="ts">
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
</script>

<svelte:head><title>{data.cluster.id} — Chaînes du Catéchisme</title></svelte:head>

<div class="page">
	<nav class="crumb"><a href="/chaines">Chaînes</a></nav>
	<h1>{data.cluster.id}</h1>
	<ul role="list">
		{#each data.chains as c (c.slug)}
			<li>
				<a class="chain-card" href="/chaines/{c.slug}">
					<strong>{c.title}</strong>
					<span class="desc">{c.description}</span>
				</a>
			</li>
		{/each}
	</ul>
</div>

<style>
	.page { max-width: 48rem; margin: 0 auto; padding: 2rem 1rem; }
	.crumb { font-size: 0.85rem; margin-bottom: 1rem; }
	ul { list-style: none; padding: 0; display: grid; gap: 0.5rem; }
	.chain-card { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.85rem; border: 1px solid var(--color-border); border-radius: 6px; text-decoration: none; color: var(--color-fg); }
	.chain-card:hover { border-color: var(--color-accent); }
	.desc { color: var(--color-muted); font-size: 0.9rem; }
</style>
```

- [ ] **Step 5: Run the e2e tests**

Run: `npx playwright test tests/e2e/chaines.test.ts`
Expected: PASS. The walk-order test self-skips while no chains are approved; the two 404 tests must pass regardless — they are what proves the review tool never ships.

- [ ] **Step 6: Type-check and lint**

Run: `npm run check && npm run lint`
Expected: zero errors.

- [ ] **Step 7: Commit**

```bash
git add src/lib/components/chains src/routes/chaines tests/e2e/chaines.test.ts
git commit -m "feat(chains): the /chaines section

Four prerendered routes on the glossary's shape. The chain page renders in
walk order with the link that carried the reader into each step; the
provenance rank is displayed and never filters."
```

---

## Task 11: Study panel tab

**Files:**
- Create: `src/lib/components/panels/TabChains.svelte`
- Modify: `src/lib/stores/studyPanel.ts`, `src/lib/components/panels/StudyPanel.svelte`
- Test: `tests/e2e/chaines-panel.test.ts`

**Interfaces:**
- Consumes: `loadChainsByParagraph`, `loadChainsIndex` (Task 9).
- Produces: the `'chains'` member of `PanelTab`.

- [ ] **Step 1: Write the failing e2e test**

```ts
// tests/e2e/chaines-panel.test.ts
import { test, expect } from '@playwright/test';

test.describe('Chaînes tab', () => {
	test('a paragraph on a chain offers the tab and links into the section', async ({ page, request }) => {
		const byParagraph = await (await request.get('/data/cec/chains/by-paragraph.json')).json();
		const covered = Object.keys(byParagraph);
		test.skip(covered.length === 0, 'no chains approved yet');

		await page.goto(`/cec/${covered[0]}`);
		await page.locator('article.ccc-paragraph').first().click();
		await page.getByRole('tab', { name: 'Renvois' }).click();
		await page.getByRole('tab', { name: 'Chaînes' }).click();

		const link = page.locator('a.chain-ref').first();
		await expect(link).toBeVisible();
		await link.click();
		await expect(page).toHaveURL(/\/chaines\//);
	});

	test('a paragraph on no chain does not offer the tab', async ({ page, request }) => {
		const byParagraph = await (await request.get('/data/cec/chains/by-paragraph.json')).json();
		let uncovered = 0;
		for (let n = 1; n <= 2865; n++) {
			if (!byParagraph[String(n)]) { uncovered = n; break; }
		}
		expect(uncovered).toBeGreaterThan(0);

		await page.goto(`/cec/${uncovered}`);
		await page.locator('article.ccc-paragraph').first().click();
		await page.getByRole('tab', { name: 'Renvois' }).click();
		await expect(page.getByRole('tab', { name: 'Chaînes' })).toHaveCount(0);
	});
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx playwright test tests/e2e/chaines-panel.test.ts`
Expected: FAIL — no `Chaînes` tab.

- [ ] **Step 3: Extend the PanelTab type**

In `src/lib/stores/studyPanel.ts`, add `'chains'` to the union after `'themes'`:

```ts
	| 'themes'
	| 'chains'
```

- [ ] **Step 4: Write the tab**

```svelte
<!-- src/lib/components/panels/TabChains.svelte -->
<script lang="ts">
	import { studyPanel } from '$lib/stores/studyPanel';
	import { loadChainsByParagraph, loadChainsIndex } from '$lib/data/loaders';
	import type { ChainRef } from '$lib/data/types';

	type Row = ChainRef & { title: string };

	let rows: Row[] = $state([]);
	let loading = $state(false);

	// This tab renders no chain content of its own — it is a pointer into
	// /chaines, so it cannot drift from the section (spec §9).
	$effect(() => {
		const ctx = $studyPanel.context;
		if (ctx?.kind !== 'paragraph') return;
		const n = ctx.paragraph;
		loading = true;
		rows = [];
		void (async () => {
			const [byParagraph, index] = await Promise.all([
				loadChainsByParagraph(),
				loadChainsIndex()
			]);
			const titles = new Map(index.chains.map((c) => [c.slug, c.title]));
			rows = (byParagraph[n] ?? []).map((r) => ({ ...r, title: titles.get(r.slug) ?? r.slug }));
			loading = false;
		})();
	});
</script>

{#if loading}
	<p class="text-muted text-sm italic">Chargement…</p>
{:else if rows.length === 0}
	<p class="text-muted text-sm italic">Ce paragraphe n'appartient à aucune chaîne.</p>
{:else}
	<p class="text-muted text-xs mb-3 font-ui">
		{rows.length}
		{rows.length === 1 ? 'chaîne' : 'chaînes'}
	</p>
	<ul role="list" class="chain-list">
		{#each rows as row (row.slug)}
			<li>
				<a class="chain-ref" href="/chaines/{row.slug}">
					<span class="chain-title">{row.title}</span>
					<span class="chain-pos">{row.position}/{row.length}</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.chain-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
	.chain-ref {
		display: flex; justify-content: space-between; align-items: center; gap: 8px;
		padding: 10px 12px; border: 1px solid var(--color-border); border-radius: 6px;
		background: color-mix(in srgb, var(--color-panel) 96%, var(--color-fg) 4%);
		color: var(--color-fg); text-decoration: none;
		transition: border-color 120ms ease, color 120ms ease;
	}
	.chain-ref:hover { border-color: var(--color-accent); color: var(--color-accent); }
	.chain-title { font-family: var(--font-ui); font-size: 13px; line-height: 1.25; }
	.chain-pos {
		font-family: var(--font-ui); font-size: 11px; font-variant-numeric: tabular-nums;
		color: var(--color-muted); flex: none;
	}
</style>
```

- [ ] **Step 5: Wire it into StudyPanel**

Four edits to `src/lib/components/panels/StudyPanel.svelte`:

1. Add to the loader import list (around line 18): `loadChainsByParagraph,`
2. Import the component beside `TabThemes` (line 47): `import TabChains from './TabChains.svelte';`
3. Add the state and populate it in the same effect that sets `hasThemes` (near line 139). Declare beside `hasThemes` at line 82:

```ts
	let hasChains: boolean = $state(false);
```

Reset it wherever `hasThemes = false` is reset (lines 101 and 114), and populate it next to line 139:

```ts
			const chainsMap = await loadChainsByParagraph();
			hasChains = (chainsMap[paragraphNum]?.length ?? 0) > 0;
```

4. Add the tab to the `g-renvois` group, after `cdse-citers` (line 219):

```ts
		if (optimistic || hasChains) ren.push({ id: 'chains', label: 'Chaînes' });
```

and the body, after the `themes` branch (line 478):

```svelte
						{:else if $studyPanel.activeTab === 'chains' && $studyPanel.context?.kind === 'paragraph'}
							<TabChains />
```

- [ ] **Step 6: Run the tests**

Run: `npx playwright test tests/e2e/chaines-panel.test.ts`
Expected: PASS. The first test self-skips until chains are approved; the second must pass now — roughly five paragraphs in six are on no chain, which is expected and must read as normal rather than as breakage.

- [ ] **Step 7: Full suite, type check, lint**

```bash
npm run check && npm run lint && npx vitest run && npx playwright test
```
Expected: all green.

- [ ] **Step 8: Commit**

```bash
git add src/lib/components/panels/TabChains.svelte src/lib/stores/studyPanel.ts \
        src/lib/components/panels/StudyPanel.svelte tests/e2e/chaines-panel.test.ts
git commit -m "feat(chains): Chaînes sub-tab in the study panel

A sixth child of the Renvois group. It renders pointers only, never chain
content, so it cannot drift from /chaines. Absent on paragraphs that are
on no chain — about five in six, which is normal."
```

---

## Spec coverage

| Spec section | Task |
| --- | --- |
| §2.1 `Sg` trap and the 67-sigla table | 1 |
| §2 three signals | 2, 3 |
| §3.1 weighted graph, sponge cap | 3 |
| §3.2 selection then ordering, lexicographic objective | 4, 5 |
| §3.3 parameters | 5 |
| §3.4 provenance tiers as labels | 5, 10 |
| §4 titles from member text, never the theme | 6 |
| §5 freeze, loud failure on a missing dataset | 2, 6, 7 |
| §5.1 frozen id and slug | 7 |
| §6 review route | 7 |
| §7 section, §7.1 cluster at review, §7.2 chain page | 7, 10 |
| §8 three artifacts | 8, 9 |
| §9 panel adapter | 11 |
| §10 unit and e2e tests | every task |
| §11 v1 perimeter | 1–11 |
| §12 phase 2 | out of scope by decision 10 |
| §14 attribution wording | blocked on the friar; placeholder line in Task 10, Step 4 |

**One spec requirement left deliberately open:** §14's exact attribution wording and licence terms. Task 10 ships a neutral placeholder line on the chain page. It must be replaced with the agreed wording before the section goes public — it is the only blocking item in the spec.
