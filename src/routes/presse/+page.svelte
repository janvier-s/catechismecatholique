<script lang="ts">
	import ProseLayout from '$lib/components/ui/ProseLayout.svelte';

	const description =
		"Dossier de presse de catechismecatholique.fr : présentation, chiffres clés, comment citer le Catéchisme de l'Église Catholique, logo et contact.";
</script>

<svelte:head>
	<title>Presse et ressources · Catéchisme de l'Église Catholique</title>
	<meta name="description" content={description} />
	<meta property="og:title" content="Presse et ressources · Catéchisme de l'Église Catholique" />
	<meta property="og:description" content={description} />
</svelte:head>

<ProseLayout
	title="Presse et ressources"
	subtitle="Présentation, chiffres clés, citation et logo pour les journalistes, catéchistes et webmestres."
	{description}
>
	<h2>En une phrase</h2>
	<p>
		catechismecatholique.fr est une édition numérique française gratuite du Catéchisme de l'Église
		Catholique : chaque paragraphe a son adresse permanente, ses renvois et ses références
		bibliques, sans publicité, sans compte et sans traçage.
	</p>

	<h2>Chiffres clés</h2>
	<ul>
		<li>2&nbsp;865 paragraphes du Catéchisme, texte intégral de l'édition française officielle</li>
		<li>598 questions du Compendium</li>
		<li>La Bible complète (Néo-Crampon Libre) avec concordance vers les paragraphes</li>
		<li>
			Seize autres corpus : Catéchisme de Trente, catéchismes de saint Pie X, Vatican II,
			Enchiridion Symbolorum, Code de Droit Canonique, Pères de l'Église, et d'autres
		</li>
		<li>Recherche plein texte, glossaire, calendrier liturgique, API publique</li>
	</ul>

	<h2>Comment citer</h2>
	<p>
		Citer le numéro et pointer vers la page du paragraphe : «&nbsp;CEC 1806&nbsp;», lien
		<a href="/cec/1806">catechismecatholique.fr/cec/1806</a>. Plusieurs paragraphes :
		<a href="/cec/1803-1829">/cec/1803-1829</a>.
	</p>
	<p>Extrait HTML à copier :</p>
	<pre><code>&lt;a href="https://catechismecatholique.fr/cec/1806"&gt;CEC 1806&lt;/a&gt;</code
		></pre>

	<h2>Principes éditoriaux</h2>
	<ul>
		<li>Le texte est reproduit sans ajout, omission ni reformulation.</li>
		<li>Gratuit, sans publicité, sans compte.</li>
		<li>
			Données accessibles par une <a href="/api">API publique</a> et des fichiers
			<a href="/telecharger">téléchargeables</a>.
		</li>
	</ul>

	<h2>Logo et visuels</h2>
	<p>
		<a href="/img/logo/logo-192.png">Logo (PNG 192 px)</a> ·
		<a href="/img/og-image.png">Image de partage (PNG)</a>
	</p>

	<h2>Droits</h2>
	<p>
		Catéchisme de l'Église Catholique © Libreria Editrice Vaticana. Reproduit à des fins non
		commerciales d'accès libre à l'enseignement de l'Église. Détails sur la page
		<a href="/a-propos">À propos</a> et dans les <a href="/mentions-legales">mentions légales</a>.
	</p>

	<h2>Contact</h2>
	<p>
		Pour une demande de presse, un lien ou une collaboration, écrire via
		<a
			href="https://github.com/janvier-s/catechismecatholique/issues"
			target="_blank"
			rel="noopener noreferrer">le dépôt GitHub du projet</a
		>.
	</p>
</ProseLayout>
