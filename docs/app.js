import { calculer, reunir, decaler } from "./calculs.js";
import { classer } from "./conversion.js";
import { dechiffrer } from "./chiffre.js";
import { donnees, choix, dessiner, COUL, nf, pct } from "./graphiques.js";

const $ = (s) => document.querySelector(s), INTERVALLE = 120_000;
const SPORTS = ["Course", "Vélo", "Natation", "Ski de randonnée", "Ski alpin", "Randonnée", "Autre"];
const memoire = { historique: [], reglages: {}, etat: { lignes: {}, charge: [] } };
let occupe = false, message = "", cle = null;

/* Lecture des fichiers chiffrés. Le dépôt donne la version la plus fraîche, la page sert de secours. */
const [compte, hote] = [location.hostname.split(".")[0], location.hostname.endsWith(".github.io")];
const DEPOT = hote ? `https://raw.githubusercontent.com/${compte}/${location.pathname.split("/")[1]}/main/docs/donnees/` : null;
class CleFausse extends Error {}
async function lire(nom, frais) {
  let r = null;
  if (DEPOT && frais) r = await fetch(DEPOT + nom, { cache: "no-store" }).catch(() => null);
  if (!r?.ok) r = await fetch("./donnees/" + nom, frais ? { cache: "no-store" } : {});
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${nom} : ${r.status}`);
  const octets = await r.arrayBuffer();
  try { return await dechiffrer(octets, cle); } catch { throw new CleFausse(); }
}
const garde = { lire: (k, d) => { try { return JSON.parse(localStorage.getItem("entrainements." + k)) ?? d; } catch { return d; } }, ecrire: (k, v) => { try { localStorage.setItem("entrainements." + k, JSON.stringify(v)); } catch { /* navigation privée */ } } };
const cree = (balise, classe, texte) => { const e = document.createElement(balise); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const local = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/* Connexion */
function demanderCle(erreur) {
  $("#appli").hidden = true; $("#attente").hidden = true; $("#connexion").hidden = false;
  $("#cle-erreur").textContent = erreur || ""; $("#cle").focus();
}
$("#connexion form").addEventListener("submit", (e) => { e.preventDefault(); cle = $("#cle").value.trim(); demarrer(); });

/* Affichage */
function quand(date) {
  const j = local();
  if (date === j) return "aujourd'hui";
  if (date === decaler(j, { jours: -1 })) return "hier";
  return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "long", ...(date.slice(0, 4) === j.slice(0, 4) ? {} : { year: "numeric" }), timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
}
const duree = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };

function afficherStatut() {
  const { maj, erreur } = memoire.etat, min = Math.round((Date.now() - maj) / 60000);
  $("#statut").textContent = occupe ? "Actualisation…"
    : erreur === "acces" ? "Polar refuse l'accès au compte : il faut le reconnecter."
    : message ? message : !maj ? "" : `Données du ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(maj)}${min < 60 ? " (à l'instant)" : ""}.`;
  $("#verifier").disabled = occupe;
}

function afficherSeances(seances) {
  $("#seances").replaceChildren(...seances.slice(-5).reverse().map((s) => {
    const li = cree("li"), t = cree("div", "t"), nom = cree("span", "nom"), p = cree("i");
    p.style.background = COUL[s.sport] || COUL.Autres;
    nom.append(p, s.inconnu && s.sport === "Autre" ? s.brut.toLowerCase().replaceAll("_", " ") || "Autre" : s.sport);
    t.append(nom, cree("span", "quand", quand(s.date)));
    li.append(t, cree("div", "d", [s.km ? `${nf(s.km, 1)}\u00a0km` : "", duree(s.heures), s.dplus ? `D+\u00a0${nf(s.dplus)}\u00a0m` : "", s.charge ? `charge\u00a0${nf(s.charge)}` : ""].filter(Boolean).join(" · ")));
    if (s.inconnu && s.brut) {
      const l = cree("label", "d", "Compter comme "), c = cree("select");
      c.append(...SPORTS.map((x) => new Option(x, x, false, x === s.sport)));
      c.addEventListener("change", () => { garde.ecrire("sports", { ...garde.lire("sports", {}), [s.brut]: c.value }); afficher(); });
      l.append(c); li.append(l);
    }
    return li;
  }));
}

function afficher() {
  const seances = reunir(memoire.historique, Object.values(memoire.etat.lignes), garde.lire("sports", {}), classer), c = calculer(seances, local());
  Object.assign(donnees, c);
  const e = c.evolution, ecrit = (id, v) => { $(id).textContent = v ?? "—"; };
  ecrit("#an-heures", nf(e.heures.actuel)); ecrit("#an-var", e.heures.variation === null ? null : pct(e.heures.variation));
  ecrit("#sem-recent", nf(c.semaines.recent, 1)); ecrit("#sem-an", nf(c.semaines.an, 1));
  for (const k of ["dplus", "course", "velo", "ski"]) { ecrit(`#k-${k}`, nf(e[k].actuel)); ecrit(`#v-${k}`, e[k].variation === null ? null : k === "ski" ? nf(e[k].precedent) : pct(e[k].variation)); }
  donnees.forme = memoire.etat.charge.map(([date, charge, contrainte, tolerance]) => ({ date, charge, contrainte, tolerance }));
  const { bas, haut, notes, sousTitreAnnees } = memoire.reglages;
  ecrit("#z-bas", `Moins de ${bas} bpm`); ecrit("#z-moyen", `${bas} à ${haut - 1}`); ecrit("#z-haut", `${haut} et plus`); ecrit("#note-ans", sousTitreAnnees);
  $("#liste-notes").replaceChildren(...notes.map((n) => cree("li", "", n)));
  afficherSeances(seances);
  $("#connexion").hidden = true; $("#attente").hidden = true; $("#appli").hidden = false;
  dessiner();
}

