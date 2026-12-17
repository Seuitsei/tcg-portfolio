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
