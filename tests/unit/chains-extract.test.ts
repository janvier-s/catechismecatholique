import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import type Anthropic from '@anthropic-ai/sdk';
import { loadCorpus, loadThemes } from '../../scripts/chains/extract.ts';
import { buildGraph } from '../../scripts/chains/graph.ts';
import { tierOf } from '../../scripts/chains/select.ts';
import { generateTitles } from '../../scripts/chains/titles.ts';
import type { Candidate } from '../../scripts/chains/types.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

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

// Regression, against the real corpus rather than a fixture: the first
// published candidate (theme eucharistie) walks 645 -> 1094 -> 1347 -> 1329
// on edges [71, 155, 155] and was labelled "magisterial", i.e. "every link
// here is a cross-reference of the Catechism itself". None of its three
// steps is a cross-ref; the weights are shared and linked verses.
describe('the eucharistie chain against the shipped paragraph data', () => {
	it('carries no CEC cross-ref between its consecutive members', () => {
		const path = [645, 1094, 1347, 1329];
		const { paragraphs } = loadCorpus(join(ROOT, 'static/data/cec/paragraphs'));
		const subset = new Map(path.map((n) => [n, paragraphs.get(n)!]));
		const g = buildGraph({ paragraphs: subset, crossRefIndex: new Map() });

		const steps = path.slice(1).map((n, i) => g.kinds(path[i]!, n));
		expect(steps.some((s) => s.has('cross-ref'))).toBe(false);
		expect(tierOf(steps)).toBe('scriptural');
	});
});

// CEC 1094 cites two renvois, 128 and 130. The source writes them as one
// marker, "128-130", where the hyphen is a separator and not a range: prepare
// splits them (see fix(cec): split paired cross-refs), so the chain graph must
// link 1094 to exactly those two paragraphs and never to 129.
describe('a paired cross-ref against the shipped paragraph data', () => {
	it('links CEC 1094 to 128 and 130 only', () => {
		const { paragraphs } = loadCorpus(join(ROOT, 'static/data/cec/paragraphs'));
		expect(paragraphs.get(1094)!.cross_refs).toEqual(['128', '130']);

		const subset = new Map([1094, 128, 129, 130].map((n) => [n, paragraphs.get(n)!]));
		const g = buildGraph({ paragraphs: subset, crossRefIndex: new Map() });

		for (const n of [128, 130]) expect([...g.kinds(1094, n)]).toContain('cross-ref');
		expect([...g.kinds(1094, 129)]).not.toContain('cross-ref');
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

// No network: every case drives `generateTitles` through a stub standing in
// for the SDK client, so the suite never reaches api.anthropic.com.
function candidate(path: number[], themeName: string): Candidate {
	return {
		themeSlug: 'createur',
		themeName,
		path,
		edges: path.slice(1).map(() => 6),
		minEdge: 6,
		meanEdge: 6,
		tier: 'magisterial'
	};
}

interface StubMessage {
	stop_reason: string;
	stop_details?: { explanation: string };
	content: { type: string; text?: string }[];
}

function stubClient(reply: (prompt: string) => StubMessage): {
	client: Anthropic;
	prompts: string[];
} {
	const prompts: string[] = [];
	const client = {
		messages: {
			create: async (params: { messages: { content: string }[] }) => {
				const prompt = params.messages[0]!.content;
				prompts.push(prompt);
				return reply(prompt);
			}
		}
	} as unknown as Anthropic;
	return { client, prompts };
}

const okReply = (title: string, description: string): StubMessage => ({
	stop_reason: 'end_turn',
	content: [{ type: 'text', text: `{"title": "${title}", "description": "${description}"}` }]
});

describe('generateTitles', () => {
	it('fills title and description from the model reply, keeping input order', async () => {
		const texts = new Map([
			[1, 'La bénédiction'],
			[2, 'Le signe sacramentel'],
			[3, 'Eucharistie'],
			[4, "L'action de grâce"]
		]);
		const { client } = stubClient((prompt) =>
			okReply(
				prompt.includes('§3') && prompt.includes('§4') ? 'Deuxième' : 'Première',
				'Une phrase.'
			)
		);

		const out = await generateTitles(
			[candidate([1, 2], 'Créateur'), candidate([3, 4], 'Créateur')],
			texts,
			client
		);

		expect(out.map((c) => c.title)).toEqual(['Première', 'Deuxième']);
		expect(out[0]!.description).toBe('Une phrase.');
	});

	// Spec §4: the extraction theme is scaffolding for the search and
	// repeatedly fails to describe the chain, so it must not reach the model.
	it('never puts the extraction theme in the prompt', async () => {
		const { client, prompts } = stubClient(() => okReply('Un titre', 'Une phrase.'));

		await generateTitles(
			[candidate([1, 2], 'Créateur')],
			new Map([
				[1, 'La bénédiction'],
				[2, 'Le signe sacramentel']
			]),
			client
		);

		expect(prompts).toHaveLength(1);
		expect(prompts[0]).not.toContain('Créateur');
		expect(prompts[0]).toContain('La bénédiction');
	});

	it('tolerates prose around the JSON object', async () => {
		const { client } = stubClient(() => ({
			stop_reason: 'end_turn',
			content: [
				{ type: 'text', text: 'Voici :\n{"title": "Un titre", "description": "Une phrase."}\n' }
			]
		}));

		const out = await generateTitles([candidate([1, 2], 'Créateur')], new Map(), client);
		expect(out[0]!.title).toBe('Un titre');
	});

	it('throws on a refusal rather than writing an empty title', async () => {
		const { client } = stubClient(() => ({
			stop_reason: 'refusal',
			stop_details: { explanation: 'policy' },
			content: []
		}));

		await expect(
			generateTitles([candidate([1, 2], 'Créateur')], new Map(), client)
		).rejects.toThrow(/Titling refused: policy/);
	});

	it('throws when the reply is truncated at max_tokens', async () => {
		const { client } = stubClient(() => ({
			stop_reason: 'max_tokens',
			content: [{ type: 'text', text: '{"title": "Un tit' }]
		}));

		await expect(
			generateTitles([candidate([1, 2], 'Créateur')], new Map(), client)
		).rejects.toThrow(/max_tokens/);
	});

	it('throws when the reply carries no JSON object', async () => {
		const { client } = stubClient(() => ({
			stop_reason: 'end_turn',
			content: [{ type: 'text', text: 'Je ne peux pas.' }]
		}));

		await expect(
			generateTitles([candidate([1, 2], 'Créateur')], new Map(), client)
		).rejects.toThrow(/Unparseable title response/);
	});
});