/* Données */
async function actualiser() {
  if (occupe || $("#appli").hidden) return;
  occupe = true; message = ""; afficherStatut();
  try {
    const recent = await lire("recent.chiffre", true);
    if (recent && recent.maj > (memoire.etat.maj || 0)) {
      const n = Object.keys(recent.lignes).filter((id) => !memoire.etat.lignes[id]).length;
      memoire.etat = recent; afficher();
      if (n) message = n === 1 ? "1 nouvelle séance ajoutée." : `${n} nouvelles séances ajoutées.`;
    }
  } catch (x) {
    console.error(x); message = navigator.onLine ? "L'actualisation a échoué. Nouvel essai dans deux minutes." : "Hors connexion : ces chiffres datent de la dernière ouverture.";
  } finally { occupe = false; afficherStatut(); }
}

async function demarrer() {
  if (!cle) return demanderCle();
  try {
    const [histo, recent] = await Promise.all([lire("historique.chiffre"), lire("recent.chiffre", true)]);
    memoire.historique = histo.lignes.map((l) => Object.fromEntries(histo.colonnes.map((c, i) => [c, l[i]])));
    memoire.reglages = histo.reglages;
    if (recent) memoire.etat = recent;
    garde.ecrire("cle", cle); afficher(); afficherStatut();
  } catch (x) {
    if (x instanceof CleFausse) { cle = null; return demanderCle("Cette clé ne correspond pas. Vérifiez qu'elle est complète."); }
    console.error(x); $("#connexion").hidden = true; $("#attente").hidden = false; $("#attente").textContent = "L'appli n'a pas pu charger vos séances. Vérifiez la connexion, puis rechargez la page.";
  }
}

document.querySelectorAll("[data-choix]").forEach((g) => g.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  g.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", o === b));
  choix[g.dataset.choix] = b.value; dessiner(g.dataset.pour);
}));
document.querySelectorAll(".leg i").forEach((i) => { i.style.background = COUL[i.dataset.c]; });
$("#verifier").addEventListener("click", actualiser);
document.addEventListener("visibilitychange", () => { if (!document.hidden) actualiser(); });
setInterval(() => (document.hidden ? null : actualiser()), INTERVALLE);
let largeur = innerWidth, attente;
addEventListener("resize", () => { if (innerWidth === largeur) return; largeur = innerWidth; clearTimeout(attente); attente = setTimeout(() => { if (!$("#appli").hidden) dessiner(); }, 150); });

// Le lien personnel contient la clé après « # » : le navigateur ne l'envoie jamais au serveur, puis elle est effacée de l'adresse.
const duLien = new URLSearchParams(location.hash.slice(1)).get("cle");
if (duLien) history.replaceState(null, "", location.pathname);
cle = duLien || garde.lire("cle", null);
demarrer();
