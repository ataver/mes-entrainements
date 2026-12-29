# Mes entraînements

Page personnelle de suivi sportif, mise à jour par un robot GitHub Actions qui lit l'API Polar AccessLink.

Ce dépôt est public, mais toutes les données (`docs/donnees/*.chiffre`, `robot/jeton.chiffre`) sont chiffrées en AES-256.
Sans la clé, la page n'affiche rien.

- `docs/` : la page (GitHub Pages). `conversion.js` transforme une séance en ligne, `calculs.js` fait les totaux, `graphiques.js` dessine, `chiffre.js` déchiffre.
- `robot/verifier.mjs` : cherche les nouvelles séances. Lancé par `.github/workflows/verifier.yml`, ou à la main depuis l'onglet Actions.
- `outils/preparer.mjs` : a servi à chiffrer l'historique et le jeton.

Réglages du dépôt : secret Actions `CLES`, et Pages publiées depuis la branche `main`, dossier `/docs`.

Les graphiques utilisent [D3](https://d3js.org) (licence ISC).
