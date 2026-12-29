# Mes entraînements

Appli personnelle de suivi de la performance, mise à jour par un robot GitHub Actions qui lit l'API Polar AccessLink.

Ce dépôt est public, mais toutes les données (`docs/donnees/*.chiffre`, `robot/jeton.chiffre`) sont chiffrées en AES-256.
Sans la clé, la page n'affiche rien.

- `docs/` : l'appli (GitHub Pages). `app.js` gère les rubriques, `graphiques.js` dessine, `calculs.js` calcule la forme, les records et les totaux, `analyse.js` tire les mesures d'une séance seconde par seconde, `conversion.js` lit le format de Polar, `chiffre.js` chiffre et déchiffre, `sw.js` garde une copie hors connexion.
- `robot/verifier.mjs` : cherche les nouvelles séances. Lancé par `.github/workflows/verifier.yml`, ou à la main depuis l'onglet Actions.
- `outils/preparer.mjs` : a servi à chiffrer l'historique, le déroulé des séances passées et le jeton.

Réglages du dépôt : secret Actions `CLES`, et Pages publiées depuis la branche `main`, dossier `/docs`.

Les graphiques utilisent [D3](https://d3js.org) (licence ISC).
