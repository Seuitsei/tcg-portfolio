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
