# Cadrage caméra 3.1.2

Exécuter depuis la racine du dépôt avec Node, sharp et le fichier OpenCV du dépôt. Le second argument facultatif est le chemin vers les fichiers vision.js et v2.js de la version de comparaison.

```sh
mkdir -p /tmp/tcg-scenes
for card in fr/base/base1/5 en/sv/sv03.5/199 ja/S/S12a/177 fr/swsh/swsh4/12 fr/base/base1/4 en/sv/sv04.5/001 ja/S/S12a/050 fr/xy/xy2/1 en/base/base1/25 ja/SV/SV2a/012
do
  curl -fsS "https://assets.tcgdex.net/$card/low.webp" -o "/tmp/tcg-scenes/${card##*/}.webp" || exit 1
done
node tests/geometry312.cjs /tmp/tcg-scenes
```

Dix projections déterministes par carte sur fond uni de 540 × 800 pixels, dont quatre translations de 14 à 16 % de la dimension du guide. Les quatre premières cartes ont servi à ajuster le détecteur, les six suivantes à le contrôler. La mesure porte sur le cadrage de la caméra avant la recherche dans le catalogue. Le moteur peut encore récupérer une carte mal cadrée par d’autres méthodes.

| Mesure sur 100 vues | 3.1.1 | 3.1.2 |
|---|---:|---:|
| Quadrilatère détecté | 40 | 100 |
| Erreur maximale des quatre coins au plus égale à 10 pixels | 37 | 99 |
| Correspondance géométrique avec la référence connue après correction | 39 | 100 |

La dernière ligne exige au moins 24 points concordants avec une couverture de 22 %. Elle ne mesure pas l’identification parmi toutes les cartes du catalogue. Les scènes favorisent volontairement les écarts de cadrage. La proportion de réussite ne se transpose pas aux photos réelles.

Les tests du moteur sur images fixes conservent le traitement antérieur. Seul le flux caméra demande le raffinement des contours.
