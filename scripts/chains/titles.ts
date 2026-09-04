// scripts/chains/titles.ts
//
// Generates a French title and one-sentence description per chain from the
// member paragraph text.
//
// The extraction theme is deliberately NOT passed to the model (spec §4):
// it is scaffolding for the search, and repeatedly it does not describe
// what the resulting chain is actually about. Register follows the existing
// commentary in static/data/cec/ai/.
import Anthropic from '@anthropic-ai/sdk';
import type { Candidate } from './types.ts';

const MODEL = 'claude-opus-5';
const CONCURRENCY = 4;
const EXCERPT = 600;
// Naming a chain is a short, well-specified task: adaptive thinking stays on
// (it is the Opus 5 default) but at the lowest effort, which is where the
// skill puts simple per-item work. `max_tokens` still has to cover the
// thinking tokens, not just the two sentences that come out.
const MAX_TOKENS = 4096;
const EFFORT = 'low';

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

/** Zero-arg construction resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or an
 * `ant auth login` profile — an unset key is not the same as no credentials. */
function defaultClient(): Anthropic {
	try {
		return new Anthropic();
	} catch (cause) {
		throw new Error(
			'No Anthropic credentials. Set ANTHROPIC_API_KEY (or run `ant auth login`), ' +
				'or pass SKIP_TITLES=true to extract without titles.',
			{ cause }
		);
	}
}

export async function generateTitles(
	candidates: Candidate[],
	texts: Map<number, string>,
	client?: Anthropic
): Promise<Candidate[]> {
	const api = client ?? defaultClient();

	// Results are written back by index, so the output order is the input
	// order whatever sequence the workers happen to finish in.
	const out = [...candidates];
	let cursor = 0;
	async function worker(): Promise<void> {
		while (cursor < out.length) {
			const i = cursor++;
			const c = out[i]!;
			const { title, description } = await callModel(promptFor(c, texts), api);
			out[i] = { ...c, title, description };
			// Carriage-return progress only where it can be overwritten; in a
			// pipe or a test runner it would just be noise.
			if (process.stdout.isTTY) process.stdout.write(`\r  titles ${i + 1}/${out.length}`);
		}
	}
	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
	if (process.stdout.isTTY) process.stdout.write('\n');
	return out;
}

async function callModel(
	prompt: string,
	api: Anthropic
): Promise<{ title: string; description: string }> {
	const message = await api.messages.create({
		model: MODEL,
		max_tokens: MAX_TOKENS,
		output_config: { effort: EFFORT },
		messages: [{ role: 'user', content: prompt }]
	});

	// A refusal is a 200 with no usable text, so it has to be read off
	// `stop_reason` rather than caught. A truncated answer is likewise not an
	// error — it just yields unparseable JSON — so name it here.
	if (message.stop_reason === 'refusal') {
		throw new Error(`Titling refused: ${message.stop_details?.explanation ?? 'no explanation'}`);
	}
	if (message.stop_reason === 'max_tokens') {
		throw new Error(`Titling hit max_tokens (${MAX_TOKENS}) before finishing`);
	}

	const text = message.content
		.filter((b) => b.type === 'text')
		.map((b) => b.text)
		.join('');
	const match = /\{[\s\S]*\}/.exec(text);
	if (!match) throw new Error(`Unparseable title response: ${text.slice(0, 200)}`);
	const parsed = JSON.parse(match[0]) as { title?: unknown; description?: unknown };
	if (typeof parsed.title !== 'string' || typeof parsed.description !== 'string') {
		throw new Error(`Title response missing title/description: ${match[0].slice(0, 200)}`);
	}
	return { title: parsed.title, description: parsed.description };
}
