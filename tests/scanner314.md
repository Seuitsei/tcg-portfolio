# Vérifier les éditions et les photos recadrées

Les fichiers de référence sont lus localement. Les sept images sont téléchargeables chez TCGdex.

```sh
mkdir -p /tmp/editions
for path in en/sv/sv04.5/001 en/sv/sv02/004 fr/sv/sv04.5/001 fr/sv/sv02/004 ja/S/S12a/050 ja/S/S10b/030 fr/base/base1/5
do
  name=$(echo "$path" | tr / -)
  curl -fsS "https://assets.tcgdex.net/$path/low.webp" -o "/tmp/editions/$name.webp" || exit 1
done
node tests/print314.cjs /tmp/editions
node tests/compare314.mjs
python tests/scanner31.py essai-314 --baseline tests/baseline31.csv
```

Le test de détail utilise Node avec sharp. Chaque paire est présentée dans les deux sens, avec quatre décalages verticaux et deux niveaux de luminosité. Une zone masquée ou deux références identiques doivent conduire à une abstention. Pour comparer une autre version, ajouter le chemin de son fichier print-detail.js après le répertoire des images.

Le classement visuel compare les motifs imprimés du bas de la carte. Il ne transcrit pas de chiffres arbitraires. La comparaison intervient sur des propositions proches déjà vérifiées géométriquement. Elle ne donne jamais le statut de correspondance forte. Pour les références japonaises alternatives, le descripteur doit rester proche de celui du catalogue local.

## Essais dans le navigateur

1. Importer fr-base-base1-5.webp en français, sans ajouter de marge. Vérifier la proposition Mélofée.
2. En anglais, importer en-sv-sv04.5-001.webp. Ouvrir la comparaison et saisir 004/193. Choisir cette édition doit basculer la fiche sur Paldea Evolved sans ajouter de carte au classeur.
3. Vérifier que la saisie de 999/999 désactive la sélection et que Fermer conserve le choix précédent.
4. Vérifier une photo avec marge et les simulations vidéo automatique FR, EN et JP.
