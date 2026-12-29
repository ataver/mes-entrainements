// À lancer une fois, hors du dépôt public : chiffre l'historique et le jeton Polar.
// Usage : node outils/preparer.mjs HISTORIQUE.json REGLAGES.json FICHIER_JETON.json FICHIER_CLES
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { chiffrer } from "../docs/chiffre.js";
const [histo, reglages, jeton, cles] = process.argv.slice(2);
const nouvelle = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
const lues = await readFile(cles, "utf8").catch(() => null), valeur = lues?.trim() || `${nouvelle()}.${nouvelle()}`;
if (!lues) await writeFile(cles, valeur + "\n", { mode: 0o600 });
const [page, robot] = valeur.split("."), D = new URL("../docs/donnees/", import.meta.url);
await mkdir(D, { recursive: true });
await writeFile(new URL("historique.chiffre", D), await chiffrer({ ...JSON.parse(await readFile(histo)), reglages: JSON.parse(await readFile(reglages)) }, page));
await writeFile(new URL("../robot/jeton.chiffre", import.meta.url), await chiffrer(JSON.parse(await readFile(jeton)).access_token, robot));
console.log("Historique et jeton chiffrés.");
