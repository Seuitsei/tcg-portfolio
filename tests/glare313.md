# Reflets et capture manuelle 3.1.3

Utiliser Node et sharp avec les dix références de geometry312.md puis les six références de contrôle suivantes.

```sh
node tests/glare313.cjs /tmp/tcg-scenes
mkdir -p /tmp/tcg-check
for card in fr/sv/sv03.5/198 en/sv/sv03.5/201 ja/S/S12a/100 fr/swsh/swsh1/1 en/base/base2/12 ja/S/S12a/150
do
  curl -fsS "https://assets.tcgdex.net/$card/low.webp" -o "/tmp/tcg-check/${card##*/}.webp" || exit 1
done
node tests/glare313.cjs /tmp/tcg-check
```

Le test applique un disque blanc dur ou diffus à trois hauteurs. Il compare deux vues de la même carte où le disque passe de gauche à droite. Les pixels viennent uniquement des deux vues. La référence sans reflet sert à mesurer la somme des écarts absolus sur les canaux RVB. Une paire est comptée comme améliorée si cette erreur baisse de plus de 20 %.

| Contrôle | Réglage | Validation |
|---|---:|---:|
| Reflet localisé sur les deux vues | 60/60 | 36/36 |
| Paires améliorées | 59/60 | 36/36 |
| Combinaison acceptée après changement de carte | 0/60 | 0/36 |
| Combinaison acceptée après décalage de trois pixels | 0/60 | 0/36 |
| Alerte sur carte de référence sans reflet ajouté | 0/10 | 0/6 |

Ces tests mesurent le traitement des pixels. Ils ne mesurent pas la reconnaissance dans le catalogue, les reflets colorés d'une vraie carte holographique ou la probabilité d'obtenir deux vues complémentaires à main levée. Une zone blanche imprimée peut encore déclencher le repère.

Pour vérifier l'interface, ouvrir la caméra, observer le repère ambré, puis décaler le reflet. Une vue combinée est réservée au déclenchement manuel après rejet de la première analyse. La carte nécessite alors une confirmation. Vérifier également que la capture automatique et l'import d'une photo fonctionnent sans combinaison.
