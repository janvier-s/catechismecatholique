/**
 * Permanent redirects for legacy slugs that Google still crawls from older
 * sitemaps and inbound links (see GSC "Not found (404)"). These paths are
 * handled by the SvelteKit Worker, so _redirects does not apply to them.
 * Every target was verified against the live site.
 */
export const LEGACY_REDIRECTS: Record<string, string> = {
	'/cec/1-profession-de-la-foi/2-profession-de-la-foi/2-je-crois-en-jesus-christ-le/7-dou-il-viendra-juger-les':
		'/cec/1-profession-de-la-foi/2-profession-de-la-foi/2-je-crois-en-jesus-christ',
	'/cec/2-celebration-du-mystere/1-leconomie-sacramentelle/1-mystere-pascal-dans-le-temps/2-mystere-pascal-dans-les':
		'/cec/2-celebration-du-mystere/1-leconomie-sacramentelle/1-mystere-pascal-dans-le-temps',
	'/cec/2-celebration-du-mystere/1-leconomie-sacramentelle/2-celebration-sacramentelle-du/2-diversite-liturgique-et-unite':
		'/cec/2-celebration-du-mystere/1-leconomie-sacramentelle/2-celebration-sacramentelle',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/1-dignite-de-la-personne-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/1-dignite-de-la-personne-humaine/1-homme-image-de-dieu':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/1-dignite-de-la-personne-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/1-dignite-de-la-personne-humaine/2-notre-vocation-a-la-beatitude':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/1-dignite-de-la-personne-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/1-dignite-de-la-personne-humaine/3-liberte-de-lhomme':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/1-dignite-de-la-personne-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/1-dignite-de-la-personne-humaine/4-moralite-des-actes-humains':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/1-dignite-de-la-personne-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/1-dignite-de-la-personne-humaine/5-moralite-des-passions':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/1-dignite-de-la-personne-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/2-communaute-humaine/1-personne-et-la-societe':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/2-communaute-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/2-communaute-humaine/2-participation-a-la-vie-sociale':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/2-communaute-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/2-communaute-humaine/3-justice-sociale':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/2-communaute-humaine',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/3-salut-de-dieu-la-loi-et-la/1-loi-morale':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/3-salut-de-dieu-la-loi',
	'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie-dans/3-salut-de-dieu-la-loi-et-la/2-grace-et-justification':
		'/cec/3-vie-dans-le-christ/1-vocation-de-lhomme-la-vie/3-salut-de-dieu-la-loi',
	'/cec/3-vie-dans-le-christ/2-dix-commandements/1-tu-aimeras-le-seigneur-ton/1-premier-commandement':
		'/cec/3-vie-dans-le-christ/2-dix-commandements/1-tu-aimeras-le-seigneur',
	'/cec/3-vie-dans-le-christ/2-dix-commandements/1-tu-aimeras-le-seigneur-ton/3-troisieme-commandement':
		'/cec/3-vie-dans-le-christ/2-dix-commandements/1-tu-aimeras-le-seigneur',
	'/cec/3-vie-dans-le-christ/2-dix-commandements/2-tu-aimeras-ton-prochain-comme/10-dixieme-commandement':
		'/cec/3-vie-dans-le-christ/2-dix-commandements/2-tu-aimeras-ton-prochain',
	'/cec/3-vie-dans-le-christ/2-dix-commandements/2-tu-aimeras-ton-prochain-comme/4-quatrieme-commandement':
		'/cec/3-vie-dans-le-christ/2-dix-commandements/2-tu-aimeras-ton-prochain',
	'/cec/3-vie-dans-le-christ/2-dix-commandements/2-tu-aimeras-ton-prochain-comme/9-neuvieme-commandement':
		'/cec/3-vie-dans-le-christ/2-dix-commandements/2-tu-aimeras-ton-prochain',
	'/trente/14-sacrements/10-effets-des': '/trente/14-sacrements/10-effets',
	'/trente/14-sacrements/2-explication-du': '/trente/14-sacrements/2-explication',
	'/trente/14-sacrements/4-ce-qui-est': '/trente/14-sacrements/4-ce',
	'/trente/14-sacrements/8-nombre-des': '/trente/14-sacrements/8-nombre',
	'/trente/14-sacrements/9-lauteur-et-du': '/trente/14-sacrements/9-lauteur',
	'/trente/17-sacrement/2-matiere-et': '/trente/17-sacrement/2-matiere',
	'/trente/17-sacrement/4-necessite-de-la': '/trente/17-sacrement/4-necessite',
	'/trente/18-sacrement/2-institution-de': '/trente/18-sacrement/2-institution',
	'/trente/20-continuation/1-vertu-et-des': '/trente/20-continuation/1-vertu',
	'/trente/20-continuation/9-ceremonies-de': '/trente/20-continuation/9-ceremonies',
	'/trente/21-sacrement/4-matiere-et': '/trente/21-sacrement/4-matiere',
	'/trente/21-sacrement/5-effets-du': '/trente/21-sacrement/5-effets',
	'/trente/22-continuation/1-quest-ce-que-la': '/trente/22-continuation/1-quest',
	'/trente/22-continuation/2-qualites-de-la': '/trente/22-continuation/2-qualites',
	'/trente/24-continuation/4-effets-et': '/trente/24-continuation/4-effets',
	'/trente/26-sacrement/4-lordre-est-un': '/trente/26-sacrement/4-lordre',
	'/trente/26-sacrement/9-degres-et': '/trente/26-sacrement/9-degres',
	'/trente/29-premier/3-application-de': '/trente/29-premier/3-application',
	'/trente/29-premier/4-objet-du': '/trente/29-premier/4-objet',
	'/trente/37-neuvieme-et': '/trente/37-neuvieme',
	'/trente/43-quatrieme/4-donnez-nous': '/trente/43-quatrieme/4-donnez',
	'/trente/45-sixieme-demande/3-tentations-de': '/trente/45-sixieme-demande/3-tentations',
	'/trente/46-septieme/5-conclusion-de': '/trente/46-septieme/5-conclusion'
};

/** Also covers concordance URLs for chapters not listed above. */
const CONCORDANCE = /^(\/bible\/[^/]+\/\d+)\/concordance$/;

export function legacyRedirect(pathname: string): string | null {
	return LEGACY_REDIRECTS[pathname] ?? CONCORDANCE.exec(pathname)?.[1] ?? null;
}
