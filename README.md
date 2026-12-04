# CHEEFME

Appli web installable (PWA) d'inventaire alimentaire : stock, idées de plats, liste de courses, nutrition (estimations Ciqual ANSES).

- Le site publié est dans `docs/` (GitHub Pages).
- Le code source est dans `src/index.html` (tout le code de l'appli) ; `src/sw.js` gère le hors ligne.
- `recettes.json` est la base de recettes ; elle est intégrée dans `index.html` et rechargée en ligne à chaque ouverture.
- Liste de courses partagée (Firebase) : voir `GUIDE-liste-partagee.md`.
- Pour reconstruire : `./build.sh`, puis publier `docs/`.
