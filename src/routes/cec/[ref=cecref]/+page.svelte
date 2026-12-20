<script lang="ts">
	import ReadableUnit from '$lib/components/cec/ReadableUnit.svelte';
	import NavCard from '$lib/components/ui/NavCard.svelte';
	import { page } from '$app/state';
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();

	const multiLabel = $derived(
		data.kind === 'multi' ? (page.url.searchParams.get('label') ?? null) : null
	);

	/** Where the return link goes. A multi selection is assembled elsewhere, so
	 *  "← Catéchisme" drops the reader at a front door they never came through
	 *  · a caller (e.g. /recherche's "Lire tous les paragraphes") can instead
	 *  point it back at wherever the selection was actually made, via `back` /
	 *  `backLabel`. `back` is restricted to a site-relative path so this can't
	 *  be turned into an open redirect through the URL. */
	const backTo = $derived.by(() => {
		const rawBack = page.url.searchParams.get('back');
		const safeBack =
			rawBack && rawBack.startsWith('/') && !rawBack.startsWith('//') ? rawBack : null;
		if (!safeBack) return { href: '/cec', label: 'au Catéchisme' };
		return { href: safeBack, label: page.url.searchParams.get('backLabel') ?? 'aux résultats' };
	});

	// Prev/next paragraph navigation. For ranges, prev steps back from the
	// first paragraph and next steps forward from the last · so navigation
	// keeps moving linearly through the catechism. Not shown for multi views.
	const prevNum = $derived(
		data.kind === 'paragraph'
			? data.paragraph.number - 1
			: data.kind === 'range'
				? data.from - 1
				: 0
	);
	const nextNum = $derived(
		data.kind === 'paragraph' ? data.paragraph.number + 1 : data.kind === 'range' ? data.to + 1 : 0
	);
	const hasPrev = $derived(data.kind !== 'multi' && prevNum >= 1);
	const hasNext = $derived(data.kind !== 'multi' && nextNum <= 2865);

	// Paragraph to land on when following the "read on" link · the one being
	// read, or the first of a range.
	const anchorNum = $derived(
		data.kind === 'paragraph' ? data.paragraph.number : data.kind === 'range' ? data.from : null
	);

	/** Pick the deepest available level for the "read on" link, shown only
	 *  when the context has no heading of its own (the h2 above already
	 *  covers that case). The link shows the target's own title · no
	 *  "Lire la rubrique complète :" prefix.
	 *
	 *  `anchor` deep-links back to the paragraph you were reading · every
	 *  level renders its paragraphs through ReadableUnit, which carries the
	 *  `p-{n}` id, so the anchor resolves at chapter, article, section and
	 *  part alike. */
	function deepestLevel(
		c: NonNullable<typeof data.context>,
		anchor: number | null
	): {
		title: string;
		href: string;
	} | null {
		if (c.heading) return null;
		const hash = anchor === null ? '' : `#p-${anchor}`;
		if (c.article && c.chapter && c.section) {
			return {
				title: c.article.title,
				href: `/cec/${c.part.slug}/${c.section.slug}/${c.chapter.slug}/${c.article.slug}${hash}`
			};
		}
		if (c.chapter && c.section) {
			return {
				title: c.chapter.title,
				href: `/cec/${c.part.slug}/${c.section.slug}/${c.chapter.slug}${hash}`
			};
		}
		if (c.section) {
			return {
				title: c.section.title,
				href: `/cec/${c.part.slug}/${c.section.slug}${hash}`
			};
		}
		return {
			title: c.part.title,
			href: `/cec/${c.part.slug}${hash}`
		};
	}

	function chapterUrl(c: NonNullable<typeof data.context>): string {
		if (!c.section || !c.chapter) return '';
		return `/cec/${c.part.slug}/${c.section.slug}/${c.chapter.slug}`;
	}
	function fmtRange(r: { from: number; to: number } | undefined): string {
		if (!r) return '';
		return r.from === r.to ? `${r.from}` : `${r.from}–${r.to}`;
	}
	function paraExcerpt(html: string, max = 155): string {
		return (
			html
				.replace(/<[^>]+>/g, ' ')
				.replace(/\s+/g, ' ')
				.trim()
				.slice(0, max)
				.replace(/\s\S+$/, '') // don't cut mid-word
				.trimEnd()
				.replace(/[.,;:]$/, '') + '…'
		);
	}

	/** "CEC 1806" is how people search; the title carries it plus the spelled-out
	 *  "paragraphe" form and a snippet that makes every title unique. */
	const paragraphTitle = $derived(
		data.kind === 'paragraph'
			? `CEC ${data.paragraph.number} : Catéchisme de l'Église Catholique, paragraphe ${data.paragraph.number}, ${paraExcerpt(data.paragraph.text_html, 45)}`
			: ''
	);
	const paragraphDescription = $derived(
		data.kind === 'paragraph'
			? `CEC ${data.paragraph.number} : ${paraExcerpt(data.paragraph.text_html, 130)}`
			: ''
	);

	const relatedRefs = $derived(
		data.kind === 'paragraph'
			? [
					...new Set(
						data.paragraph.cross_refs.map((r) => parseInt(r, 10)).filter((n) => Number.isFinite(n))
					)
				]
			: []
	);

	/** Up to five paragraphs either side, clamped to the deepest enclosing range,
	 *  so every paragraph page links to its neighbours with plain anchors. */
	const nearbyNums = $derived.by(() => {
		if (data.kind !== 'paragraph') return [];
		const c = data.context;
		const r = c?.article?.range ?? c?.chapter?.range ?? c?.section?.range ?? c?.part.range;
		const lo = Math.max(1, r?.from ?? 1, data.paragraph.number - 5);
		const hi = Math.min(2865, r?.to ?? 2865, data.paragraph.number + 5);
		const out: number[] = [];
		for (let n = lo; n <= hi; n++) if (n !== data.paragraph.number) out.push(n);
		return out;
	});

	/** Article + BreadcrumbList for single-paragraph pages. */
	const jsonLdScript = $derived.by(() => {
		if (data.kind !== 'paragraph') return '';
		const origin = page.url.origin;
		const url = `${origin}/cec/${data.paragraph.number}`;
		const c = data.context;
		const crumbs: { name: string; item?: string }[] = [
			{ name: 'Catéchisme', item: `${origin}/cec` }
		];
		if (c) {
			crumbs.push({ name: c.part.title, item: `${origin}/cec/${c.part.slug}` });
			if (c.section) {
				crumbs.push({
					name: c.section.title,
					item: `${origin}/cec/${c.part.slug}/${c.section.slug}`
				});
			}
			if (c.chapter && c.section) {
				crumbs.push({ name: c.chapter.title, item: `${origin}${chapterUrl(c)}` });
			}
		}
		crumbs.push({ name: `Paragraphe ${data.paragraph.number}` });
		const ld = {
			'@context': 'https://schema.org',
			'@graph': [
				{
					'@type': 'Article',
					headline: `Catéchisme de l'Église Catholique, paragraphe ${data.paragraph.number}`,
					description: paragraphDescription,
					inLanguage: 'fr',
					isAccessibleForFree: true,
					url,
					mainEntityOfPage: url,
					isPartOf: { '@type': 'Book', name: "Catéchisme de l'Église Catholique" }
				},
				{
					'@type': 'BreadcrumbList',
					itemListElement: crumbs.map((cr, i) => ({
						'@type': 'ListItem',
						position: i + 1,
						name: cr.name,
						...(cr.item ? { item: cr.item } : {})
					}))
				}
			]
		};
		return `<${'script'} type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</${'script'}>`;
	});
