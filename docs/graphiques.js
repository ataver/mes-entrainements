// Dessin des graphiques (D3). Repris de la page « Mes entraînements » publiée dans Claude.
/* global d3 */
export const donnees = {};
export const choix = { mesure: 'heures', distance: 't10', periode: '2ans' };
const dessins = {};
export const dessiner = (nom) => document.querySelectorAll(nom ? `[data-dessin="${nom}"]` : '[data-dessin]').forEach((el) => dessins[el.dataset.dessin](el));

export const SPORTS = ['Course', 'Vélo', 'Natation', 'Ski de randonnée', 'Autres'];
const teinte = (p) => `color-mix(in srgb, var(--s6) ${p}%, var(--color-panel))`;
export const COUL = {Autres: 'var(--cds-chart-muted)', c7: 'var(--color-fg)', c28: 'var(--cds-chart-muted)', z1: teinte(45), z2: teinte(72), z3: teinte(100)};
SPORTS.slice(0, 4).forEach((s, i) => { COUL[s] = `var(--s${i})`; });

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const nf = (n, d = 0) => new Intl.NumberFormat('fr-FR', {maximumFractionDigits: d, minimumFractionDigits: d}).format(n);
export const pct = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${nf(Math.abs(v))}\u00a0%`;
export const jourTxt = (s) => `${+s.slice(8)} ${MOIS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const utc = (s) => new Date(s + 'T00:00:00Z');
export const hms = (t) => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = Math.round(t % 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };

/* Outils de dessin */
const pret = (el, src) => {
  const d = donnees[src];
  if (d && d.length) return d;
  const p = document.createElement('p'); p.className = 'msg'; p.textContent = 'Pas encore de données.'; el.replaceChildren(p);
  return null;
};
const bulle = (el) => {
  const t = document.createElement('div'); t.className = 'tip'; t.hidden = true; el.append(t);
  return {montre(x, y, titre, lignes) {
    const b = document.createElement('b'); b.textContent = titre;
    t.replaceChildren(b, ...lignes.map(([a, v]) => { const d = document.createElement('div'), p = document.createElement('span'), q = document.createElement('span'); p.textContent = a; q.textContent = v; d.append(p, q); return d; }));
    t.hidden = false;
    const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.max(0, Math.min(el.clientWidth - w, x + 14 + w > el.clientWidth ? x - w - 14 : x + 14)) + 'px';
    t.style.top = Math.max(0, Math.min(el.clientHeight - h, y - h / 2)) + 'px';
  }, cache() { t.hidden = true; }};
};
const toile = (el, h, label) => {
  el.replaceChildren();
  const w = Math.max(260, el.clientWidth);
  return [d3.select(el).append('svg').attr('height', h).attr('viewBox', `0 0 ${w} ${h}`).attr('role', 'img').attr('aria-label', label), w];
};
const grille = (svg, y, ticks, x0, x1, fmt) => {
  const g = svg.append('g');
  g.selectAll('line').data(ticks).join('line').attr('x1', x0).attr('x2', x1).attr('y1', y).attr('y2', y).style('stroke', (d, i) => i ? 'var(--cds-chart-grid)' : 'var(--cds-chart-axis)');
  g.selectAll('text').data(ticks).join('text').attr('x', x0 - 8).attr('y', y).attr('dy', '.35em').attr('text-anchor', 'end').text(fmt);
};
const barre = (x, y, w, h, r) => h <= 0 ? '' : (r = Math.min(r, h, w / 2), `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`);
const empile = (svg, x, y, cles, get) => cles.forEach((k) => {
  let bas = 0;
  const parts = SPORTS.map((s) => [s, get(k, s)]).filter((d) => d[1] > 0);
  parts.forEach(([s, v], i) => {
    const y0 = y(bas), y1 = y(bas + v), haut = Math.max(0, y0 - y1 - (i < parts.length - 1 ? Math.min(2, x.bandwidth() / 4) : 0));
    svg.append('path').attr('d', barre(x(k), y0 - haut, x.bandwidth(), haut, i === parts.length - 1 ? 4 : 0)).style('fill', COUL[s]);
    bas += v;
  });
});
const survol = (el, svg, marge, larg, haut, trouve, tip) => {
  const z = svg.append('rect').attr('x', marge).attr('y', 0).attr('width', larg).attr('height', haut).style('fill', 'transparent');
  const f = (e) => { const [px, py] = d3.pointer(e, svg.node()); trouve(px, py); };
  z.on('pointermove', f).on('pointerdown', f).on('pointerleave', () => { tip.cache(); trouve(null); });
};

dessins.mois = ((el) => {
  const rows = pret(el, choix.periode === 'tout' ? 'mensuel' : 'mensuel24'); if (!rows) return;
  const {mesure} = choix;
  const unite = {heures: ' h', dplus: ' m', charge: ''}[mesure], d = {heures: 1, dplus: 0, charge: 0}[mesure];
  const H = 320, [svg, W] = toile(el, H, 'Barres empilées par sport, mois par mois');
  const v = d3.rollup(rows, (r) => d3.sum(r, (q) => q[mesure]), (r) => r.mois, (r) => r.sport);
  const [m0, m1] = d3.extent(v.keys()), mois = d3.utcMonth.range(utc(m0 + '-01'), utc(m1 + '-02')).map((t) => t.toISOString().slice(0, 7)), tot = (m) => d3.sum((v.get(m) || new Map()).values());
  const y = d3.scaleLinear([0, d3.max(mois, tot)], [H - 46, 20]).nice(5), G = {heures: 34, dplus: 52, charge: 46}[mesure];
  const x = d3.scaleBand(mois, [G, W]).paddingInner(.28).paddingOuter(.1);
  grille(svg, y, y.ticks(5), G, W, (t) => nf(t));
  empile(svg, x, y, mois, (m, s) => v.get(m)?.get(s) || 0);
  const pas = x.step() < 7 ? 12 : x.step() < 15 ? 6 : x.step() < 30 ? 3 : 1;
  mois.forEach((m, i) => {
    const mm = +m.slice(5), cx = x(m) + x.bandwidth() / 2;
    if (x.step() * 12 < 44) { if (mm === 1) svg.append('text').attr('class', 'strong').attr('x', x(m) + x.step() * 6).attr('y', H - 27).attr('text-anchor', 'middle').text('’' + m.slice(2, 4)); return; }
    if ((mm - 1) % pas === 0) svg.append('text').attr('x', cx).attr('y', H - 27).attr('text-anchor', 'middle').text(MC[mm - 1]);
    if (mm === 1 || (i === 0 && mm < 10)) svg.append('text').attr('class', 'strong').attr('x', x(m)).attr('y', H - 8).text(m.slice(0, 4));
  });
  const top = d3.greatest(mois, tot);
  svg.append('text').attr('class', 'strong').attr('x', x(top) + x.bandwidth() / 2).attr('y', y(tot(top)) - 7).attr('text-anchor', 'middle').text(nf(tot(top)) + unite);
  const fond = svg.insert('rect', ':first-child').attr('y', 12).attr('height', H - 58).attr('width', x.step()).attr('rx', 4).style('fill', 'var(--cds-chart-grid)').style('opacity', 0);
  const tip = bulle(el);
  survol(el, svg, G, W - G, H, (px, py) => {
    if (px == null) return fond.style('opacity', 0);
    const m = mois[Math.max(0, Math.min(mois.length - 1, Math.floor((px - x(mois[0]) + x.step() * .14) / x.step())))];
    fond.attr('x', x(m) - x.step() * .14).style('opacity', .7);
    tip.montre(x(m) + x.bandwidth() / 2, py, `${MOIS[+m.slice(5) - 1]} ${m.slice(0, 4)}`, v.has(m) ? [...SPORTS.filter((s) => v.get(m).get(s) > 0).map((s) => [s, nf(v.get(m).get(s), d) + unite]), ['Total', nf(tot(m), d) + unite]] : [['Aucune séance', '']]);
  }, tip);
});

dessins.ans = ((el) => {
  const rows = pret(el, 'annuel'); if (!rows) return;
  const H = 290, [svg, W] = toile(el, H, 'Heures d\'entraînement par an, empilées par sport');
  const v = d3.rollup(rows, (r) => d3.sum(r, (q) => q.heures), (r) => r.annee, (r) => r.sport), [a, b] = d3.extent(v.keys(), Number);
  const ans = d3.range(a, b + 1).map(String), tot = (k) => v.has(k) ? d3.sum(v.get(k).values()) : 0;
  const y = d3.scaleLinear([0, d3.max(ans, tot)], [H - 28, 22]).nice(5), x = d3.scaleBand(ans, [38, W]).paddingInner(.35).paddingOuter(.1);
  grille(svg, y, y.ticks(5), 38, W, (t) => nf(t));
  empile(svg, x, y, ans, (k, s) => v.get(k)?.get(s) || 0);
  ans.forEach((k) => {
    const cx = x(k) + x.bandwidth() / 2;
    svg.append('text').attr('x', cx).attr('y', H - 8).attr('text-anchor', 'middle').text(x.step() < 36 ? '’' + k.slice(2) : k);
    svg.append('text').attr('class', 'strong').attr('x', cx).attr('y', y(tot(k)) - 7).attr('text-anchor', 'middle').text(nf(tot(k)));
  });
  const tip = bulle(el);
  survol(el, svg, 38, W - 38, H, (px, py) => {
    if (px == null) return;
    const k = ans[Math.max(0, Math.min(ans.length - 1, Math.floor((px - 38) / x.step())))];
    tip.montre(x(k) + x.bandwidth() / 2, py, k, v.has(k) ? SPORTS.filter((s) => v.get(k).get(s) > 0).map((s) => [s, nf(v.get(k).get(s)) + ' h']) : [['Aucune séance', '']]);
  }, tip);
});

dessins.forme = ((el) => {
  const rows = pret(el, 'forme'); if (!rows) return;
  const H = 260, [svg, W] = toile(el, H, 'Courbes de la charge moyenne sur 7 jours et sur 28 jours');
  const pts = rows.map((r) => ({...r, t: utc(r.date)})), x = d3.scaleUtc(d3.extent(pts, (p) => p.t), [38, W - 8]);
  const y = d3.scaleLinear([0, d3.max(pts, (p) => Math.max(p.contrainte, p.tolerance))], [H - 28, 12]).nice(5);
  grille(svg, y, y.ticks(5), 38, W - 8, (t) => nf(t));
  d3.utcMonths(...x.domain()).forEach((t, i) => { if (W > 420 || i % 2 === 0) svg.append('text').attr('x', x(t)).attr('y', H - 8).attr('text-anchor', 'middle').text(MC[t.getUTCMonth()]); });
  const l = (k) => d3.line((p) => x(p.t), (p) => y(p[k]))(pts);
  svg.append('path').attr('d', l('tolerance')).style('fill', 'none').style('stroke', COUL.c28).style('stroke-width', 2);
  svg.append('path').attr('d', l('contrainte')).style('fill', 'none').style('stroke', COUL.c7).style('stroke-width', 2).style('stroke-linejoin', 'round');
  const vis = svg.append('g').style('opacity', 0), trait = vis.append('line').attr('y1', 12).attr('y2', H - 28).style('stroke', 'var(--cds-chart-reference)');
  const pt = ['tolerance', 'contrainte'].map((k) => [k, vis.append('circle').attr('r', 4.5).style('fill', k === 'contrainte' ? COUL.c7 : COUL.c28).style('stroke', 'var(--color-panel)').style('stroke-width', 2)]);
  const tip = bulle(el), biss = d3.bisector((p) => p.t).center;
  survol(el, svg, 38, W - 38, H, (px, py) => {
    if (px == null) return vis.style('opacity', 0);
    const p = pts[biss(pts, x.invert(px))]; vis.style('opacity', 1); trait.attr('x1', x(p.t)).attr('x2', x(p.t));
    pt.forEach(([k, c]) => c.attr('cx', x(p.t)).attr('cy', y(p[k])));
    tip.montre(x(p.t), py, jourTxt(p.date), [['Moyenne 7 jours', nf(p.contrainte)], ['Moyenne 28 jours', nf(p.tolerance)], ['Ce jour-là', nf(p.charge)]]);
  }, tip);
});

dessins.vitesse = ((el) => {
  const rows = pret(el, 'passages'); if (!rows) return;
  const {distance} = choix;
  const max = {t5: 1800, t10: 3600, t21: 7800}[distance], pas = {t5: 180, t10: 300, t21: 900}[distance];
  const tous = rows.filter((r) => r[distance]), pts = tous.filter((r) => r[distance] <= max).map((r) => ({...r, t: utc(r.date), s: r[distance]}));
  const H = 280, [svg, W] = toile(el, H, 'Nuage de points : un point par sortie, plus haut pour un temps plus court');
  const min = d3.min(pts, (p) => p.s), G = distance === 't21' ? 56 : 48;
  const x = d3.scaleUtc([d3.utcYear.floor(d3.min(pts, (p) => p.t)), d3.utcYear.ceil(d3.max(pts, (p) => p.t))], [G, W - 8]), y = d3.scaleLinear([max, Math.floor(min / pas) * pas], [H - 28, 24]);
  grille(svg, y, d3.range(max, min - pas, -pas).filter((t) => t >= Math.floor(min / pas) * pas), G, W - 8, hms);
  d3.utcYears(...x.domain()).forEach((t, i, a) => { const l = (x.range()[1] - G) / a.length; svg.append('text').attr('x', x(t) + l / 2).attr('y', H - 8).attr('text-anchor', 'middle').text(l < 36 ? '’' + String(t.getUTCFullYear()).slice(2) : t.getUTCFullYear()); });
  const best = new Set([...d3.rollup(pts, (g) => d3.least(g, (p) => p.s), (p) => p.date.slice(0, 4)).values()]);
  const pre = d3.least(pts, (p) => p.s);
  svg.append('g').selectAll('circle').data([...pts].sort((a, b) => best.has(a) - best.has(b))).join('circle').attr('cx', (p) => x(p.t)).attr('cy', (p) => y(p.s)).attr('r', (p) => best.has(p) ? 5 : 3)
    .style('fill', COUL.Course).style('opacity', (p) => best.has(p) ? 1 : .35).style('stroke', (p) => best.has(p) ? 'var(--color-panel)' : 'none').style('stroke-width', 2);
  const pris = [];
  [...best].sort((a, b) => a.s - b.s).forEach((p) => {
    const l = distance === 't21' ? 54 : 40, cx = Math.min(W - 8 - l / 2, Math.max(G + l / 2, x(p.t))), libre = (cy) => cy > 10 && !pris.some(([a, b]) => Math.abs(a - cx) < l + 4 && Math.abs(b - cy) < 16);
    const cy = [y(p.s) - 10, y(p.s) - 26].find(libre);
    if (cy == null) return;
    pris.push([cx, cy]);
    svg.append('text').attr('class', p === pre ? 'strong' : null).attr('x', cx).attr('y', cy).attr('text-anchor', 'middle').text(hms(p.s));
  });
  const note = document.createElement('p'); note.className = 'msg'; note.textContent = `Les gros points sont les meilleurs de chaque année. Au-delà de ${hms(max)}, ${nf(tous.length - pts.length)} sorties ne sont pas affichées.`; el.append(note);
  const rond = svg.append('circle').attr('r', 7).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.5).style('opacity', 0), tip = bulle(el);
  survol(el, svg, G, W - G, H, (px, py) => {
    if (px == null) return rond.style('opacity', 0);
    const p = d3.least(pts, (q) => (x(q.t) - px) ** 2 + (y(q.s) - py) ** 2);
    if (Math.hypot(x(p.t) - px, y(p.s) - py) > 40) { rond.style('opacity', 0); return tip.cache(); }
    rond.attr('cx', x(p.t)).attr('cy', y(p.s)).style('opacity', 1);
    tip.montre(x(p.t), y(p.s), jourTxt(p.date), [['Passage', hms(p.s)], ['Sortie', nf(p.km, 1) + ' km'], ['Montre', p.montre]]);
  }, tip);
});

