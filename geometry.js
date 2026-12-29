/* ============================================================
 * geometry.js — Rectangle de dressage, lettres et calcul des tracés
 *
 * Repère utilisé partout dans l'application (en mètres) :
 *   - x : de 0 (côté gauche du cavalier qui entre en A) à 20 (côté droit)
 *   - y : de 0 (petit côté de A) à L (petit côté de C), L = 40 ou 60
 * Les lettres sont placées sur la lisse : K, V, E, S, H à gauche ;
 * F, P, B, R, M à droite ; D, L, X, I, G sur la ligne médiane.
 * Main gauche = sens inverse des aiguilles d'une montre (vu de dessus).
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Geo = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LARGEUR = 20;

  var DEFINITIONS = {
    '20x60': {
      id: '20x60', nom: '20 × 60 m', longueur: 60,
      gauche: [['K', 6], ['V', 18], ['E', 30], ['S', 42], ['H', 54]],
      droite: [['F', 6], ['P', 18], ['B', 30], ['R', 42], ['M', 54]],
      centre: [['D', 6], ['L', 18], ['X', 30], ['I', 42], ['G', 54]]
    },
    '20x40': {
      id: '20x40', nom: '20 × 40 m', longueur: 40,
      gauche: [['K', 6], ['E', 20], ['H', 34]],
      droite: [['F', 6], ['B', 20], ['M', 34]],
      centre: [['D', 6], ['X', 20], ['G', 34]]
    }
  };

  var cache = {};

  function getArene(id) {
    var d = DEFINITIONS[id] || DEFINITIONS['20x60'];
    if (cache[d.id]) return cache[d.id];
    var lettres = [];
    lettres.push({ id: 'A', x: LARGEUR / 2, y: 0, cote: 'bout' });
    d.gauche.forEach(function (l) { lettres.push({ id: l[0], x: 0, y: l[1], cote: 'gauche' }); });
    lettres.push({ id: 'C', x: LARGEUR / 2, y: d.longueur, cote: 'bout' });
    d.droite.forEach(function (l) { lettres.push({ id: l[0], x: LARGEUR, y: l[1], cote: 'droite' }); });
    d.centre.forEach(function (l) { lettres.push({ id: l[0], x: LARGEUR / 2, y: l[1], cote: 'centre' }); });
    // Points virtuels (sans lettre) sur les lignes du ¼ et des ¾ de la largeur (x = 5 m et x = 15 m),
    // à la hauteur de A, de D, L, X, I, G et de C.
    var niveaux = [['A', 0]].concat(d.centre, [['C', d.longueur]]);
    [['¼', LARGEUR / 4], ['¾', 3 * LARGEUR / 4]].forEach(function (q) {
      niveaux.forEach(function (n) {
        lettres.push({ id: q[0] + ' largeur · ' + n[0], court: q[0], x: q[1], y: n[1], cote: 'quart', virtuel: true });
      });
    });
    var parId = {};
    lettres.forEach(function (l) { parId[l.id] = l; });
    cache[d.id] = { id: d.id, nom: d.nom, largeur: LARGEUR, longueur: d.longueur, lettres: lettres, parId: parId };
    return cache[d.id];
  }

  /* ---------- utilitaires ---------- */
  function mod(a, n) { return ((a % n) + n) % n; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function longueurPoly(pts) {
    var s = 0;
    for (var i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
    return s;
  }
  function arrondi(n, p) { var k = Math.pow(10, p || 0); return Math.round(n * k) / k; }

  /* ---------- points ---------- */
  // Un point est soit l'identifiant d'une lettre ("K"), soit un objet {x, y} en mètres.
  function pointXY(arene, pt) {
    if (!pt) return null;
    if (typeof pt === 'string') {
      var l = arene.parId[pt];
      return l ? { x: l.x, y: l.y } : null;
    }
    if (typeof pt.x === 'number' && typeof pt.y === 'number' && isFinite(pt.x) && isFinite(pt.y)) return { x: pt.x, y: pt.y };
    return null;
  }

  function fmt1(n) { return String(arrondi(n, 1)).replace('.', ','); }

  function libellePoint(pt) {
    if (!pt) return '?';
    if (typeof pt === 'string') return pt;
    return '(' + fmt1(pt.x) + ' ; ' + fmt1(pt.y) + ')';
  }

  // Lettre la plus proche (dans un rayon donné) ou null
  function lettreProche(arene, x, y, rayon, sansVirtuels) {
    var best = null, bd = rayon == null ? 1.2 : rayon;
    arene.lettres.forEach(function (l) {
      if (sansVirtuels && l.virtuel) return;
      var d = Math.hypot(l.x - x, l.y - y);
      if (d <= bd) { bd = d; best = l.id; }
    });
    return best;
  }

  // Convertit un point d'un rectangle à l'autre (20x60 <-> 20x40)
  function convertirPoint(pt, deId, versId) {
    var de = getArene(deId), vers = getArene(versId);
    if (typeof pt === 'string') {
      if (vers.parId[pt]) return pt;
      var src = de.parId[pt];
      if (!src) return pt;
      var y = src.y * vers.longueur / de.longueur;
      var proche = lettreProche(vers, src.x, y, 3.5, true);
      return proche || { x: src.x, y: arrondi(y, 1) };
    }
    if (pt && typeof pt.x === 'number') {
      return { x: Math.min(LARGEUR, pt.x), y: arrondi(Math.min(vers.longueur, pt.y * vers.longueur / de.longueur), 1) };
    }
    return pt;
  }

  /* ---------- polylignes ---------- */
  function construirePolyligne(points, ferme) {
    var pts = points.slice();
    if (ferme && pts.length) pts.push(points[0]);
    var cum = [0];
    for (var i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
    return { pts: pts, cum: cum, total: cum[cum.length - 1] || 0, ferme: !!ferme };
  }

  function projeter(poly, p) {
    var best = Infinity, bs = 0;
    for (var i = 1; i < poly.pts.length; i++) {
      var a = poly.pts[i - 1], b = poly.pts[i];
      var dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      var t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      var d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
      if (d < best) { best = d; bs = poly.cum[i - 1] + t * Math.sqrt(l2); }
    }
    return bs;
  }

  function pointA(poly, s) {
    if (!poly.pts.length) return null;
    if (poly.pts.length === 1) return { x: poly.pts[0].x, y: poly.pts[0].y };
    s = poly.ferme ? mod(s, poly.total) : Math.max(0, Math.min(poly.total, s));
    var i = 1;
    while (i < poly.cum.length - 1 && poly.cum[i] < s) i++;
    var a = poly.pts[i - 1], b = poly.pts[i], l = poly.cum[i] - poly.cum[i - 1];
    var t = l ? (s - poly.cum[i - 1]) / l : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  /* ---------- repères du dessin de figures ---------- */
  var reperesCache = {};
  /**
   * Points fixes où l'on peut poser un tracé : toutes les lettres, les points des lignes du ¼ et des ¾, les coins, et à mi-chemin
   * entre deux rangées de lettres un point sur chaque ligne (deux grands côtés, ¼, ligne médiane, ¾).
   */
  function reperes(arene) {
    if (reperesCache[arene.id]) return reperesCache[arene.id];
    var R = arene.lettres.map(function (l) { return { x: l.x, y: l.y, nom: l.virtuel ? l.id.replace(' largeur · ', ' · ') : l.id, type: l.virtuel ? 'quart' : 'lettre' }; });
    function rang(cote) { return arene.lettres.filter(function (l) { return l.cote === cote; }); }
    var g = rang('gauche'), d = rang('droite'), c = rang('centre'), W = arene.largeur, i;
    for (i = 1; i < c.length; i++) {
      var y = (c[i - 1].y + c[i].y) / 2, entre = function (l) { return l[i - 1].id + '-' + l[i].id; };
      R.push({ x: 0, y: y, nom: 'entre ' + entre(g), type: 'inter' }, { x: W / 4, y: y, nom: '¼ · ' + entre(c), type: 'inter' }, { x: W / 2, y: y, nom: 'entre ' + entre(c), type: 'inter' },
        { x: 3 * W / 4, y: y, nom: '¾ · ' + entre(c), type: 'inter' }, { x: W, y: y, nom: 'entre ' + entre(d), type: 'inter' });
    }
    [[0, 0, g[0]], [W, 0, d[0]], [0, arene.longueur, g[g.length - 1]], [W, arene.longueur, d[d.length - 1]]].forEach(function (q) { R.push({ x: q[0], y: q[1], nom: 'coin ' + q[2].id, type: 'coin' }); });
    return (reperesCache[arene.id] = R);
  }
  /** Repère le plus proche ; avec « grille », les points de la grille (tous les mètres) comptent aussi. Jamais null. */
  function repereProche(arene, x, y, grille) {
    var best = null, bd = Infinity;
    reperes(arene).forEach(function (r) { var d = Math.hypot(r.x - x, r.y - y); if (d < bd) { bd = d; best = r; } });
    if (grille) {
      var gx = Math.max(0, Math.min(arene.largeur, Math.round(x))), gy = Math.max(0, Math.min(arene.longueur, Math.round(y)));
      if (Math.hypot(gx - x, gy - y) < bd - 1e-6) best = { x: gx, y: gy, nom: '(' + gx + ' ; ' + gy + ')', type: 'grille' };
    }
    return best;
  }
  /** Nom d'un point du dessin : celui du repère où il est posé, sinon ses coordonnées. */
  function nomRepere(arene, p) {
    var r = repereProche(arene, p.x, p.y);
    return Math.hypot(r.x - p.x, r.y - p.y) < 0.06 ? r.nom : libellePoint(p);
  }

  /** Courbe souple qui passe par tous les points (Catmull-Rom centripète) ; un tracé refermé sur son départ est lissé aussi à cet endroit. */
  function courbe(points) {
    var P = points.filter(function (p, i) { return !i || dist(p, points[i - 1]) > 0.01; }), n = P.length;
    if (n < 3) return P;
    var ferme = n > 3 && dist(P[0], P[n - 1]) < 0.01, out = [P[0]];
    function voisin(i) {
      if (i < 0) return ferme ? P[n - 2] : { x: 2 * P[0].x - P[1].x, y: 2 * P[0].y - P[1].y };
      if (i >= n) return ferme ? P[1] : { x: 2 * P[n - 1].x - P[n - 2].x, y: 2 * P[n - 1].y - P[n - 2].y };
      return P[i];
    }
    function mix(a, b, ta, tb, t) { var u = (t - ta) / (tb - ta); return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }; }
    for (var i = 0; i < n - 1; i++) {
      var a = voisin(i - 1), b = P[i], c = P[i + 1], d = voisin(i + 2);
      var t1 = Math.sqrt(dist(a, b)), t2 = t1 + Math.sqrt(dist(b, c)), t3 = t2 + Math.sqrt(dist(c, d)), N = Math.max(4, Math.ceil(dist(b, c) / 0.5));
      for (var k = 1; k < N; k++) {
        var t = t1 + (t2 - t1) * k / N, a1 = mix(a, b, 0, t1, t), a2 = mix(b, c, t1, t2, t), a3 = mix(c, d, t2, t3, t);
        out.push(mix(mix(a1, a2, 0, t2, t), mix(a2, a3, t1, t3, t), t1, t2, t));
      }
      out.push(c);
    }
    return out;
  }

  /* ---------- cercles d'un tracé libre ---------- */
  // Un point du tracé peut porter « arc » : 'cercle' (le point est à l'opposé du départ, on revient au départ), 'demi' ou 'quart' (le point est l'arrivée), et « main ».
  var ARCS = { cercle: 1, demi: 0.5, quart: 0.25 };
  /** Ce qu'un point de tracé porte en plus de sa place (rien pour un point ordinaire). */
  function arcDe(p) { return p && ARCS.hasOwnProperty(p.arc) ? { arc: p.arc, main: p.main === 'droite' ? 'droite' : 'gauche' } : {}; }
  /** Diamètre (m) du cercle de l'arc qui va de a à b. */
  function diametreArc(a, b) { return b.arc === 'quart' ? dist(a, b) * Math.SQRT2 : dist(a, b); }
  function pointsArc(a, b) {
    var s = b.main === 'droite' ? -1 : 1, dx = b.x - a.x, dy = b.y - a.y, k = b.arc === 'quart' ? 0.5 : 0, out = [];
    var c = { x: (a.x + b.x) / 2 - s * dy * k, y: (a.y + b.y) / 2 + s * dx * k }, r = dist(a, c), a0 = Math.atan2(a.y - c.y, a.x - c.x), T = s * 2 * Math.PI * ARCS[b.arc], n = Math.ceil(72 * ARCS[b.arc]);
    if (r < 0.05) return [];
    for (var i = 1; i <= n; i++) out.push({ x: c.x + r * Math.cos(a0 + T * i / n), y: c.y + r * Math.sin(a0 + T * i / n) });
    return out;
  }
  /** Tracé complet passant par les points : lignes droites ou courbe souple, et vrais cercles là où un point porte un arc. */
  function tracer(points, souple) {
    if (!points.length) return [];
    var out = [], bout = [points[0]], ici = points[0];
    function vider() { var l = souple ? courbe(bout) : bout; out = out.concat(out.length ? l.slice(1) : l); }
    points.slice(1).forEach(function (p) {
      if (!arcDe(p).arc) { bout.push(p); ici = p; return; }
      vider(); out = out.concat(pointsArc(ici, p));
      if (p.arc !== 'cercle') ici = p;
      bout = [ici];
    });
    vider(); return out;
  }

  /* ---------- la piste (tour du rectangle, coins arrondis) ---------- */
  var pisteCache = {};
  function pistePolyligne(arene, reglages) {
    var m = Math.max(0, reglages.distancePiste);
    var W = arene.largeur, L = arene.longueur;
    var r = Math.max(0.01, Math.min(reglages.rayonCoin, (W - 2 * m) / 2 - 0.001, (L - 2 * m) / 2 - 0.001));
    var cle = arene.id + '|' + m + '|' + r;
    if (pisteCache[cle]) return pisteCache[cle];
    var pts = [{ x: W / 2, y: m }];
    function arc(cx, cy, a0, a1) {
      var n = 14;
      for (var k = 0; k <= n; k++) {
        var a = a0 + (a1 - a0) * k / n;
        pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
      }
    }
    arc(W - m - r, m + r, -Math.PI / 2, 0);
    arc(W - m - r, L - m - r, 0, Math.PI / 2);
    arc(m + r, L - m - r, Math.PI / 2, Math.PI);
    arc(m + r, m + r, Math.PI, 1.5 * Math.PI);
    return (pisteCache[cle] = construirePolyligne(pts, true));
  }

  // Chemin le long de la piste de "depart" à "arrivee", main gauche (sens trigo) ou droite.
  function cheminPiste(arene, reglages, depart, arrivee, main, tours) {
    var poly = pistePolyligne(arene, reglages);
    var T = poly.total;
    var s0 = projeter(poly, depart), s1 = projeter(poly, arrivee);
    var ccw = main !== 'droite';
    var d = ccw ? mod(s1 - s0, T) : mod(s0 - s1, T);
    if (d < 0.02 || T - d < 0.02) d = 0;           // même point : pas de tour implicite
    d += Math.max(0, Math.floor(tours || 0)) * T;
    var sens = ccw ? 1 : -1;
    var n = Math.max(2, Math.ceil(d / 0.4));
    var pts = [];
    if (d === 0) pts.push(pointA(poly, s0));
    else for (var i = 0; i <= n; i++) pts.push(pointA(poly, s0 + sens * d * i / n));
    return { points: pts, longueur: d, perimetre: T };
  }

  /* ---------- raccord avec la piste ----------
   * Les lettres sont sur la lisse, mais le cheval marche à « distancePiste » mètres d'elle. Toutes les figures partent donc de la piste
   * et y reviennent : la fin d'une figure et le début de la suivante sont au même point. */
  function surPiste(arene, reglages, p) {
    if (!p) return p;
    var m = Math.max(0, Math.min(5, Number(reglages && reglages.distancePiste) || 0));
    return { x: Math.max(m, Math.min(arene.largeur - m, p.x)), y: Math.max(m, Math.min(arene.longueur - m, p.y)) };
  }
  /** Cercle ou partie de cercle, raccordé à la piste. « depart » est le point d'origine (la lettre). */
  function cheminCerclePiste(arene, reglages, depart, diametre, main, fraction, opts) {
    opts = opts || {};
    var r = Math.max(0.1, diametre / 2), f = fraction > 0 ? Math.min(fraction, 4) : 1, d = surPiste(arene, reglages, depart);
    var brut = cheminCercle(arene, depart, diametre, main, f, opts), c0 = brut.centre;
    var tangent = Math.abs(dist(depart, c0) - r) < Math.max(1.05, r * 0.15);
    function faire(c, rr) { return cheminCercle(arene, d, rr * 2, main, f, { centre: c, cap: opts.cap }); }
    if (!tangent) return brut;                                              // centre libre choisi par l'utilisateur
    if (Math.abs(f - 0.5) < 1e-6) {                                         // demi-cercle : de la piste au point d'arrivée, ramené lui aussi sur la piste
      var fin = surPiste(arene, reglages, opts.centre ? { x: 2 * c0.x - depart.x, y: 2 * c0.y - depart.y } : brut.fin), D = dist(d, fin);
      if (D > diametre * 0.6) return faire({ x: (d.x + fin.x) / 2, y: (d.y + fin.y) / 2 }, D / 2);
    }
    if (Math.abs(f - Math.round(f)) > 1e-6) { var rc = dist(d, c0); if (rc > r * 0.8 && rc < r * 1.2) return faire(c0, rc); }
    var ux = (c0.x - depart.x), uy = (c0.y - depart.y), n = Math.hypot(ux, uy) || 1; ux /= n; uy /= n;
    var m = Math.max(0, Number(reglages.distancePiste) || 0), e = 0.02;     // cercle entier : le plus grand qui tient entre les deux pistes (un cercle de 20 m les touche)
    for (var rr = r; rr >= r * 0.85; rr -= 0.05) {
      var cx = d.x + ux * rr, cy = d.y + uy * rr;
      if (cx - rr > m - e && cx + rr < arene.largeur - m + e && cy - rr > m - e && cy + rr < arene.longueur - m + e) return faire({ x: cx, y: cy }, rr);
    }
    return faire({ x: d.x + ux * r, y: d.y + uy * r }, r);
  }

  /* ---------- cercles ---------- */
  function centreAuto(arene, depart, r, main, cap) {
    var W = arene.largeur, L = arene.longueur, eps = 0.01;
    var dl = depart.x, dr = W - depart.x, db = depart.y, dt = L - depart.y;
    var mx = Math.min(dl, dr), my = Math.min(db, dt);
    var ccw = main !== 'droite';
    var sensCap = cap === 'A' ? -1 : 1;
    if (my < mx - eps) return { x: depart.x, y: db <= dt ? depart.y + r : depart.y - r };
    if (Math.abs(dl - dr) < eps) return { x: depart.x + (ccw ? -1 : 1) * sensCap * r, y: depart.y };
    return { x: dl < dr ? depart.x + r : depart.x - r, y: depart.y };
  }

  function cheminCercle(arene, depart, diametre, main, fraction, opts) {
    opts = opts || {};
    var r = Math.max(0.1, diametre / 2);
    var f = fraction > 0 ? Math.min(fraction, 4) : 1;
    var ccw = main !== 'droite';
    var c = opts.centre || centreAuto(arene, depart, r, main, opts.cap);
    var a0 = Math.atan2(depart.y - c.y, depart.x - c.x);
    if (!isFinite(a0)) a0 = 0;
    var n = Math.max(8, Math.ceil(72 * f));
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var a = a0 + (ccw ? 1 : -1) * f * 2 * Math.PI * i / n;
      pts.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
    }
    var eps = 0.05;
    var depasse = pts.some(function (p) { return p.x < -eps || p.x > arene.largeur + eps || p.y < -eps || p.y > arene.longueur + eps; });
    return { points: pts, longueur: f * 2 * Math.PI * r, centre: c, fin: pts[pts.length - 1], depasse: depasse };
  }

  /* ---------- huit de chiffre ---------- */
  function cheminHuit(arene, depart, diametre, main, cap) {
    var r = Math.max(0.1, diametre / 2);
    var sens = cap === 'A' ? -1 : 1;
    var ccw1 = main !== 'droite';
    var s1 = (ccw1 ? -1 : 1) * sens;
    var c1 = { x: depart.x + s1 * r, y: depart.y };
    var c2 = { x: depart.x - s1 * r, y: depart.y };
    var pts = [], n = 72;
    function boucle(c, a0, signe) {
      for (var i = 0; i <= n; i++) {
        var a = a0 + signe * 2 * Math.PI * i / n;
        pts.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
      }
    }
    boucle(c1, Math.atan2(0, -s1), ccw1 ? 1 : -1);
    boucle(c2, Math.atan2(0, s1), ccw1 ? -1 : 1);
    var eps = 0.05, xs = [c1.x - r, c1.x + r, c2.x - r, c2.x + r];
    var depasse = Math.min.apply(null, xs) < -eps || Math.max.apply(null, xs) > arene.largeur + eps ||
      depart.y - r < -eps || depart.y + r > arene.longueur + eps;
    return { points: pts, longueur: 4 * Math.PI * r, depasse: depasse };
  }

  /* ---------- serpentine ---------- */
  // n demi-ondes sinusoïdales d'amplitude "amp" de part et d'autre de la ligne depart -> arrivee.
  function cheminSerpentine(depart, arrivee, boucles, amp, premierCote) {
    var n = Math.max(1, Math.round(boucles));
    var len = dist(depart, arrivee);
    if (len < 0.01) return { points: [depart], longueur: 0 };
    var ux = (arrivee.x - depart.x) / len, uy = (arrivee.y - depart.y) / len;
    var nx = -uy, ny = ux;                      // normale à gauche du sens de marche
    var sgn = premierCote === 'droite' ? -1 : 1;
    var N = n * 36, pts = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N;
      var off = sgn * amp * Math.sin(n * Math.PI * t);
      pts.push({ x: depart.x + ux * len * t + nx * off, y: depart.y + uy * len * t + ny * off });
    }
    return { points: pts, longueur: longueurPoly(pts) };
  }


  /* ---------- demi-volte et demi-volte renversée ---------- */
  // Le cavalier suit la piste à la main "main" depuis "depart" (sur la lisse).
  // Demi-volte : demi-cercle vers l'intérieur puis oblique de retour sur la piste (sens inversé).
  // Renversée : oblique vers l'intérieur puis demi-cercle de retour sur la piste (sens inversé).
  // Dans les deux cas le diamètre est mesuré perpendiculairement à la piste.
  function cheminDemiVolte(arene, depart, diametre, main, renversee) {
    var W = arene.largeur, L = arene.longueur, d = Math.max(1, diametre), r = d / 2;
    var dl = depart.x, dr = W - depart.x, db = depart.y, dt = L - depart.y;
    var m = Math.min(dl, dr, db, dt), n, h;
    if (m === dl) { n = { x: 1, y: 0 }; h = { x: 0, y: -1 }; }
    else if (m === dr) { n = { x: -1, y: 0 }; h = { x: 0, y: 1 }; }
    else if (m === db) { n = { x: 0, y: 1 }; h = { x: 1, y: 0 }; }
    else { n = { x: 0, y: -1 }; h = { x: -1, y: 0 }; }
    if (main === 'droite') h = { x: -h.x, y: -h.y };
    var P = depart, pts = [], N = 36, i, phi;
    function pt(o, a, b) { return { x: o.x + a.x * b[0] + h.x * b[1], y: o.y + a.y * b[0] + h.y * b[1] }; }
    var fin;
    if (!renversee) {
      var c = { x: P.x + n.x * r, y: P.y + n.y * r };
      for (i = 0; i <= N; i++) { phi = Math.PI * i / N; pts.push({ x: c.x + r * (-n.x * Math.cos(phi) + h.x * Math.sin(phi)), y: c.y + r * (-n.y * Math.cos(phi) + h.y * Math.sin(phi)) }); }
      fin = { x: P.x - h.x * d, y: P.y - h.y * d };
      pts.push(fin);
    } else {
      var S = { x: P.x + (h.x + n.x) * d, y: P.y + (h.y + n.y) * d };
      var c2 = { x: P.x + h.x * d + n.x * r, y: P.y + h.y * d + n.y * r };
      pts.push({ x: P.x, y: P.y });
      for (i = 0; i <= N; i++) { phi = Math.PI * i / N; pts.push({ x: c2.x + r * (n.x * Math.cos(phi) + h.x * Math.sin(phi)), y: c2.y + r * (n.y * Math.cos(phi) + h.y * Math.sin(phi)) }); }
      fin = { x: P.x + h.x * d, y: P.y + h.y * d };
    }
    var surLisse = m <= 1.5;
    return { points: pts, longueur: Math.PI * r + Math.SQRT2 * d, fin: fin, surLisse: surLisse };
  }

  /* ---------- cession à la jambe ---------- */
  // Déplacement latéral oblique : le cavalier marche vers "cap" (C ou A) ; le cheval se déplace
  // de "lateral" m vers la gauche ou la droite tout en avançant de "avance" m.
  function cheminCession(depart, cap, cote, lateral, avance) {
    var sensCap = cap === 'A' ? -1 : 1;
    var gauche = (cote === 'droite' ? -1 : 1) * sensCap;   // à gauche du cavalier : x diminue quand il va vers C
    var fin = { x: depart.x - gauche * Math.max(0, lateral), y: depart.y + sensCap * Math.max(0, avance) };
    return { points: [depart, fin], longueur: dist(depart, fin), fin: fin };
  }

  function horsRectangle(arene, pts) {
    var e = 0.06;
    return pts.some(function (p) { return p.x < -e || p.x > arene.largeur + e || p.y < -e || p.y > arene.longueur + e; });
  }

  return {
    LARGEUR: LARGEUR, DEFINITIONS: DEFINITIONS, getArene: getArene,
    dist: dist, longueurPoly: longueurPoly, arrondi: arrondi, mod: mod,
    pointXY: pointXY, libellePoint: libellePoint, lettreProche: lettreProche, convertirPoint: convertirPoint,
    construirePolyligne: construirePolyligne, projeter: projeter, pointA: pointA,
    surPiste: surPiste, cheminCerclePiste: cheminCerclePiste, pistePolyligne: pistePolyligne, cheminPiste: cheminPiste,
    cheminCercle: cheminCercle, cheminHuit: cheminHuit, cheminSerpentine: cheminSerpentine,
    arcDe: arcDe, diametreArc: diametreArc, tracer: tracer, cheminDemiVolte: cheminDemiVolte, cheminCession: cheminCession,
    reperes: reperes, repereProche: repereProche, nomRepere: nomRepere, courbe: courbe,
    horsRectangle: horsRectangle
  };
}));
