import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	compilerOptions: {
		runes: true
	},
	kit: {
		adapter: adapter({
			// Cloudflare Pages enforces ≤100 routing rules and ≤100 chars per
			// rule. Instead of `include: ['/*']` (which routes every prerendered
			// HTML page and 404 through the Pages Function), allowlist only the
			// dynamic/SSR route prefixes and exclude prerendered subpages nested
			// under them. All static assets, prerendered pages, `_redirects`
			// rules (/ccc/*, /denzinger/*, /compendium/annexe), and unknown 404s
			// are then served directly by Pages at 0 Function invocations.
			routes: {
				include: [
					'/',
					'/api/*',
					'/bible',
					'/bible/*',
					'/calendrier-liturgique',
					'/calendrier-liturgique/*',
					'/cec',
					'/cec/*',
					'/cic/c/*',
					'/cic/1983/c/*',
					'/cic/1917/c/*',
					'/compendium/q/*',
					'/demo',
					'/demo/*',
					'/doctrine-sociale/p/*',
					'/enchiridion/n/*',
					'/glossaire',
					'/glossaire/*',
					'/grand-catechisme/*',
					'/petit-catechisme/*',
					'/pgmr/p/*',
					'/pius-x-grand/*',
					'/recherche',
					'/recherche/*',
					'/trente',
					'/trente/*'
				],
				exclude: [
					'/api/__data.json',
					'/cec/panorama',
					'/cec/panorama/*',
					'/grand-catechisme/sommaire',
					'/grand-catechisme/sommaire/*',
					'/petit-catechisme/sommaire',
					'/petit-catechisme/sommaire/*',
					'/petit-catechisme/annee-liturgique',
					'/petit-catechisme/annee-liturgique/*',
					'/petit-catechisme/educateurs',
					'/petit-catechisme/educateurs/*',
					'/petit-catechisme/histoire-revelation',
					'/petit-catechisme/histoire-revelation/*'
				]
			}
		}),
		inlineStyleThreshold: 2048,
		// Prerender resolves page.url.origin against this URL, so canonical
		// and og:url tags emitted from the layout point at the live host
		// instead of the "https://sveltekit-prerender/" placeholder.
		prerender: {
			origin: 'https://catechismecatholique.fr',
			// Some imported corpora (PGMR, Vatican II) contain footnote hrefs
			// inherited from vatican.va that point at `/archive/…`,
			// `/holy_father/…`, `/roman_curia/…`. The prerender crawler treats
			// these as same-origin and 404s. Silently ignore those prefixes —
			// any real same-origin miss still fails the build.
			handleHttpError: ({ path, referrer, message }) => {
				if (
					path.startsWith('/archive/') ||
					path.startsWith('/holy_father/') ||
					path.startsWith('/roman_curia/')
				) {
					return;
				}
				throw new Error(`${path} (referrer: ${referrer ?? 'unknown'}): ${message}`);
			}
		},
		// Emit a per-page <meta http-equiv="Content-Security-Policy"> with
		// auto-generated hashes for SvelteKit's inline hydration scripts.
		// Layered on top of the HTTP CSP in _headers, this lets the meta
		// policy be tighter (no 'unsafe-inline' in script-src) while the
		// HTTP header keeps a permissive baseline that works on every asset.
		csp: {
			mode: 'auto',
			directives: {
				'default-src': ['self'],
				'script-src': ['self', 'static.cloudflareinsights.com'],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'https://i.ytimg.com', 'https://*.ytimg.com'],
				'font-src': ['self'],
				'connect-src': ['self', 'cloudflareinsights.com', 'https://audio.catechismecatholique.fr'],
				'media-src': ['self', 'https://audio.catechismecatholique.fr'],
				'frame-src': ['https://www.youtube-nocookie.com'],
				'base-uri': ['self'],
				'form-action': ['self'],
				'object-src': ['none']
			}
		},
		alias: {
			$lib: 'src/lib',
			$data: 'static/data'
		}
	}
};

export default config;
