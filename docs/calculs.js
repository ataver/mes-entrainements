// Calculs à partir des séances ; aucune dépendance à la page, donc testables seuls.
const PRINCIPAUX = ["Course", "Vélo", "Natation", "Ski de randonnée"];
export const famille = (s) => (PRINCIPAUX.includes(s.sport) ? s.sport : "Autres");
const dplus = (s) => (s.sport === "Ski alpin" ? 0 : s.dplus || 0);
const somme = (l, f) => l.reduce((a, s) => a + f(s), 0);
export const mediane = (v) => { if (!v.length) return null; const s = [...v].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const EPREUVES = [["1 km", "t1", 1], ["5 km", "t5", 5], ["10 km", "t10", 10], ["Semi", "t21", 21.0975], ["Marathon", "t42", 42.195]];
export const ALTITUDE = 1000;   // au-dessus, l'allure à effort égal n'est plus comparable à celle de plaine
const RECENT = 120;   // jours pris en compte pour prévoir un temps de course

/** Décale une date AAAA-MM-JJ de n jours ou de n années. */
export const decaler = (date, { jours = 0, ans = 0 }) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() + ans);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
};
export const ecart = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
export const lundi = (date) => decaler(date, { jours: -((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7) });

function grouper(seances, cle, nom) {
  const m = new Map();
  for (const s of seances) {
    const c = cle(s), sport = famille(s), k = c + sport;
    const r = m.get(k) || { [nom]: c, sport, heures: 0, dplus: 0, charge: 0 };
    r.heures += s.heures; r.charge += s.charge || 0; r.dplus += dplus(s);
    m.set(k, r);
  }
  return [...m.values()];
}

/** Réunit historique et séances reçues de Polar, sans compter deux fois une même séance. */
export function reunir(historique, recues, sports, classer) {
  const connues = historique.map((h) => Date.parse(h.debut + "Z"));
  const plus = recues.filter((r) => { const t = Date.parse(r.debut + "Z"); return !connues.some((c) => Math.abs(c - t) < 120_000); })
    .map((r) => { const sur = sports[r.brut] || classer(r.brut); return { ...r, sport: sur || "Autre", inconnu: !classer(r.brut) }; });
  return [...historique, ...plus].sort((a, b) => (a.debut < b.debut ? -1 : 1));
}

/** Condition (moyenne pondérée sur 42 jours) et fatigue (7 jours) à partir de la charge cardio de chaque jour. */
export function modele(seances, fin) {
  if (!seances.length) return [];
  const parHeure = {}, jours = new Map();
  for (const s of seances) if (s.charge && s.heures > 0.2) (parHeure[s.sport] ||= []).push(s.charge / s.heures);
  const defaut = mediane(Object.values(parHeure).flat()) || 0, taux = Object.fromEntries(Object.entries(parHeure).map(([k, v]) => [k, mediane(v)]));
  // Sans fréquence cardiaque, la charge est estimée d'après la durée et le sport.
  for (const s of seances) jours.set(s.date, (jours.get(s.date) || 0) + (s.charge ?? s.heures * (taux[s.sport] ?? defaut)));
  const r = [];
  let condition = 0, fatigue = 0;
  for (let d = seances[0].date; d <= fin; d = decaler(d, { jours: 1 })) {
    const charge = jours.get(d) || 0;
    condition += (charge - condition) / 42; fatigue += (charge - fatigue) / 7;
    r.push({ date: d, charge, condition, fatigue });
  }
  return r;
}

/** État du jour, d'après le rapport entre fatigue et condition. */
export function etatForme({ condition, fatigue }) {
  const r = condition > 5 ? fatigue / condition : 1;
  if (r > 1.35) return { nom: "Fatigue élevée", texte: "Votre charge récente dépasse nettement votre niveau habituel." };
  if (r > 1.08) return { nom: "En charge", texte: "Vous faites plus que d'habitude : c'est ce qui construit la condition, si du repos suit." };
  if (r > 0.8) return { nom: "Équilibre", texte: "Votre charge récente correspond à votre niveau habituel." };
  if (r > 0.45) return { nom: "Fraîcheur", texte: "Vous avez levé le pied : bon moment pour une course ou une séance exigeante." };
  return { nom: "Repos prolongé", texte: "Votre charge récente est très basse : la condition commence à baisser." };
}

/** Exposant personnel : comment l'allure baisse quand la distance augmente, d'après vos propres records. */
export function exposant(records) {
  const p = EPREUVES.slice(1).filter(([, k]) => records[k]).map(([, k, km]) => [Math.log(km), Math.log(records[k].temps)]);
  if (p.length < 3) return 1.06;
  const mx = somme(p, (x) => x[0]) / p.length, my = somme(p, (x) => x[1]) / p.length;
  return Math.max(1.02, Math.min(1.12, somme(p, ([x, y]) => (x - mx) * (y - my)) / somme(p, ([x]) => (x - mx) ** 2)));
}
const meilleur = (courses, k) => courses.reduce((m, s) => (s[k] && (!m || s[k] < m.temps) ? { temps: s[k], date: s.date, debut: s.debut } : m), null);

/** Temps possible sur une distance, d'après les meilleurs passages récents. */
export function prevoir(courses, km, fin, exp) {
  const recentes = courses.filter((s) => ecart(s.date, fin) <= RECENT && s.date <= fin);
  let r = null;
  for (const [nom, k, d] of EPREUVES.slice(1)) {
    if (d < km / 9) continue;
    const m = meilleur(recentes, k), t = m && m.temps * (km / d) ** exp;
    if (t && (!r || t < r.temps)) r = { temps: t, source: nom, date: m.date };
  }
  return r;
}

/** Ce qu'une séance a de remarquable par rapport aux douze mois qui la précèdent. */
export function pointsForts(s, seances) {
  const avant = seances.filter((x) => x.debut < s.debut && x.date > decaler(s.date, { ans: -1 }) && x.sport === s.sport);
  if (avant.length < 8) return [];
  const rang = (f, sens) => { const v = f(s); return v ? 1 + avant.filter((x) => { const w = f(x); return w && (sens > 0 ? w > v : w < v); }).length : null; };
  const n = (r) => (r === 1 ? "Meilleur" : `${r}e meilleur`), l = (r) => (r === 1 ? "La plus longue" : `${r}e plus longue`), r = [];
  if (s.sport === "Course") for (const [nom, k] of [...EPREUVES].reverse()) { const x = rang((y) => y[k], -1); if (x && x <= 3) r.push(`${n(x)} ${nom === "Semi" ? "semi" : nom === "Marathon" ? "marathon" : nom} sur 12 mois`); }
  const h = rang((y) => y.heures, 1), d = rang(dplus, 1), m = rang((y) => y.m30, 1), c = rang((y) => y.charge, 1);
  if (h && h <= 3) r.push(`${l(h)} séance de ce sport sur 12 mois`);
  if (d && d <= 3) r.push(`${d === 1 ? "Plus gros" : `${d}e plus gros`} dénivelé sur 12 mois`);
  if (m && m <= 3) r.push(`${n(m)} montée de 30 minutes sur 12 mois`.replace("Meilleur ", "Meilleure ").replace("meilleur ", "meilleure "));
  if (c && c <= 3 && r.length < 3) r.push(`${c}e charge la plus élevée sur 12 mois`.replace("1e charge", "Charge"));
  return r.slice(0, 4);
}

export function calculer(seances, aujourdhui) {
  const fin = seances.length && seances.at(-1).date > aujourdhui ? seances.at(-1).date : aujourdhui;
  const entre = (a, b) => seances.filter((s) => s.date > a && s.date <= b);
  const an1 = decaler(fin, { ans: -1 }), an2 = decaler(fin, { ans: -2 }), actuel = entre(an1, fin), avant = entre(an2, an1);
  const evolution = {};
  for (const [k, f] of Object.entries({ heures: (s) => s.heures, dplus, course: (s) => (s.sport === "Course" ? s.km : 0), velo: (s) => (s.sport === "Vélo" ? s.km : 0), ski: (s) => (s.sport === "Ski de randonnée" ? s.heures : 0), natation: (s) => (s.sport === "Natation" ? s.km : 0) })) {
    const a = Math.round(somme(actuel, f)), b = Math.round(somme(avant, f));
    evolution[k] = { actuel: a, precedent: b, variation: b ? Math.round(100 * (a / b - 1)) : null };
  }

  /* Forme et semaines */
  const forme = modele(seances, fin), jour = Object.fromEntries(forme.map((r) => [r.date, r]));
  const semaines = new Map();
  for (let d = lundi(decaler(fin, { jours: -25 * 7 })); d <= fin; d = decaler(d, { jours: 7 })) semaines.set(d, { semaine: d, heures: 0, dplus: 0, charge: 0, sports: {} });
  for (const s of seances) {
    const r = semaines.get(lundi(s.date)); if (!r) continue;
    const p = (r.sports[famille(s)] ||= { heures: 0, dplus: 0, charge: 0 });
    for (const x of [r, p]) { x.heures += s.heures; x.dplus += dplus(s); x.charge += s.charge || 0; }
  }
  const hebdo = [...semaines.values()], semaine = hebdo.at(-1), quatre = hebdo.slice(-5, -1), moy = (k) => somme(quatre, (r) => r[k]) / 4;
  const debutSemaine = lundi(fin);
  semaine.habituel = { heures: moy("heures"), dplus: moy("dplus"), charge: moy("charge") };
  semaine.jours = [...Array(7)].map((_, i) => { const d = decaler(debutSemaine, { jours: i }), l = seances.filter((s) => s.date === d); return { date: d, futur: d > fin, sports: l.map((s) => [famille(s), s.heures]), heures: somme(l, (s) => s.heures) }; });

  /* Course */
  const courses = seances.filter((s) => s.sport === "Course" && s.km), records = {}, annee = {};
  for (const [, k] of EPREUVES) { records[k] = meilleur(courses, k); annee[k] = meilleur(courses.filter((s) => s.date > an1), k); }
  const exp = exposant(records);
  const temps = EPREUVES.map(([nom, k, km]) => ({ nom, km, record: records[k], annee: annee[k], prevision: k === "t1" ? null : prevoir(courses, km, fin, exp) }));
  const vref = courses.filter((s) => s.vref).map((s) => ({ date: s.date, debut: s.debut, v: s.vref, haut: s.alt >= ALTITUDE, alt: s.alt, pente: dplus(s) / s.km })), mois = new Map();
  for (const p of vref) { const m = p.date.slice(0, 7) + (p.haut ? "h" : ""); if (!mois.has(m)) mois.set(m, []); mois.get(m).push(p); }
  const vrefMois = [...mois].filter(([, l]) => l.length >= 3).map(([m, l]) => ({ mois: m.slice(0, 7), haut: l[0].haut, v: mediane(l.map((p) => p.v)), n: l.length, pente: mediane(l.map((p) => p.pente)) }));
  // Allure des huit dernières semaines, et la même période un an avant, sur des sorties d'altitude comparable.
  const periode = (f, haut) => { const l = vref.filter((p) => p.haut === haut && p.date > decaler(f, { jours: -56 }) && p.date <= f); return l.length >= 4 ? { v: mediane(l.map((p) => p.v)), pente: mediane(l.map((p) => p.pente)), n: l.length } : null; };
  const endurance = [false, true].map((haut) => ({ haut, ici: periode(fin, haut), avant: periode(an1, haut) })).filter((e) => e.ici).sort((a, b) => !!b.avant - !!a.avant)[0] || null;
  // La forme la veille des meilleures performances, une seule fois par date.
  const vus = new Set(), avantCourse = [];
  for (const [nom, k] of [...EPREUVES].reverse().slice(0, 3)) for (const s of courses.filter((x) => x[k]).sort((a, b) => a[k] - b[k]).slice(0, 3)) {
    const veille = jour[decaler(s.date, { jours: -1 })];
    if (vus.has(s.date) || !veille) continue;
    vus.add(s.date);
    const v = vref.filter((p) => { const e = ecart(p.date, s.date); return !p.haut && e > 0 && e <= 56; }).map((p) => p.v);
    avantCourse.push({ nom, temps: s[k], date: s.date, debut: s.debut, condition: veille.condition, fraicheur: veille.condition - veille.fatigue, vref: v.length >= 4 ? mediane(v) : null });
  }

  /* Montée */
  const montee = [];
  for (const sport of ["Course", "Vélo", "Ski de randonnée"]) {
    const l = seances.filter((s) => s.sport === sport && s.m10), top = (liste, k) => liste.reduce((m, s) => (s[k] && (!m || s[k] > m.v) ? { v: s[k], date: s.date, debut: s.debut } : m), null);
    if (l.length < 5) continue;
    const rec = l.filter((s) => s.date > an1);
    montee.push({ sport, lignes: [["10 min", "m10", 6], ["30 min", "m30", 2], ["1 h", "m60", 1]].map(([nom, k, f]) => ({ nom, record: top(l, k) && { ...top(l, k), v: top(l, k).v * f }, annee: top(rec, k) && { ...top(rec, k), v: top(rec, k).v * f } })) });
  }
  const monteeAn = seances.filter((s) => s.m30 && ["Course", "Vélo", "Ski de randonnée"].includes(s.sport)).map((s) => ({ date: s.date, debut: s.debut, sport: s.sport, v: s.m30 * 2 })).filter((p) => p.v >= 200);
  const nage = seances.filter((s) => s.sport === "Natation" && s.km >= 0.4).map((s) => ({ date: s.date, debut: s.debut, km: s.km, allure: (s.heures * 3600) / (s.km * 10) })).filter((p) => p.allure >= 70 && p.allure <= 240);

  /* Volumes */
  const mensuel = grouper(seances, (s) => s.date.slice(0, 7), "mois"), debut24 = decaler(fin.slice(0, 7) + "-15", { jours: -699 }).slice(0, 7);
  const tauxZones = (cle, filtre, min) => {
    const z = new Map();
    for (const s of seances.filter(filtre)) { const c = cle(s), r = z.get(c) || { periode: c, n: 0, a: 0, b: 0, c: 0 }; r.n++; r.a += s.h_bas; r.b += s.h_moyen; r.c += s.h_haut; z.set(c, r); }
    return [...z.values()].filter((r) => r.n >= min && r.a + r.b + r.c > 0).map((r) => { const t = r.a + r.b + r.c; return { periode: r.periode, bas: Math.round((100 * r.a) / t), moyen: Math.round((100 * r.b) / t), haut: Math.round((100 * r.c) / t) }; });
  };
  const parJour = new Map();
  for (const s of seances) {
    const r = parJour.get(s.date) || { date: s.date, charge: 0, dplus: 0, heures: 0, estimee: false, sports: {} };
    r.charge += s.charge || 0; r.dplus += dplus(s); r.heures += s.heures; r.estimee ||= !!s.charge_estimee;
    const p = (r.sports[s.sport] ||= { charge: 0, km: 0 }); p.charge += s.charge || 0; p.km += s.km;
    parJour.set(s.date, r);
  }
  const cumul = {};
  for (const s of seances) {
    const a = s.date.slice(0, 4), j = ecart(a + "-01-01", s.date), r = (cumul[a] ||= []), p = r.at(-1);
    const v = { heures: s.heures, dplus: dplus(s), course: s.sport === "Course" ? s.km : 0 };
    r.push({ j, date: s.date, heures: (p?.heures || 0) + v.heures, dplus: (p?.dplus || 0) + v.dplus, course: (p?.course || 0) + v.course });
  }
  return {
    fin, evolution, forme, semaine, hebdo, etat: forme.length ? etatForme(forme.at(-1)) : null,
    temps, exp, vref, vrefMois, endurance, enduranceBas: periode(fin, false), avantCourse, montee, monteeAn, nage, courses,
    mensuel, mensuel24: mensuel.filter((r) => r.mois >= debut24), annuel: grouper(seances, (s) => s.date.slice(0, 4), "annee"),
    zonesAn: tauxZones((s) => s.date.slice(0, 4), () => true, 10), zonesMois: tauxZones((s) => s.date.slice(0, 7), (s) => s.date > decaler(fin.slice(0, 7) + "-01", { jours: -335 }), 1),
    passages: courses.filter((s) => s.t5).map((s) => ({ date: s.date, debut: s.debut, montre: s.montre, km: s.km, t5: s.t5, t10: s.t10, t21: s.t21 })),
    journees: [...parJour.values()].sort((a, b) => b.charge - a.charge).slice(0, 8).map((r) => ({ ...r, charge: Math.round(r.charge), dplus: Math.round(r.dplus) })),
    parJour, cumul,
  };
}
