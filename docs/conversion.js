// Transforme une séance renvoyée par Polar en une ligne comparable à l'historique.
// Changer VERSION fait relire les séances que Polar garde encore (30 jours).
import { analyser } from "./analyse.js";
export const VERSION = 3;
export const DISTANCES = { t1: 1000, t5: 5000, t10: 10000, t21: 21097, t42: 42195 };

/** Lit le seul message « session » d'un fichier FIT : sport, dénivelé. */
export function lireFit(tampon) {
  const v = new DataView(tampon), defs = {}, res = {};
  let p = v.getUint8(0);
  const fin = Math.min(p + v.getUint32(4, true), v.byteLength);
  while (p < fin) {
    const h = v.getUint8(p++);
    if (!(h & 0x80) && h & 0x40) {
      p++;
      const petit = v.getUint8(p++) === 0, num = v.getUint16(p, petit), n = v.getUint8(p + 2), champs = [];
      p += 3;
      let taille = 0;
      for (let i = 0; i < n; i++, p += 3) { champs.push([v.getUint8(p), taille]); taille += v.getUint8(p + 1); }
      if (h & 0x20) { const d = v.getUint8(p++); for (let i = 0; i < d; i++, p += 3) taille += v.getUint8(p + 1); }
      defs[h & 15] = { petit, num, champs, taille };
      continue;
    }
    const d = defs[h & 0x80 ? (h >> 5) & 3 : h & 15];
    if (!d) throw new Error("FIT illisible");
    if (d.num === 18) for (const [champ, pos] of d.champs) {
      if (champ === 5) res.sport = v.getUint8(p + pos);
      if (champ === 6) res.sousSport = v.getUint8(p + pos);
      if (champ === 22) { const a = v.getUint16(p + pos, d.petit); if (a !== 0xffff) res.dplus = a; }
    }
    p += d.taille;
  }
  return res;
}

/** Nom de sport Polar vers les catégories de l'appli ; null si on ne sait pas. */
export function classer(brut) {
  const s = (brut || "").toUpperCase();
  if (/CYCL|BIK/.test(s)) return "Vélo";
  if (/SWIM/.test(s)) return "Natation";
  if (/BACK.?COUNTRY|SKI.?TOUR|TOURING|SKI.?MOUNTAINEERING/.test(s)) return "Ski de randonnée";
  if (/DOWNHILL|ALPINE.?SKI|SNOWBOARD/.test(s)) return "Ski alpin";
  if (/RUNNING|JOGGING|TREADMILL/.test(s)) return "Course";
  if (/HIKING|WALKING|TREKKING/.test(s)) return "Randonnée";
  return null;
}

/** Secondes pour couvrir chaque distance, sans les passages avec un saut GPS (> 27 km/h sur 8 s). */
export function meilleursTemps(valeurs, distances = DISTANCES) {
  const n = valeurs.length, cumul = new Float64Array(n), sauts = new Int32Array(n + 1), res = {};
  let dernier = 0;
  for (let i = 0; i < n; i++) {
    if (valeurs[i] >= dernier) dernier = valeurs[i];
    cumul[i] = dernier;
    sauts[i + 1] = sauts[i] + (i >= 8 && dernier - cumul[i - 8] > 60 ? 1 : 0);
  }
  for (const [nom, metres] of Object.entries(distances)) {
    let debut = 0, mieux = null;
    for (let i = 0; i < n; i++) while (cumul[i] - cumul[debut] >= metres) {
      if (sauts[i + 1] === sauts[debut] && (mieux === null || i - debut < mieux)) mieux = i - debut;
      debut++;
    }
    res[nom] = mieux;
  }
  return res;
}

export function secondes(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(iso || "");
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
}

/**
 * Renvoie la ligne (les chiffres) et la fiche (les courbes) d'une séance.
 * reglages : bas et haut, seuils de FC entre les trois zones ; repos et ref, pour la vitesse à FC égale.
 */
export function convertir(e, fit, reglages) {
  const { bas, haut } = reglages;
  const serie = (type) => {
    const s = (e.samples || []).find((x) => +(x.sample_type ?? x["sample-type"]) === type);
    return s && { pas: +(s.recording_rate ?? s["recording-rate"]) || 1, valeurs: s.data.split(",").map((x) => (x === "" || x === "null" ? NaN : +x)) };
  };
  const fc = serie(0), dist = serie(10), alt = serie(3), bandes = [0, 0, 0], arr = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
  if (fc) for (const v of fc.valeurs) if (v > 0) bandes[(v >= bas) + (v >= haut)] += fc.pas / 3600;
  const brut = e.detailed_sport_info || e.sport || "", charge = e.training_load_pro?.["cardio-load"] ?? e.training_load ?? null;
  const seconde = (s) => (s && s.pas === 1 ? s.valeurs : null);
  const { mesures, fiche } = analyser({ fc: seconde(fc), dist: seconde(dist), alt: seconde(alt) }, classer(brut) || "Autre", reglages);
  const ligne = {
    v: VERSION, debut: e.start_time.slice(0, 19), date: e.start_time.slice(0, 10), brut, montre: "Polar",
    heures: arr(secondes(e.duration) / 3600, 4), km: arr((e.distance || 0) / 1000, 2), dplus: fit.dplus ?? 0,
    charge: charge === null ? null : arr(charge, 1), h_bas: arr(bandes[0], 4), h_moyen: arr(bandes[1], 4), h_haut: arr(bandes[2], 4),
    ...(dist && dist.pas === 1 ? meilleursTemps(dist.valeurs) : { t1: null, t5: null, t10: null, t21: null, t42: null }), ...mesures,
    fc_moy: e.heart_rate?.average ?? null, fc_max: e.heart_rate?.maximum ?? null, indice: e.running_index ?? null,
  };
  return { ligne, fiche };
}
