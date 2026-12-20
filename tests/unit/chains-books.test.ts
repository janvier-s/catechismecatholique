import { describe, it, expect } from 'vitest';
import {
	FR_TO_DATASET,
	DATASET_FILE_TO_CODE,
	frToDataset
} from '../../scripts/chains/book-codes.ts';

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

	it('covers 68 French sigla', () => {
		expect(Object.keys(FR_TO_DATASET)).toHaveLength(68);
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
