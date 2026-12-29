// Analyse d'une séance à partir de ses séries seconde par seconde : fréquence cardiaque, distance, altitude.
// Même code pour l'historique et pour les nouvelles séances (robot), donc des chiffres comparables.

/** Coût énergétique de la course selon la pente (Minetti, 2002), rapporté au plat. */
export const coutPente = (p) => { const i = Math.max(-0.3, Math.min(0.4, p)); return (((((155.4 * i - 30.4) * i - 43.3) * i + 46.3) * i + 19.5) * i + 3.6) / 3.6; };

const nombre = (v) => typeof v === "number" && !Number.isNaN(v);

/** Distance cumulée croissante, et altitude lissée sur 15 s (ou null si elle manque). */
export function nettoyer({ fc, dist, alt }) {
  const n = (dist || fc || []).length, d = new Float64Array(n), h = new Float64Array(n);
  let dernier = 0;
  for (let i = 0; i < n; i++) { const v = dist?.[i]; if (nombre(v) && v >= dernier) dernier = v; d[i] = dernier; h[i] = nombre(fc?.[i]) && fc[i] > 30 ? fc[i] : 0; }
  let a = null;
  if (alt && alt.some(nombre)) {
    a = new Float64Array(n); let x = alt.find(nombre), s = 0; const b = new Float64Array(n);
    for (let i = 0; i < n; i++) { if (nombre(alt[i])) x = alt[i]; b[i] = x; }
    for (let i = 0, k = 0; i < n + 7; i++) { if (i < n) { s += b[i]; k++; } if (i >= 15) { s -= b[i - 15]; k--; } if (i >= 7) a[i - 7] = s / k; }
  }
  return { n, d, h, a };
}

/** Fenêtres de deux minutes de course régulière : vitesse corrigée de la pente (m/s) et FC. */
export function fenetres({ n, d, h, a }, pas = 120, debut = 600) {
  const f = [];
  for (let i = debut; i + pas + 20 < n; i += pas) {
    const m = d[i + pas] - d[i], v = m / pas;
    if (v < 1.8 || v > 6.5) continue;
    let s = 0, k = 0, cout = 0, pmin = 1, pmax = -1;
    for (let j = i + 20; j < i + pas + 20; j++) if (h[j]) { s += h[j]; k++; }
    if (k < pas * 0.8) continue;
    if (a) for (let j = i; j < i + pas; j += 20) { const dd = d[j + 20] - d[j], p = dd > 10 ? (a[j + 20] - a[j]) / dd : 0; cout += coutPente(p) * dd; pmin = Math.min(pmin, p); pmax = Math.max(pmax, p); } else cout = m;
    f.push({ t: i, v: cout / pas, fc: s / k, pmin, pmax });
  }
  return f;
}

const mediane = (v) => { const s = [...v].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const arr = (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d;

/** Vitesse (m/s) sur le plat à la FC de référence : médiane des fenêtres régulières, hors descentes et fortes pentes. */
export function vitesseRef(f, { repos, ref }) {
  const v = f.filter((x) => x.pmin > -0.03 && x.pmax < 0.15 && x.fc >= ref - 25 && x.fc <= ref + 30).map((x) => (x.v * (ref - repos)) / (x.fc - repos));
  return v.length >= 4 ? arr(mediane(v), 3) : null;
}

/** Dérive cardiaque (%) : perte de vitesse à effort égal entre la première et la seconde moitié. */
export function derive(f, n, { repos }) {
  const g = f.filter((x) => x.pmin > -0.06 && x.pmax < 0.2), a = g.filter((x) => x.t < n / 2), b = g.filter((x) => x.t >= n / 2);
  if (n < 3600 || a.length < 6 || b.length < 6) return null;
  const e = (l) => mediane(l.map((x) => x.v / (x.fc - repos)));
  return arr(100 * (1 - e(b) / e(a)), 1);
}

/** Meilleur gain d'altitude (m) sur 10, 30 et 60 minutes, sans les passages trop rapides (remontée, voiture, capteur). */
export function montees({ n, a }) {
  const r = { m10: null, m30: null, m60: null };
  if (!a) return r;
  const faux = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) faux[i + 1] = faux[i] + (i >= 60 && Math.abs(a[i] - a[i - 60]) > 45 && a[i] > a[i - 60] ? 1 : 0);
  for (const [k, s] of [["m10", 600], ["m30", 1800], ["m60", 3600]]) {
    let m = 0;
    for (let i = 0; i + s < n; i++) if (a[i + s] - a[i] > m && faux[i + s + 1] === faux[i]) m = a[i + s] - a[i];
    r[k] = n > s && m >= s / 60 ? arr(m) : null;
  }
  return r;
}

/** Tours au kilomètre : [secondes, D+ (m), FC moyenne]. */
export function kilometres({ n, d, h, a }, longueur = 1000) {
  const t = [];
  let debut = 0, prochain = longueur, up = 0, base = a ? a[0] : 0, s = 0, k = 0;
  for (let i = 1; i < n; i++) {
    if (h[i]) { s += h[i]; k++; }
    if (a) { if (a[i] > base + 2) { up += a[i] - base; base = a[i]; } else if (a[i] < base) base = a[i]; }
    if (d[i] >= prochain) { t.push([i - debut, arr(up), k ? arr(s / k) : null]); debut = i; prochain += longueur; up = s = k = 0; }
    if (t.length >= 400) break;
  }
  return t;
}

/** Courbes allégées pour la fiche : au plus 180 points, valeurs entières. */
export function trace({ n, d, h, a }, points = 180) {
  const p = Math.min(points, n), T = [], D = [], A = [], F = [];
  for (let j = 0; j < p; j++) {
    const i0 = Math.floor((j * n) / p), i1 = Math.max(i0 + 1, Math.floor(((j + 1) * n) / p));
    let s = 0, k = 0, z = 0;
    for (let i = i0; i < i1; i++) { if (h[i]) { s += h[i]; k++; } if (a) z += a[i]; }
    T.push(i1); D.push(arr(d[i1 - 1])); F.push(k ? arr(s / k) : null); if (a) A.push(arr(z / (i1 - i0)));
  }
  return { t: T, d: D, f: F.some((x) => x) ? F : null, a: a ? A : null };
}

/** Tout ce que l'appli retient d'une séance : quelques chiffres, et de quoi dessiner sa fiche. */
export function analyser(series, sport, reglages) {
  if (!series.dist && !series.fc) return { mesures: { alt: null, vref: null, derive: null, m10: null, m30: null, m60: null }, fiche: null };
  const x = nettoyer(series), course = sport === "Course", f = course && series.dist ? fenetres(x) : [];
  return {
    mesures: { alt: x.a ? arr(mediane(x.a)) : null, vref: vitesseRef(f, reglages), derive: derive(f, x.n, reglages), ...(sport === "Natation" || sport === "Ski alpin" ? { m10: null, m30: null, m60: null } : montees(x)) },
    fiche: { ...trace(x), ...(series.dist && ["Course", "Vélo", "Autre"].includes(sport) ? { pas: sport === "Vélo" ? 5000 : 1000, km: kilometres(x, sport === "Vélo" ? 5000 : 1000) } : { km: null }) },
  };
}
