/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true" />
/// <reference lib="esnext" />
/// <reference lib="webworker" />

// Service worker · offline reading for the catechism + bible.
//
// Strategies:
// - build assets (/_app/immutable/*) + /theme-init.js: pre-cached on install
//   (build assets served cache-first; /theme-init.js served network-first so a
//   stale copy never re-introduces a theme/layout flash).
// - /data/* and /fonts/*: cache-first, populated lazily on visit. Never
//   pre-cached on install — static/data/ has >13k JSON shards, and fetching
//   every shard + prerendered page on install multiplied each new visitor or
//   headless crawler into ~14.8k requests and hundreds of Pages Function hits.
// - static shell assets (/img/*, icons, manifest): network-first, lazy cache.
// - HTML pages (prerendered and dynamic): network-first, fall back to cache,
//   then to the cached homepage.

import { build, version } from '$service-worker';

declare const self: ServiceWorkerGlobalScope;

const CACHE_VERSION = `app-${version}`;
// Bumped to v2: the Compendium data + /cec rename invalidated the previous
// data shape. Tie to the build version so future schema changes bust the
// cache automatically without requiring a manual bump here.
const DATA_CACHE = `data-${version}`;
const FONT_CACHE = 'fonts-v1';

// Minimal app shell pre-cached on install: content-hashed build assets plus
// the pre-paint theme script (all static assets, 0 Pages Function invocations).
const APP_SHELL = [...new Set([...build, '/theme-init.js'])];
// Content-hashed build output · a cached copy can never be wrong.
const IMMUTABLE = new Set(build);
// Stable-URL static assets · network-first so fixes reach browsers immediately,
// without falling back to HTML if offline.
const SHELL_STATIC = new Set([
	'/theme-init.js',
	'/site.webmanifest',
	'/favicon.ico',
	'/favicon.svg',
	'/favicon-96x96.png',
	'/apple-touch-icon.png',
	'/web-app-manifest-192x192.png',
	'/web-app-manifest-512x512.png'
]);

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE_VERSION);
			await cache.addAll(APP_SHELL);
			// Activate immediately so the next navigation uses this version.
			await self.skipWaiting();
		})()
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			// Drop old app-shell versions; keep data and font caches across
			// deploys (their entries are content-addressed by URL and stable).
			const keep = new Set([CACHE_VERSION, DATA_CACHE, FONT_CACHE]);
			const names = await caches.keys();
			await Promise.all(names.filter((n) => !keep.has(n)).map((n) => caches.delete(n)));
			await self.clients.claim();
		})()
	);
});

self.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;

	const url = new URL(req.url);

	// Only handle same-origin requests; let the network handle the rest
	// (e.g. Cloudflare Web Analytics beacons, external links).
	if (url.origin !== self.location.origin) return;

	// /api/search is dynamic; don't intercept (Cloudflare edge cache handles it).
	if (url.pathname.startsWith('/api/')) return;

	// /data/* · immutable text, cache-first (lazy).
	if (url.pathname.startsWith('/data/')) {
		event.respondWith(cacheFirst(req, DATA_CACHE));
		return;
	}

	// /fonts/* · versioned long-cache assets (lazy).
	if (url.pathname.startsWith('/fonts/')) {
		event.respondWith(cacheFirst(req, FONT_CACHE));
		return;
	}

	// Content-hashed build output · cache-first.
	if (IMMUTABLE.has(url.pathname)) {
		event.respondWith(cacheFirst(req, CACHE_VERSION));
		return;
	}

	// Static shell files and images · network-first so updated copies are picked
	// up on the next load, falling back to cache when offline (never HTML).
	if (SHELL_STATIC.has(url.pathname) || url.pathname.startsWith('/img/')) {
		event.respondWith(networkFirst(req, CACHE_VERSION));
		return;
	}

	// HTML / navigations · network-first, cache as backup, fall back to "/".
	if (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')) {
		event.respondWith(networkFirstWithFallback(req));
		return;
	}

	// Anything else · pass through.
});

async function cacheFirst(req: Request, cacheName: string): Promise<Response> {
	const cache = await caches.open(cacheName);
	const cached = await cache.match(req);
	if (cached) return cached;
	const res = await fetch(req);
	if (res.ok) cache.put(req, res.clone());
	return res;
}

/**
 * Network-first for a single asset. Distinct from networkFirstWithFallback:
 * that one falls back to the cached homepage, which is right for a navigation
 * but would hand back HTML for a missing script or icon.
 */
async function networkFirst(req: Request, cacheName: string): Promise<Response> {
	const cache = await caches.open(cacheName);
	try {
		const res = await fetch(req);
		if (res.ok) cache.put(req, res.clone());
		return res;
	} catch {
		const cached = await cache.match(req);
		if (cached) return cached;
		throw new Error(`offline and not cached: ${req.url}`);
	}
}

async function networkFirstWithFallback(req: Request): Promise<Response> {
	const cache = await caches.open(CACHE_VERSION);
	try {
		const res = await fetch(req);
		if (res.ok) cache.put(req, res.clone());
		return res;
	} catch {
		const cached = await cache.match(req);
		if (cached) return cached;
		const home = await cache.match('/');
		if (home) return home;
		return new Response('Hors connexion', { status: 503, statusText: 'Service Unavailable' });
	}
}
