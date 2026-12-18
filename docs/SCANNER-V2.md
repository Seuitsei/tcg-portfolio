# Scanner mobile V2

[Scanner](https://seuitsei.github.io/tcg-portfolio/scanner-v2.html) · [Test sans caméra](https://seuitsei.github.io/tcg-portfolio/scanner-test.html)

## Parcours sur téléphone

Choisir la langue de la carte. Ouvrir **Catalogue** pour consulter les séries par nom, code ou disponibilité. **Préparer le scanner** amorce le moteur et charge les index avant la première photo. Le moteur actif est remplacé au changement de langue lors de la prochaine préparation ou analyse. Les références complémentaires et certaines miniatures peuvent nécessiter une connexion.

Le mode **Auto** s’active après l’ouverture de la caméra pour une carte. Trois lectures fortes et concordantes sont nécessaires. La capture finale fait l’objet d’une vérification indépendante. Un résultat incertain reste à confirmer. Le déclencheur manuel est prioritaire. Après deux lectures ambiguës à plusieurs candidats, utiliser ce bouton pour comparer les éditions. Aucune carte n’est ajoutée automatiquement à une collection.

Dans les résultats, **Comparer les éditions** montre le recadrage calculé par le moteur et les références proposées. À partir du zoom 2×, faire défiler les deux vues pour inspecter les logos et les numéros. Le zoom agrandit les images disponibles sans créer de détails supplémentaires. Une mention EN peut indiquer une référence de substitution en anglais.

## Interpréter le catalogue

Le rapport utilise les fiches présentes dans le dépôt, les vecteurs et les compléments Célébrations chargés par défaut. Les cartes ajoutées dans le stockage local d’un téléphone ne sont pas incluses. Une fiche indexée est éligible à la recherche visuelle. Cela ne garantit ni une image disponible hors ligne ni une identification forte. Un index complet ne porte que sur les fiches présentes pour la série. Les séries sans fiche sont signalées séparément. Certaines données incluent des produits numériques.

| Langue | Fiches | Indexées | Extensions sans fiche |
| --- | ---: | ---: | ---: |
| Français | 22 170 | 18 975 | 5 |
| Japonais | 12 874 | 10 079 | 67 |
| Anglais | 23 736 | 20 249 | 4 |

Après une mise à jour des données, exécuter `node tests/catalog-coverage.cjs --write`, vérifier les écarts et publier le nouveau fichier `scanner/coverage.json` avec une nouvelle version d’URL. Mettre à jour la liste des compléments dans le script si les packs de démarrage changent.

## Tests reproductibles

Depuis la racine du dépôt sous Node 24, les six tests rapides fonctionnent sans GPU et sans images externes.

```sh
node --test tests/auto-v2.cjs tests/catalog-v2.cjs tests/frame-quality.cjs tests/rank-vectors.cjs tests/lab.cjs tests/compare-v2.mjs
```

Le diagnostic dans le navigateur charge le vrai moteur et une image TCGdex par langue. Il soumet un fond vide et cinq vues de la même carte. Il vérifie le premier identifiant proposé et le rejet du fond vide. Il distingue les correspondances fortes et les propositions à confirmer. Un test ignoré indique un problème de chargement.

### Mesure du 17 décembre 2026 dans Chrome

| Langue | Référence | Bonne carte en tête | Fortes | À confirmer | Fond vide rejeté |
| --- | --- | ---: | ---: | ---: | --- |
| FR | base1-4 | 5/5 | 0 | 5 | Oui |
| JP | S12a-177 | 5/5 | 4 | 1 | Oui |
| EN | base1-4 | 5/5 | 0 | 5 | Oui |

Les cartes française et anglaise ont des rééditions proches. La vue japonaise avec reflet a demandé confirmation. L’échantillon est limité à trois références, dont deux versions linguistiques de la même carte. Le diagnostic utilise la voie manuelle, sans caméra physique. Il reste à mesurer la vitesse d’Auto et la netteté sur smartphone.

## 02.8 — Rééditions et diagnostic élargi

Avec le paramètre de worker `editions=1`, le scanner compare aussi en français et anglais les cartes de même nom et de numéros différents dont la distance visuelle est inférieure à 0,12. Ce seuil, déjà utilisé pour le japonais, sert à proposer des alternatives et à bloquer une validation forte. La proximité ne prouve pas l’identité de l’édition. Le classement géométrique reste prioritaire. Les places restantes dans la comparaison vont en priorité aux rééditions les plus proches.

Dans **Comparer les cartes**, les boutons **Bas gauche** et **Bas droit** agrandissent le même coin des deux images. Saisir le numéro imprimé (par exemple 004/102) affiche la proposition correspondante si elle est unique parmi les références présentées. Les zéros initiaux sont facultatifs. Certains totaux sont absents ou différents du tirage imprimé. Vérifier le logo et l’année. La saisie ne modifie ni le classement ni la décision Auto. Il n’y a pas encore d’OCR.

Dans **Tests de reconnaissance**, cocher **Lot étendu** avant de lancer chaque langue. Le test utilise neuf références en français, six en japonais et neuf en anglais. Chaque référence fournit cinq vues simulées. Le fond vide est compté séparément. Le lot inclut des rééditions difficiles, notamment g1-3 et xy2-1. Le japonais reste limité à S12a. Le temps inclut les chargements de références à la demande.

**Exporter les résultats JSON** enregistre localement les identifiants attendus et proposés, le verdict, la durée et les éventuels problèmes de disponibilité, sans pixels. Les essais ignorés ne sont pas inclus dans le taux de réussite. Conserver les rapports avec la version et les conditions du test. Les vues issues du catalogue ne permettent pas de mesurer la précision sur des photos indépendantes.

Commande de vérification sous Bash et Node 24 :

```sh
node --test tests/{auto-v2,catalog-v2,frame-quality,rank-vectors,lab,pack-v2,queue-v2}.cjs tests/{compare-v2,demo-v2,editions-v2}.mjs
```

### Mesures du 18 décembre 2026 pendant le développement de 02.8

Chromium sans GPU, images TCGdex, cinq transformations par référence. Le lot français et le lot japonais ont été mesurés avant la dernière modification du tri des alternatives. Le lot anglais a été lancé séparément avec la comparaison des rééditions activée. Le tri des alternatives ne change pas la tête du classement.

| Langue | Nette | Inclinée | Faible lumière | Reflet | Masquée | En tête | Fortes correctes | Fortes erronées |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| FR | 8 | 7 | 7 | 5 | 8 | 35/45 | 12 | 0 |
| JP | 5 | 6 | 6 | 4 | 6 | 27/30 | 12 | 0 |
| EN | 7 | 9 | 8 | 4 | 8 | 36/45 | 12 | 0 |

Les trois fonds vides ont été rejetés. Aucun essai ignoré. Sur les 120 vues, 98 bonnes réponses en tête, dont 36 fortes. Seulement 13 sur 24 avec reflet. Les mesures ne représentent ni 120 cartes indépendantes ni un taux de réussite sur téléphone. Les tests Auto sur vidéo simulée, mouvement compris, ont pris 5,2 s en français, 7,5 s en japonais et 6,3 s en anglais. La reprise manuelle a fonctionné dans les trois langues.

Cas à reprendre : Chenipan g1-3 et xy2-1 en français, sv02-004 et sv04.5-001 en anglais. Le second essai ciblé de g1-3 après tri des alternatives retrouve la bonne édition dans les cinq listes, dont une seule en tête. Priorités suivantes : fiabiliser le recadrage avec reflet, comparer les zones du numéro et du logo sur les rééditions, élargir les séries japonaises et mesurer sur des photos indépendantes. Ne pas assouplir les conditions Auto à partir de ces seules données.

## 02.9 — Reflets et détails imprimés

La V2 active ces fonctions avec `glare=1` dans le worker. Les autres pages conservent leur chemin habituel.

- Si le meilleur descripteur est éloigné (distance > 0,38) et que plus de 0,5 % des pixels sont presque blancs, la recherche compare les différences de couleur et les variations horizontales et verticales sur les deux grilles de l’image, dans les deux orientations habituelles. Elle peut proposer quatre références supplémentaires. La vérification géométrique reste obligatoire. Un gagnant ajouté uniquement par cette recherche doit être confirmé.
- Pour une capture finale à confirmer avec une seule réédition très proche, le moteur compare les zones imprimées dans les coins inférieurs. Il choisit le détail qui distingue le mieux les deux références, puis cherche ce détail sur la capture avec une tolérance de trois pixels. Deux avis contradictoires, des coins illisibles ou une référence absente laissent le classement intact. Le code compare des motifs visuels sans transcrire les caractères.
- La comparaison ne lance aucun ajout et ne produit jamais de correspondance forte. Elle se limite aux références TCGdex dans la bonne langue. Le téléchargement des deux références se fait en parallèle, avec un délai de deux secondes par image. Au maximum huit images de référence sont conservées en mémoire pour cette comparaison.

### Reproduire les essais

Dans `scanner-test.html`, cocher **Lot étendu** et tester les trois langues. Le lien **Tester trois autres séries** ouvre `scanner-test.html?series=2`. Ce lot supplémentaire utilise une inclinaison de −0,21 radian et une autre direction de reflet. Il porte sur swsh4, base2 et sv03.5 en français et anglais, SV2a, S11 et SV1S en japonais. Chaque lot comprend aussi un essai sans carte par langue. Utiliser **Exporter les résultats JSON** pour garder les identifiants, verdicts et délais.

Sous Bash et Node 24, depuis la racine du dépôt :

```sh
node --test tests/{auto-v2,catalog-v2,frame-quality,rank-vectors,lab,pack-v2,queue-v2,glare-v2}.cjs tests/{compare-v2,demo-v2,editions-v2}.mjs
node tests/glare-retrieval.cjs
```

La seconde commande nécessite les fichiers binaires du catalogue. Ce test isole la sélection initiale sur 100 vecteurs par langue, sans caméra ni vérification géométrique. Il applique un reflet synthétique à différentes positions et orientations directement sur les grilles. Sur les 300 cas, la bonne référence est présente 148 fois parmi les 16 premières propositions classiques, 158 fois en portant simplement la liste à 20, et 294 fois avec la recherche complémentaire (jusqu’à 20 propositions). Ces chiffres mesurent uniquement la présence dans une liste.

### Résultats du 18 décembre 2026

Chromium sans GPU, moteur du commit `89bdb8a`, essais manuels simulés. Le [relevé détaillé](../tests/scanner-2.9-results.csv) contient les 165 vues et six fonds vides. Les identifiants internes des rejets sont conservés à des fins de diagnostic et ne sont pas proposés à l’utilisateur.

| Lot | Langue | Bonne carte en tête | Dont fortes | Avec reflet, en tête | Médiane par vue |
| --- | --- | ---: | ---: | ---: | ---: |
| Étendu | FR | 43/45 | 12 | 7/9 | 708 ms |
| Étendu | JP | 29/30 | 12 | 6/6 | 2 608 ms |
| Étendu | EN | 41/45 | 12 | 7/9 | 754 ms |
| Supplémentaire | FR | 15/15 | 8 | 3/3 | 840 ms |
| Supplémentaire | JP | 15/15 | 8 | 3/3 | 2 787 ms |
| Supplémentaire | EN | 15/15 | 8 | 3/3 | 863 ms |

Sur le même lot étendu, la bonne référence arrive en tête 113 fois sur 120 (98 en 02.8), dont 20 sur 24 avec reflet (13 auparavant). Les 36 résultats forts du lot sont corrects dans les deux versions. Le progrès porte sur les propositions à confirmer. Les 45 vues supplémentaires ont été choisies après les réglages et restent issues du catalogue. Les médianes excluent la préparation du moteur et incluent les éventuels téléchargements à la demande. Les essais ont été exécutés en parallèle par langue, avec des délais variables.

Sur les 165 vues, 60 résultats forts corrects, 98 bonnes premières propositions à confirmer, cinq bonnes références en deuxième ou troisième position, deux rejets et aucune erreur forte. Les six fonds vides et trois rectangles synthétiques (uni, texte, motifs) ont été rejetés. Cela ne permet pas de borner le taux d’erreur sur smartphone. Les simulations vidéo Auto avec mouvement ont réussi en 5,5 s en français, 7,6 s en japonais et 6,2 s en anglais. La reprise manuelle a fonctionné dans chaque langue.

Cas à revoir : xy2-1 en français avec reflet est désormais rejetée alors qu’elle arrivait en tête en 02.8. sv04.5-001 est encore rejetée avec reflet en français et confondue trois fois en anglais avec sv02-004. Restent aussi base1-25 en anglais avec reflet et S12a-050 en japonais sur vue nette. La priorité est de tester les coins sur des photos indépendantes, de réduire les délais du japonais et de traiter les cas où le numéro n’est pas exploitable.