</script>

<svelte:head>
	{#if data.kind === 'paragraph'}
		<title>{paragraphTitle}</title>
		<meta name="description" content={paragraphDescription} />
		<meta property="og:title" content={paragraphTitle} />
		<meta property="og:description" content={paragraphDescription} />
		<meta name="twitter:title" content={paragraphTitle} />
		<meta name="twitter:description" content={paragraphDescription} />
		{@html jsonLdScript}
	{:else if data.kind === 'range'}
		<title>Paragraphes {data.from}–{data.to} du Catéchisme de l'Église Catholique</title>
		<meta
			name="description"
			content="Paragraphes {data.from}–{data.to} du Catéchisme de l'Église Catholique."
		/>
	{:else}
		<title>{data.numbers.length} paragraphes · Catéchisme de l'Église Catholique</title>
		<meta
			name="description"
			content="Sélection de {data.numbers.length} paragraphes du Catéchisme de l'Église Catholique."
		/>
	{/if}
</svelte:head>

<main class="mx-auto max-w-reader px-6 max-md:px-4 py-10">
	{#if data.context}
		{@const c = data.context}
		<nav class="breadcrumb-rail mb-8 font-ui text-sm" aria-label="Fil d'Ariane">
			<ol class="space-y-1">
				<li>
					<a href="/cec" class="text-muted hover:text-accent">Catéchisme</a>
				</li>
				<li class="pl-5">
					<a href="/cec/{c.part.slug}" class="text-muted hover:text-accent">
						<span class="font-semibold bc-kicker">
							{c.part.number ? `Partie ${c.part.number}` : 'Prologue'}
						</span>
						<span class="bc-title">
							&nbsp;: {c.part.title}
							{#if c.part.range}
								<span class="text-subtle bc-range">({fmtRange(c.part.range)})</span>
							{/if}
						</span>
					</a>
				</li>
				{#if c.section}
					<li class="pl-10">
						<a href="/cec/{c.part.slug}/{c.section.slug}" class="text-muted hover:text-accent">
							<span class="font-semibold bc-kicker">
								{c.section.number ? `Section ${c.section.number}` : 'Section'}
							</span>
							<span class="bc-title">
								&nbsp;: {c.section.title}
								{#if c.section.range}
									<span class="text-subtle bc-range">({fmtRange(c.section.range)})</span>
								{/if}
							</span>
						</a>
					</li>
				{/if}
				{#if c.chapter}
					<li class="pl-[3.75rem]">
						<a href={chapterUrl(c)} class="text-muted hover:text-accent">
							<span class="font-semibold bc-kicker">
								{c.chapter.number ? `Chapitre ${c.chapter.number}` : 'Chapitre'}
							</span>
							<span class="bc-title">
								&nbsp;: {c.chapter.title}
								{#if c.chapter.range}
									<span class="text-subtle bc-range">({fmtRange(c.chapter.range)})</span>
								{/if}
							</span>
						</a>
					</li>
				{/if}
				{#if c.article}
					<li class="pl-20">
						<a href="{chapterUrl(c)}/{c.article.slug}" class="text-muted hover:text-accent">
							<span class="font-semibold bc-kicker">
								{c.article.number ? `Article ${c.article.number}` : 'Article'}
							</span>
							<span class="bc-title">
								&nbsp;: {c.article.title}
								{#if c.article.range}
									<span class="text-subtle bc-range">({fmtRange(c.article.range)})</span>
								{/if}
							</span>
						</a>
					</li>
				{/if}
			</ol>
		</nav>

		{#if c.heading}
			<h2 class="font-ui text-lg font-semibold text-accent mt-2 mb-4">
				<a href="{chapterUrl(c)}#{c.heading.id}" class="hover:underline">
					{c.heading.title}
				</a>
			</h2>
		{:else}
			{@const level = deepestLevel(c, anchorNum)}
			{#if level}
				<h2 class="font-ui text-lg font-semibold text-accent mt-2 mb-4">
					<a href={level.href} class="hover:underline">
						{level.title}
					</a>
				</h2>
			{/if}
		{/if}

		<div class="border-t border-border pt-6 mt-2">
			{#if data.kind === 'paragraph'}
				<h1 class="sr-only">
					Catéchisme de l'Église Catholique, paragraphe {data.paragraph.number} (CEC {data.paragraph
						.number})
				</h1>
				<ReadableUnit unit={{ kind: 'ccc-paragraph', data: data.paragraph }} />
			{:else}
				{#each data.paragraphs as p (p.number)}
					<ReadableUnit unit={{ kind: 'ccc-paragraph', data: p }} />
				{/each}
			{/if}
		</div>
	{:else if data.kind === 'paragraph'}
		<ReadableUnit unit={{ kind: 'ccc-paragraph', data: data.paragraph }} />
	{:else if data.kind === 'multi'}
		<header class="mb-8">
			<a
				href={backTo.href}
				class="inline-flex items-center gap-1 font-ui text-sm text-muted hover:text-accent mb-4"
			>
				<span aria-hidden="true">←</span>
				Retour {backTo.label}
			</a>
			{#if multiLabel}
				<h1 class="font-heading text-2xl font-semibold mb-1">{multiLabel}</h1>
			{/if}
			<p class="font-ui text-[12px] uppercase tracking-[0.15em] text-muted">
				{data.numbers.length} paragraphes sélectionnés
			</p>
			<p class="font-ui text-sm text-muted mt-1 tabular-nums">
				{data.display}
			</p>
			{#if data.truncated}
				<p class="font-ui text-xs text-subtle mt-1">
					Sélection tronquée aux {data.numbers.length} premiers paragraphes.
				</p>
			{/if}
		</header>
		<div class="border-t border-border pt-6">
			{#each data.paragraphs as p (p.number)}
				<ReadableUnit unit={{ kind: 'ccc-paragraph', data: p }} />
			{/each}
		</div>
	{:else}
		{#each data.paragraphs as p (p.number)}
			<ReadableUnit unit={{ kind: 'ccc-paragraph', data: p }} />
		{/each}
	{/if}

	{#if data.kind === 'paragraph' && (relatedRefs.length > 0 || data.paragraph.bible_refs.length > 0 || nearbyNums.length > 0)}
		<section
			class="mt-10 pt-6 border-t border-border font-ui text-sm"
			aria-label="Pour aller plus loin"
		>
			<h2 class="font-semibold text-accent mb-3">Pour aller plus loin</h2>
			{#if relatedRefs.length > 0}
				<p class="mb-2">
					<span class="text-muted">Renvois du CEC :</span>
					{#each relatedRefs as n, i (n)}
						{#if i > 0},
						{/if}<a href="/cec/{n}" class="hover:underline">CEC {n}</a>
					{/each}
				</p>
			{/if}
			{#if nearbyNums.length > 0}
				<p class="mb-2">
					<span class="text-muted">Paragraphes voisins :</span>
					{#each nearbyNums as n, i (n)}
						{#if i > 0},
						{/if}<a href="/cec/{n}" class="hover:underline">CEC {n}</a>
					{/each}
				</p>
			{/if}
			{#if data.paragraph.bible_refs.length > 0}
				<p>
					<span class="text-muted">Références bibliques :</span>
					{data.paragraph.bible_refs.map((r) => r.text).join(' ; ')}
				</p>
			{/if}
		</section>
	{/if}

	{#if data.kind !== 'multi'}
		<nav
			class="mt-10 pt-6 border-t border-border flex items-stretch justify-between gap-4"
			aria-label="Paragraphe précédent ou suivant"
		>
			{#if hasPrev}
				<NavCard direction="prev" href="/cec/{prevNum}" title={String(prevNum)} size="sm" />
			{:else}
				<span style="flex:1"></span>
			{/if}
			{#if hasNext}
				<NavCard direction="next" href="/cec/{nextNum}" title={String(nextNum)} size="sm" />
			{:else}
				<span style="flex:1"></span>
			{/if}
		</nav>
	{/if}
</main>
