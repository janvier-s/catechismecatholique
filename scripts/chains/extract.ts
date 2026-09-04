#!/usr/bin/env tsx
// scripts/chains/extract.ts
//
// Offline chain extraction. NEVER runs at build time (spec décision 8) —
// prepare-data.ts reads only the frozen chains.json.
//
//   CROSSREFS_SOURCE_DIR=/path/to/cross-refs-full npm run chains:extract
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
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
	for (const file of readdirSync(dir)
		.filter((f) => f.endsWith('.json'))
		.sort()) {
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
		JSON.stringify(
			{ generatedAt: new Date().toISOString(), params: PARAMS, candidates },
			null,
			'\t'
		)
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
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	void main();
}
