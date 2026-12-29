// Outil lancé hors du dépôt public : chiffre l'historique, les fiches par année et, si on le donne, le jeton Polar.
// Usage : node outils/preparer.mjs FICHIER_CLES HISTORIQUE.json FICHES.json REGLAGES.json [FICHIER_JETON.json]
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { chiffrer } from "../docs/chiffre.js";
const [cles, histo, fiches, reglages, jeton] = process.argv.slice(2), lire = async (f) => JSON.parse(await readFile(f));
const nouvelle = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
const lues = await readFile(cles, "utf8").catch(() => null), valeur = lues?.trim() || `${nouvelle()}.${nouvelle()}`;
if (!lues) await writeFile(cles, valeur + "\n", { mode: 0o600 });
const [page, robot] = valeur.split("."), D = new URL("../docs/donnees/", import.meta.url);
await mkdir(D, { recursive: true });
await writeFile(new URL("historique.chiffre", D), await chiffrer({ ...(await lire(histo)), reglages: await lire(reglages) }, page));
for (const [annee, f] of Object.entries(await lire(fiches))) await writeFile(new URL(`fiches-${annee}.chiffre`, D), await chiffrer(f, page));
if (jeton) await writeFile(new URL("../robot/jeton.chiffre", import.meta.url), await chiffrer((await lire(jeton)).access_token, robot));
console.log("Données chiffrées.");
