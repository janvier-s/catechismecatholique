# Spec : Chaînes thématiques du CEC

**Date :** 2026-09-02
**Portée :** nouvelle section autonome `/chaines` — un index par chaînes inspiré de la *Thompson Chain Reference*, adapté aux paragraphes du CEC. Extraction hors ligne, revue humaine intégrale, données gelées à l'approbation, puis adaptation en sous-onglet du study panel.

---

## 1. Principe

La *Thompson Chain Reference* (1908) repose sur deux mécanismes : un index thématique numéroté, et surtout des **chaînes** — des suites ordonnées de références que le lecteur parcourt de maillon en maillon. C'est la suite ordonnée, et non la liste, qui fait la valeur du système.

Transposé au CEC, cela suppose des chaînes de paragraphes où **chaque pas consécutif est un lien réel**, et non un simple regroupement thématique. Cette contrainte est structurante : elle exclut le tri par numéro de paragraphe (deux paragraphes voisins dans la liste pourraient n'avoir aucun lien entre eux) et impose l'ordre de parcours du graphe comme ordre d'affichage.

**La section est l'artefact premier.** Elle suit le modèle de `/glossaire` : page d'atterrissage par grappes, liste complète, page de détail. Le study panel n'en est qu'un adaptateur — il ne rend aucun contenu propre, il pointe vers la section.

---

## 2. Sources et signaux

Trois signaux, mesurés sur le corpus réel :

| Signal | Couverture | Rôle |
| --- | --- | --- |
| `cross_refs` du CEC | 1 824 paragraphes, 2 154 arêtes uniques | lien voulu par l'auteur — le plus fort |
| Références bibliques partagées | 1 231 paragraphes, 7 935 versets distincts | deux paragraphes citant le même verset |
| Renvois bibliques catholiques | 16 587 versets, 41 425 liens | expansion transitive des versets |

Les références bibliques sont lues dans **deux** champs : `bible_refs` et les entrées `type: "bible"` de `magisterial_refs`, qui portent les références citées à l'intérieur des blocs de citation. Le second champ est indispensable : 46 paragraphes — dont le 302, qui cite `Sg 8, 1` — ont un `bible_refs` vide et n'auraient sinon aucune arête scripturaire.

Le troisième jeu provient d'un frère, en Belgique, attaché à l'open source, qui l'a fourni explicitement pour cet usage. Caractéristiques : 73 livres **deutérocanoniques compris** (Baruch, 1–2 Maccabées, Siracide, Sagesse, Tobie, Judith), éventail moyen de 2,5 renvois par verset (médiane 2, p90 5) — un jeu **curé**, à comparer aux ~11 de la *Treasury of Scripture Knowledge*, dont la qualité a été jugée insuffisante. 25 % des cibles sont des péricopes (`verse_end`).

**Attribution :** la section doit porter une mention visible de cette source. Les termes de licence restent à fixer avec l'auteur avant mise en ligne.

### 2.1 Piège de nommage à ne jamais perdre

Les abréviations françaises du CEC et les codes du jeu de renvois se recouvrent dangereusement :

- `Sg` (français) = **Sagesse** → code `Wis`
- `Sg` (jeu de renvois) = **Song of Songs** = `Ct` en français

Une table de correspondance explicite des 67 codes français est requise. Elle a été validée : **0 livre non résolu** sur les 3 915 références analysables.

La couverture de jointure mesurée est de **69 %** des occurrences de versets du CEC.

---

## 3. Extraction

Script hors ligne : `scripts/chains/extract.ts`. **Jamais exécuté au build** (cf. §5, gel).

### 3.1 Graphe pondéré

Arête entre deux paragraphes, poids cumulés :

| Origine du lien | Poids |
| --- | --- |
| `cross_ref` du CEC | 6 |
| Verset cité directement en commun | 4 |
| Verset commun via le jeu de renvois | 1 |

Les groupes de plus de 12 paragraphes partageant un même verset sont ignorés (versets « éponges » type Jn 3, 16). Graphe obtenu : **2 134 nœuds, 22 122 arêtes**.

### 3.2 Sélection puis ordonnancement (deux étapes distinctes)

1. **Sélection** — expansion gloutonne depuis un paragraphe « portail » (plus fort degré pondéré interne au thème), maximum 10 membres, chaque candidat devant avoir au moins une arête ≥ 2 vers un membre déjà retenu.
2. **Ordonnancement** — chemin hamiltonien de poids maximal **exact** (Held–Karp ; n ≤ 10, donc le calcul exact est trivial). Objectif **lexicographique** : maximiser d'abord le **maillon le plus faible**, puis le poids total.

L'objectif lexicographique est essentiel. Maximiser le poids total seul autorise une excellente chaîne comportant un pas rompu au milieu ; maximiser d'abord le maillon faible garantit qu'aucun pas n'est un saut.

### 3.3 Paramètres retenus

| Paramètre | Valeur |
| --- | --- |
| Longueur min / max | 4 / 10 |
| Poids d'arête minimal | 2 |
| Élagage de queue (`decay`) | 0,5 × moyenne courante |
| Chaînes conservées par thème | 2 (les meilleures) |
| Dédoublonnage | Coefficient de recouvrement > 0,6 intra-thème, > 0,75 global |

**Recouvrement, et non Jaccard.** Le dédoublonnage compare |A ∩ B| / min(|A|, |B|), non |A ∩ B| / |A ∪ B|. Les chaînes sont des chemins de longueurs très inégales (4 à 10) et la redondance dominante est l'**inclusion** : une chaîne courte entièrement contenue dans une plus longue obtient 1,00 en recouvrement et 0,40 seulement en Jaccard. Or c'est exactement ce qu'il faut supprimer — une chaîne déjà lue de bout en bout, republiée sous un second thème. Mesuré : Jaccard admet 13,6 % de chaînes en plus qui n'apportent aucun paragraphe nouveau.

**Justification mesurée.** L'élagage de queue seul ne réduit pas la dérive (17–23 % quelle que soit la valeur) et détruit la longueur. Sa fonction réelle est d'**amputer un dernier pas faible pour faire monter la chaîne d'un cran de qualité**. C'est l'élagage par thème qui porte le gain. Combinés :

| Configuration | Chaînes | Long. moy. | ≥ 7 | Couverture | Maillon faible médian | Dérive |
| --- | --- | --- | --- | --- | --- | --- |
| Sans élagage ni tri | 208 | 6,9 | 120 | 651 | 3 | 18 % |
| `decay` 0,5 seul | 253 | 5,0 | 48 | 609 | 4 | 21 % |
| top 2 seul | 141 | 6,6 | 71 | 531 | 4 | 16 % |
| **`decay` 0,5 + top 2** | **148** | **5,1** | **32** | **470** | **5** | **11 %** |

La configuration retenue domine `top 2` seul sur presque tout — plus de chaînes, bien plus de chaînes de premier rang, moins de dérive — au prix de la longueur moyenne. Pour un index par chaînes, c'est le bon arbitrage : une chaîne courte et serrée vaut mieux qu'une chaîne longue qui dérive, car le lecteur qui bute sur un mauvais pas cesse de faire confiance à l'ensemble.

### 3.4 Résultat et rangs de provenance

**148 chaînes, 470 paragraphes couverts (16 % du corpus), 95 thèmes représentés.**

> Chiffres issus du prototype de conception, à **re-mesurer** lors du premier passage complet de l'extracteur, non à supposer. Trois changements postérieurs les déplacent : les références bibliques des blocs de citation (§2), l'élagage par le côté faible plutôt que par la queue, et le tri par qualité avant dédoublonnage intra-thème.

| Rang | Nombre | Définition |
| --- | --- | --- |
| **Magistériel** | 63 | chaque pas repose sur un `cross_ref` du CEC |
| **Mixte** | 83 | pas magistériels et pas scripturaires mêlés |
| **Scripturaire** | 2 | aucun lien d'auteur ; rapprochement par l'Écriture seule |

> **Le rang se calcule sur la *nature* des liens, jamais sur leur poids.** Une première rédaction de ce tableau glosait « magistériel » par « arêtes toutes ≥ 6 » : c'est faux, et dangereusement plausible. Les poids s'**additionnent** — deux paragraphes partageant deux versets directs pèsent 8 sans qu'aucun `cross_ref` ne les relie. Mesuré sur le premier passage réel de l'extracteur : 75 des 85 chaînes étiquetées « magistérielles » par le proxy de poids ne l'étaient pas, et 343 des 508 pas publiés n'avaient aucun `cross_ref`. Le graphe doit donc porter, par arête, la **nature** des liens qui la composent (`LinkKind`), et c'est elle seule qui détermine le rang.

Ce rang est **une étiquette, jamais un filtre** : il est calculé, non estimé, et doit être exposé au lecteur : « chaque maillon de cette chaîne est un renvoi du Catéchisme lui-même » n'est pas la même affirmation que « cette chaîne est rapprochée par l'Écriture ».

---

## 4. Nommage

Le thème d'extraction **n'a aucun droit sur le titre**. Constat répété à chaque sonde : la meilleure chaîne produite sous le thème `Créateur` porte en réalité sur bénédiction → signe sacramentel → Eucharistie → action de grâce. Le thème est l'échafaudage de l'extraction, rien de plus.

Titre et description sont donc **générés à partir du texte des paragraphes membres**, par appel à l'API Claude depuis l'extracteur, et écrits dans `candidates.json` **avant** la revue — de sorte que réviser consiste à corriger, non à rédiger.

Registre et ton : ceux des blocs existants de `static/data/cec/ai/`.

> À l'implémentation, charger la skill `claude-api` avant d'écrire l'appel.

---

## 5. Cycle de vie : gel à l'approbation

**Décision arrêtée.** Une chaîne approuvée cesse d'être dérivée : ses membres, leur ordre, son titre, sa description et sa grappe deviennent des données sources versionnées.

```
scripts/chains/extract.ts        (manuel, hors build)
        │  lit  static/data/cec/paragraphs/*.json
        │       static/data/cec/paragraph-themes.json
        │       $CROSSREFS_SOURCE_DIR
        ▼
src/lib/data/chains/candidates.json      (généré, versionné)
        │
        │  route de revue /dev/chaines
        ▼
src/lib/data/chains/chains.json          (SOURCE DE VÉRITÉ, gelée, versionnée)
        │
        │  scripts/prepare-data.ts (prebuild)
        ▼
static/data/cec/chains/*.json            (artefacts de build)
```

Conséquences :

- Une ré-extraction ultérieure (le frère enrichit son jeu, ou les paramètres changent) ne propose que des chaînes **nouvelles**. Tout candidat dont l'ensemble de membres correspond à une chaîne déjà approuvée est écarté.
- URL, titre et ordre de lecture sont stables définitivement. Le travail de revue ne peut pas être défait silencieusement.
- Contrepartie assumée : une chaîne approuvée ne bénéficie pas des données ultérieures, sauf mise à la retraite délibérée.
- **Le build ne lit jamais `$CROSSREFS_SOURCE_DIR`.** Il ne dépend que de `chains.json`, présent dans le dépôt. En l'absence du répertoire externe, seul l'extracteur échoue — avec un message explicite, et non un résultat vide silencieux (contrairement au comportement toléré pour `DIDACHE_SOURCE_DIR`, car ici un vide silencieux effacerait la section).

### 5.1 Identité

À l'approbation, chaque chaîne reçoit un identifiant permanent et un slug d'URL dérivé du titre validé. **Les deux gèlent.** Une correction ultérieure du titre ne renomme pas le slug : elle se traite par redirection.

---

## 6. Route de revue

`src/routes/dev/chaines/` — `+page.svelte` et `+page.server.ts`.

- Gardée par `import { dev } from '$app/environment'` ; renvoie 404 hors développement. Un test vérifie ce 404 sur un build de production.
- L'action serveur écrit `src/lib/data/chains/chains.json`.
- Rendu de la chaîne **en ordre de parcours**, via les composants de paragraphe existants — le texte français tel que le lecteur le verra. Plusieurs jugements de qualité, pendant les sondes, ont changé une fois le texte lu plutôt que les numéros.
- Affichage par pas : poids et **provenance** (renvoi du CEC / verset partagé). C'est l'information nécessaire pour juger un pas faible.
- Champs éditables : titre, description, **grappe** (cf. §7.1).
- Clavier : approuver / rejeter / éditer / suivant, avec compteur d'avancement sur les 148.

La revue porte sur l'intégralité des 148 chaînes ; rien n'est publié sans lecture (décision arrêtée : *generate-and-review*, et non un rang publié d'office). Le rang de provenance ne conditionne pas la publication : les 2 chaînes purement scripturaires sont revues et publiables comme les autres.

---

## 7. Section `/chaines`

Calquée sur `/glossaire`, y compris la séparation des charges utiles (`glossary-index.json` à 3,5 Ko pour l'atterrissage, le bundle complet seulement à la demande).

| Route | Rôle |
| --- | --- |
| `/chaines` | atterrissage — chaînes groupées par grappe, charge `index.json` |
| `/chaines/toutes` | liste complète |
| `/chaines/[slug]` | **une chaîne, en ordre de parcours** — la vraie destination |
| `/chaines/c/[cluster]` | chaînes d'une grappe |

Les quatre routes sont prérendues, comme `glossaire`.

### 7.1 Groupement

Les 208 thèmes d'extraction et les 10 grappes de `GlossaryClusterId` sont deux taxonomies distinctes ; aucune correspondance n'existe et l'inventer dans le pipeline reviendrait à deviner.

**Décision :** l'affectation de grappe se fait **pendant la revue**, par liste déroulante des `GlossaryClusterId` existants. Le lecteur retrouve ainsi le mobilier thématique déjà connu de `/glossaire`, et le groupement est vérifié à la main plutôt que calculé.

### 7.2 Page de chaîne

Ordre de parcours, jamais l'ordre numérique. Chaque pas affiche sa provenance. Navigation précédent/suivant **à l'intérieur** de la chaîne. Le rang de provenance de la chaîne (magistériel / mixte / scripturaire) est affiché en tête.

---

## 8. Forme des données

Générés dans `static/data/cec/chains/` par `prepare-data.ts`, à partir de `chains.json` seul.

### `index.json`
```ts
{
  chains: Array<{
    slug: string;
    title: string;
    description: string;
    cluster: GlossaryClusterId;
    length: number;
    tier: 'magisterial' | 'mixed' | 'scriptural';
  }>;
  clusters: Array<{ id: GlossaryClusterId; count: number }>;
}
// ~20–30 Ko — atterrissage, /toutes, /c/[cluster], et study panel
```

### `<slug>.json`
```ts
{
  slug, title, description, cluster, tier,
  steps: Array<{
    paragraph: number;
    text_html: string;           // inliné : ~5 paragraphes, quelques Ko
    linkFromPrevious?: {
      weight: number;
      kind: 'cross-ref' | 'shared-verse' | 'linked-verse';
    };
  }>;
}
```
Le texte est inliné pour éviter cinq requêtes supplémentaires par page de chaîne — même arbitrage que le glossaire.

### `by-paragraph.json`
```ts
Record<number, Array<{ slug: string; position: number; length: number }>>
// seul fichier dont le study panel a besoin en plus d'index.json
```

Types dans `src/lib/data/types.ts`, chargeurs `loadChainsIndex()` / `loadChain(slug)` dans `src/lib/data/loaders.ts`, sur le modèle exact de `loadGlossaryIndex` / `loadGlossary`.

---

## 9. Study panel — adaptateur

Ajout d'un sixième enfant au groupe `g-renvois` de `StudyPanel.svelte` (l. 219), aux côtés de `cross-refs`, `cited-by`, `themes`, `sources`, `cdse-citers` :

```ts
if (hasChains) ren.push({ id: 'chains', label: 'Chaînes' });
```

- Nouvel identifiant `'chains'` dans le type `PanelTab` (`src/lib/stores/studyPanel.ts`).
- `TabChains.svelte` : lit `by-paragraph.json` et `index.json`, liste les chaînes passant par le paragraphe avec leur position (« 3/9 »), et renvoie vers `/chaines/[slug]`.
- **L'onglet ne rend aucun contenu de chaîne.** C'est un pointeur vers la section. Il ne peut donc pas diverger de celle-ci.
- `hasChains` suit la convention des autres onglets : absent quand le paragraphe n'est sur aucune chaîne — soit environ 5 paragraphes sur 6, ce qui est normal et ne doit pas se lire comme une anomalie.

---

## 10. Tests

**Unitaires (vitest)**
- Invariant d'ordre : tout couple consécutif d'une chaîne a une arête ≥ 2.
- Optimalité : sur de petits graphes de test, l'ordre produit maximise bien le maillon faible d'abord.
- Déterminisme : deux extractions sur les mêmes entrées produisent des chaînes identiques.
- **Gel :** une chaîne approuvée est inchangée après ré-extraction avec des données enrichies.
- Table de correspondance des livres : les 67 codes français résolvent, et `Sg` → `Wis` (non `Sg`).

**E2E (playwright)**
- `/chaines`, `/chaines/toutes`, `/chaines/[slug]`, `/chaines/c/[cluster]` : rendu et prérendu.
- Onglet « Chaînes » présent sur un paragraphe couvert, absent sinon.
- `/dev/chaines` renvoie 404 en build de production.

---

## 11. Périmètre

**v1**
Extraction hors ligne · génération des titres · route de revue · les 148 chaînes revues · section `/chaines` · sous-onglet du study panel · attribution de la source.

**Hors périmètre de la v1**
Chaînes entre chaînes · signets utilisateur · intégration à la recherche · édition fine des membres (fusion, scission, réordonnancement manuel).

La **passe scripturaire** fait l'objet du §12 : c'est une phase 2 mesurée et retenue, non un simple report.

---

## 12. Phase 2 — passe scripturaire

Sonde menée le 2026-09-02, après la v1. Elle répond à une question que la v1 ne pouvait pas poser : les 2 chaînes scripturaires du §3.4 sont un **accident de la barrière thématique**, non une mesure de ce que l'Écriture peut produire.

### 12.1 Ce qui bridait le signal

L'extraction v1 est doublement fermée aux liens scripturaires :

1. Chaque chaîne est construite **à l'intérieur** d'un thème ; seuls les paragraphes déjà étiquetés participent.
2. La sélection gloutonne préfère les arêtes de poids 6 (`cross_ref`), et l'élagage `top 2` trie sur le maillon le plus faible — à égalité, une chaîne magistérielle gagne toujours.

Une chaîne scripturaire ne pouvait donc émerger que là où aucune chaîne magistérielle n'était disponible dans le même thème.

### 12.2 Protocole

Barrière thématique retirée, terme `cross_ref` retiré du graphe : **seule l'Écriture peut former une arête** (verset cité en commun, ou versets liés par le jeu de renvois). Même machinerie sélection-puis-ordonnancement qu'au §3.2, amorcée globalement par degré pondéré au lieu d'être parcourue thème par thème.

Graphe scripturaire seul : **1 055 nœuds, 4 424 arêtes → 157 chaînes.**

| | v1 (148) | Passe scripturaire (157) | Union |
| --- | --- | --- | --- |
| Paragraphes couverts | 470 (16 %) | 726 | **884 (31 %)** |
| Longueur moyenne | 5,1 | 6,7 | |
| Dérive | 11 % | 22 % | |

414 des 726 paragraphes ne sont touchés par aucune des 148. Seules 7 chaînes sont *intégralement* nouvelles, mais 97 sont majoritairement nouvelles : le motif dominant est que l'Écriture **transite par des paragraphes déjà connus pour atteindre un point que le graphe des renvois ne peut pas joindre**.

La qualité est au rendez-vous. Exemple, en ordre de parcours :

> §645 le Ressuscité reconnu au toucher → §1094 l'harmonie des deux Testaments dans la catéchèse pascale → §1347 « n'est-ce pas là le mouvement même du repas pascal » → §1329 la Cène

Emmaüs jusqu'à l'Eucharistie, quatre pas, qu'aucun `cross_ref` du CEC n'aurait trouvés.

### 12.3 Trois obstacles mesurés

**Aucun seuil de qualité n'existe.** Même falaise que la sonde de seuil initiale : `maillon faible ≥ 8` fait tomber 157 chaînes à 32 et la couverture à 146 paragraphes. Il n'y a pas de palier. L'élagage de queue et la lecture humaine restent les seuls filtres — et la dérive est double de celle de la v1, donc **la revue travaille plus par chaîne, pas moins**.

**Ces chaînes n'appartiennent pas aux thèmes.** 87 % des membres portent une étiquette thématique, mais **24 % seulement des chaînes ont un thème partagé par la moitié de leurs membres**. C'est la leçon du §4 sous une forme plus dure : une chaîne scripturaire traverse le vocabulaire thématique par construction. L'affectation de grappe du §7.1 cesse d'être une confirmation et devient **l'acte substantiel de la revue** — il ne s'agit plus de valider une grappe suggérée mais de forger l'identité de la chaîne.

**L'Écriture ne rattrape pas les orphelins.** Sur les 598 paragraphes sans thème ni renvoi, **102 seulement citent l'Écriture**, et 52 finissent dans une chaîne. Les 496 restants ne citent rien et ne sont étiquetés de rien : ils sont hors d'atteinte de toute variante de cette méthode.

### 12.4 Correctif préalable

Le balayage du poids d'arête minimal s'est révélé **totalement plat** (2, 3 et 4 donnent des résultats identiques) : les poids scripturaires sont des **cumuls de versets partagés** — ils montent à 92 — et non l'échelle 6 / 4 / 1 du §3.1. Le paramètre n'a jamais mordu.

**Normaliser le poids par le nombre de versets partagés avant de construire cette passe.** Sans quoi les seuils du §3.3 n'ont aucun sens dans ce régime.

### 12.5 Décision

La passe scripturaire est **une seconde passe d'extraction dans le même pipeline**, non une nouvelle section : même forme de données, même route de revue, même groupement `/chaines`, `tier: 'scriptural'`. Le §13.9 la couvre déjà — le rang étiquette, il ne filtre pas.

**Elle vient après la livraison des 148.** Elle double approximativement la charge de revue (148 → ~305) à coût unitaire *supérieur*, puisqu'il faut forger une grappe au lieu d'en confirmer une. Les 148 valident d'abord la route de revue et la section ; la passe scripturaire suit, quand le flux de travail est éprouvé et que le coût réel d'une revue est connu en minutes.

---

## 13. Décisions arrêtées

1. **Ordre de parcours, jamais l'ordre numérique.** Un index par chaînes se parcourt de maillon en maillon ; l'ordre doit garantir un lien réel entre voisins.
2. **Gel à l'approbation.** Stabilité des URL et du travail de revue, contre non-amélioration des chaînes approuvées.
3. **Revue intégrale des 148.** Rien n'est publié sans lecture.
4. **La section d'abord, le panel ensuite.** Le panel est un adaptateur sans contenu propre.
5. **Grappe affectée à la revue**, pas calculée.
6. **`decay` 0,5 + top 2 par thème.** Chaîne serrée préférée à chaîne longue.
7. **Le titre ne vient jamais du thème**, toujours des paragraphes membres.
8. **L'extraction ne tourne pas au build.**
9. **La revue humaine est l'unique porte de publication.** Le rang de provenance est une étiquette affichée au lecteur, jamais un filtre automatique : filtrer sur la provenance en plus de la revue reviendrait à doubler la porte avec le moins bon des deux critères, et à écarter des chaînes avant même de les avoir lues.
10. **La passe scripturaire est une phase 2, pas une v1 élargie.** Elle est mesurée (§12) et retenue, mais elle double la charge de revue à coût unitaire supérieur ; les 148 doivent avoir éprouvé la route de revue avant qu'elle démarre.

---

## 14. Points ouverts

- **Licence et formulation exacte de l'attribution** du jeu de renvois — à fixer avec son auteur avant mise en ligne. Seul point bloquant pour la publication.
- Couverture de 16 % : à assumer explicitement dans le texte d'introduction de la section, pour qu'une absence de chaîne ne se lise pas comme un manque.
- Sur les 598 paragraphes (21 %) sans thème ni renvoi, la passe scripturaire du §12 en récupère 52. Les **496 restants ne citent rien et ne sont étiquetés de rien** : ils sont hors d'atteinte de toute méthode fondée sur ces signaux, quelle qu'en soit la version.
