/* ============================================================
 * library.js — Bibliothèque de mouvements et reprise de démonstration
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geometry.js'), require('./model.js'));
  else root.Biblio = factory(root.Geo, root.Model);
}(typeof self !== 'undefined' ? self : this, function (Geo, Model) {
  'use strict';

  var CATEGORIES = [
    { id: 'lignes', nom: 'Lignes et tracés', aide: 'Lignes droites, diagonales, ligne médiane, piste' },
    { id: 'cercles', nom: 'Cercles et figures', aide: 'Cercles, voltes, demi-cercles, huit de chiffre, serpentines' },
    { id: 'transitions', nom: 'Transitions', aide: 'Changements d’allure' },
    { id: 'surplace', nom: 'Arrêts et temps fixes', aide: 'Attente, arrêt, salut, reculer, pirouette, piaffer' },
    { id: 'libre', nom: 'Tracé libre et personnalisé', aide: 'Dessinez votre propre parcours ou saisissez une distance' }
  ];

  var ENTREES = [];
  function ajoute(e) { ENTREES.push(e); }
  function cote(ctx, ref) { var l = typeof ref === 'string' ? ctx.arene.parId[ref] : null; return l ? l.cote : null; }
  function lettre(ctx, id, def) { return ctx.arene.parId[id] ? id : def; }

  /* ----- lignes ----- */
  ajoute({ id: 'ligne', cat: 'lignes', nom: 'Ligne droite', icone: 'ligne',
    desc: 'Ligne droite entre deux points au choix (lettres ou points libres).',
    make: function (c) { return { type: 'ligne', allure: c.allure, depart: c.prev || 'A', arrivee: c.prev === 'X' ? 'C' : 'X' }; } });

  ajoute({ id: 'diagonale', cat: 'lignes', nom: 'Diagonale (changement de main)', icone: 'diagonale',
    desc: 'Traverse le rectangle d’un coin à l’autre : H→F, F→H, M→K ou K→M. Change la main.',
    make: function (c) {
      var map = { H: 'F', F: 'H', M: 'K', K: 'M' };
      var d = (typeof c.prev === 'string' && map[c.prev]) ? c.prev : 'H';
      return { type: 'ligne', allure: c.allure, depart: d, arrivee: map[d] };
    } });

  ajoute({ id: 'lignecourbe', cat: 'lignes', nom: 'Ligne courbe', icone: 'lignecourbe',
    desc: 'Deux diagonales opposées, sans changement de main : de K vers B puis de B vers H (ou F–E–M…). On repart du même côté que celui du départ.',
    make: function (c) {
      var map = { K: ['B', 'H'], H: ['B', 'K'], F: ['E', 'M'], M: ['E', 'F'] };
      var m = (typeof c.prev === 'string' && map[c.prev]) ? map[c.prev] : ['B', 'H'];
      var d = (typeof c.prev === 'string' && map[c.prev]) ? c.prev : 'K';
      return { type: 'lignecourbe', allure: c.allure, depart: d, milieu: m[0], arrivee: m[1] };
    } });

  ajoute({ id: 'travers', cat: 'lignes', nom: 'Changement de main au travers', icone: 'travers',
    desc: 'Traverse le rectangle d’un grand côté à l’autre, perpendiculairement (E→B, B→E…).',
    make: function (c) {
      var map = { E: 'B', B: 'E', V: 'P', P: 'V', S: 'R', R: 'S' };
      var d = (typeof c.prev === 'string' && map[c.prev] && c.arene.parId[map[c.prev]]) ? c.prev : 'E';
      return { type: 'ligne', allure: c.allure, depart: d, arrivee: map[d] };
    } });

  ajoute({ id: 'mediane', cat: 'lignes', nom: 'Ligne médiane (A–C)', icone: 'mediane',
    desc: 'Toute la ligne médiane, de A à C (ou de C à A).',
    make: function (c) { return c.prev === 'C' ? { type: 'ligne', allure: c.allure, depart: 'C', arrivee: 'A' } : { type: 'ligne', allure: c.allure, depart: 'A', arrivee: 'C' }; } });

  ajoute({ id: 'piste', cat: 'lignes', nom: 'Sur la piste (de lettre à lettre)', icone: 'piste',
    desc: 'Suit le tour du rectangle d’une lettre à une autre, à main gauche ou à main droite. Les coins sont arrondis.',
    make: function (c) { return { type: 'piste', allure: c.allure, main: 'gauche', depart: c.prev || 'A', arrivee: c.prev === 'C' ? 'A' : 'C', tours: 0 }; } });

  ajoute({ id: 'gcg', cat: 'lignes', nom: 'Grand côté, main gauche (F→M)', icone: 'piste',
    desc: 'Le long côté droit, de F à M, à main gauche.',
    make: function (c) { return { type: 'piste', allure: c.allure, main: 'gauche', depart: cote(c, c.prev) === 'droite' ? c.prev : 'F', arrivee: 'M', tours: 0 }; } });

  ajoute({ id: 'gcd', cat: 'lignes', nom: 'Grand côté, main droite (K→H)', icone: 'piste',
    desc: 'Le long côté gauche, de K à H, à main droite.',
    make: function (c) { return { type: 'piste', allure: c.allure, main: 'droite', depart: cote(c, c.prev) === 'gauche' ? c.prev : 'K', arrivee: 'H', tours: 0 }; } });

  ajoute({ id: 'tour', cat: 'lignes', nom: 'Tour complet de la piste', icone: 'tour',
    desc: 'Un tour entier du rectangle en partant du point choisi.',
    make: function (c) { var p = c.prev || 'A'; return { type: 'piste', allure: c.allure, main: 'gauche', depart: p, arrivee: p, tours: 1 }; } });

  /* ----- cercles et figures ----- */
  [[20, 'Cercle de 20 m'], [15, 'Cercle de 15 m'], [10, 'Cercle de 10 m'], [8, 'Volte de 8 m'], [6, 'Volte de 6 m']].forEach(function (d) {
    ajoute({ id: 'cercle' + d[0], cat: 'cercles', nom: d[1], icone: 'cercle',
      desc: 'Cercle complet de ' + d[0] + ' m de diamètre. Le centre se place automatiquement vers l’intérieur du rectangle ; il peut aussi être choisi à la main.',
      make: function (c) { return { type: 'cercle', allure: c.allure, depart: c.prev || 'A', diametre: d[0], main: 'gauche', fraction: 1, cap: 'C', centre: null }; } });
  });
  [[10, 'Demi-cercle de 10 m'], [20, 'Demi-cercle de 20 m']].forEach(function (d) {
    ajoute({ id: 'demi' + d[0], cat: 'cercles', nom: d[1], icone: 'demi',
      desc: 'Un demi-cercle de ' + d[0] + ' m de diamètre : le point d’arrivée est calculé automatiquement.',
      make: function (c) { return { type: 'cercle', allure: c.allure, depart: c.prev || 'A', diametre: d[0], main: 'gauche', fraction: 0.5, cap: 'C', centre: null }; } });
  });

  [[false, 'demivolte', 'Demi-volte', 'Demi-cercle vers l\u2019intérieur puis ligne oblique de retour sur la piste : on repart en sens inverse. Part d\u2019une lettre de la piste, à la main choisie.'],
   [true, 'demivolte_r', 'Demi-volte renversée', 'Ligne oblique vers l\u2019intérieur puis demi-cercle de retour sur la piste : on repart en sens inverse. Part d\u2019une lettre de la piste, à la main choisie.']].forEach(function (d) {
    ajoute({ id: d[1], cat: 'cercles', nom: d[2], icone: d[0] ? 'demivolte_r' : 'demivolte', desc: d[3],
      make: function (c) {
        var l = typeof c.prev === 'string' ? c.arene.parId[c.prev] : null;
        var dep = (l && (l.cote === 'gauche' || l.cote === 'droite' || l.cote === 'bout')) ? c.prev : lettre(c, 'E', 'K');
        return { type: 'demivolte', allure: c.allure, depart: dep, diametre: 10, main: 'gauche', renversee: d[0] };
      } });
  });
  [['gauche', 'Cession à gauche'], ['droite', 'Cession à droite']].forEach(function (d) {
    ajoute({ id: 'cession_' + d[0], cat: 'lignes', nom: d[1], icone: 'cession_' + d[0],
      desc: 'Déplacement latéral vers la ' + d[0] + ' (le cheval cède à la jambe) : ligne oblique de 5 m de côté pour 5 m en avant, réglable. Le sens est celui du cavalier qui marche vers C (ou vers A).',
      make: function (c) { return { type: 'cession', allure: c.allure, depart: c.prev || 'X', cap: c.prev === 'C' ? 'A' : 'C', cote: d[0], lateral: 5, avance: 5, arrivee: null }; } });
  });
  [[10, 'Huit de chiffre de 10 m'], [8, 'Huit de chiffre de 8 m']].forEach(function (d) {
    ajoute({ id: 'huit' + d[0], cat: 'cercles', nom: d[1], icone: 'huit',
      desc: 'Deux cercles de ' + d[0] + ' m tangents au point de départ (en général X).',
      make: function (c) { return { type: 'huit', allure: c.allure, depart: c.prev || 'X', diametre: d[0], main: 'gauche', cap: 'C' }; } });
  });
  [2, 3, 4, 5].forEach(function (n) {
    ajoute({ id: 'serp' + n, cat: 'cercles', nom: 'Serpentine de ' + n + ' boucles', icone: 'serpentine',
      desc: 'Serpentine de ' + n + ' boucles le long de la ligne médiane, de A à C (ou de C à A). L’amplitude est réglable.',
      make: function (c) {
        var inv = c.prev === 'C';
        return { type: 'serpentine', allure: c.allure, depart: inv ? 'C' : 'A', arrivee: inv ? 'A' : 'C', boucles: n, amplitude: 8, premierCote: 'gauche' };
      } });
  });

  /* ----- transitions ----- */
  var TRANSITIONS = [
    ['pas', 'trot', 4], ['trot', 'pas', 6], ['trot', 'galop', 5], ['galop', 'trot', 8],
    ['pas', 'galop', 5], ['galop', 'pas', 10], ['arret', 'pas', 2], ['pas', 'arret', 2], ['arret', 'trot', 3], ['trot', 'arret', 5], ['trot', 'trotAllonge', 4], ['trotAllonge', 'trot', 5], ['pas', 'pasAllonge', 3], ['pasAllonge', 'pas', 3]
  ];
  var NOMS = { pas: 'pas', pasAllonge: 'pas allongé', trot: 'trot', trotAllonge: 'trot allongé', galop: 'galop', arret: 'arrêt' };
  TRANSITIONS.forEach(function (t) {
    ajoute({ id: 'tr_' + t[0] + '_' + t[1], cat: 'transitions', nom: 'Transition ' + NOMS[t[0]] + ' → ' + NOMS[t[1]], icone: 'transition',
      desc: 'Changement d’allure en un point. Distance estimée : ' + t[2] + ' m (modifiable), parcourue à la vitesse moyenne des deux allures.',
      make: function (c) { return { type: 'transition', allure: t[1], de: t[0], vers: t[1], depart: c.prev || 'A', distanceManuelle: t[2] }; } });
  });

  /* ----- arrêts et temps fixes ----- */
  ajoute({ id: 'attente', cat: 'surplace', nom: 'Attente (temps ou distance)', icone: 'attente', toujours: true,      // proposée à tous les niveaux
    desc: 'Les chevaux restent à l’arrêt pendant un temps, ou jusqu’à ce que l’équipe ou le cavalier qui précède ait parcouru une distance.',
    make: function (c) { return { type: 'surplace', allure: 'arret', depart: c.prev || 'A', dureeFixe: 5, attendre: { mode: 'temps', metres: 10 } }; } });
  [
    ['arret', 'Arrêt (immobilité)', 3, 'arret', 'Arrêt immobile. Durée fixe, 3 s par défaut.'],
    ['salut', 'Salut', 5, 'arret', 'Arrêt et salut du cavalier. Durée fixe, 5 s par défaut.'],
    ['reculer', 'Reculer (5 pas)', 6, 'arret', 'Reculer quelques pas. Durée fixe, 6 s par défaut.'],
    ['pir_pas', 'Pirouette au pas', 5, 'pas', 'Pirouette au pas. Durée fixe, 5 s par défaut.'],
    ['pir_galop', 'Pirouette au galop', 4, 'galop', 'Pirouette au galop. Durée fixe, 4 s par défaut.'],
    ['piaffer', 'Piaffer / passage sur place', 8, 'trot', 'Mouvement sur place. Durée fixe, 8 s par défaut.']
  ].forEach(function (e) {
    ajoute({ id: 'sp_' + e[0], cat: 'surplace', nom: e[1], icone: 'surplace', desc: e[4],
      make: function (c) { return { type: 'surplace', allure: e[3], depart: c.prev || 'X', dureeFixe: e[2] }; } });
  });

  /* ----- mouvements du para-dressage et des tests FEI ----- */
  [['gauche', 'Appuyer à gauche'], ['droite', 'Appuyer à droite']].forEach(function (d) {
    ajoute({ id: 'appuyer_' + d[0], cat: 'lignes', nom: d[1], icone: 'cession_' + d[0],
      desc: 'Travail latéral en avançant : le cheval se déplace vers la ' + d[0] + ', les épaules en avant des hanches, le long d’une diagonale ou d’une ligne. Le tracé est une ligne entre deux lettres (par défaut d’une lettre de la piste vers X).',
      make: function (c) {
        var map = { F: 'X', K: 'X', H: 'X', M: 'X', B: 'X', E: 'X' };
        var dep = (typeof c.prev === 'string' && map[c.prev] && c.arene.parId[c.prev]) ? c.prev : 'F';
        return { type: 'ligne', allure: c.allure, depart: dep, arrivee: 'X' };
      } });
  });
  ajoute({ id: 'contre_galop', cat: 'lignes', nom: 'Contre-galop', icone: 'piste',
    desc: 'Galop sur le pied opposé à la main (au galop à droite sur une main gauche, par exemple). Tracé le long de la piste d’une lettre à une autre ; durée comptée au galop.',
    make: function (c) { return { type: 'piste', allure: 'galop', main: 'gauche', depart: c.prev || 'A', arrivee: c.prev === 'C' ? 'A' : 'C', tours: 0 }; } });
  ajoute({ id: 'chgt_pied', cat: 'transitions', nom: 'Changement de pied (galop)', icone: 'transition',
    desc: 'Changement de pied au galop, de ferme à ferme ou par le trot : estimé à 4 m parcourus au galop (modifiable).',
    make: function (c) { return { type: 'transition', allure: 'galop', de: 'galop', vers: 'galop', depart: c.prev || 'X', distanceManuelle: 4 }; } });
  [['demi_pir_pas', 'Demi-pirouette au pas', 3, 'pas', 'Demi-pirouette au pas (demi-tour sur place). Durée fixe, 3 s par défaut.'],
   ['tourner_hanches', 'Demi-tour sur les hanches', 4, 'pas', 'Demi-tour autour des hanches au pas. Durée fixe, 4 s par défaut.']].forEach(function (e) {
    ajoute({ id: 'sp_' + e[0], cat: 'surplace', nom: e[1], icone: 'surplace', desc: e[4],
      make: function (c) { return { type: 'surplace', allure: e[3], depart: c.prev || 'X', dureeFixe: e[2] }; } });
  });

  /* ----- libre ----- */
  ajoute({ id: 'libre', cat: 'libre', nom: 'Tracé libre (dessiné sur le rectangle)', icone: 'libre',
    desc: 'Dessinez votre propre parcours en cliquant plusieurs points sur le rectangle. La distance est la longueur de la ligne brisée.',
    make: function (c) {
      var p = Geo.pointXY(c.arene, c.prev);
      return { type: 'libre', allure: c.allure, points: p ? [{ x: p.x, y: p.y }] : [] };
    } });

  ajoute({ id: 'manuel', cat: 'libre', nom: 'Mouvement personnalisé (distance saisie)', icone: 'manuel',
    desc: 'Pour un mouvement dont le tracé ne se calcule pas : vous saisissez la distance en mètres.',
    make: function (c) { return { type: 'manuel', allure: c.allure, depart: c.prev || null, arrivee: null, distanceManuelle: 10 }; } });

  function parId(id) { return ENTREES.filter(function (e) { return e.id === id; })[0]; }

  /* Une figure ajoutée part toujours de la fin de la précédente ; son arrivée est choisie d'après ce point. */
  function raccorder(mv, id, c, reprise) {
    var P = Geo.pointXY(c.arene, c.prev); if (!P || mv.type === 'libre') return;
    var W = c.arene.largeur, L = c.arene.longueur, m = W / 2, bas = P.y <= L / 2, aGauche = P.x < m - 1, auCentre = Math.abs(P.x - m) <= 1;
    function pres(ref, d) { var q = Geo.pointXY(c.arene, ref); return !!q && Geo.dist(P, q) < (d || 1.5); }
    function ref(x, y) { var l = c.arene.lettres.filter(function (q) { return Math.abs(q.x - x) < 0.3 && Math.abs(q.y - y) < 0.3; })[0]; return l ? l.id : { x: Geo.arrondi(x, 1), y: Geo.arrondi(y, 1) }; }
    function tient() { return !Model.calculerMouvement(reprise, Object.assign({}, mv, { vitesse: null })).avert.length; }
    function essayer(champ, choix) {                  // premier choix qui garde la figure dans le rectangle
      if (!choix.some(function (k) { mv[champ] = k; return tient(); })) mv[champ] = choix[0];
    }
    var bout = bas ? 'C' : 'A', coin = function (gauche) { return bas ? (gauche ? 'H' : 'M') : (gauche ? 'K' : 'F'); };      // extrémité la plus éloignée
    mv.depart = c.prev;
    if (id === 'diagonale') mv.arrivee = coin(!(aGauche || auCentre));
    else if (id === 'lignecourbe') { var g = aGauche || auCentre, fin = Geo.pointXY(c.arene, coin(g)); mv.arrivee = coin(g); mv.milieu = ref(g ? W : 0, (P.y + fin.y) / 2); }
    else if (id === 'travers') mv.arrivee = ref(aGauche || auCentre ? W : 0, P.y);
    else if (id === 'mediane') mv.arrivee = bout;
    else if (mv.type === 'serpentine') {              // la plus ample qui reste dans le rectangle
      mv.arrivee = bout;
      [8, 7, 6, 5, 4, 3, 2].some(function (a) { mv.amplitude = a; essayer('premierCote', ['gauche', 'droite']); return tient(); }) || (mv.amplitude = 8);
    }
    else if (id === 'gcg' || id === 'gcd') {          // prochaine fin de grand côté dans le sens de la marche
      var rg = reprise.reglages, d0 = Geo.surPiste(c.arene, rg, P);
      mv.arrivee = (id === 'gcg' ? ['M', 'K'] : ['H', 'F']).map(function (l) { return { l: l, d: Geo.cheminPiste(c.arene, rg, d0, Geo.surPiste(c.arene, rg, Geo.pointXY(c.arene, l)), mv.main, 0).longueur }; }).filter(function (q) { return q.d > 3 && !pres(q.l); }).sort(function (a, b) { return a.d - b.d; })[0].l;
    } else if (/^appuyer_/.test(id)) {                // vers la gauche ou la droite du cavalier, en avançant vers le bout le plus éloigné
      var dir = (id === 'appuyer_gauche' ? -1 : 1) * (bas ? 1 : -1);
      mv.arrivee = (P.x - m) * dir < -1 && !pres('X') ? 'X' : (P.x + dir * W / 4 > 0 && P.x + dir * W / 4 < W) ? coin(dir < 0) : 'X';
    } else if (mv.type === 'demivolte') essayer('main', ['gauche', 'droite']);
    else if (mv.type === 'cession') { mv.cap = bas ? 'C' : 'A'; essayer('cap', [mv.cap, bas ? 'A' : 'C']); }
    else if (mv.type === 'ligne' && pres(mv.arrivee)) mv.arrivee = 'C';
    else if (mv.type === 'piste' && !mv.tours && pres(mv.arrivee)) mv.arrivee = 'A';
  }

  // Crée un mouvement prêt à l'emploi. ctx = { reprise, prev (point de fin du mouvement précédent), allure }
  function creerMouvement(entreeId, ctx) {
    var e = parId(entreeId);
    if (!e) return null;
    var arene = Geo.getArene(ctx.reprise.arene);
    var c = { arene: arene, prev: ctx.prev || null, allure: ctx.allure || 'trot' };
    var mv = e.make(c);
    if (c.prev) raccorder(mv, e.id, c, ctx.reprise);
    mv.id = Model.uid();
    mv.lib = e.id;                       // figure de la bibliothèque d'origine (pour les niveaux)
    mv.nom = e.id === 'attente' ? 'Attente' : e.nom;
    mv.vitesse = null;
    if (mv.distanceManuelle === undefined) mv.distanceManuelle = null;
    if (!mv.allure) mv.allure = c.allure;
    mv.note = '';
    return mv;
  }

  /* ---------- reprise de démonstration ---------- */
  function repriseDemo() {
    var r = Model.nouvelleReprise({
      nom: 'Reprise de démonstration', cavalier: 'Cavalier exemple', cheval: 'Cheval exemple', niveau: 'Libre – niveau Club',
      arene: '20x60', cibleSec: 205,
      notes: 'Reprise d’exemple pour découvrir l’application : modifiez-la, dupliquez-la ou supprimez-la.'
    });
    var m = [];
    function add(mv, nom, note) { mv.id = Model.uid(); mv.nom = nom; mv.vitesse = mv.vitesse || null; mv.note = note || ''; if (mv.distanceManuelle === undefined) mv.distanceManuelle = null; m.push(mv); }
    add({ type: 'ligne', allure: 'trot', depart: 'A', arrivee: 'X' }, 'Entrée au trot', 'Entrée en A, ligne médiane jusqu’en X');
    add({ type: 'surplace', allure: 'arret', depart: 'X', dureeFixe: 5 }, 'Arrêt et salut');
    add({ type: 'ligne', allure: 'pas', depart: 'X', arrivee: 'C' }, 'Départ au pas sur la ligne médiane');
    add({ type: 'piste', allure: 'pas', main: 'gauche', depart: 'C', arrivee: 'K', tours: 0 }, 'Pas sur la piste, main gauche');
    add({ type: 'transition', allure: 'trot', de: 'pas', vers: 'trot', depart: 'K', distanceManuelle: 4 }, 'Transition pas → trot en K');
    add({ type: 'piste', allure: 'trot', main: 'gauche', depart: 'K', arrivee: 'A', tours: 0 }, 'Trot de K à A');
    add({ type: 'cercle', allure: 'trot', depart: 'A', diametre: 20, main: 'gauche', fraction: 1, cap: 'C', centre: null }, 'Cercle de 20 m en A');
    add({ type: 'piste', allure: 'trot', main: 'gauche', depart: 'A', arrivee: 'M', tours: 0 }, 'Trot sur le grand côté droit');
    add({ type: 'ligne', allure: 'trotAllonge', depart: 'M', arrivee: 'K' }, 'Diagonale au trot allongé');
    add({ type: 'transition', allure: 'galop', de: 'trot', vers: 'galop', depart: 'K', distanceManuelle: 5 }, 'Transition trot → galop en K');
    add({ type: 'piste', allure: 'galop', main: 'droite', depart: 'K', arrivee: 'E', tours: 0 }, 'Galop à main droite');
    add({ type: 'cercle', allure: 'galop', depart: 'E', diametre: 15, main: 'droite', fraction: 1, cap: 'C', centre: null }, 'Cercle de 15 m au galop en E');
    add({ type: 'piste', allure: 'galop', main: 'droite', depart: 'E', arrivee: 'C', tours: 0 }, 'Galop jusqu’en C');
    add({ type: 'transition', allure: 'trot', de: 'galop', vers: 'trot', depart: 'C', distanceManuelle: 8 }, 'Transition galop → trot en C');
    add({ type: 'ligne', allure: 'trot', depart: 'C', arrivee: 'X' }, 'Ligne médiane au trot');
    add({ type: 'transition', allure: 'pas', de: 'trot', vers: 'pas', depart: 'X', distanceManuelle: 6 }, 'Transition trot → pas en X');
    add({ type: 'cercle', allure: 'pas', depart: 'X', diametre: 10, main: 'gauche', fraction: 1, cap: 'A', centre: null }, 'Cercle de 10 m à gauche au pas');
    add({ type: 'cercle', allure: 'pas', depart: 'X', diametre: 10, main: 'droite', fraction: 1, cap: 'A', centre: null }, 'Cercle de 10 m à droite au pas');
    add({ type: 'transition', allure: 'trot', de: 'pas', vers: 'trot', depart: 'X', distanceManuelle: 4 }, 'Transition pas → trot en X');
    add({ type: 'ligne', allure: 'trot', depart: 'X', arrivee: 'G' }, 'Ligne médiane vers G');
    add({ type: 'surplace', allure: 'arret', depart: 'G', dureeFixe: 5 }, 'Arrêt et salut final');
    r.mouvements = m;
    return r;
  }

  return { CATEGORIES: CATEGORIES, ENTREES: ENTREES, creerMouvement: creerMouvement, entree: parId, repriseDemo: repriseDemo };
}));
