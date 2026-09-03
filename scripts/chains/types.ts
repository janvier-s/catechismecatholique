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
