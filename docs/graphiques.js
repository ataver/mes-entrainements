// Dessin des graphiques (D3).
/* global d3 */
export const donnees = {};
export const choix = { mesure: "heures", distance: "t10", periode: "2ans", formeP: "365", hebdoM: "charge", vrefP: "2", montee: "Course", cumulM: "heures", zonesP: "zonesMois" };
export const actions = { ouvrir() {} };
const dessins = {};
/** Dessine les graphiques visibles ; les autres le seront à l'ouverture de leur rubrique. */
export const dessiner = (nom) => document.querySelectorAll(nom ? `[data-dessin="${nom}"]` : "[data-dessin]").forEach((el) => { if (el.offsetParent) dessins[el.dataset.dessin](el); });

export const SPORTS = ["Course", "Vélo", "Natation", "Ski de randonnée", "Autres"];
const teinte = (p) => `color-mix(in srgb, var(--s6) ${p}%, var(--color-panel))`;
export const COUL = { Autres: "var(--cds-chart-muted)", condition: "var(--color-fg)", fatigue: "var(--cds-chart-muted)", fraicheur: teinte(45), altitude: "var(--color-fg)", z1: teinte(45), z2: teinte(72), z3: teinte(100) };
SPORTS.slice(0, 4).forEach((s, i) => { COUL[s] = `var(--s${i})`; });

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MC = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const nf = (n, d = 0) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
export const signe = (v, d = 0) => { const a = nf(Math.abs(v), d); return (/[1-9]/.test(a) ? (v > 0 ? "+" : "−") : "") + a; };
export const pct = (v) => `${signe(v)}\u00a0%`;
export const jourTxt = (s) => `${+s.slice(8, 10) === 1 ? "1er" : +s.slice(8, 10)} ${MOIS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
export const jourCourt = (s) => `${+s.slice(8, 10)} ${MC[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const moisTxt = (m) => `${MOIS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const utc = (s) => new Date(s + "T00:00:00Z"), iso = (t) => t.toISOString().slice(0, 10);
export const hms = (t) => { t = Math.round(t); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };
export const allure = (v) => hms(1000 / v);

/* Outils de dessin */
const vide = (el, texte = "Pas encore de données.") => { const p = document.createElement("p"); p.className = "msg"; p.textContent = texte; el.replaceChildren(p); };
const bulle = (el) => {
  const t = document.createElement("div"); t.className = "tip"; t.hidden = true; el.append(t);
  return {
    montre(x, y, titre, lignes) {
      const b = document.createElement("b"); b.textContent = titre;
      t.replaceChildren(b, ...lignes.map(([a, v]) => { const d = document.createElement("div"), p = document.createElement("span"), q = document.createElement("span"); p.textContent = a; q.textContent = v; d.append(p, q); return d; }));
      t.hidden = false;
      const w = t.offsetWidth, h = t.offsetHeight;
      t.style.left = Math.max(0, Math.min(el.clientWidth - w, x + 14 + w > el.clientWidth ? x - w - 14 : x + 14)) + "px";
      t.style.top = Math.max(0, Math.min(el.clientHeight - h, y - h / 2)) + "px";
    },
    cache() { t.hidden = true; },
  };
};
const toile = (el, h, label) => {
  el.replaceChildren();
  const w = Math.max(260, el.clientWidth);
  return [d3.select(el).append("svg").attr("height", h).attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img").attr("aria-label", label), w];
};
const texte = (svg, x, y, t, ancre = "middle", classe = null) => svg.append("text").attr("class", classe).attr("x", x).attr("y", y).attr("text-anchor", ancre).text(t);
const grille = (svg, y, ticks, x0, x1, fmt, base = ticks[0]) => {
  const g = svg.append("g");
  g.selectAll("line").data(ticks).join("line").attr("x1", x0).attr("x2", x1).attr("y1", y).attr("y2", y).style("stroke", (d) => (d === base ? "var(--cds-chart-axis)" : "var(--cds-chart-grid)"));
  g.selectAll("text").data(ticks).join("text").attr("x", x0 - 8).attr("y", y).attr("dy", ".35em").attr("text-anchor", "end").text(fmt);
};
const survol = (el, svg, x0, larg, haut, trouve, tip) => {
  const z = svg.append("rect").attr("class", "zone").attr("x", x0).attr("y", 0).attr("width", larg).attr("height", haut).style("fill", "transparent");
  const f = (e) => { const [px, py] = d3.pointer(e, svg.node()); trouve(px, py); };
  z.on("pointermove", f).on("pointerdown", f).on("pointerleave", () => { tip.cache(); trouve(null); });
  return z;
};
/** Graduations de temps lisibles : années au-delà de deux ans et demi, sinon mois. */
const axeTemps = (svg, x, y) => {
  const [a, b] = x.domain(), [x0, x1] = x.range(), jours = (b - a) / 864e5;
  if (jours > 900) for (const t of d3.utcYears(a, b)) { const u = d3.utcYear.offset(t, 1), l = x(u) - x(t), fin = Math.min(x1, x(u)), deb = Math.max(x0, x(t)); if (fin - deb > 24) texte(svg, (deb + fin) / 2, y, l < 40 ? "’" + String(t.getUTCFullYear()).slice(2) : t.getUTCFullYear()); }
  else { const pas = Math.max(1, Math.ceil((jours / 30.4) * 46 / (x1 - x0))); for (const t of d3.utcMonths(a, b)) if (t.getUTCMonth() % (pas > 4 ? 6 : pas === 4 ? 4 : pas) === 0) { const cx = x(t); if (cx > x0 + 8 && cx < x1 - 14) texte(svg, cx, y, t.getUTCMonth() === 0 ? t.getUTCFullYear() : MC[t.getUTCMonth()], "middle", t.getUTCMonth() === 0 ? "strong" : null); } }
};

/** Barres empilées par sport, avec valeur de la plus haute (ou de toutes). */
function barres(el, { cles, val, H, G, unite = "", d = 0, label, etiqueter, titre, toutes, surbrillance }) {
  const [svg, W] = toile(el, H, label), bas = H - 46, tot = (k) => d3.sum(SPORTS, (s) => val(k, s));
  const y = d3.scaleLinear([0, d3.max(cles, tot) || 1], [bas, 20]).nice(5), x = d3.scaleBand(cles, [G, W]).paddingInner(0.28).paddingOuter(0.1);
  const fond = svg.append("rect").attr("y", 12).attr("height", bas - 12).attr("width", x.step()).attr("rx", 4).style("fill", "var(--cds-chart-grid)").style("opacity", 0);
  grille(svg, y, y.ticks(5), G, W, (t) => nf(t));
  for (const k of cles) {
    let cumul = 0;
    const parts = SPORTS.map((s) => [s, val(k, s)]).filter((p) => p[1] > 0);
    parts.forEach(([s, v], i) => {
      const dernier = i === parts.length - 1, y0 = y(cumul), y1 = y(cumul + v), h = Math.max(0, y0 - y1 - (dernier ? 0 : Math.min(2, x.bandwidth() / 4))), w = x.bandwidth(), r = dernier ? Math.min(4, h, w / 2) : 0, a = x(k), t = y0 - h;
      if (h > 0) svg.append("path").attr("d", `M${a},${y0}V${t + r}Q${a},${t} ${a + r},${t}H${a + w - r}Q${a + w},${t} ${a + w},${t + r}V${y0}Z`).style("fill", COUL[s]).style("opacity", surbrillance && !surbrillance(k) ? 0.55 : 1);
      cumul += v;
    });
  }
  etiqueter(svg, x, H);
  const haut = d3.greatest(cles, tot);
  for (const k of toutes ? cles : [haut]) texte(svg, Math.max(G + 18, Math.min(W - 18, x(k) + x.bandwidth() / 2)), y(tot(k)) - 7, nf(tot(k)) + (toutes ? "" : unite), "middle", "strong");
  const tip = bulle(el);
  survol(el, svg, G, W - G, H, (px, py) => {
    if (px == null) return fond.style("opacity", 0);
    const k = cles[Math.max(0, Math.min(cles.length - 1, Math.floor((px - x(cles[0]) + x.step() * 0.14) / x.step())))];
    fond.attr("x", x(k) - x.step() * 0.14).style("opacity", 0.7);
    const l = SPORTS.filter((s) => val(k, s) > 0).map((s) => [s, nf(val(k, s), d) + unite]);
    tip.montre(x(k) + x.bandwidth() / 2, py, titre(k), l.length ? (l.length > 1 ? [...l, ["Total", nf(tot(k), d) + unite]] : l) : [["Aucune séance", ""]]);
  }, tip);
}
const UNITE = { heures: " h", dplus: " m", charge: "" }, DECIM = { heures: 1, dplus: 0, charge: 0 }, GAUCHE = { heures: 34, dplus: 52, charge: 46 };

/** Nuage de points dans le temps, meilleur point de chaque année mis en avant. */
function nuage(el, pts, { H = 280, G, label, y, ticks, fmt, couleur, lignes, meilleur, largeur = 40, debut }) {
  if (!pts.length) return vide(el);
  const [svg, W] = toile(el, H, label), P = pts.map((p) => ({ ...p, t: utc(p.date) }));
  const x = d3.scaleUtc([debut || d3.utcYear.floor(d3.min(P, (p) => p.t)), d3.utcYear.ceil(d3.max(P, (p) => p.t))], [G, W - 8]);
  y.range([H - 28, 26]);
  grille(svg, y, ticks, G, W - 8, fmt);
  axeTemps(svg, x, H - 8);
  const mieux = (a) => d3.least(a, (p) => (meilleur < 0 ? p.v : -p.v)), best = new Set([...d3.group(P, (p) => p.date.slice(0, 4)).values()].map(mieux)), pre = mieux(P);
  svg.append("g").selectAll("circle").data([...P].sort((a, b) => best.has(a) - best.has(b))).join("circle").attr("cx", (p) => x(p.t)).attr("cy", (p) => y(p.v)).attr("r", (p) => (best.has(p) ? 5 : 3))
    .style("fill", couleur).style("opacity", (p) => (best.has(p) ? 1 : 0.35)).style("stroke", (p) => (best.has(p) ? "var(--color-panel)" : "none")).style("stroke-width", 2);
  const pris = [];
  for (const p of [...best].sort((a, b) => meilleur * (b.v - a.v))) {
    const cx = Math.min(W - 8 - largeur / 2, Math.max(G + largeur / 2, x(p.t))), cy = [y(p.v) - 10, y(p.v) - 26].find((c) => c > 10 && !pris.some(([a, b]) => Math.abs(a - cx) < largeur + 4 && Math.abs(b - c) < 16));
    if (cy == null) continue;
    pris.push([cx, cy]); texte(svg, cx, cy, fmt(p.v), "middle", p === pre ? "strong" : null);
  }
  const rond = svg.append("circle").attr("r", 7).style("fill", "none").style("stroke", "var(--color-fg)").style("stroke-width", 1.5).style("opacity", 0), tip = bulle(el);
  let vise = null;
  const z = survol(el, svg, G, W - G, H, (px, py) => {
    vise = null; z?.style("cursor", null);
    if (px == null) return rond.style("opacity", 0);
    const p = d3.least(P, (q) => (x(q.t) - px) ** 2 + (y(q.v) - py) ** 2);
    if (Math.hypot(x(p.t) - px, y(p.v) - py) > 40) { rond.style("opacity", 0); return tip.cache(); }
    vise = p; z.style("cursor", "pointer"); rond.attr("cx", x(p.t)).attr("cy", y(p.v)).style("opacity", 1);
    tip.montre(x(p.t), y(p.v), jourTxt(p.date), lignes(p));
  }, tip);
  // Au doigt, toucher un point montre la bulle ; à la souris, cliquer ouvre la séance.
  z.on("click", (e) => { if (vise && e.pointerType === "mouse") actions.ouvrir(vise.debut); });
}

/* Accueil */
dessins.jours7 = (el) => {
  const { jours } = donnees.semaine, H = 128, [svg, W] = toile(el, H, "Heures d'entraînement de chaque jour de la semaine"), x = d3.scaleBand(jours.map((j) => j.date), [0, W]).paddingInner(0.35);
  const y = d3.scaleLinear([0, Math.max(2, d3.max(jours, (j) => j.heures))], [H - 24, 18]);
  svg.append("line").attr("x1", 0).attr("x2", W).attr("y1", H - 24).attr("y2", H - 24).style("stroke", "var(--cds-chart-axis)");
  jours.forEach((j, i) => {
    let c = 0; const cx = x(j.date) + x.bandwidth() / 2;
    for (const [s, h] of j.sports) { const y0 = y(c), y1 = y(c + h); svg.append("rect").attr("x", x(j.date)).attr("width", x.bandwidth()).attr("y", y1).attr("height", Math.max(1, y0 - y1 - (c ? 2 : 0))).attr("rx", 3).style("fill", COUL[s]); c += h; }
    if (j.heures) texte(svg, cx, y(c) - 5, nf(j.heures, 1) + " h", "middle", "strong");
    texte(svg, cx, H - 6, ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."][i], "middle", j.date === donnees.fin ? "strong" : null);
  });
};

/* Forme */
dessins.forme = (el) => {
  const rows = donnees.forme.slice(-choix.formeP); if (rows.length < 2) return vide(el);
  const H = 380, A = 236, [svg, W] = toile(el, H, "Courbes de condition et de fatigue, et fraîcheur en dessous"), G = 40;
  const P = rows.map((r) => ({ ...r, t: utc(r.date), f: r.condition - r.fatigue })), x = d3.scaleUtc(d3.extent(P, (p) => p.t), [G, W - 8]);
  const y = d3.scaleLinear([0, d3.max(P, (p) => Math.max(p.condition, p.fatigue))], [A, 12]).nice(5), z = d3.scaleLinear(d3.extent([0, ...P.map((p) => p.f)]), [H - 30, A + 40]).nice(3);
  grille(svg, y, y.ticks(5), G, W - 8, (t) => nf(t));
  grille(svg, z, z.ticks(3), G, W - 8, (t) => signe(t), 0);
  texte(svg, G, A + 28, "Fraîcheur", "start", "strong");
  svg.append("path").attr("d", d3.area((p) => x(p.t), z(0), (p) => z(p.f))(P)).style("fill", COUL.fraicheur);
  for (const k of ["fatigue", "condition"]) svg.append("path").attr("d", d3.line((p) => x(p.t), (p) => y(p[k]))(P)).style("fill", "none").style("stroke", COUL[k]).style("stroke-width", k === "condition" ? 2.5 : 1.5).style("stroke-linejoin", "round");
  axeTemps(svg, x, H - 8);
  const vis = svg.append("g").style("opacity", 0), trait = vis.append("line").attr("y1", 12).attr("y2", H - 28).style("stroke", "var(--cds-chart-reference)");
  const ronds = [["fatigue", y], ["condition", y], ["f", z]].map(([k, e]) => [k, e, vis.append("circle").attr("r", 4.5).style("fill", COUL[k === "f" ? "z3" : k]).style("stroke", "var(--color-panel)").style("stroke-width", 2)]);
  const tip = bulle(el), biss = d3.bisector((p) => p.t).center;
  survol(el, svg, G, W - G, H, (px, py) => {
    if (px == null) return vis.style("opacity", 0);
    const p = P[biss(P, x.invert(px))]; vis.style("opacity", 1); trait.attr("x1", x(p.t)).attr("x2", x(p.t));
    for (const [k, e, c] of ronds) c.attr("cx", x(p.t)).attr("cy", e(p[k]));
    tip.montre(x(p.t), py, jourTxt(p.date), [["Condition", nf(p.condition)], ["Fatigue", nf(p.fatigue)], ["Fraîcheur", signe(p.f)], ["Charge du jour", nf(p.charge)]]);
  }, tip);
};
dessins.hebdo = (el) => {
  const m = choix.hebdoM, S = new Map(donnees.hebdo.map((r) => [r.semaine, r])), cles = [...S.keys()];
  barres(el, {
    cles, H: 300, G: GAUCHE[m], unite: UNITE[m], d: DECIM[m], label: "Barres empilées par sport, semaine par semaine", val: (k, s) => S.get(k).sports[s]?.[m] || 0,
    titre: (k) => `Semaine du ${jourTxt(k)}`,
    etiqueter: (svg, x, H) => { let avant = -99; cles.forEach((k, i) => { if (i && k.slice(5, 7) === cles[i - 1].slice(5, 7)) return; const cx = x(k) + x.bandwidth() / 2; if (cx - avant < 42) return; avant = cx; texte(svg, cx, H - 27, MC[+k.slice(5, 7) - 1]); }); },
  });
};

/* Performance */
const teintes = (p) => (p.haut ? COUL.altitude : COUL.Course);
dessins.vref = (el) => {
  const debut = choix.vrefP === "2" ? d3.utcMonth.offset(d3.utcMonth.floor(utc(donnees.fin)), -23) : null, dans = (d) => !debut || utc(d) >= debut;
  const P = donnees.vref.filter((p) => dans(p.date)).map((p) => ({ ...p, t: utc(p.date) })), M = donnees.vrefMois.filter((m) => dans(m.mois + "-01")).map((m) => ({ ...m, t: utc(m.mois + "-15") }));
  if (P.length < 2 || !M.length) return vide(el);
  const H = 300, G = 48, [svg, W] = toile(el, H, "Allure à fréquence cardiaque fixe, une valeur par sortie et la médiane de chaque mois");
  const tri = P.map((p) => 1000 / p.v).sort(d3.ascending), pas = 30, a0 = Math.floor(d3.quantileSorted(tri, 0.02) / pas) * pas, a1 = Math.ceil(d3.quantileSorted(tri, 0.95) / pas) * pas;
  const x = d3.scaleUtc([debut || d3.utcYear.floor(P[0].t), d3.utcMonth.ceil(P.at(-1).t)], [G, W - 8]), y = d3.scaleLinear([a1, a0], [H - 28, 16]);
  grille(svg, y, d3.range(a1, a0 - 1, -pas), G, W - 8, hms);
  axeTemps(svg, x, H - 8);
  const vus = P.filter((p) => 1000 / p.v <= a1 && 1000 / p.v >= a0);
  svg.append("g").selectAll("circle").data(vus).join("circle").attr("cx", (p) => x(p.t)).attr("cy", (p) => y(1000 / p.v)).attr("r", 3).style("fill", (p) => teintes(p)).style("opacity", 0.3);
  // La ligne s'interrompt quand il manque plus de trois mois.
  for (const L of [M.filter((m) => !m.haut), M.filter((m) => m.haut)]) if (L.length) svg.append("path").attr("d", d3.line((m) => x(m.t), (m) => y(1000 / m.v)).defined((m) => m.v)(L.flatMap((m, i) => (i && m.t - L[i - 1].t > 100 * 864e5 ? [{}, m] : [m])))).style("fill", "none").style("stroke", teintes(L[0])).style("stroke-width", 2.5).style("stroke-linejoin", "round");
  svg.append("g").selectAll("circle").data(M).join("circle").attr("cx", (m) => x(m.t)).attr("cy", (m) => y(1000 / m.v)).attr("r", 4).style("fill", teintes).style("stroke", "var(--color-panel)").style("stroke-width", 1.5);
  // Étiquettes : le meilleur mois et le dernier de chaque série, du côté où la ligne ne passe pas.
  const plaine = M.filter((m) => !m.haut), top = d3.greatest(plaine, (m) => m.v), dit = (m, dessous) => texte(svg, Math.max(G + 20, Math.min(W - 24, x(m.t))), y(1000 / m.v) + (dessous ? 20 : -11), allure(m.v), "middle", "strong");
  if (top) dit(top);
  for (const L of [plaine, M.filter((m) => m.haut)]) { const b = L.at(-1); if (b && b !== top && (!top || Math.abs(x(b.t) - x(top.t)) > 44)) dit(b, L.length > 1 ? b.v < L.at(-2).v : true); }
  const rond = svg.append("circle").attr("r", 7).style("fill", "none").style("stroke", "var(--color-fg)").style("stroke-width", 1.5).style("opacity", 0), tip = bulle(el);
  survol(el, svg, G, W - G, H, (px, py) => {
    if (px == null) return rond.style("opacity", 0);
    const m = d3.least(M, (q) => Math.hypot(x(q.t) - px, (y(1000 / q.v) - py) / 4)); rond.attr("cx", x(m.t)).attr("cy", y(1000 / m.v)).style("opacity", 1);
    tip.montre(x(m.t), py, moisTxt(m.mois), [[m.haut ? "Au-dessus de 1 000 m" : "Médiane", allure(m.v) + " /km"], ["Sorties", nf(m.n)], ["Terrain", nf(m.pente) + " m de D+ par km"]]);
  }, tip);
  if (vus.length < P.length) { const n = document.createElement("p"); n.className = "msg"; n.textContent = `${nf(P.length - vus.length)} sorties très lentes ou très rapides sont hors du cadre.`; el.append(n); }
};
dessins.vitesse = (el) => {
  const k = choix.distance, max = { t5: 1800, t10: 3600, t21: 7800 }[k], pas = { t5: 180, t10: 300, t21: 900 }[k], tous = donnees.passages.filter((r) => r[k]), pts = tous.filter((r) => r[k] <= max).map((r) => ({ ...r, v: r[k] }));
  if (!pts.length) return vide(el);
  const bas = Math.floor(d3.min(pts, (p) => p.v) / pas) * pas;
  nuage(el, pts, { G: k === "t21" ? 56 : 48, label: "Un point par sortie, plus haut pour un temps plus court", y: d3.scaleLinear().domain([max, bas]), ticks: d3.range(max, bas - 1, -pas), fmt: hms, couleur: COUL.Course, meilleur: -1, largeur: k === "t21" ? 54 : 40, lignes: (p) => [["Passage", hms(p.v)], ["Sortie", nf(p.km, 1) + " km"], ["Montre", p.montre]] });
  const n = document.createElement("p"); n.className = "msg"; n.textContent = `Les gros points sont les meilleurs de chaque année. ${nf(tous.length - pts.length)} sorties plus lentes que ${hms(max)} ne sont pas affichées.`; el.append(n);
};
dessins.montee = (el) => {
  const pts = donnees.monteeAn.filter((p) => p.sport === choix.montee), y = d3.scaleLinear().domain([200, d3.max(pts, (p) => p.v) || 400]).nice(5);
  nuage(el, pts, { G: 48, label: "Un point par sortie, plus haut pour une montée plus rapide", y, ticks: y.ticks(5), fmt: (v) => nf(v), couleur: COUL[choix.montee], meilleur: 1, lignes: (p) => [["Sur 30 min", nf(p.v) + " m/h"]] });
  dessiner("tableMontee");
};
const lienSeance = (texte, r, sous) => { const td = document.createElement("td"); if (!r) { td.textContent = "—"; return td; } const a = document.createElement("a"); a.href = "#seance/" + r.debut; a.textContent = texte; td.append(a, ...[sous].flat().map((x) => { const s = document.createElement("span"); s.className = "sous"; s.textContent = x; return s; })); return td; };
export const cellule = lienSeance;
dessins.tableMontee = (el) => {
  const m = donnees.montee.find((x) => x.sport === choix.montee);
  el.replaceChildren(...(m?.lignes || []).map((l) => { const tr = document.createElement("tr"), a = document.createElement("td"); a.textContent = l.nom; tr.append(a, ...[l.record, l.annee].map((r) => lienSeance(r ? nf(r.v) + " m/h" : "", r, r ? jourCourt(r.date) : ""))); return tr; }));
};
dessins.nage = (el) => {
  const pts = donnees.nage.map((p) => ({ ...p, v: p.allure })); if (!pts.length) return vide(el);
  const max = 200, vus = pts.filter((p) => p.v <= max), bas = Math.floor(d3.min(vus, (p) => p.v) / 20) * 20;
  nuage(el, vus, { H: 260, G: 48, label: "Un point par séance de natation, plus haut pour une nage plus rapide", y: d3.scaleLinear().domain([max, bas]), ticks: d3.range(max, bas - 1, -20), fmt: hms, couleur: COUL.Natation, meilleur: -1, lignes: (p) => [["Aux 100 m", hms(p.v)], ["Distance", nf(p.km, 1) + " km"]] });
};

/* Fiche d'une séance */
const parDistance = (f, sport) => ["Course", "Vélo", "Randonnée"].includes(sport) && f.d.at(-1) > 500;
dessins.deroule = (el) => {
  const { fiche: f, seance: s, seuils } = donnees; if (!f) return vide(el, "La montre n'a pas gardé le détail de cette séance.");
  const dist = parDistance(f, s.sport), X = dist ? f.d.map((d) => d / 1000) : f.t.map((t) => t / 3600), panneaux = [];
  if (f.a) panneaux.push({ nom: "Altitude", v: f.a, u: " m", h: 130, aire: true }); if (f.f) panneaux.push({ nom: "Fréquence cardiaque", v: f.f, u: " bpm", h: 130 });
  if (!panneaux.length) return vide(el, "Ni altitude ni fréquence cardiaque pour cette séance.");
  const G = 48, D = f.f ? 34 : 8, H = d3.sum(panneaux, (p) => p.h + 30) + 26, [svg, W] = toile(el, H, "Altitude et fréquence cardiaque au fil de la séance"), x = d3.scaleLinear([X[0] > 0.2 ? X[0] : 0, X.at(-1)], [G, W - D]);
  let haut = 0;
  for (const p of panneaux) {
    const [a, b] = d3.extent(p.v.filter((v) => v != null)), marge = p.aire ? Math.max(0, 60 - (b - a)) / 2 : 5; p.y = d3.scaleLinear(p.aire ? [a - marge, b + marge] : [Math.floor(a / 20) * 20, Math.ceil(b / 20) * 20], [haut + p.h + 20, haut + 30]); if (p.aire) p.y.nice(3);
    texte(svg, G, haut + 16, p.nom, "start", "strong");
    if (!p.aire && seuils) for (const l of [seuils.bas, seuils.haut]) if (l > p.y.domain()[0] && l < p.y.domain()[1]) { svg.append("line").attr("x1", G).attr("x2", W - D).attr("y1", p.y(l)).attr("y2", p.y(l)).style("stroke", COUL.z2).style("stroke-dasharray", "3 4"); texte(svg, W - D + 6, p.y(l) + 4, l, "start"); }
    grille(svg, p.y, p.y.ticks(3), G, W - D, (t) => nf(t), p.y.domain()[0]);
    const I = d3.range(X.length), ok = (i) => p.v[i] != null;
    if (p.aire) svg.append("path").attr("d", d3.area((i) => x(X[i]), p.y.range()[0], (i) => p.y(p.v[i])).defined(ok)(I)).style("fill", "var(--cds-chart-grid)");
    svg.append("path").attr("d", d3.line((i) => x(X[i]), (i) => p.y(p.v[i])).defined(ok)(I)).style("fill", "none").style("stroke", p.aire ? "var(--cds-chart-axis)" : "var(--color-fg)").style("stroke-width", 1.75).style("stroke-linejoin", "round");
    haut += p.h + 30;
  }
  const xt = x.ticks(Math.max(3, Math.floor((W - G) / 90)));
  for (const t of xt) if (x(t) < W - 24) texte(svg, x(t), H - 8, dist ? `${nf(t, t % 1 ? 1 : 0)} km` : duree(t));
  const trait = svg.append("line").attr("y1", 24).attr("y2", H - 28).style("stroke", "var(--cds-chart-reference)").style("opacity", 0), tip = bulle(el);
  survol(el, svg, G, W - G - D, H, (px, py) => {
    if (px == null) return trait.style("opacity", 0);
    const i = d3.bisectCenter(X, x.invert(px)), cx = x(X[i]); trait.attr("x1", cx).attr("x2", cx).style("opacity", 1);
    tip.montre(cx, py, dist ? `${nf(X[i], 1)} km` : duree(X[i]), [...(dist ? [["Temps", hms(f.t[i])]] : []), ...panneaux.map((p) => [p.nom, p.v[i] == null ? "—" : nf(p.v[i]) + p.u])]);
  }, tip);
};
export const duree = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m}\u00a0min` : `${Math.floor(m / 60)}\u00a0h${m % 60 ? "\u00a0" + String(m % 60).padStart(2, "0") : ""}`; };
dessins.tours = (el) => {
  const { fiche: f, seance: s } = donnees; if (!f?.km?.length) return vide(el);
  const velo = s.sport === "Vélo", long = f.pas || (velo ? 5000 : 1000), u = long / 1000, V = f.km.map(([t, up, fc], i) => ({ i, t, up, fc, v: long / t })), H = 210, G = 48, [svg, W] = toile(el, H, velo ? "Vitesse au fil de la sortie" : "Allure de chaque kilomètre");
  // Les barres partent de zéro en vitesse ; l'axe est écrit en allure pour la course.
  const y = d3.scaleLinear([0, d3.max(V, (v) => v.v)], [H - 28, 22]), x = d3.scaleBand(V.map((v) => v.i), [G, W - 4]).paddingInner(V.length > 60 ? 0.1 : 0.22);
  const crans = velo ? y.copy().domain([0, y.domain()[1] * 3.6]).ticks(4).map((k) => k / 3.6) : [180, 210, 240, 300, 360, 480, 720].map((a) => 1000 / a).filter((v) => v <= y.domain()[1]).reverse(), libres = [0];
  for (const c of crans) if (c && y(libres.at(-1)) - y(c) > 22) libres.push(c);
  grille(svg, y, libres, G, W - 4, (v) => (velo ? nf(v * 3.6) : v ? allure(v) : ""), 0);
  svg.append("g").selectAll("rect").data(V).join("rect").attr("x", (v) => x(v.i)).attr("width", x.bandwidth()).attr("y", (v) => y(v.v)).attr("height", (v) => H - 28 - y(v.v)).attr("rx", Math.min(3, x.bandwidth() / 3)).style("fill", COUL[s.sport] || COUL.Autres);
  const pas = Math.max(1, Math.ceil(30 / x.step())), rond = [1, 2, 5, 10, 20, 50, 100].find((r) => r >= pas);
  V.forEach((v) => { if ((v.i + 1) % rond === 0) texte(svg, x(v.i) + x.bandwidth() / 2, H - 8, (v.i + 1) * u); });
  const tip = bulle(el);
  survol(el, svg, G, W - G, H, (px, py) => {
    if (px == null) return;
    const v = V[Math.max(0, Math.min(V.length - 1, Math.floor((px - G) / x.step())))];
    tip.montre(x(v.i) + x.bandwidth() / 2, py, u > 1 ? `Km ${v.i * u} à ${(v.i + 1) * u}` : `Kilomètre ${v.i + 1}`, [velo ? ["Vitesse", nf(v.v * 3.6, 1) + " km/h"] : ["Allure", hms(v.t) + " /km"], ["D+", nf(v.up) + " m"], ...(v.fc ? [["FC moyenne", nf(v.fc) + " bpm"]] : [])]);
  }, tip);
};

/* Bilan */
dessins.mois = (el) => {
  const rows = choix.periode === "tout" ? donnees.mensuel : donnees.mensuel24, m = choix.mesure; if (!rows.length) return vide(el);
  const v = d3.rollup(rows, (r) => d3.sum(r, (q) => q[m]), (r) => r.mois, (r) => r.sport), [m0, m1] = d3.extent(v.keys()), cles = d3.utcMonth.range(utc(m0 + "-01"), utc(m1 + "-02")).map((t) => iso(t).slice(0, 7));
  barres(el, {
    cles, H: 320, G: GAUCHE[m], unite: UNITE[m], d: DECIM[m], label: "Barres empilées par sport, mois par mois", val: (k, s) => v.get(k)?.get(s) || 0, titre: moisTxt,
    etiqueter: (svg, x, H) => {
      const pas = x.step() < 7 ? 12 : x.step() < 15 ? 6 : x.step() < 30 ? 3 : 1;
      cles.forEach((k, i) => {
        const mm = +k.slice(5);
        if (x.step() * 12 < 44) { if (mm === 1) texte(svg, x(k) + x.step() * 6, H - 27, "’" + k.slice(2, 4), "middle", "strong"); return; }
        if ((mm - 1) % pas === 0) texte(svg, x(k) + x.bandwidth() / 2, H - 27, MC[mm - 1]);
        if (mm === 1 || (i === 0 && mm < 10)) texte(svg, x(k), H - 8, k.slice(0, 4), "start", "strong");
      });
    },
  });
};
dessins.ans = (el) => {
  const v = d3.rollup(donnees.annuel, (r) => d3.sum(r, (q) => q.heures), (r) => r.annee, (r) => r.sport), [a, b] = d3.extent(v.keys(), Number), cles = d3.range(a, b + 1).map(String);
  barres(el, { cles, H: 290, G: 38, unite: " h", label: "Heures d'entraînement par an, empilées par sport", val: (k, s) => v.get(k)?.get(s) || 0, titre: (k) => k, toutes: true, etiqueter: (svg, x, H) => cles.forEach((k) => texte(svg, x(k) + x.bandwidth() / 2, H - 27, x.step() < 36 ? "’" + k.slice(2) : k)) });
};
dessins.cumul = (el) => {
  const m = choix.cumulM, C = donnees.cumul, ans = Object.keys(C).sort(), cette = donnees.fin.slice(0, 4), jour = Math.round((utc(donnees.fin) - utc(cette + "-01-01")) / 864e5);
  const fin = (a) => C[a].at(-1)[m];
  const valeur = (a, j) => { const i = d3.bisector((p) => p.j).right(C[a], j) - 1; return i < 0 ? 0 : C[a][i][m]; };
  const H = 300, G = m === "dplus" ? 62 : 46, D = 46, [svg, W] = toile(el, H, "Total cumulé par année, jour après jour"), x = d3.scaleLinear([0, 365], [G, W - D]), y = d3.scaleLinear([0, d3.max(ans, fin)], [H - 28, 12]).nice(5);
  grille(svg, y, y.ticks(5), G, W - D, (t) => nf(t));
  d3.range(12).forEach((i) => { if (i % (W < 560 ? 2 : 1) === 0) texte(svg, x(((Date.UTC(2023, i, 1) - Date.UTC(2023, 0, 1)) / 864e5)) + 2, H - 8, MC[i], "start"); });
  const ligne = (a) => d3.line((p) => x(p.j), (p) => y(p[m])).curve(d3.curveStepAfter)([{ j: 0, [m]: 0 }, ...C[a], { j: a === cette ? jour : 365, [m]: fin(a) }]);
  const avant = String(+cette - 1), ordre = [...ans.filter((a) => a !== cette && a !== avant), ...(C[avant] ? [avant] : []), ...(C[cette] ? [cette] : [])];
  for (const a of ordre) svg.append("path").attr("d", ligne(a)).style("fill", "none").style("stroke", a === cette ? "var(--color-fg)" : a === avant ? "var(--s6)" : "var(--cds-chart-muted)").style("stroke-width", a === cette ? 2.75 : a === avant ? 2 : 1.25).style("opacity", a === cette || a === avant ? 1 : 0.55);
  const pris = [];
  for (const a of [...ordre].reverse()) { const cy = y(fin(a)) + 4; if (pris.some((p) => Math.abs(p - cy) < 14)) continue; pris.push(cy); texte(svg, W - D + 6, cy, a, "start", a === cette || a === avant ? "strong" : null); }
  const trait = svg.append("line").attr("y1", 12).attr("y2", H - 28).style("stroke", "var(--cds-chart-reference)").style("opacity", 0), tip = bulle(el), u = { heures: " h", dplus: " m", course: " km" }[m];
  survol(el, svg, G, W - G - D, H, (px, py) => {
    if (px == null) return trait.style("opacity", 0);
    const j = Math.max(0, Math.min(365, Math.round(x.invert(px)))), d = new Date(Date.UTC(2023, 0, 1 + Math.min(j, 364))); trait.attr("x1", x(j)).attr("x2", x(j)).style("opacity", 1);
    tip.montre(x(j), py, `Au ${d.getUTCDate() === 1 ? "1er" : d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`, [...ans].reverse().filter((a) => a !== cette || j <= jour).map((a) => [a, nf(valeur(a, j)) + u]));
  }, tip);
};
export const barreZones = (nom, r, large) => {
  const d = document.createElement("div"), a = document.createElement("span"), b = document.createElement("div"), n = document.createElement("span");
  d.className = "row" + (large ? " large-nom" : ""); b.className = "bar"; n.className = "n"; a.textContent = nom;
  for (const [k, z] of [["bas", "z1"], ["moyen", "z2"], ["haut", "z3"]]) if (r[k] > 0) { const s = document.createElement("span"); s.style.flex = `${r[k]} 1 0`; s.style.background = COUL[z]; b.append(s); }
  n.textContent = [r.bas, r.moyen, r.haut].join(" · ") + " %"; d.append(a, b, n); return d;
};
dessins.zones = (el) => {
  const mois = choix.zonesP === "zonesMois", rows = donnees[choix.zonesP]; if (!rows.length) return vide(el);
  el.replaceChildren(...rows.map((r) => barreZones(mois ? `${MC[+r.periode.slice(5) - 1]} ${r.periode.slice(2, 4)}` : r.periode, r, mois)));
};
dessins.jours = (el) => {
  const rows = donnees.journees; if (!rows.length) return vide(el);
  const max = rows[0].charge, ordre = ["Natation", "Vélo", "Course", "Ski de randonnée"];
  el.replaceChildren(...rows.map((r) => {
    const d = document.createElement("div"), t = document.createElement("div"), a = document.createElement("span"), c = document.createElement("span"), b = document.createElement("div"), p = document.createElement("div");
    d.className = "day"; t.className = "t"; b.className = "bar"; p.className = "d"; a.textContent = jourTxt(r.date); c.textContent = nf(r.charge);
    const sp = Object.entries(r.sports).sort((u, w) => ordre.indexOf(u[0]) - ordre.indexOf(w[0]));
    for (const [s, q] of sp) { const z = document.createElement("span"); z.style.width = (100 * q.charge) / max + "%"; z.style.background = COUL[s] || COUL.Autres; b.append(z); }
    p.textContent = [...sp.map(([s, q]) => `${s} ${nf(q.km, q.km < 10 ? 1 : 0)}\u00a0km`), `D+\u00a0${nf(r.dplus)}\u00a0m`, ...(r.estimee ? ["charge estimée"] : [])].join(" · ");
    t.append(a, c); d.append(t, b, p); return d;
  }));
};
