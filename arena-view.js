/* ============================================================
 * arena-view.js — Dessin SVG du rectangle et des parcours
 * Utilisé à l'écran et dans le document imprimable.
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geometry.js'), require('./model.js'));
  else root.ArenaView = factory(root.Geo, root.Model);
}(typeof self !== 'undefined' ? self : this, function (Geo, Model) {
  'use strict';

  var MARGE = 4.6;
  var FONT = 'Segoe UI, Roboto, Arial, sans-serif';

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]; }); }
  function infoCav(F, i) {
    var c = F.cavaliers[i] || {}, eq = F.type === 'carrousel' && F.equipes.taille > 0;
    return (c.nom || 'Cavalier ' + (i + 1)) + (c.cheval ? ' / ' + c.cheval : '') + (eq ? ' — ' + Model.nomEquipe(F, Model.equipeDe(F, i)) + ', place ' + (Model.placeDans(F, i) + 1) : '');
  }
  function r2(n) { return Math.round(n * 100) / 100; }

  function mapper(arene, orientation) {
    var hor = orientation !== 'vertical';
    var L = arene.longueur;
    return function (x, y) { return hor ? { X: MARGE + y, Y: MARGE + x } : { X: MARGE + x, Y: MARGE + (L - y) }; };
  }

  // Coordonnées SVG -> mètres dans le rectangle
  function inverse(reprise, orientation, X, Y) {
    var arene = Geo.getArene(reprise.arene);
    if (orientation !== 'vertical') return { x: Y - MARGE, y: X - MARGE };
    return { x: X - MARGE, y: arene.longueur - (Y - MARGE) };
  }

  function fleche(mp, poly, s, couleur, taille) {
    var tip = Geo.pointA(poly, s);
    var back = Geo.pointA(poly, Math.max(0, s - 0.6));
    if (!tip || !back) return '';
    var a = mp(tip.x, tip.y), b = mp(back.x, back.y);
    var dx = a.X - b.X, dy = a.Y - b.Y, l = Math.hypot(dx, dy);
    if (l < 1e-6) return '';
    dx /= l; dy /= l;
    var bx = a.X - dx * taille, by = a.Y - dy * taille, w = taille * 0.55;
    return '<polygon points="' + r2(a.X) + ',' + r2(a.Y) + ' ' + r2(bx - dy * w) + ',' + r2(by + dx * w) + ' ' + r2(bx + dy * w) + ',' + r2(by - dx * w) + '" fill="' + couleur + '" stroke="#fff" stroke-width="0.12" stroke-linejoin="round"/>';
  }

  /**
   * o = {
   *   orientation: 'horizontal' | 'vertical',
   *   lettres: true, grille: false, interactif: false,
   *   opacite: function(i) -> nombre | null (null = masqué), gras: function(i) -> bool,
   *   numeros: true, selIndex: n, sim: {x,y} | null, classe: '', idSvg: 'arenaSvg'
   * }
   */
  function rendre(reprise, calc, o) {
    o = o || {};
    var arene = Geo.getArene(reprise.arene);
    var W = arene.largeur, L = arene.longueur;
    var hor = o.orientation !== 'vertical';
    var mp = mapper(arene, o.orientation);
    var vw = (hor ? L : W) + 2 * MARGE, vh = (hor ? W : L) + 2 * MARGE;
    var a = mp(0, 0), b = mp(W, L);
    var rx = Math.min(a.X, b.X), ry = Math.min(a.Y, b.Y), rw = Math.abs(a.X - b.X), rh = Math.abs(a.Y - b.Y);
    var out = [];
    var id = o.idSvg ? ' id="' + o.idSvg + '"' : '';
    out.push('<svg' + id + ' class="arena-svg ' + (o.classe || '') + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r2(vw) + ' ' + r2(vh) + '" preserveAspectRatio="xMidYMid meet" font-family="' + FONT + '" role="img" aria-label="Rectangle de dressage ' + arene.nom + '">');

    // sable et lisses
    out.push('<rect x="' + r2(rx - 0.9) + '" y="' + r2(ry - 0.9) + '" width="' + r2(rw + 1.8) + '" height="' + r2(rh + 1.8) + '" rx="0.9" fill="#d9cfb8"/>');
    out.push('<rect x="' + r2(rx) + '" y="' + r2(ry) + '" width="' + r2(rw) + '" height="' + r2(rh) + '" fill="#efe4c8"/>');

    // grille (un point tous les mètres, une ligne tous les 5 m) ou simple ligne médiane
    var g = [];
    if (o.grille) {
      var yy, xx;
      for (yy = 5; yy < L; yy += 5) { var p1 = mp(0, yy), p2 = mp(W, yy); g.push('<line x1="' + r2(p1.X) + '" y1="' + r2(p1.Y) + '" x2="' + r2(p2.X) + '" y2="' + r2(p2.Y) + '"/>'); }
      for (xx = 5; xx < W; xx += 5) { var q1 = mp(xx, 0), q2 = mp(xx, L); g.push('<line x1="' + r2(q1.X) + '" y1="' + r2(q1.Y) + '" x2="' + r2(q2.X) + '" y2="' + r2(q2.Y) + '"/>'); }
      out.push('<g stroke="#cdbf9b" stroke-width="0.12" opacity="0.9">' + g.join('') + '</g>');
      var pts1 = '';
      for (xx = 0; xx <= W; xx++) for (yy = 0; yy <= L; yy++) { var pm = mp(xx, yy); pts1 += 'M' + r2(pm.X) + ' ' + r2(pm.Y) + 'h0'; }
      out.push('<path class="grille-points" d="' + pts1 + '" fill="none" stroke="#9c8a5c" stroke-width="0.2" stroke-linecap="round"/>');
    }
    var m1 = mp(W / 2, 0), m2 = mp(W / 2, L);
    out.push('<line x1="' + r2(m1.X) + '" y1="' + r2(m1.Y) + '" x2="' + r2(m2.X) + '" y2="' + r2(m2.Y) + '" stroke="#b9a97d" stroke-width="0.16" stroke-dasharray="0.9 0.7"/>');
    out.push('<rect x="' + r2(rx) + '" y="' + r2(ry) + '" width="' + r2(rw) + '" height="' + r2(rh) + '" fill="none" stroke="#7b5a37" stroke-width="0.4"/>');

    // lettres
    if (o.lettres !== false) {
      arene.lettres.forEach(function (l) {
        var p = mp(l.x, l.y), tx, ty;
        if (l.virtuel) {           // point virtuel sur la ligne du ¼ ou des ¾ de la largeur
          var qa = mp(l.x, 0), qb = mp(l.x, L);
          if (l.y === 0) out.push('<line x1="' + r2(qa.X) + '" y1="' + r2(qa.Y) + '" x2="' + r2(qb.X) + '" y2="' + r2(qb.Y) + '" stroke="#5b6f9a" stroke-width="0.12" stroke-dasharray="0.5 0.9" opacity="0.7"/>');
          out.push('<circle cx="' + r2(p.X) + '" cy="' + r2(p.Y) + '" r="0.38" fill="#efe4c8" stroke="#5b6f9a" stroke-width="0.18"/>');
          if (l.y === L) { var ql = mp(l.x, L - 1.8); out.push('<text x="' + r2(ql.X) + '" y="' + r2(ql.Y) + '" font-size="1.3" fill="#5b6f9a" text-anchor="middle" dominant-baseline="central">' + l.court + '</text>'); }
          return;
        }
        if (l.cote === 'centre') {
          out.push('<circle cx="' + r2(p.X) + '" cy="' + r2(p.Y) + '" r="0.22" fill="#a89569"/>');
          tx = p.X + (hor ? 0 : 1.25); ty = p.Y + (hor ? 1.35 : 0);
          out.push('<text x="' + r2(tx) + '" y="' + r2(ty) + '" font-size="1.45" fill="#8c7b52" text-anchor="middle" dominant-baseline="central">' + l.id + '</text>');
          return;
        }
        var q = mp(l.cote === 'gauche' ? -1.7 : l.cote === 'droite' ? W + 1.7 : l.x, l.cote === 'bout' ? (l.y === 0 ? -1.7 : L + 1.7) : l.y);
        out.push('<text x="' + r2(q.X) + '" y="' + r2(q.Y) + '" font-size="2" font-weight="700" fill="#4a3f2a" text-anchor="middle" dominant-baseline="central">' + l.id + '</text>');
      });
    }

    // parcours
    // tracé en symétrie (file miroir, équipe en miroir / demi-tour / à l'envers) : o.iso(i) donne le code du mouvement i
    var mqPour = function (i) {
      var code = o.iso ? o.iso(i) : (o.miroir ? 'miroir' : 'normal'), fx = code === 'miroir' || code === 'rotation', fy = code === 'inverse' || code === 'rotation';
      return (fx || fy) ? function (x, y) { return mp(fx ? W - x : x, fy ? L - y : y); } : mp;
    };
    var mouvs = reprise.mouvements, chemins = [], marqueurs = [], hits = [], Fv = Model.normaliserFormation(reprise.formation), coulEq = Fv.type === 'carrousel' && Fv.equipes.taille > 0;
    mouvs.forEach(function (mv, i) {
      var mq = mqPour(i), c = calc.mouvements[i];
      var op = o.opacite ? o.opacite(i) : 1;
      if (op === null || op === undefined || !c) return;
      var gras = o.gras ? o.gras(i) : false;
      var col = Model.couleurMouvement(Fv, mv) || (Model.ALLURES[c.allureAff] || Model.ALLURES.arret).couleur;
      var sw = gras ? 0.62 : 0.4;
      var pts = c.points;
      var dataMv = o.interactif ? ' data-mv="' + mv.id + '" ' : ' ';
      var badge = pts.length ? mq(pts[0].x, pts[0].y) : null;
      if (pts.length >= 2) {
        var pstr = pts.map(function (p) { var q = mq(p.x, p.y); return r2(q.X) + ',' + r2(q.Y); }).join(' ');
        var dash = mv.type === 'manuel' ? ' stroke-dasharray="1 0.8"' : '';
        if (gras) chemins.push('<polyline points="' + pstr + '" fill="none" stroke="#fff" stroke-width="' + (sw + 0.8) + '" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>');
        chemins.push('<polyline points="' + pstr + '" fill="none" stroke="' + col + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" opacity="' + op + '"' + dash + '/>');
        if (c.poly && c.poly.total > 1.5) {
          var ferme = Geo.dist(pts[0], pts[pts.length - 1]) < 1.5 && c.poly.total > 8;
          chemins.push('<g opacity="' + op + '">' + fleche(mq, c.poly, ferme ? c.poly.total * 0.5 : c.poly.total, col, gras ? 1.5 : 1.15) + '</g>');
        }
        if (o.interactif) hits.push('<polyline' + dataMv + 'class="hit" points="' + pstr + '" fill="none" stroke="transparent" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><title>' + esc((i + 1) + '. ' + (mv.nom || '')) + '</title></polyline>');
      } else if (pts.length === 1) {
        var p0 = mq(pts[0].x, pts[0].y), shape;
        if (mv.type === 'transition') shape = '<polygon points="' + r2(p0.X) + ',' + r2(p0.Y - 0.95) + ' ' + r2(p0.X + 0.95) + ',' + r2(p0.Y) + ' ' + r2(p0.X) + ',' + r2(p0.Y + 0.95) + ' ' + r2(p0.X - 0.95) + ',' + r2(p0.Y) + '" fill="' + col + '" stroke="#fff" stroke-width="0.2"/>';
        else shape = '<rect x="' + r2(p0.X - 0.8) + '" y="' + r2(p0.Y - 0.8) + '" width="1.6" height="1.6" rx="0.35" fill="' + col + '" stroke="#fff" stroke-width="0.2"/>';
        marqueurs.push('<g opacity="' + op + '">' + shape + '</g>');
        badge = { X: p0.X + 1.5, Y: p0.Y - 1.5 };
        if (o.interactif) hits.push('<circle' + dataMv + 'class="hit" cx="' + r2(p0.X) + '" cy="' + r2(p0.Y) + '" r="1.6" fill="transparent"><title>' + esc((i + 1) + '. ' + (mv.nom || '')) + '</title></circle>');
      }
      if (badge && o.numeroMilieu && c.poly && c.poly.total > 1.5) { var pmil = Geo.pointA(c.poly, c.poly.total / 2); badge = mq(pmil.x, pmil.y); }      // figures qui partent du même point : numéros lisibles
      if (badge && o.numeros !== false) {
        var rr = gras ? 1.35 : 1.1;
        marqueurs.push('<g opacity="' + (gras ? 1 : Math.max(op, 0.7)) + '"' + dataMv + (o.interactif ? 'class="hit"' : '') + '><circle cx="' + r2(badge.X) + '" cy="' + r2(badge.Y) + '" r="' + rr + '" fill="' + col + '" stroke="#fff" stroke-width="0.22"/><text x="' + r2(badge.X) + '" y="' + r2(badge.Y) + '" font-size="' + (i + 1 > 9 ? 1.15 : 1.4) + '" font-weight="700" fill="#fff" text-anchor="middle" dominant-baseline="central">' + (i + 1) + '</text></g>');
      }
    });
    out.push(chemins.join(''));
    out.push(marqueurs.join(''));
    out.push(hits.join(''));

    // crieurs (para-dressage) : à la lettre où ils se tiennent (hors de la lice, ou sur la ligne médiane pour D, L, X, I, G).
    // Pastille pleine = le crieur crie sur ce mouvement ; pastille creuse = en place mais ne crie pas.
    (o.crieurs || []).forEach(function (c) {
      var l = arene.parId[c.lettre]; if (!l || l.virtuel) return;
      var k = c.rang || 0, dec = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2.2, q;
      if (l.cote === 'centre') q = mp(l.x - 1.9, l.y + dec);                     // à côté de la lettre, à l'intérieur du rectangle
      else if (l.cote === 'bout') q = mp(l.x + dec, l.y === 0 ? -3.7 : L + 3.7);  // plusieurs crieurs à la même lettre : côte à côte
      else q = mp(l.cote === 'gauche' ? -3.7 : W + 3.7, l.y + dec);
      var crie = c.crie !== false;
      out.push('<g><circle cx="' + r2(q.X) + '" cy="' + r2(q.Y) + '" r="1.05" fill="' + (crie ? '#d9730d' : '#fff') + '" stroke="' + (crie ? '#fff' : '#d9730d') + '" stroke-width="' + (crie ? 0.22 : 0.3) + '"/><text x="' + r2(q.X) + '" y="' + r2(q.Y) + '" font-size="1.2" font-weight="700" fill="' + (crie ? '#fff' : '#d9730d') + '" text-anchor="middle" dominant-baseline="central" font-family="' + FONT + '">' + esc(String(c.label)) + '</text><title>' + esc(c.titre || '') + '</title></g>');
    });

    // point de simulation
    var pts = o.sims && o.sims.length ? o.sims : (o.sim ? [o.sim] : []);
    pts.forEach(function (d, i) {
      var q = mp(d.x, d.y), n = pts.length, rr = n > 1 ? 1.0 : 1.25;
      out.push('<g id="simDot' + i + '" transform="translate(' + r2(q.X) + ' ' + r2(q.Y) + ')' + (d.rangBotte != null ? ' scale(0.52)' : '') + '">' + (n > 1 ? '<title>' + esc(infoCav(Fv, i)) + '</title>' : '') + '<circle r="' + rr + '" fill="' + (coulEq ? Model.couleurEquipe(Fv, Model.equipeDe(Fv, i)) : i === 0 ? '#fff' : '#f4efe2') + '" stroke="#1d2b22" stroke-width="0.28"/>' +
        (n > 1 ? '<text y="0.38" text-anchor="middle" font-size="1.05" font-weight="700" fill="' + (coulEq ? '#fff' : '#1d2b22') + '" font-family="' + FONT + '">' + (i + 1) + '</text>' : '<circle r="0.6" fill="#1d2b22"/>') + '</g>');
    });
    if (o.interactif) out.push('<g id="pickPreview" style="display:none" pointer-events="none"><circle r="1.1" fill="rgba(33,78,61,.18)" stroke="#214e3d" stroke-width="0.25"/><circle r="0.25" fill="#214e3d"/></g>');
    out.push('</svg>');
    return out.join('');
  }

  // Coordonnées SVG d'un point (pour la simulation)
  function positionSvg(reprise, orientation, x, y) {
    var mp = mapper(Geo.getArene(reprise.arene), orientation);
    return mp(x, y);
  }

  return { rendre: rendre, inverse: inverse, positionSvg: positionSvg, esc: esc, MARGE: MARGE };
}));
