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

// Dataset filename stem (e.g. `01-Genesis.json` → `01-Genesis`) → its book code.
// Keys must stay in sync with the numbered dataset directory listing.
export const DATASET_FILE_TO_CODE: Record<string, string> = {
	'01-Genesis': 'Gen',
	'02-Exodus': 'Ex',
	'03-Leviticus': 'Lev',
	'04-Numbers': 'Nm',
	'05-Deuteronomy': 'Dt',
	'06-Joshua': 'Jos',
	'07-Judges': 'Jgs',
	'08-Ruth': 'Ru',
	'09-1_Samuel': '1Sm',
	'10-2_Samuel': '2Sm',
	'11-1_Kings': '1Kgs',
	'12-2_Kings': '2Kgs',
	'13-1_Chronicles': '1Chr',
	'14-2_Chronicles': '2Chr',
	'15-Ezra': 'Ezr',
	'16-Nehemiah': 'Neh',
	'17-Tobit': 'Tb',
	'18-Judith': 'Jdt',
	'19-Esther': 'Est',
	'20-1_Maccabees': '1Mc',
	'21-2_Maccabees': '2Mc',
	'22-Job': 'Jb',
	'23-Psalms': 'Ps',
	'24-Proverbs': 'Prv',
	'25-Ecclesiastes': 'Ecc',
	'26-SongOfSongs': 'Sg',
	'27-Wisdom': 'Wis',
	'28-Sirach': 'Sir',
	'29-Isaiah': 'Is',
	'30-Jeremiah': 'Jer',
	'31-Lamentations': 'Lam',
	'32-Baruch': 'Bar',
	'33-Ezekiel': 'Ez',
	'34-Daniel': 'Dn',
	'35-Hosea': 'Hos',
	'36-Joel': 'Jl',
	'37-Amos': 'Am',
	'38-Obadiah': 'Ob',
	'39-Jonah': 'Jon',
	'40-Micah': 'Mi',
	'41-Nahum': 'Na',
	'42-Habakkuk': 'Hb',
	'43-Zephaniah': 'Zep',
	'44-Haggai': 'Hg',
	'45-Zechariah': 'Zec',
	'46-Malachi': 'Mal',
	'47-Matthew': 'Mt',
	'48-Mark': 'Mk',
	'49-Luke': 'Lk',
	'50-John': 'Jn',
	'51-Acts': 'Acts',
	'52-Romans': 'Rom',
	'53-1_Corinthians': '1Cor',
	'54-2_Corinthians': '2Cor',
	'55-Galatians': 'Gal',
	'56-Ephesians': 'Eph',
	'57-Philippians': 'Phil',
	'58-Colossians': 'Col',
	'59-1_Thessalonians': '1Thes',
	'60-2_Thessalonians': '2Thes',
	'61-1_Timothy': '1Tim',
	'62-2_Timothy': '2Tim',
	'63-Titus': 'Ti',
	'64-Philemon': 'Phlm',
	'65-Hebrews': 'Heb',
	'66-James': 'Jas',
	'67-1_Peter': '1Pt',
	'68-2_Peter': '2Pt',
	'69-1_John': '1Jn',
	'70-2_John': '2Jn',
	'71-3_John': '3Jn',
	'72-Jude': 'Jd',
	'73-Revelation': 'Rev'
};

/** Look up a French sigle, tolerating irregular internal whitespace. */
export function frToDataset(sigle: string): string | null {
	const key = sigle.replace(/\s+/g, ' ').trim();
	return FR_TO_DATASET[key] ?? null;
}