dessins.zones = ((el) => {
  const rows = pret(el, 'intensite'); if (!rows) return;
  el.replaceChildren(...rows.map((r) => {
    const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('div'), n = document.createElement('span');
    d.className = 'row'; b.className = 'bar'; n.className = 'n'; a.textContent = r.annee;
    [['bas', 'z1'], ['moyen', 'z2'], ['haut', 'z3']].forEach(([k, z]) => { const s = document.createElement('span'); s.style.flex = `${r[k]} 1 0`; s.style.background = COUL[z]; b.append(s); });
    n.append([r.bas, r.moyen, r.haut].join(' · ') + ' %');
    d.append(a, b, n); return d;
  }));
});

dessins.jours = ((el) => {
  const rows = pret(el, 'journees'); if (!rows) return;
  const max = rows[0].charge, ordre = ['Natation', 'Vélo', 'Course', 'Ski de randonnée'];
  el.replaceChildren(...rows.map((r) => {
    const d = document.createElement('div'), t = document.createElement('div'), a = document.createElement('span'), c = document.createElement('span'), b = document.createElement('div'), p = document.createElement('div');
    d.className = 'day'; t.className = 't'; b.className = 'bar'; p.className = 'd';
    a.textContent = jourTxt(r.date); c.textContent = nf(r.charge);
    const sp = Object.entries(r.sports).sort((u, w) => ordre.indexOf(u[0]) - ordre.indexOf(w[0]));
    sp.forEach(([s, q]) => { const z = document.createElement('span'); z.style.width = 100 * q.charge / max + '%'; z.style.background = COUL[s] || COUL.Autres; b.append(z); });
    p.textContent = [...sp.map(([s, q]) => `${s} ${nf(q.km, q.km < 10 ? 1 : 0)}\u00a0km`), `D+\u00a0${nf(r.dplus)}\u00a0m`, ...(r.estimee ? ['charge estimée'] : [])].join(' · ');
    t.append(a, c); d.append(t, b, p); return d;
  }));
});

dessins.records = ((el) => {
  el.replaceChildren(...(donnees.records || []).map((r) => { const tr = document.createElement('tr'); tr.append(...['distance', 'temps', 'allure', 'jour'].map((k) => { const td = document.createElement('td'); td.textContent = r[k]; return td; })); return tr; }));
});
