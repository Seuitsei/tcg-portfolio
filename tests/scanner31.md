# Scanner 3.1.0

Le banc évalue le moteur 2.9 utilisé dans la V3. Les 33 références TCGdex sont réparties entre un lot étendu et un lot supplémentaire par langue. Chaque référence produit sept vues synthétiques de 540 × 720 pixels. Les cinq premières reprennent les conditions de la 2.9. Les deux autres appliquent deux fois un filtre uniforme séparable de rayon 2 ou 6 pixels. Un fond vide précède chaque lot.

## Relancer la comparaison

Utiliser Python 3 et Chromium avec Playwright. Exécuter depuis la racine du dépôt.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/scanner31.py essai-01 --baseline tests/baseline31.csv
python tests/scanner31.py essai-02 --baseline essai-01
node tests/metrics31.mjs
```

Chaque dossier de sortie doit être nouveau. Pour un serveur local, ajouter par exemple `--url http://localhost:8000/v3/` en servant la racine du dépôt. Les images du catalogue nécessitent une connexion. Le banc n'ouvre aucune caméra. Les six rapports JSON restent dans le dossier de sortie. Ils peuvent être comparés séparément dans la page de tests sur le même lot et la même langue.

La commande signale une perte de première place, une perte de confiance forte sur la bonne carte, une erreur forte, un fond non rejeté ou un essai incomplet. Une perte de confiance peut être souhaitable, notamment si l'image est dégradée. Examiner les cas signalés avant toute décision.

## Interpréter la référence

Le fichier baseline31.csv contient les mesures réalisées en parallèle par langue avec Chromium 131. Chaque analyse inclut les chargements à la demande mais exclut l'initialisation et la récupération de l'image d'entrée. Les temps dépendent de la machine, du réseau et du cache. Pour évaluer un changement de vitesse, refaire deux séries sur le même appareil dans les mêmes conditions. Une mise à jour des images distantes peut modifier les résultats.

Un rejet ne vaut jamais une première place, même si le moteur renvoie des candidats internes. Sur une vue très floue, un rejet prudent est préférable à une identification forte erronée. Les tests ne couvrent ni l'autofocus physique, ni les reflets réels, ni la capture vidéo automatique. Les cartes proviennent du même catalogue que les références de reconnaissance. Ces scores ne prédisent donc pas la précision en conditions réelles.
