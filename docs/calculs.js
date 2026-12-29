// Calculs à partir des séances ; aucune dépendance à la page, donc testables seuls.
const PRINCIPAUX = ["Course", "Vélo", "Natation", "Ski de randonnée"];
const famille = (s) => (PRINCIPAUX.includes(s.sport) ? s.sport : "Autres");
const dplus = (s) => (s.sport === "Ski alpin" ? 0 : s.dplus || 0);
const somme = (l, f) => l.reduce((a, s) => a + f(s), 0);
const hms = (t) => { const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.round(t % 60); return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };

/** Décale une date AAAA-MM-JJ de n jours ou de n années. */
export const decaler = (date, { jours = 0, ans = 0 }) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() + ans);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
};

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

export function calculer(seances, aujourdhui) {
  const fin = seances.length && seances.at(-1).date > aujourdhui ? seances.at(-1).date : aujourdhui;
  const entre = (a, b) => seances.filter((s) => s.date > a && s.date <= b);
  const an1 = decaler(fin, { ans: -1 }), an2 = decaler(fin, { ans: -2 }), actuel = entre(an1, fin), avant = entre(an2, an1);
  const evolution = {};
  for (const [k, f] of Object.entries({ heures: (s) => s.heures, dplus, course: (s) => (s.sport === "Course" ? s.km : 0), velo: (s) => (s.sport === "Vélo" ? s.km : 0), ski: (s) => (s.sport === "Ski de randonnée" ? s.heures : 0) })) {
    const a = Math.round(somme(actuel, f)), b = Math.round(somme(avant, f));
    evolution[k] = { actuel: a, precedent: b, variation: b ? Math.round(100 * (a / b - 1)) : null };
  }
  const semaines = { recent: somme(entre(decaler(fin, { jours: -28 }), fin), (s) => s.heures) / 4, an: somme(actuel, (s) => s.heures) / (365.25 / 7) };

  const mensuel = grouper(seances, (s) => s.date.slice(0, 7), "mois"), debut24 = decaler(fin.slice(0, 7) + "-15", { jours: -699 }).slice(0, 7);
  const zones = new Map();
  for (const s of seances) {
    const annee = s.date.slice(0, 4), r = zones.get(annee) || { annee, n: 0, a: 0, b: 0, c: 0 };
    r.n++; r.a += s.h_bas; r.b += s.h_moyen; r.c += s.h_haut; zones.set(annee, r);
  }
  const jours = new Map();
  for (const s of seances) {
    const r = jours.get(s.date) || { date: s.date, charge: 0, dplus: 0, estimee: false, sports: {} };
    r.charge += s.charge || 0; r.dplus += dplus(s); r.estimee ||= !!s.charge_estimee;
    const p = (r.sports[s.sport] ||= { charge: 0, km: 0 }); p.charge += s.charge || 0; p.km += s.km;
    jours.set(s.date, r);
  }
  const courses = seances.filter((s) => s.sport === "Course" && s.t5);
  return {
    evolution, semaines, mensuel, mensuel24: mensuel.filter((r) => r.mois >= debut24),
    annuel: grouper(seances, (s) => s.date.slice(0, 4), "annee"),
    intensite: [...zones.values()].filter((r) => r.n >= 10).map((r) => { const t = r.a + r.b + r.c; return { annee: r.annee, bas: Math.round((100 * r.a) / t), moyen: Math.round((100 * r.b) / t), haut: Math.round((100 * r.c) / t) }; }),
    passages: courses.map((s) => ({ date: s.date, montre: s.montre, km: s.km, t5: s.t5, t10: s.t10, t21: s.t21 })),
    journees: [...jours.values()].sort((a, b) => b.charge - a.charge).slice(0, 8).map((r) => ({ ...r, charge: Math.round(r.charge), dplus: Math.round(r.dplus) })),
    records: [["5 km", "t5", 5], ["10 km", "t10", 10], ["Semi", "t21", 21.0975], ["Marathon", "t42", 42.195]].flatMap(([distance, k, km]) => {
      const s = courses.filter((x) => x[k]).sort((a, b) => a[k] - b[k])[0];
      return s ? [{ distance, temps: hms(s[k]), allure: hms(Math.round(s[k] / km)), jour: s.date.split("-").reverse().join("/") }] : [];
    }),
  };
}
