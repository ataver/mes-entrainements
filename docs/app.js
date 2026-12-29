import { calculer, reunir, decaler, ecart, pointsForts, prevoir, mediane, EPREUVES, ALTITUDE } from "./calculs.js?v=2";
import { classer } from "./conversion.js?v=2";
import { dechiffrer } from "./chiffre.js?v=2";
import { donnees, choix, actions, dessiner, cellule, barreZones, COUL, SPORTS as FAMILLES, nf, pct, signe, hms, allure, duree, jourTxt, jourCourt } from "./graphiques.js?v=2";

const $ = (s) => document.querySelector(s), INTERVALLE = 120_000;
const SPORTS = ["Course", "Vélo", "Natation", "Ski de randonnée", "Ski alpin", "Randonnée", "Autre"];
const memoire = { historique: [], reglages: {}, etat: { lignes: {}, charge: [] }, seances: [], fiches: {} };
let occupe = false, message = "", cle = null;

/* Lecture des fichiers chiffrés. Le dépôt donne la version la plus fraîche, la page sert de secours. */
const [compte, hote] = [location.hostname.split(".")[0], location.hostname.endsWith(".github.io")];
const DEPOT = hote ? `https://raw.githubusercontent.com/${compte}/${location.pathname.split("/")[1]}/main/docs/donnees/` : null;
class CleFausse extends Error {}
async function lire(nom, frais) {
  let r = null;
  if (DEPOT && frais) r = await fetch(DEPOT + nom, { cache: "no-store" }).catch(() => null);
  if (!r?.ok) r = await fetch("./donnees/" + nom, { cache: frais ? "no-store" : "no-cache" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${nom} : ${r.status}`);
  const octets = await r.arrayBuffer();
  try { return await dechiffrer(octets, cle); } catch { throw new CleFausse(); }
}
const garde = {
  lire: (k, d) => { try { return JSON.parse(localStorage.getItem("entrainements." + k)) ?? d; } catch { return d; } },
  ecrire: (k, v) => { try { localStorage.setItem("entrainements." + k, JSON.stringify(v)); } catch { /* navigation privée */ } },
};
const cree = (balise, classe, texte) => { const e = document.createElement(balise); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const ecrit = (id, v) => { $(id).textContent = v ?? "—"; };
const local = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const gras = (t) => cree("b", "", t);

/* Connexion */
function demanderCle(erreur) {
  $("#appli").hidden = true; $("#attente").hidden = true; $("#connexion").hidden = false;
  $("#cle-erreur").textContent = erreur || ""; $("#cle").focus();
}
$("#connexion form").addEventListener("submit", (e) => { e.preventDefault(); cle = $("#cle").value.trim(); demarrer(); });

/* Accueil */
function quand(date) {
  const j = local();
  if (date === j) return "aujourd'hui";
  if (date === decaler(j, { jours: -1 })) return "hier";
  return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "long", ...(date.slice(0, 4) === j.slice(0, 4) ? {} : { year: "numeric" }), timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
}
function afficherStatut() {
  const { maj, erreur } = memoire.etat, min = Math.round((Date.now() - maj) / 60000);
  $("#statut").textContent = occupe ? "Actualisation…"
    : erreur === "acces" ? "Polar refuse l'accès au compte : il faut le reconnecter."
    : message ? message : !maj ? "" : `Données du ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(maj)}${min < 5 ? " (à l'instant)" : ""}.`;
  $("#verifier").disabled = occupe;
}
const nomSport = (s) => (s.inconnu && s.sport === "Autre" ? s.brut.toLowerCase().replaceAll("_", " ") || "Autre" : s.sport);
function ligneSeance(s) {
  const li = cree("li"), a = cree("a"), t = cree("div", "t"), nom = cree("span", "nom"), p = cree("i");
  a.href = "#seance/" + s.debut; p.style.background = COUL[s.sport] || COUL.Autres;
  nom.append(p, nomSport(s)); t.append(nom, cree("span", "quand", quand(s.date)));
  a.append(t, cree("div", "d", [s.km ? `${nf(s.km, 1)}\u00a0km` : "", duree(s.heures), s.dplus ? `D+\u00a0${nf(s.dplus)}\u00a0m` : "", s.charge ? `charge\u00a0${nf(s.charge)}` : ""].filter(Boolean).join(" · ")));
  li.append(a);
  if (s.inconnu && s.brut) {
    const l = cree("label", "d", "Compter comme "), c = cree("select");
    c.append(...SPORTS.map((x) => new Option(x, x, false, x === s.sport)));
    c.addEventListener("change", () => { garde.ecrire("sports", { ...garde.lire("sports", {}), [s.brut]: c.value }); afficher(); });
    l.append(c); li.append(l);
  }
  return li;
}
function jauge(nom, v, ref, unite, d = 0) {
  const e = cree("div", "jauge"), t = cree("div", "t"), max = Math.max(v, ref) * 1.05 || 1, b = cree("div", "piste"), r = cree("span"), q = cree("i"), droite = cree("span");
  droite.append(gras(nf(v, d) + unite), ` sur ${nf(ref, d)}${unite} d'habitude`); t.append(cree("span", "", nom), droite);
  r.style.width = (100 * v) / max + "%"; q.style.left = (100 * ref) / max + "%"; b.append(r, q); e.append(t, b); return e;
}
function afficherAccueil() {
  const f = donnees.forme, n = f.at(-1), avant = f.at(-29);
  ecrit("#etat-nom", donnees.etat?.nom); ecrit("#etat-texte", donnees.etat?.texte || "");
  if (n) {
    ecrit("#k-condition", nf(n.condition)); ecrit("#k-fatigue", nf(n.fatigue)); ecrit("#k-fraicheur", signe(n.condition - n.fatigue));
    if (avant) for (const k of ["condition", "fatigue"]) ecrit("#c-" + k, `${signe(n[k] - avant[k])} en 4 semaines`);
    ecrit("#c-fraicheur", "condition moins fatigue");
  }
  const s = donnees.semaine, h = s.habituel;
  $("#semaine").replaceChildren(jauge("Durée", s.heures, h.heures, " h", 1), jauge("Dénivelé", s.dplus, h.dplus, " m"), jauge("Charge", s.charge, h.charge, ""));
  $("#dernieres").replaceChildren(...memoire.seances.slice(-5).reverse().map(ligneSeance));
  afficherObjectif();
}

/* Objectif, gardé sur l'appareil */
function lireTemps(t) {
  const m = /^\s*(?:(\d{1,2})\s*[h:]\s*)?(\d{1,3})(?:\s*[:m'’]\s*(\d{1,2}))?\s*$/.exec(t);
  if (!m) return null;
  const [h, mn, s] = [+m[1] || 0, +m[2], +m[3] || 0];
  // « 2:45 » veut dire 2 h 45 ; « 35:20 » veut dire 35 min 20.
  if (m[3] == null && m[1] != null) return h > 9 ? h * 60 + mn : h * 3600 + mn * 60;
  return h * 3600 + mn * 60 + s;
}
function afficherObjectif() {
  const o = garde.lire("objectif", null), v = $("#objectif-vue"), lien = (t, action) => { const b = cree("button", "lien", t); b.type = "button"; b.dataset.objectif = action; return b; };
  $("#objectif-form").hidden = true; v.hidden = false;
  if (!o) return v.replaceChildren(cree("p", "sub", "Indiquez votre prochaine course : l'appli compare votre niveau actuel au temps visé, jusqu'au jour J."), (() => { const a = cree("div", "actions"), b = lien("Fixer un objectif", "modifier"); b.className = "plein"; a.append(b); return a; })());
  const j = ecart(local(), o.date), tete = cree("p", "jours"), l = [];
  tete.append(gras(j > 1 ? `${nf(j)} jours` : j === 1 ? "Demain" : j === 0 ? "Aujourd'hui" : "Passé"), ` ${j > 1 ? "avant " : ": "}${o.nom}`);
  l.push(tete, cree("p", "sub", [jourTxt(o.date), EPREUVES.find((e) => e[2] === o.km)?.[0], o.temps && `visé ${hms(o.temps)}, soit ${hms(o.temps / o.km)} /km`].filter(Boolean).join(" · ")));
  if (o.km && j >= 0) {
    const p = prevoir(donnees.courses, o.km, donnees.fin, donnees.exp), t = cree("p");
    if (!p) t.textContent = "Pas assez de sorties longues ces quatre derniers mois pour estimer votre temps.";
    else {
      t.append("Estimation actuelle : ", gras(hms(p.temps)), `, soit ${hms(p.temps / o.km)} /km, d'après votre ${p.source === "Semi" ? "semi" : p.source === "Marathon" ? "marathon" : p.source} du ${jourTxt(p.date)}.`);
      if (o.temps) { const e = p.temps - o.temps, parKm = Math.abs(e) / o.km; t.append(e > 0 ? ` Il reste ${e < 90 ? `${nf(e)} s` : `${nf(e / 60)} min`} à gagner, soit ${nf(parKm)} s par km.` : ` Vous êtes déjà ${-e < 90 ? `${nf(-e)} s` : `${nf(-e / 60)} min`} sous le temps visé.`); }
    }
    l.push(t);
  }
  if (j > 0 && j <= 21) l.push(cree("p", "sub", `Avant vos meilleures courses, votre fraîcheur était de ${signe(mediane(donnees.avantCourse.map((x) => x.fraicheur)) || 0)} en médiane. Elle est aujourd'hui de ${signe(donnees.forme.at(-1).condition - donnees.forme.at(-1).fatigue)}.`));
  const a = cree("div", "actions"); a.append(lien("Modifier", "modifier"), lien("Supprimer", "supprimer")); l.push(a); v.replaceChildren(...l);
}
const formObj = $("#objectif-form"), selonDistance = () => { $("#champ-temps").hidden = formObj.elements.km.value === "0"; };
formObj.elements.km.addEventListener("change", selonDistance);
$("#objectif").addEventListener("click", (e) => {
  const a = e.target.dataset.objectif; if (!a) return;
  if (a === "supprimer") { if (!confirm("Supprimer cet objectif ?")) return; garde.ecrire("objectif", null); return afficherObjectif(); }
  if (a === "annuler") return afficherObjectif();
  const o = garde.lire("objectif", null), c = formObj.elements;
  c.nom.value = o?.nom || ""; c.date.value = o?.date || ""; c.km.value = String(o?.km ?? 42.195); c.temps.value = o?.temps ? hms(o.temps) : ""; $("#objectif-erreur").textContent = "";
  selonDistance(); formObj.hidden = false; $("#objectif-vue").hidden = true; c.nom.focus();
});
formObj.addEventListener("submit", (e) => {
  e.preventDefault();
  const c = formObj.elements, km = +c.km.value, brut = km ? c.temps.value.trim() : "", temps = brut ? lireTemps(brut) : null;
  if (brut && (!temps || temps / km < 150 || temps / km > 900)) { $("#objectif-erreur").textContent = "Ce temps ne correspond pas à la distance. Écrivez-le comme 2:45:00 ou 38:30."; return; }
  garde.ecrire("objectif", { nom: c.nom.value.trim(), date: c.date.value, km, temps }); afficherObjectif();
});

/* Forme et performance */
function afficherForme() {
  const max = donnees.forme.reduce((m, x) => (x.condition > (m?.condition || 0) ? x : m), null), n = donnees.forme.at(-1);
  if (max) ecrit("#forme-max", `Votre condition est à ${nf(n.condition)}. Votre maximum : ${nf(max.condition)}, le ${jourTxt(max.date)}.`);
  const ligne = (cells, classe) => { const tr = cree("tr", classe); tr.append(...cells.map((c) => (c instanceof Node ? c : cree("td", "", c)))); return tr; };
  $("#avant-course").replaceChildren(
    ...[...donnees.avantCourse].map((r) => ligne([(() => { const td = cree("td"), a = cree("a", "", `${r.nom} ${hms(r.temps)}`); a.href = "#seance/" + r.debut; td.append(a, cree("span", "sous", jourCourt(r.date))); return td; })(), nf(r.condition), signe(r.fraicheur), r.vref ? allure(r.vref) : "—"])),
    ...(n ? [ligne(["Aujourd'hui", nf(n.condition), signe(n.condition - n.fatigue), donnees.enduranceBas ? allure(donnees.enduranceBas.v) : "—"], "fort")] : []));
}
function afficherPerformance() {
  const e = donnees.endurance, t = $("#perf-texte"), ref = memoire.reglages.ref;
  if (e) {
    const { ici, avant } = e, d = avant ? Math.round(1000 / ici.v) - Math.round(1000 / avant.v) : null, pente = avant ? ici.pente - avant.pente : 0;
    t.replaceChildren("Ces huit dernières semaines, vous courez à ", gras(`${allure(ici.v)} /km`), ` pour ${ref} bpm${e.haut ? ", au-dessus de 1 000 m" : donnees.vref.some((p) => p.haut && ecart(p.date, donnees.fin) < 56) ? ", sorties en altitude mises à part" : ""}.`,
      d === null ? "" : Math.abs(d) < 3 ? " C'est comme il y a un an." : ` C'est ${Math.abs(d)} secondes par km de ${d > 0 ? "plus" : "moins"} qu'il y a un an.`,
      d !== null && Math.abs(pente) >= 10 ? ` Le terrain n'est pas le même : ${nf(ici.pente)} m de D+ par km, contre ${nf(avant.pente)} alors. L'écart vient donc en partie du parcours.` : "");
  } else t.textContent = donnees.vref.length ? "Pas assez de sorties régulières récentes pour situer votre allure d'endurance." : "";
  $("#temps").replaceChildren(...donnees.temps.map((r) => {
    const tr = cree("tr"), sous = (m) => (m ? [...(r.km > 1 ? [`${hms(m.temps / r.km)} /km`] : []), jourCourt(m.date)] : []), prev = cree("td");
    if (r.prevision) prev.append(hms(r.prevision.temps), cree("span", "sous", `${hms(r.prevision.temps / r.km)} /km`)); else prev.textContent = "—";
    tr.append(cree("td", "", r.nom), cellule(hms(r.record?.temps || 0), r.record, sous(r.record)), cellule(hms(r.annee?.temps || 0), r.annee, sous(r.annee)), prev); return tr;
  }));
}

/* Liste des séances */
let visibles = 30;
function preparerFiltres() {
  const f = $("#f-sport"), a = $("#f-annee"), [vf, va] = [f.value, a.value], presents = new Set(memoire.seances.map((s) => s.sport));
  f.replaceChildren(new Option("Tous", ""), ...SPORTS.filter((s) => presents.has(s)).map((s) => new Option(s, s)));
  a.replaceChildren(new Option("Toutes", ""), ...[...new Set(memoire.seances.map((s) => s.date.slice(0, 4)))].reverse().map((y) => new Option(y, y)));
  f.value = vf; a.value = va;
}
function afficherListe() {
  const sport = $("#f-sport").value, an = $("#f-annee").value, tri = $("#f-tri").value;
  const l = memoire.seances.filter((s) => (!sport || s.sport === sport) && (!an || s.date.startsWith(an))).sort((a, b) => (tri === "debut" ? (a.debut < b.debut ? 1 : -1) : (b[tri] || 0) - (a[tri] || 0)));
  const t = (k) => l.reduce((x, s) => x + (s[k] || 0), 0);
  $("#f-bilan").textContent = l.length ? `${nf(l.length)} séance${l.length > 1 ? "s" : ""} · ${nf(t("heures"))} h · ${nf(t("km"))} km · D+\u00a0${nf(l.reduce((x, s) => x + (s.sport === "Ski alpin" ? 0 : s.dplus || 0), 0))}\u00a0m` : "Aucune séance ne correspond.";
  $("#liste").replaceChildren(...l.slice(0, visibles).map(ligneSeance)); $("#plus").hidden = l.length <= visibles;
}
for (const id of ["#f-sport", "#f-annee", "#f-tri"]) $(id).addEventListener("change", () => { visibles = 30; afficherListe(); });
$("#plus").addEventListener("click", () => { visibles += 60; afficherListe(); });

/* Fiche d'une séance */
async function lireFiche(s) {
  if (s.fiche) return (memoire.fiches[s.fiche] ||= await lire(`fiches/${s.fiche}.chiffre`, true));
  if (s.v) return null;
  const an = s.date.slice(0, 4);
  return ((memoire.fiches[an] ||= await lire(`fiches-${an}.chiffre`)) || {})[s.debut] || null;
}
async function afficherSeance(debut) {
  const s = memoire.seances.find((x) => x.debut === debut);
  if (!s) { location.hash = "seances"; return; }
  const pareilles = memoire.seances.filter((x) => x.sport === s.sport && x.debut < s.debut && x.date > decaler(s.date, { ans: -1 })), hab = (f, ecrire) => { const l = pareilles.map(f).filter((v) => v > 0); return l.length >= 8 ? `médiane ${ecrire(mediane(l))}` : ""; };
  ecrit("#s-titre", nomSport(s)); ecrit("#s-quand", `${new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(s.debut + "Z"))} à ${s.debut.slice(11, 16).replace(":", " h ")}, montre ${s.montre}`);
  $("#s-forts").replaceChildren(...pointsForts(s, memoire.seances).map((t) => cree("li", "", t)));
  const c = [], met = (nom, v, sous = "") => c.push([nom, v, sous]), course = s.sport === "Course", vit = (x) => x.km / x.heures, ref = memoire.reglages.ref;
  met("Durée", duree(s.heures), hab((x) => x.heures, duree));
  if (s.km) met("Distance", `${nf(s.km, 1)} km`, hab((x) => x.km, (v) => `${nf(v, 1)} km`));
  if (s.dplus) met("Dénivelé", `${nf(s.dplus)} m`, s.sport === "Ski alpin" ? "remontées comprises" : hab((x) => x.dplus, (v) => `${nf(v)} m`));
  if (s.km > 0.3 && s.heures > 0.03) {
    if (course) met("Allure", `${hms((s.heures * 3600) / s.km)} /km`, hab((x) => (x.km ? vit(x) : 0), (v) => `${hms(3600 / v)} /km`));
    else if (s.sport === "Natation") met("Allure", `${hms((s.heures * 360) / s.km)} /100 m`, hab((x) => (x.km ? vit(x) : 0), (v) => hms(360 / v)));
    else met("Vitesse", `${nf(vit(s), 1)} km/h`, hab((x) => (x.km ? vit(x) : 0), (v) => `${nf(v, 1)} km/h`));
  }
  if (s.charge) met("Charge", nf(s.charge), s.charge_estimee ? "estimée d'après la FC" : hab((x) => x.charge, (v) => nf(v)));
  if (s.fc_moy) met("FC moyenne", `${nf(s.fc_moy)} bpm`, s.fc_max ? `maximum ${nf(s.fc_max)}` : "");
  if (s.vref) met(`Allure à ${ref} bpm`, `${allure(s.vref)} /km`, s.alt >= ALTITUDE ? `à ${nf(s.alt)} m d'altitude` : hab((x) => x.vref, (v) => `${allure(v)} /km`));
  if (s.derive != null && Math.abs(s.derive) < 40) met("Dérive cardiaque", pct(Math.round(s.derive)), s.derive < 5 ? "effort bien tenu" : s.derive < 10 ? "légère baisse sur la fin" : "nette baisse sur la fin");
  if (s.m30 >= 100 && s.sport !== "Ski alpin") met("Montée, 30 min", `${nf(s.m30 * 2)} m/h`, hab((x) => (x.m30 >= 100 ? x.m30 * 2 : 0), (v) => `${nf(v)} m/h`));
  if (s.indice) met("Running Index", nf(s.indice), "calculé par Polar");
  $("#s-chiffres").replaceChildren(...c.map(([l, v, d]) => { const e = cree("div", "card kpi"); e.append(cree("p", "l", l), cree("p", "v", v), cree("p", "c", d)); return e; }));
  const z = s.h_bas + s.h_moyen + s.h_haut; $("#s-zones").hidden = !z;
  if (z) { const p = [s.h_bas, s.h_moyen, s.h_haut].map((x) => Math.round((100 * x) / z)); $("#s-zones-barre").replaceChildren(barreZones(duree(z), { bas: p[0], moyen: p[1], haut: p[2] }, true)); }
  $("#s-km").hidden = true; donnees.seance = s; donnees.fiche = null; $("#s-courbes .plot").replaceChildren(cree("p", "msg", "Chargement du déroulé…"));
  try {
    const f = await lireFiche(s);
    if (donnees.seance !== s) return;
    donnees.fiche = f; donnees.seuils = memoire.reglages; dessiner("deroule");
    const v = s.sport === "Vélo";
    if (f?.km?.length > 1 && (v || s.sport === "Course")) { $("#s-km").hidden = false; ecrit("#s-km-titre", v ? (f.pas === 1000 ? "Vitesse au kilomètre" : "Vitesse par tranche de 5 km") : "Allure au kilomètre"); ecrit("#s-km-sous", v ? "" : "Plus la barre est haute, plus le kilomètre est rapide."); dessiner("tours"); }
  } catch (x) { console.error(x); if (donnees.seance === s) $("#s-courbes .plot").replaceChildren(cree("p", "msg", "Le déroulé n'a pas pu être chargé. Vérifiez la connexion, puis rouvrez la séance.")); }
}

/* Bilan */
function afficherBilan() {
  const e = donnees.evolution, t = $("#bilan-texte");
  t.replaceChildren("Sur les 12 derniers mois : ", gras(`${nf(e.heures.actuel)} heures`), ` d'entraînement${e.heures.variation === null ? "" : `, soit ${pct(e.heures.variation)} par rapport aux 12 mois d'avant`}.`);
  $("#k-an").replaceChildren(...[["Dénivelé", "dplus", "m"], ["Course", "course", "km"], ["Vélo", "velo", "km"], ["Ski de randonnée", "ski", "h"], ["Natation", "natation", "km"]].map(([l, k, u]) => {
    const d = cree("div", "card kpi"); d.append(cree("p", "l", l), cree("p", "v", `${nf(e[k].actuel)}\u00a0${u}`), cree("p", "c", `contre ${nf(e[k].precedent)}\u00a0${u} l'année d'avant`)); return d;
  }));
}

/* Navigation */
const VUES = { accueil: "Accueil", forme: "Forme", performance: "Performance", seances: "Séances", seance: "Séance", bilan: "Bilan" };
const hauteurs = {}; let ouverte = null, retour = "seances";
function aller() {
  const [nom, ...reste] = decodeURIComponent(location.hash.slice(1)).split("/"), v = VUES[nom] ? nom : "accueil", adresse = location.hash;
  if (v === "seance" && ouverte && ouverte.vue !== "seance") retour = ouverte.vue;
  for (const k of Object.keys(VUES)) $("#vue-" + k).hidden = k !== v;
  document.querySelectorAll("nav a").forEach((a) => { if (a.hash === "#" + (v === "seance" ? retour : v)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  document.title = `${VUES[v]} · Mes entraînements`; $("#retour").href = "#" + retour;
  const revient = ouverte?.vue === "seance" && v === retour; ouverte = { vue: v, adresse };
  if (v === "seance") afficherSeance(reste.join("/"));
  dessiner(); scrollTo(0, revient ? hauteurs[v] || 0 : 0);
}
addEventListener("scroll", () => { if (ouverte && location.hash === ouverte.adresse) hauteurs[ouverte.vue] = scrollY; }, { passive: true });
addEventListener("hashchange", () => { if (!$("#appli").hidden) aller(); });
history.scrollRestoration = "manual";
actions.ouvrir = (debut) => { location.hash = "seance/" + debut; };

/* Données */
function afficher() {
  memoire.seances = reunir(memoire.historique, Object.values(memoire.etat.lignes), garde.lire("sports", {}), classer);
  Object.assign(donnees, calculer(memoire.seances, local()));
  const { bas, haut, ref, notes, sousTitreAnnees } = memoire.reglages;
  document.querySelectorAll(".fcref").forEach((e) => { e.textContent = ref; });
  document.querySelectorAll(".leg.zones").forEach((u) => u.replaceChildren(...[["z1", `Moins de ${bas} bpm`], ["z2", `${bas} à ${haut - 1}`], ["z3", `${haut} et plus`]].map(([z, t]) => { const l = cree("li"), i = cree("i"); i.style.background = COUL[z]; l.append(i, t); return l; })));
  ecrit("#note-ans", sousTitreAnnees);
  $("#liste-notes").querySelectorAll(".perso").forEach((n) => n.remove()); $("#liste-notes").append(...notes.map((n) => cree("li", "perso", n)));
  afficherAccueil(); afficherForme(); afficherPerformance(); preparerFiltres(); afficherListe(); afficherBilan();
  const premiere = $("#appli").hidden;
  $("#connexion").hidden = true; $("#attente").hidden = true; $("#appli").hidden = false;
  if (premiere) aller(); else dessiner();
}
async function actualiser() {
  if (occupe || $("#appli").hidden) return;
  occupe = true; message = ""; afficherStatut();
  try {
    const recent = await lire("recent.chiffre", true);
    if (recent && recent.maj > (memoire.etat.maj || 0)) {
      const n = Object.keys(recent.lignes).filter((id) => !memoire.etat.lignes[id]).length;
      memoire.etat = recent; afficher();
      if (n) message = n === 1 ? "1 nouvelle séance ajoutée." : `${n} nouvelles séances ajoutées.`;
    } else if (donnees.fin < local()) afficher();   // l'appli est restée ouverte après minuit
  } catch (x) {
    console.error(x); message = navigator.onLine ? "L'actualisation a échoué. Nouvel essai dans deux minutes." : "Hors connexion : ces chiffres datent de la dernière ouverture.";
  } finally { occupe = false; afficherStatut(); }
}
/** Installe la copie hors connexion, puis lui confie ce que cette première ouverture a déjà téléchargé. */
async function preparerHorsConnexion() {
  if (!navigator.serviceWorker) return;
  try {
    await navigator.serviceWorker.register("./sw.js");
    const r = await navigator.serviceWorker.ready;
    r.active.postMessage([location.origin + location.pathname, ...performance.getEntriesByType("resource").map((e) => e.name)]);
  } catch (x) { console.warn(x); }
}
async function demarrer() {
  if (!cle) return demanderCle();
  try {
    const [histo, recent] = await Promise.all([lire("historique.chiffre"), lire("recent.chiffre", true)]);
    memoire.historique = histo.lignes.map((l) => Object.fromEntries(histo.colonnes.map((c, i) => [c, l[i]])));
    memoire.reglages = histo.reglages;
    if (recent) memoire.etat = recent;
    garde.ecrire("cle", cle); afficher(); afficherStatut();
    preparerHorsConnexion();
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
document.querySelectorAll(".leg.sports").forEach((u) => u.append(...FAMILLES.map((s) => { const l = cree("li"), i = cree("i"); i.dataset.c = s; l.append(i, s); return l; })));
document.querySelectorAll(".leg i[data-c]").forEach((i) => { i.style.background = COUL[i.dataset.c]; });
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
