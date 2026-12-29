// Lancé par GitHub Actions : demande à Polar les nouvelles séances et met à jour docs/donnees/recent.chiffre.
// Le dépôt et ses journaux sont publics : ne rien afficher de personnel ici.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chiffrer, dechiffrer, nomFiche } from "../docs/chiffre.js";
import { convertir, lireFit, VERSION } from "../docs/conversion.js";

const POLAR = process.env.POLAR_URL || "https://www.polaraccesslink.com/v3";
const DOSSIER = new URL(process.env.DONNEES || "../docs/donnees/", import.meta.url), RECENT = new URL("recent.chiffre", DOSSIER);
const [cle, cleRobot] = (process.env.CLES || "").trim().split(".");
if (!cle || !cleRobot) { console.log("Le secret CLES n'est pas encore enregistré dans le dépôt."); process.exit(1); }

const jeton = await dechiffrer(await readFile(new URL("jeton.chiffre", import.meta.url)), cleRobot);
const { reglages } = await dechiffrer(await readFile(new URL("historique.chiffre", DOSSIER)), cle);
const avant = await readFile(RECENT).then((o) => dechiffrer(o, cle), (e) => { if (e.code === "ENOENT") return { lignes: {}, charge: [], erreur: null }; throw e; });
const etat = structuredClone(avant);

const polar = async (chemin, accept = "application/json") => {
  const r = await fetch(POLAR + chemin, { headers: { authorization: `Bearer ${jeton}`, accept }, signal: AbortSignal.timeout(60_000) });
  if (r.status === 401 || r.status === 403) throw new Error("acces");
  return r;
};

let accesRefuse = false;
try {
  const r = await polar("/exercises");
  if (!r.ok) throw new Error(`Polar a répondu ${r.status}`);
  for (const e of r.status === 204 ? [] : await r.json()) {
    const connue = etat.lignes[e.id];
    if (connue?.envoi === e.upload_time && connue.v === VERSION) continue;
    const id = encodeURIComponent(e.id), detail = await polar(`/exercises/${id}?samples=true`);
    if (!detail.ok) throw new Error(`Polar a répondu ${detail.status}`);
    const fit = await polar(`/exercises/${id}/fit`, "*/*");
    let resume = {};
    if (fit.status === 200) try { resume = lireFit(await fit.arrayBuffer()); } catch { console.log("Un fichier FIT n'a pas pu être lu."); }
    const { ligne, fiche } = convertir(await detail.json(), resume, reglages);
    if (fiche) {
      ligne.fiche = await nomFiche(e.id, cle);
      await mkdir(new URL("fiches/", DOSSIER), { recursive: true });
      await writeFile(new URL(`fiches/${ligne.fiche}.chiffre`, DOSSIER), await chiffrer(fiche, cle));
    }
    etat.lignes[e.id] = { ...ligne, envoi: e.upload_time };
  }
  const c = await polar("/users/cardio-load/period/days/180");
  if (c.status === 200) {
    const arr = (x) => Math.round((x ?? 0) * 10) / 10;
    etat.charge = (await c.json()).map((j) => [j.date, arr(j.cardio_load), arr(j.strain), arr(j.tolerance)]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }
  etat.erreur = null;
} catch (e) {
  // Accès refusé : la page doit le dire. Panne passagère : on réessaiera au prochain passage.
  if (e.message === "acces") { accesRefuse = avant.erreur !== "acces"; etat.erreur = "acces"; }
  console.log(e.message === "acces" ? "Polar refuse l'accès." : "Passage interrompu : " + e.message);
}

const sansDate = ({ maj, ...reste }) => JSON.stringify(reste);
if (sansDate(etat) !== sansDate(avant)) {
  etat.maj = Date.now();
  await writeFile(RECENT, await chiffrer(etat, cle));
  console.log("Fichier mis à jour.");
} else console.log("Rien de nouveau.");
if (accesRefuse) process.exitCode = 1;   // GitHub prévient par e-mail, une seule fois
