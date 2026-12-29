/* ============================================================
 * model.js — Reprises, mouvements, distances et durées
 *   durée = distance ÷ vitesse
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geometry.js'));
  else root.Model = factory(root.Geo);
}(typeof self !== 'undefined' ? self : this, function (Geo) {
  'use strict';

  var ALLURES = {
    pas:   { id: 'pas',   nom: 'Pas',               court: 'Pas',       couleur: '#1f9d6a' },
    pasAllonge: { id: 'pasAllonge', nom: 'Pas allongé', court: 'Pas all.', couleur: '#7fb23a' },
    trot:  { id: 'trot',  nom: 'Trot',              court: 'Trot',      couleur: '#2d6cdf' },
    trotAllonge: { id: 'trotAllonge', nom: 'Trot allongé', court: 'Trot all.', couleur: '#7c4dce' },
    galop: { id: 'galop', nom: 'Galop',             court: 'Galop',     couleur: '#d6452d' },
    arret: { id: 'arret', nom: 'Arrêt / sur place', court: 'Arrêt',     couleur: '#7a7f8a' }
  };

  var REGLAGES_DEFAUT = {
    vitesses: { pas: 1.6, pasAllonge: 1.9, trot: 3.5, trotAllonge: 4.2, galop: 5.0 },   // m/s
    rayonCoin: 3,        // m : rayon des coins de la piste
    distancePiste: 1,    // m : distance de la piste à la lisse
    tolerance: 5         // s : écart accepté autour de la durée cible
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function reglagesDefaut() { return clone(REGLAGES_DEFAUT); }

  /* ---------- programme officiel FFE (figures attendues) ---------- */
  function normaliserFfe(f) {
    if (!f || typeof f !== 'object' || typeof f.id !== 'string') return null;
    var s = function (x, n) { return String(x == null ? '' : x).slice(0, n); };
    var out = { id: s(f.id, 20), nom: s(f.nom, 80), genre: ['imposee', 'libre', 'carrousel', 'perso'].indexOf(f.genre) >= 0 ? f.genre : 'imposee', version: s(f.version, 12), figures: [], elements: [] };
    (Array.isArray(f.figures) ? f.figures : []).slice(0, 60).forEach(function (x) { if (x) out.figures.push({ n: Number(x.n) || 0, lettres: s(x.lettres, 60), texte: s(x.texte, 400) }); });
    (Array.isArray(f.elements) ? f.elements : []).slice(0, 80).forEach(function (x) { if (x) out.elements.push({ section: s(x.section, 40), texte: s(x.texte, 200) }); });
    if (f.regles) out.regles = s(f.regles, 700);
    if (isFinite(Number(f.dureeMin)) && Number(f.dureeMin) > 0) out.dureeMin = Number(f.dureeMin);
    if (Number(f.trace) > 0) out.trace = Math.round(Number(f.trace));      // version du tracé officiel (2 = vérifié figure par figure)
    if (isFinite(Number(f.dureeMax)) && Number(f.dureeMax) > 0) out.dureeMax = Number(f.dureeMax);
    return out;
  }

  /* ---------- PDF de référence joint (le fichier est stocké à part ; ici seulement son nom) ---------- */
  function normaliserPdfRef(p) {
    if (!p || typeof p !== 'object' || typeof p.nom !== 'string') return null;
    return { nom: p.nom.slice(0, 80), taille: isFinite(Number(p.taille)) ? Math.max(0, Number(p.taille)) : 0 };
  }

  /* ---------- création / normalisation ---------- */
  function nouvelleReprise(o) {
    o = o || {};
    var now = new Date().toISOString();
    return {
      id: uid(), version: 1,
      niveauId: typeof o.niveauId === 'string' ? o.niveauId : null,
      ffe: normaliserFfe(o.ffe),
      pdfRef: null,
      nom: o.nom || 'Nouvelle reprise', cavalier: o.cavalier || '', cheval: o.cheval || '', niveau: o.niveau || '', notes: o.notes || '',
      arene: o.arene === '20x40' ? '20x40' : '20x60',
      cibleSec: typeof o.cibleSec === 'number' ? o.cibleSec : null,
      musique: o.musique || null,
      formation: normaliserFormation(o.formation),
      para: normaliserPara(o.para),
      reglages: o.reglages ? clone(o.reglages) : reglagesDefaut(),
      mouvements: o.mouvements || [],
      creeLe: now, modifieLe: now
    };
  }

  /* ---------- formation : solo, pas de deux, carrousel ---------- */
  var FORMATION_DEFAUT = { type: 'solo', nb: 1, disposition: 'file', deFront: 2, intervalle: 3, ecartLat: 2.5, decalage: 0 };
  function bornes(v, a, b, def) { v = Number(v); if (!isFinite(v)) v = def; return Math.max(a, Math.min(b, v)); }
  var COULEURS_EQUIPES = ['#d9730d', '#2a7ab8', '#8a3fb0', '#2f9e5a', '#c0392b', '#c9a400', '#e0457b', '#4a5d6b', '#16a5a5', '#7a5a2e'];
  function normaliserFormation(f) {
    f = f && typeof f === 'object' ? f : {};
    var type = (f.type === 'pasdedeux' || f.type === 'carrousel') ? f.type : 'solo';
    var out = { type: type };
    out.nb = type === 'solo' ? 1 : type === 'pasdedeux' ? 2 : Math.round(bornes(f.nb, 3, 20, 4));
    var ok = type === 'pasdedeux' ? ['miroir', 'cote', 'file'] : ['file', 'botte', 'front', 'miroir'];
    out.disposition = ok.indexOf(f.disposition) >= 0 ? f.disposition : ok[0];
    out.deFront = Math.round(bornes(f.deFront, 1, 6, 2));
    out.intervalle = bornes(f.intervalle, 1, Infinity, 3);
    out.ecartLat = bornes(f.ecartLat, 0.75, Infinity, 2.5);
    out.botteNb = Math.round(bornes(f.botteNb, 0, 10, 0)); if (out.botteNb === 1) out.botteNb = 0;   // botte à botte : cavaliers par rang (0 = toute l'équipe)
    out.botteEcart = bornes(f.botteEcart, 0.75, Infinity, 1);
    out.decalage = bornes(f.decalage, 0, Infinity, 0);
    out.arrivee = type === 'carrousel' && f.arrivee === 'lettre' ? 'lettre' : 'tete';      // à l'arrivée : tous s'arrêtent avec le cheval de tête, ou chacun va jusqu'à la lettre
    // équipes (carrousel) : groupes de « taille » chevaux consécutifs ; 0 = pas d'équipes
    var tail = type === 'carrousel' ? Math.round(bornes(f.equipes && f.equipes.taille, 0, out.nb, 0)) : 0;
    if (tail >= out.nb) tail = 0;
    out.equipes = { taille: tail, noms: [] };
    // « tailles » : équipes de tailles différentes (ex. [4, 3, 5]) ; absent = équipes de « taille » chevaux
    var libres = tail > 0 && f.equipes && Array.isArray(f.equipes.tailles) ? f.equipes.tailles.map(function (v) { return Math.round(Number(v)); }) : null;
    if (libres && libres.length > 1 && libres.every(function (v) { return v >= 1 && v <= 20; })) {
      var reste = out.nb - libres.reduce(function (a, b) { return a + b; }, 0);
      if (reste > 0) libres[libres.length - 1] += reste;
      while (reste < 0) { var dz = libres.length - 1; libres[dz]--; reste++; if (!libres[dz]) libres.pop(); }
      if (libres.length > 1) out.equipes.tailles = libres;
    }
    var nbEq = nbEquipes(out), nomsSrc = f.equipes && Array.isArray(f.equipes.noms) ? f.equipes.noms : [];
    out.equipes.couleurs = [];
    var couSrc = f.equipes && Array.isArray(f.equipes.couleurs) ? f.equipes.couleurs : [];
    for (var e = 0; e < nbEq; e++) {
      out.equipes.noms.push(String(nomsSrc[e] || '').slice(0, 40));
      out.equipes.couleurs.push(/^#[0-9a-fA-F]{6}$/.test(couSrc[e]) ? String(couSrc[e]).toLowerCase() : COULEURS_EQUIPES[e % COULEURS_EQUIPES.length]);
    }
    // cavaliers : un nom de cavalier et de cheval par place (le n° 1 est le cheval de tête)
    var src = Array.isArray(f.cavaliers) ? f.cavaliers : [];
    out.cavaliers = [];
    for (var i = 0; i < out.nb; i++) {
      var c = src[i] && typeof src[i] === 'object' ? src[i] : {};
      out.cavaliers.push({ nom: String(c.nom || '').slice(0, 60), cheval: String(c.cheval || '').slice(0, 60) });
    }
    return out;
  }
  /* ---------- espaces entre chevaux ---------- */
  /**
   * Taille du cheval du modèle 3D, en mètres (à l'arrêt, queue comprise). Les reprises enregistrent toujours la distance de milieu à milieu
   * (intervalle, ecartLat, botteEcart, espaces) : les anciennes gardent leurs places. L'écran et les PDF montrent l'espace libre entre deux chevaux.
   */
  var CHEVAL = { longueur: 2.4, largeur: 0.65 }, ESPACE_MIN = 0.1;
  function corps(champ) { return champ === 'intervalle' || champ === 'longueur' ? CHEVAL.longueur : champ === 'decalage' ? 0 : CHEVAL.largeur; }
  function espaceLibre(champ, v) { return Math.round((v - corps(champ)) * 100) / 100; }
  /** Distance de milieu à milieu pour un espace libre saisi : 10 cm au moins, sans maximum. */
  function espaceMilieux(champ, v) { return Math.round((Math.max(ESPACE_MIN, Number(v) || 0) + corps(champ)) * 100) / 100; }
  /** Exception d'une figure. */
  /** { longueur, largeur } en mètres, chacun facultatif ; null = la figure suit les réglages de la reprise. */
  function normaliserEspaces(e) {
    if (!e || typeof e !== 'object') return null;
    var out = {}, ok = function (v) { return v !== null && v !== '' && typeof v !== 'boolean' && isFinite(Number(v)) && Number(v) > 0; };
    if (ok(e.longueur)) out.longueur = bornes(e.longueur, 1, Infinity, 3);
    if (ok(e.largeur)) out.largeur = bornes(e.largeur, 0.75, Infinity, 1);
    return out.longueur || out.largeur ? out : null;
  }
  /**
   * Espaces qui comptent pour une figure (ou, sans mv, pour la reprise) et leur valeur dans la reprise :
   * { longueur, largeur }, null quand la disposition ne s'en sert pas (ex. largeur à la file).
   */
  function espacesUtiles(F, mv) {
    var solo = F.type === 'solo', botte = F.type === 'carrousel' && (F.disposition === 'botte' || !!(mv && mv.botte));
    return {
      longueur: solo || (F.type === 'pasdedeux' && F.disposition !== 'file') ? null : F.intervalle,
      largeur: solo ? null : botte ? F.botteEcart : F.disposition === 'file' ? null : F.ecartLat
    };
  }
  /** Exceptions d'une figure qui ont un effet dans la formation F (null : aucune). */
  function exceptionEspaces(F, mv) {
    var e = mv && !mv.individuelle && normaliserEspaces(mv.espaces); if (!e) return null;
    var u = espacesUtiles(F, mv), out = {};
    ['longueur', 'largeur'].forEach(function (k) { if (e[k] && u[k] != null) out[k] = e[k]; });
    return out.longueur || out.largeur ? out : null;
  }
  /* ---------- para-dressage : crieurs (personnes placées aux lettres qui guident le cavalier à la voix) ---------- */
  function normaliserPara(p) {
    p = p && typeof p === 'object' ? p : {};
    var vus = {}, crieurs = [];
    (Array.isArray(p.crieurs) ? p.crieurs : []).slice(0, 12).forEach(function (c) {
      if (!c || typeof c !== 'object') return;
      var id = typeof c.id === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(c.id) && !vus[c.id] ? c.id : 'c' + Math.random().toString(36).slice(2, 8);
      vus[id] = true;
      crieurs.push({ id: id, nom: String(c.nom || '').slice(0, 40) });
    });
    return { actif: !!p.actif, crieurs: crieurs };
  }
  function paraActif(r) { return !!(r && r.para && r.para.actif) && normaliserFormation(r.formation).type === 'solo'; }
  function nomCrieur(r, i) { var c = r.para.crieurs[i]; return (c && c.nom) || 'Crieur ' + (i + 1); }
  /** Lettre où se tient un crieur pendant un mouvement ('' = pas sollicité). */
  function lettreCrieur(mv, id) { var v = mv && mv.crieurs && mv.crieurs[id]; return typeof v === 'string' ? v : ''; }
  /** Le crieur crie-t-il sur ce mouvement ? (placé à une lettre, et non désigné « muet » : par défaut il crie) */
  function crieCrieur(mv, id) { return !!lettreCrieur(mv, id) && !(mv.crie && mv.crie[id] === false); }
  var ISOMETRIES = ['normal', 'miroir', 'rotation', 'inverse'];
  function nbEquipes(F) { if (!(F.equipes && F.equipes.taille > 0)) return 1; return F.equipes.tailles ? F.equipes.tailles.length : Math.ceil(F.nb / F.equipes.taille); }
  function equipeDe(F, i) {
    if (!(F.equipes && F.equipes.taille > 0)) return 0;
    var T = F.equipes.tailles, e = 0; if (!T) return Math.floor(i / F.equipes.taille);
    while (e < T.length - 1 && i >= T[e]) { i -= T[e]; e++; }
    return e;
  }
  /** Place (0 = premier) du cavalier i dans son équipe. */
  function placeDans(F, i) { var e = equipeDe(F, i), n = 0; while (i - n - 1 >= 0 && equipeDe(F, i - n - 1) === e) n++; return n; }
  /**
   * Enregistre la composition des équipes : groupes [{ nom, couleur, ancien, cavaliers: [{ nom, cheval, ancien }] }],
   * « ancien » = rang avant modification (-1 = nouveau). Les figures réservées suivent les personnes et les équipes.
   */
  function appliquerEffectif(r, groupes) {
    var F = normaliserFormation(r.formation), nvC = {}, nvE = {}, cav = [], n = 0;
    var G = groupes.filter(function (g) { return g.cavaliers.length; });
    G.forEach(function (g, e) { if (g.ancien >= 0) nvE[g.ancien] = e; g.cavaliers.forEach(function (c) { if (c.ancien >= 0) nvC[c.ancien] = n; cav.push({ nom: String(c.nom || '').trim(), cheval: String(c.cheval || '').trim() }); n++; }); });
    if (F.type === 'carrousel') {
      F.nb = n;
      var T = G.map(function (g) { return g.cavaliers.length; }), max = Math.max.apply(null, T), egal = T.every(function (v, k) { return v === max || (k === T.length - 1 && v < max); });
      F.equipes = { taille: G.length > 1 ? max : 0, noms: G.map(function (g) { return String(g.nom || '').trim(); }), couleurs: G.map(function (g) { return g.couleur; }) };
      if (G.length > 1 && !egal) F.equipes.tailles = T;
    }
    F.cavaliers = cav;
    r.formation = normaliserFormation(F);
    r.mouvements.forEach(function (mv) {
      var c = normaliserCible(mv.cible, 20);
      if (c) {
        var t = c.type === 'equipes' ? nvE : nvC, ids = c.ids.filter(function (x) { return t[x] != null; }).map(function (x) { return t[x]; });
        mv.cible = normaliserCible({ type: c.type, ids: ids.length ? ids : [19] }, 20);     // plus personne : signalé dans la timeline
      }
      if (Array.isArray(mv.eqPar)) mv.eqPar = G.map(function (g) { return (g.ancien >= 0 && mv.eqPar[g.ancien]) || 'normal'; });
    });
    return r;
  }
  function nomEquipe(F, e) { return (F.equipes && F.equipes.noms && F.equipes.noms[e]) || 'Équipe ' + (e + 1); }
  /** Transformation du tracé d'un mouvement pour une équipe : normal, miroir (gauche/droite), rotation (demi-tour), inverse (A↔C). */
  function codeEquipe(mv, eq) {
    var m = mv && mv.eqMode;
    if (m === 'miroir') return eq % 2 ? 'miroir' : 'normal';
    if (m === 'rotation') return eq % 2 ? 'rotation' : 'normal';
    if (m === 'perso') { var c = mv.eqPar && mv.eqPar[eq]; return ISOMETRIES.indexOf(c) >= 0 ? c : 'normal'; }
    return 'normal';
  }
  function couleurEquipe(F, e) { return (F.equipes && F.equipes.couleurs && F.equipes.couleurs[e]) || COULEURS_EQUIPES[e % COULEURS_EQUIPES.length]; }
  /** Pour qui est ce mouvement ? { type: 'tous' | 'equipes' | 'cavaliers', ids: [...] } (absent = tout le monde). */
  function normaliserCible(c, nbMax) {
    if (!c || typeof c !== 'object' || (c.type !== 'equipes' && c.type !== 'cavaliers')) return null;
    var vus = {}, ids = [];
    (Array.isArray(c.ids) ? c.ids : []).forEach(function (v) { v = Math.round(Number(v)); if (isFinite(v) && v >= 0 && v < (nbMax || 20) && !vus[v]) { vus[v] = 1; ids.push(v); } });
    ids.sort(function (a, b) { return a - b; });
    return ids.length ? { type: c.type, ids: ids } : null;
  }
  function cibleTous(mv) { return !mv || !normaliserCible(mv.cible); }
  /** Le cavalier i (0 = tête) est-il concerné par ce mouvement ? */
  function concerne(F, mv, i) {
    var c = mv && normaliserCible(mv.cible, 20); if (!c) return true;
    return c.type === 'equipes' ? c.ids.indexOf(equipeDe(F, i)) >= 0 : c.ids.indexOf(i) >= 0;
  }
  /**
   * Morceaux d'un même mouvement scindé (même « scinde »), tant qu'ils partent ensemble (même « sync ») : ils gardent les places du groupe
   * d'origine, si bien que rien ne bouge au moment de scinder. Un morceau déplacé dans la timeline perd ce lien. Renvoie au moins [mv].
   */
  function morceaux(reprise, mv) {
    if (!mv || !mv.scinde || !mv.sync) return [mv];
    return reprise.mouvements.filter(function (m) { return m === mv || (m.scinde === mv.scinde && m.sync === mv.sync && !cibleTous(m)); });
  }
  /** Les morceaux encore faits exactement comme mv : même tracé et mêmes réglages. Le nom, les notes et les cavaliers ne comptent pas. */
  function pareils(reprise, mv) {
    var L = morceaux(reprise, mv); if (L.length < 2) return L;
    var trace = function (m) { return JSON.stringify(Object.keys(m).filter(function (c) { return ['id', 'nom', 'note', 'crieurs', 'cible', 'scindeTous'].indexOf(c) < 0 && m[c] !== undefined; }).sort().map(function (c) { return [c, m[c]]; })); }, t = trace(mv);
    return L.filter(function (m) { return trace(m) === t; });
  }
  /** Comme concerne et cibleTous, pour le groupe d'origine d'un mouvement scindé. */
  function concerneGroupe(reprise, F, mv, i) { return morceaux(reprise, mv).some(function (m) { return concerne(F, m, i); }); }
  function groupeTous(reprise, F, mv) {
    if (cibleTous(mv)) return true; if (!mv.scindeTous) return false;
    var L = morceaux(reprise, mv); for (var i = 0; i < F.nb; i++) if (!L.some(function (m) { return concerne(F, m, i); })) return false;
    return true;
  }
  /** Couleur propre à un mouvement réservé à une seule équipe (ou aux cavaliers d'une seule équipe) ; null sinon. */
  function couleurMouvement(F, mv) {
    var c = mv && normaliserCible(mv.cible, 20); if (!c || F.type !== 'carrousel' || !(F.equipes && F.equipes.taille > 0)) return null;
    var eqs = {}; c.ids.forEach(function (v) { eqs[c.type === 'equipes' ? v : equipeDe(F, v)] = 1; });
    var ks = Object.keys(eqs); return ks.length === 1 ? couleurEquipe(F, Number(ks[0])) : null;
  }
  function libelleCible(F, mv) {
    var c = mv && normaliserCible(mv.cible, 20); if (!c) return 'Tout le monde';
    return c.type === 'equipes' ? c.ids.map(function (e) { return nomEquipe(F, e); }).join(', ') : c.ids.map(function (i) { return (F.cavaliers && F.cavaliers[i] && F.cavaliers[i].nom) || 'Cavalier ' + (i + 1); }).join(', ');
  }
  /** Espace libre en clair : « 0,6 m », « 0,35 m ». */
  function fmtEspace(champ, v) { return espaceLibre(champ, v).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' m'; }
  function texteEspaces(e) { return ['longueur', 'largeur'].filter(function (k) { return e[k]; }).map(function (k) { return fmtEspace(k, e[k]) + ' en ' + k; }).join(', '); }
  function nombrePositif(v, def) { v = Number(v); return isFinite(v) && v > 0 ? v : def; }

  // Rend sûre une reprise lue sur disque / importée
  function normaliser(r) {
    if (!r || typeof r !== 'object') return null;
    var base = nouvelleReprise();
    var out = Object.assign({}, base, r);
    out.id = (typeof r.id === 'string' && /^[A-Za-z0-9_-]+$/.test(r.id)) ? r.id : base.id;
    out.arene = r.arene === '20x40' ? '20x40' : '20x60';
    out.nom = String(out.nom || 'Reprise sans nom');
    var rg = Object.assign(reglagesDefaut(), r.reglages || {});
    rg.vitesses = Object.assign(reglagesDefaut().vitesses, (r.reglages && r.reglages.vitesses) || {});
    ['pas', 'pasAllonge', 'trot', 'trotAllonge', 'galop'].forEach(function (a) { rg.vitesses[a] = nombrePositif(rg.vitesses[a], REGLAGES_DEFAUT.vitesses[a]); });
    rg.rayonCoin = nombrePositif(rg.rayonCoin, 3);
    rg.distancePiste = isFinite(Number(rg.distancePiste)) && Number(rg.distancePiste) >= 0 ? Number(rg.distancePiste) : 1;
    rg.tolerance = isFinite(Number(rg.tolerance)) && Number(rg.tolerance) >= 0 ? Number(rg.tolerance) : 5;
    out.reglages = rg;
    out.formation = normaliserFormation(r.formation);
    out.para = normaliserPara(r.para);
    out.ffe = normaliserFfe(r.ffe);
    out.pdfRef = normaliserPdfRef(r.pdfRef);
    delete out.pdfJoint;
    if (typeof r.dossier === 'string' && r.dossier.trim()) out.dossier = r.dossier.trim().slice(0, 40); else delete out.dossier;
    out.niveauId = typeof r.niveauId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(r.niveauId) ? r.niveauId : null;
    out.cibleSec = (typeof r.cibleSec === 'number' && r.cibleSec > 0) ? r.cibleSec : null;
    out.mouvements = Array.isArray(r.mouvements) ? r.mouvements.filter(function (m) { return m && typeof m === 'object'; }).map(function (m) {
      var mv = Object.assign({}, m);
      if (typeof mv.id !== 'string') mv.id = uid();
      var ci = normaliserCible(mv.cible, 20); if (ci) mv.cible = ci; else delete mv.cible;
      if (mv.botte !== true) delete mv.botte;
      if (mv.individuelle !== true) delete mv.individuelle;
      var es = normaliserEspaces(mv.espaces); if (es) mv.espaces = es; else delete mv.espaces;
      var at = mv.type === 'surplace' ? normaliserAttendre(mv.attendre) : null; if (at) { mv.attendre = at; mv.allure = 'arret'; } else delete mv.attendre;
      if (mv.courbe !== true) delete mv.courbe;
      if (mv.cession !== true) delete mv.cession;
      if (mv.appuyer !== true || mv.cession) delete mv.appuyer;
      if (!ci || typeof mv.sync !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(mv.sync)) delete mv.sync;
      if (!ci || typeof mv.scinde !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(mv.scinde)) { delete mv.scinde; delete mv.scindeTous; } else if (mv.scindeTous !== true) delete mv.scindeTous;
      if (!ci || typeof mv.depuis !== 'number' || !(mv.depuis > 0) || !isFinite(mv.depuis)) delete mv.depuis;      // place choisie dans la timeline : secondes après le dernier rendez-vous
      return mv;
    }) : [];
    return out;
  }

  function dupliquer(r) {
    var c = clone(r);
    c.id = uid();
    c.nom = r.nom + ' (copie)';
    c.mouvements.forEach(function (m) { m.id = uid(); });
    c.creeLe = c.modifieLe = new Date().toISOString();
    return c;
  }

  /* ---------- formats ---------- */
  function fmtNombre(n, dec) {
    if (dec == null) dec = 1;
    return Number(n).toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtMS(s) {                       // 272.4 -> "4:32"
    s = Math.max(0, Math.round(s));
    return Math.floor(s / 60) + ':' + pad2(s % 60);
  }
  function fmtLong(s) {                     // "4 min 32 s"
    s = Math.max(0, Math.round(s));
    var m = Math.floor(s / 60), r = s % 60;
    return m ? (m + ' min ' + pad2(r) + ' s') : (r + ' s');
  }
  function fmtEcart(s) {
    var v = Math.round(Math.abs(s));
    return Math.floor(v / 60) + ':' + pad2(v % 60);
  }

  /* ---------- libellés ---------- */
  var L = Geo.libellePoint;
  function mainTxt(m) { return m === 'droite' ? 'main droite' : 'main gauche'; }
  function fractionTxt(f) {
    if (f === 1 || !f) return 'cercle complet';
    var t = { 0.25: 'quart de cercle', 0.5: 'demi-cercle', 0.75: 'trois quarts de cercle' }[f];
    return t || (fmtNombre(f, 2) + ' tour');
  }

  /** mv : mouvement ; c : son calcul, s'il est connu (texte exact d'une attente). */
  function description(mv, c) {
    switch (mv.type) {
      case 'ligne': return 'De ' + L(mv.depart) + ' à ' + L(mv.arrivee);
      case 'piste': return 'Sur la piste, ' + mainTxt(mv.main) + ', de ' + L(mv.depart) + ' à ' + L(mv.arrivee) + (mv.tours > 0 ? ' (+ ' + mv.tours + ' tour' + (mv.tours > 1 ? 's' : '') + ')' : '');
      case 'cercle': return fractionTxt(mv.fraction) + ' de ' + fmtNombre(mv.diametre, 0) + ' m en ' + L(mv.depart) + ', ' + mainTxt(mv.main);
      case 'huit': return 'Huit de chiffre de ' + fmtNombre(mv.diametre, 0) + ' m en ' + L(mv.depart) + ', ' + mainTxt(mv.main) + ' d’abord';
      case 'serpentine': return mv.boucles + ' boucle' + (mv.boucles > 1 ? 's' : '') + ' de ' + L(mv.depart) + ' à ' + L(mv.arrivee);
      case 'demivolte': return 'Demi-volte' + (mv.renversee ? ' renversée' : '') + ' de ' + fmtNombre(mv.diametre, 0) + ' m depuis ' + L(mv.depart) + ', ' + mainTxt(mv.main);
      case 'lignecourbe': return 'Deux diagonales opposées de ' + L(mv.depart) + ' à ' + L(mv.arrivee) + ' par ' + L(mv.milieu) + ', sans changement de main';
      case 'cession': return 'Cession à ' + (mv.cote === 'droite' ? 'droite' : 'gauche') + ' depuis ' + L(mv.depart) + (mv.arrivee ? ' jusqu\u2019en ' + L(mv.arrivee) : '') + ' (' + fmtNombre(mv.lateral == null ? 5 : mv.lateral, 1) + ' m de côté' + (mv.arrivee ? '' : ' pour ' + fmtNombre(mv.avance == null ? 5 : mv.avance, 1) + ' m en avant') + ')';
      case 'libre': return (mv.cession ? 'Cession à la jambe, tracé de ' : mv.appuyer ? 'Appuyer, tracé de ' : 'Tracé libre de ') + ((mv.points || []).length) + ' point' + ((mv.points || []).length > 1 ? 's' : '');
      case 'transition': return 'Transition ' + (ALLURES[mv.de] ? ALLURES[mv.de].nom.toLowerCase() : '?') + ' → ' + (ALLURES[mv.vers] ? ALLURES[mv.vers].nom.toLowerCase() : '?') + ' en ' + L(mv.depart);
      case 'surplace': if (mv.attendre) return 'En ' + L(mv.depart) + ', ' + (mv.attendre.mode === 'temps' ? 'attend ' + fmtNombre(Number(mv.dureeFixe) || 0, 1) + ' s' : c && c.attendre ? c.attendre.texte : 'attend que le précédent ait parcouru ' + fmtNombre(mv.attendre.metres, 1) + ' m');
        return 'En ' + L(mv.depart) + ', durée fixe';
      case 'manuel': return 'Distance saisie' + (mv.depart ? ' · depuis ' + L(mv.depart) : '');
    }
    return '';
  }

  /* ---------- calcul d'un mouvement ---------- */
  function vitesseMoyenneTransition(rg, de, vers) {
    var a = de === 'arret' ? 0 : (rg.vitesses[de] || 0);
    var b = vers === 'arret' ? 0 : (rg.vitesses[vers] || 0);
    return (a + b) / 2;
  }

  function calculerMouvement(reprise, mv) {
    var arene = Geo.getArene(reprise.arene);
    var rg = reprise.reglages;
    var res = { points: [], auto: null, avert: [], debut: null, fin: null, centre: null, forme: 'trace' };
    var brut = function (pt) { return Geo.pointXY(arene, pt); }, P = function (pt) { return Geo.surPiste(arene, rg, brut(pt)); };   // les figures partent de la piste
    var d0 = P(mv.depart), d1 = P(mv.arrivee);
    function manque(nom) { res.avert.push(nom + ' manquant ou inconnu dans ce rectangle.'); }

    switch (mv.type) {
      case 'ligne':
        if (!d0) manque('Point de départ'); if (!d1) manque('Point d’arrivée');
        if (d0 && d1) { res.points = [d0, d1]; res.auto = Geo.dist(d0, d1); res.debut = d0; res.fin = d1; }
        break;
      case 'piste':
        if (!d0) manque('Point de départ'); if (!d1) manque('Point d’arrivée');
        if (d0 && d1) {
          var t = Geo.cheminPiste(arene, rg, d0, d1, mv.main, mv.tours);
          res.points = t.points; res.auto = t.longueur; res.debut = d0; res.fin = d1;
          var e0 = Geo.dist(d0, t.points[0]), e1 = Geo.dist(d1, t.points[t.points.length - 1]);      // départ ou arrivée à l'intérieur : on rejoint la piste en ligne droite
          if (e0 > 0.05) { res.points = [d0].concat(res.points); res.auto += e0; }
          if (e1 > 0.05) { res.points = res.points.concat([d1]); res.auto += e1; }
        }
        break;
      case 'cercle':
        if (!d0) { manque('Point de départ'); break; }
        var f = mv.fraction > 0 ? mv.fraction : 1;
        var cc = mv.centre ? brut(mv.centre) : null;
        var c = Geo.cheminCerclePiste(arene, rg, brut(mv.depart), mv.diametre || 10, mv.main, f, { centre: cc, cap: mv.cap });
        res.points = c.points; res.auto = c.longueur; res.centre = c.centre; res.debut = d0;
        res.fin = f === 1 ? d0 : c.fin;
        if (c.depasse) res.avert.push('Le cercle dépasse du rectangle : changez le point de départ ou le diamètre.');
        break;
      case 'huit':
        if (!d0) { manque('Point de départ'); break; }
        var h = Geo.cheminHuit(arene, d0, Math.min(mv.diametre || 10, Math.max(4, Math.min(d0.x, arene.largeur - d0.x) - Math.max(0, rg.distancePiste))), mv.main, mv.cap);
        res.points = h.points; res.auto = h.longueur; res.debut = d0; res.fin = d0;
        if (h.depasse) res.avert.push('Le huit de chiffre dépasse du rectangle.');
        break;
      case 'serpentine':
        if (!d0) manque('Point de départ'); if (!d1) manque('Point d’arrivée');
        if (d0 && d1) {
          var amp = mv.amplitude == null ? 8 : mv.amplitude, b0 = brut(mv.depart), b1 = brut(mv.arrivee);
          if (Math.abs(b0.x - b1.x) < 0.01) amp = Math.max(0.5, amp - Math.abs(b0.x - d0.x));        // le long d'un grand côté : l'amplitude se compte depuis la lisse
          var s = Geo.cheminSerpentine(d0, d1, mv.boucles || 3, amp, mv.premierCote);
          res.points = s.points; res.auto = s.longueur; res.debut = d0; res.fin = d1;
        }
        break;
      case 'demivolte':
        if (!d0) { manque('Point de départ'); break; }
        var dv = Geo.cheminDemiVolte(arene, d0, mv.diametre || 10, mv.main, !!mv.renversee);
        dv.fin = Geo.surPiste(arene, rg, dv.fin); dv.points[dv.points.length - 1] = dv.fin;
        res.points = dv.points; res.auto = dv.longueur; res.debut = d0; res.fin = dv.fin;
        if (!dv.surLisse) res.avert.push('La demi-volte doit partir de la piste (une lettre de la lisse).');
        break;
      case 'lignecourbe':
        var dm = P(mv.milieu);
        if (!d0) manque('Point de départ'); if (!dm) manque('Point intermédiaire'); if (!d1) manque('Point d\u2019arrivée');
        if (d0 && dm && d1) { res.points = [d0, dm, d1]; res.auto = Geo.longueurPoly(res.points); res.debut = d0; res.fin = d1; }
        break;
      case 'cession':
        if (!d0) { manque('Point de départ'); break; }
        var capC = mv.cap, avC = mv.avance == null ? 5 : mv.avance, ar = mv.arrivee ? P(mv.arrivee) : null;
        if (ar) { avC = Math.abs(ar.y - d0.y); capC = ar.y >= d0.y ? 'C' : 'A'; }   // la lettre d'arrivée donne l'avance (et le sens de marche)
        var cs = Geo.cheminCession(brut(mv.depart), capC, mv.cote, mv.lateral == null ? 5 : mv.lateral, avC), cf = Geo.surPiste(arene, rg, cs.fin);
        if (Math.abs(cs.fin.x - 10) > 11 || cs.fin.y < -0.5 || cs.fin.y > arene.longueur + 0.5) cf = cs.fin;          // sort vraiment du rectangle : signalé
        res.points = [d0, cf]; res.auto = Geo.dist(d0, cf); res.debut = d0; res.fin = cf;
        break;
      case 'libre':
        var pts = (mv.points || []).filter(Boolean).map(function (p) { return Object.assign(P(p), Geo.arcDe(p)); });
        pts = Geo.tracer(pts, mv.courbe).map(P);                    // courbe ou cercles : le tracé ne sort pas de la piste
        res.points = pts;
        if (pts.length) { res.auto = Geo.longueurPoly(pts); res.debut = pts[0]; res.fin = pts[pts.length - 1]; }
        else res.avert.push('Cliquez sur le rectangle pour ajouter des points au tracé.');
        break;
      case 'transition':
      case 'surplace':
        if (!d0) manque('Point'); else { res.points = [d0]; res.debut = d0; res.fin = d0; res.forme = 'point'; }
        break;
      case 'manuel':
        if (d0 && d1) res.points = [d0, d1]; else if (d0) { res.points = [d0]; res.forme = 'point'; }
        res.debut = d0; res.fin = d1 || d0;
        break;
    }
    if (res.points.length && Geo.horsRectangle(arene, res.points)) res.avert.push('Une partie du tracé sort du rectangle.');

    // ---- distance
    var autoPossible = res.auto !== null;
    var manuelle = autoPossible ? (typeof mv.distanceManuelle === 'number' && isFinite(mv.distanceManuelle)) : true;
    var distance;
    if (mv.type === 'surplace') distance = 0;
    else if (manuelle) distance = Math.max(0, Number(mv.distanceManuelle) || 0);
    else distance = res.auto;

    // ---- vitesse
    var defaut, allureAff = mv.allure;
    if (mv.type === 'transition') { defaut = vitesseMoyenneTransition(rg, mv.de, mv.vers); allureAff = mv.vers; res.trans = true; res.allureDe = mv.de; }
    else if (mv.type === 'surplace') defaut = 0;
    else defaut = rg.vitesses[mv.allure] || 0;
    var vitesse = (typeof mv.vitesse === 'number' && mv.vitesse > 0) ? mv.vitesse : defaut;

    // ---- durée
    var duree;
    if (mv.type === 'surplace') duree = Math.max(0, Number(mv.dureeFixe) || 0);
    else duree = vitesse > 0 ? distance / vitesse : 0;

    if (mv.type !== 'surplace' && distance <= 0 && mv.type !== 'transition') res.avert.push('Distance nulle : ce mouvement ne dure pas.');

    res.distance = distance; res.manuelle = manuelle && autoPossible; res.autoPossible = autoPossible;
    res.vitesse = vitesse; res.vitesseDefaut = defaut; res.duree = duree; res.allureAff = allureAff;
    res.vitesseModifiee = typeof mv.vitesse === 'number' && mv.vitesse > 0;
    // distance corrigée à la main : les chevaux parcourent quand même tout le tracé dans la durée calculée (moins de 1 % d'écart : arrondi, sans effet)
    res.horsTrace = res.manuelle && !res.trans && res.auto > 0 && duree > 0 && Math.abs(distance / res.auto - 1) >= 0.01;
    res.vitesseReelle = res.horsTrace ? res.auto / duree : vitesse;
    return res;
  }

  /** Mention ajoutée à la note quand la vitesse réelle n'est pas celle de l'allure ; vide sinon. Elle n'est pas enregistrée dans la note. */
  function mentionVitesse(c) {
    if (!c || !(c.vitesseModifiee || c.horsTrace) || !(c.vitesseDefaut > 0)) return '';
    var v = c.vitesseReelle; if (Math.abs(v - c.vitesseDefaut) < 0.005) return '';
    return (v < c.vitesseDefaut ? 'Ralenti' : 'Accéléré') + ' : ' + fmtNombre(v, 2) + ' m/s au lieu de ' + fmtNombre(c.vitesseDefaut, 2) + ' m/s' +
      (c.horsTrace ? ' (distance saisie ' + fmtNombre(c.distance, 1) + ' m, tracé de ' + fmtNombre(c.auto, 1) + ' m)' : '');
  }

  // Référence de point (lettre ou {x,y}) où se termine un mouvement
  function finRef(reprise, mv, c) {
    c = c || calculerMouvement(reprise, mv);
    switch (mv.type) {
      case 'ligne': case 'piste': case 'serpentine': case 'lignecourbe': return mv.arrivee;
      case 'cession': return c.fin ? { x: Geo.arrondi(c.fin.x, 1), y: Geo.arrondi(c.fin.y, 1) } : mv.depart;
      case 'demivolte': return c.fin ? { x: Geo.arrondi(c.fin.x, 1), y: Geo.arrondi(c.fin.y, 1) } : mv.depart;
      case 'cercle': return (mv.fraction > 0 && mv.fraction !== 1 && c.fin) ? { x: Geo.arrondi(c.fin.x, 1), y: Geo.arrondi(c.fin.y, 1) } : mv.depart;
      case 'libre': return c.fin ? { x: c.fin.x, y: c.fin.y } : null;
      case 'manuel': return mv.arrivee || mv.depart;
      default: return mv.depart;
    }
  }

  /* ---------- calcul de la reprise ---------- */
  /** plus : pour chaque mouvement, secondes ajoutées à un arrêt pour attendre les chevaux qui vont jusqu'à la lettre (undefined : pas une arrivée). */
  function calculerSeq(reprise, plus) {
    var rg = reprise.reglages;
    var t = 0, distTot = 0;
    var parAllure = { pas: { duree: 0, distance: 0 }, pasAllonge: { duree: 0, distance: 0 }, trot: { duree: 0, distance: 0 }, trotAllonge: { duree: 0, distance: 0 }, galop: { duree: 0, distance: 0 }, arret: { duree: 0, distance: 0 } };
    var liste = reprise.mouvements.map(function (mv, i) {
      var c = calculerMouvement(reprise, mv);
      if (plus && plus[i] != null) { c.duree += plus[i]; c.arrivee = true; c.attenteArrivee = plus[i]; }
      c.index = i; c.orig = i; c.t0 = t; t += c.duree; c.t1 = t;
      distTot += c.distance;
      var k = parAllure[c.allureAff] ? c.allureAff : 'arret';
      parAllure[k].duree += c.duree; parAllure[k].distance += c.distance;
      c.poly = c.points.length ? Geo.construirePolyligne(c.points, false) : null;
      return c;
    });
    // continuité entre deux mouvements
    liste.forEach(function (c, i) {
      if (i === 0) return;
      var prev = liste[i - 1];
      if (prev.fin && c.debut) {
        var ecart = Geo.dist(prev.fin, c.debut);
        if (ecart > 2.5) {
          c.avert.push('Ne commence pas où le mouvement précédent se termine (écart d’environ ' + fmtNombre(ecart, 0) + ' m).');
          c.rupture = true; c.ecart = ecart;
        }
      }
    });
    var cmp = comparerCible(t, reprise.cibleSec, rg.tolerance);
    var mus = comparerMusique(t, reprise.musique, rg.tolerance);
    return { mouvements: liste, total: t, distance: distTot, parAllure: parAllure, repartition: repartition(parAllure, t, distTot), cible: cmp, musique: mus };
  }

  /**
   * Mouvements réservés à une équipe ou à des cavaliers : chaque cavalier suit « sa » piste (les mouvements qui le concernent).
   * Les mouvements « tout le monde » sont des points de rendez-vous : chaque piste attend (arrêt sur place) que les autres aient fini.
   */
  function calculerReprise(reprise) {
    var c = calculerAttentes(reprise);
    if (completer && c.mouvements.length && normaliserFormation(reprise.formation).arrivee === 'lettre') {
      var plus = completer.arrets(reprise, c); c = calculerAttentes(reprise, plus); completer.fin(reprise, c);
      if (Object.keys(plus).length) { c = calculerAttentes(reprise, completer.ajuster(reprise, c)); completer.fin(reprise, c); }
      c.cible = comparerCible(c.total + c.queue, reprise.cibleSec, reprise.reglages.tolerance);
      c.musique = comparerMusique(c.total + c.queue, reprise.musique, reprise.reglages.tolerance);
    }
    return c;
  }
  var completer = null;                          // calcul de l'arrivée de chaque cheval, fourni par formation.js
  function brancherArrivee(f) { completer = f; }

  /* ---------- figure « Attente » ---------- */
  /** { mode: 'temps' (durée dans dureeFixe) | 'distance', metres, qui: 'e:0' | 'c:3' (absent : celui qui précède) } */
  function normaliserAttendre(a) {
    if (!a || typeof a !== 'object') return null;
    var o = { mode: a.mode === 'distance' ? 'distance' : 'temps', metres: bornes(a.metres, 0.5, 1000, 10) };
    if (typeof a.qui === 'string' && /^[ec]:\d{1,2}$/.test(a.qui)) o.qui = a.qui;
    return o;
  }
  /** Équipe ou cavalier dont la figure « Attente » mv compte la distance : { cav, nom, choisi }, ou null si personne ne précède. */
  function repereAttente(F, mv) {
    var c = F.type === 'carrousel' ? normaliserCible(mv.cible, 20) : null, qui = mv.attendre && mv.attendre.qui, i, k; if (!c) return null;
    function repere(code, choisi) {
      k = Number(code.slice(2));
      if (code.charAt(0) === 'e') { if (!(F.equipes.taille > 0) || k >= nbEquipes(F)) return null; for (i = 0; i < F.nb; i++) if (equipeDe(F, i) === k) return concerne(F, mv, i) ? null : { code: code, cav: i, nom: nomEquipe(F, k), choisi: choisi }; return null; }
      return k < F.nb && !concerne(F, mv, k) ? { code: code, cav: k, nom: (F.cavaliers[k] && F.cavaliers[k].nom) || 'Cavalier ' + (k + 1), choisi: choisi } : null;
    }
    var r = qui ? repere(qui, true) : null; if (r) return r;
    k = Math.min.apply(null, c.ids);
    return k > 0 ? repere((c.type === 'equipes' ? 'e:' : 'c:') + (k - 1), false) : null;
  }
  /**
   * Calcul des pistes, avec la durée des attentes « distance » : le temps qu'il faut au précédent pour parcourir ces mètres.
   * Sans précédent (ou s'il n'avance pas) : le temps de parcourir la distance à l'allure de la figure d'avant.
   */
  function calculerAttentes(reprise, plus) {
    var mvs = reprise.mouvements, L = []; mvs.forEach(function (m, j) { if (m.type === 'surplace' && m.attendre && m.attendre.mode === 'distance') L.push(j); });
    if (!L.length) return calculerPistes(reprise, plus);
    var F = normaliserFormation(reprise.formation), r = Object.assign({}, reprise, { mouvements: mvs.slice() }), infos = {}, c, bouge = true, tour;
    L.forEach(function (j) { r.mouvements[j] = Object.assign({}, mvs[j], { dureeFixe: 0 }); });
    function piste(cav) { return c._pistes ? c._pistes.sub[cav] : c; }
    function allure(j) {                         // vitesse de la figure d'avant, sinon de celle d'après, pour les chevaux qui attendent
      var cav = 0; while (cav < F.nb - 1 && !concerne(F, mvs[j], cav)) cav++;
      var S = piste(cav).mouvements, av = 0, ap = 0, vu = false;
      S.forEach(function (m) { if (m.orig === j && !m.attente) vu = true; else if (m.distance > 0 && m.vitesse > 0) { if (!vu) av = m.vitesse; else if (!ap) ap = m.vitesse; } });
      return av || ap || reprise.reglages.vitesses.trot || 3.5;
    }
    function seul(j, etat, rep) { var v = allure(j), x = mvs[j].attendre.metres; return { etat: etat, repere: rep, vitesse: v, duree: x / v }; }
    function mesurer(j) {
      var x = mvs[j].attendre.metres, rep = repereAttente(F, mvs[j]); if (!rep) return seul(j, 'seul', null);
      var a = j, b = j, t0 = c.mouvements[j].t0, fait = 0, fin = t0, res = null;
      while (a > 0 && !cibleTous(mvs[a - 1])) a--; while (b < mvs.length && !cibleTous(mvs[b])) b++;      // jusqu'au prochain rendez-vous
      piste(rep.cav).mouvements.forEach(function (m) {
        if (res || m.attente || m.orig < a || m.orig >= b || !(m.distance > 0) || !(m.duree > 0) || m.t1 <= t0) return;
        var deb = Math.max(t0, m.t0), v = m.distance / m.duree, d = v * (m.t1 - deb);
        if (fait + d >= x - 1e-6) res = { etat: 'ok', repere: rep, duree: deb + (x - fait) / v - t0 }; else { fait += d; fin = m.t1; }
      });
      return res || (fait > 0 ? { etat: 'court', repere: rep, fait: fait, duree: fin - t0 } : seul(j, 'immobile', rep));
    }
    for (tour = 0; tour < 12 && bouge; tour++) {
      c = calculerPistes(r, plus); bouge = false;
      L.forEach(function (j) { var q = mesurer(j); if (Math.abs(q.duree - r.mouvements[j].dureeFixe) > 0.005) { bouge = true; r.mouvements[j] = Object.assign({}, r.mouvements[j], { dureeFixe: q.duree }); } infos[j] = q; });
    }
    if (bouge) {                                 // chacun attend l'autre : pas de repère possible
      L.forEach(function (j) { infos[j] = seul(j, infos[j].repere ? 'immobile' : 'seul', infos[j].repere); r.mouvements[j] = Object.assign({}, r.mouvements[j], { dureeFixe: infos[j].duree }); });
      c = calculerPistes(r, plus);
    }
    L.forEach(function (j) {
      var q = infos[j], m = fmtNombre(mvs[j].attendre.metres, 1) + ' m', temps = 'attend le temps de parcourir ' + m + ' à ' + fmtNombre(q.vitesse || 0, 2) + ' m/s';
      q.texte = q.etat === 'ok' || q.etat === 'court' ? 'attend que « ' + q.repere.nom + ' » ait parcouru ' + m : temps;
      var x = c.mouvements[j]; x.attendre = q;
      if (q.etat === 'court') x.avert.push('« ' + q.repere.nom + ' » ne parcourt que ' + fmtNombre(q.fait, 1) + ' m avant de s’arrêter : l’attente finit à ce moment.');
      if (q.etat === 'immobile') x.avert.push('« ' + q.repere.nom + ' » n’avance pas pendant cette attente : elle dure le temps de parcourir ' + m + ' à l’allure de la figure voisine.');
      if (c._pistes) c._pistes.sub.forEach(function (S) { S.mouvements.forEach(function (y) { if (y.orig === j && !y.attente) y.attendre = q; }); });
    });
    return c;
  }
  function modeEquipe(mv) { var m = mv.eqMode; return m && m !== 'normal' ? m + '|' + (mv.eqPar || []).join() : ''; }
  /**
   * Une figure commence là où se trouve le cavalier. pos : { x, y, mode } fin de sa figure précédente. S'il est à plus de 2,5 m du départ
   * dessiné, renvoie { mv: la figure depuis sa position, de: { x, y, ecart } } ; sinon { mv } inchangé.
   * Figure de groupe : il va d'où il est jusqu'à l'arrivée dessinée. Figure individuelle : il fait le même tracé, déplacé jusqu'à lui.
   * Cercle, huit et demi-volte de groupe tiennent à leur lettre : ils ne sont pas déplacés (un avertissement signale l'écart).
   */
  function depuisPosition(reprise, mv, pos) {
    var ar = Geo.getArene(reprise.arene), pts = mv.type === 'libre' ? (mv.points || []).filter(Boolean) : null, dep = pts ? pts[0] : mv.depart, xy = function (p) { return Geo.pointXY(ar, p); };
    var d = dep && Geo.surPiste(ar, reprise.reglages, xy(dep)); if (!pos || !d || pos.mode !== modeEquipe(mv)) return { mv: mv };
    var ecart = Geo.dist(pos, d); if (ecart <= 2.5) return { mv: mv };
    var ici = { x: pos.x, y: pos.y }, dx = pos.x - d.x, dy = pos.y - d.y, m = Object.assign({}, mv), glisse = !!mv.individuelle;
    var va = function (p) { var q = xy(p); return q ? Object.assign({}, typeof p === 'object' ? p : null, { x: q.x + dx, y: q.y + dy }) : p; };
    if (mv.type === 'surplace' || mv.type === 'transition' || (mv.type === 'cession' && (glisse || !mv.arrivee))) { m.depart = ici; if (mv.arrivee && glisse) m.arrivee = va(mv.arrivee); }
    else if (glisse && (mv.type === 'ligne' || mv.type === 'lignecourbe')) { m.depart = ici; m.arrivee = va(mv.arrivee); if (mv.milieu) m.milieu = va(mv.milieu); }
    else if (glisse && mv.type === 'libre') m.points = pts.map(va);
    else if (!glisse && ['ligne', 'piste', 'serpentine', 'lignecourbe', 'cession'].indexOf(mv.type) >= 0) { m.depart = ici; delete m.distanceManuelle; }
    else if (!glisse && pts && pts.length > 1) { m.points = [Object.assign({}, pts[0], ici)].concat(pts.slice(1)); delete m.distanceManuelle; }
    else return { mv: mv };
    return { mv: m, de: { x: pos.x, y: pos.y, ecart: ecart } };
  }
  function calculerPistes(reprise, plus) {
    var base = calculerSeq(reprise, plus), F = normaliserFormation(reprise.formation), mvs = reprise.mouvements;
    if (F.type !== 'carrousel' || !mvs.some(function (m) { return !cibleTous(m); })) return base;
    var n = F.nb, cles = [], groupes = {}, i, k;
    for (i = 0; i < n; i++) {
      var ks = []; mvs.forEach(function (m, j) { if (concerne(F, m, i)) ks.push(j); });
      cles.push(ks.join(',')); groupes[cles[i]] = ks;
    }
    var keys = Object.keys(groupes), dur = base.mouvements.map(function (c) { return c.duree; });
    var attente = {}; keys.forEach(function (key) { attente[key] = {}; });
    // Une figure partagée est un rendez-vous de ses participants ; les figures liées (même « sync ») commencent au même instant.
    // « depuis » : la figure attend sa place dans la timeline, comptée depuis la dernière figure commune (rdv).
    var rdv = 0, D = {}, file = {}, fait = {}, liens = {}, reste = mvs.length;
    keys.forEach(function (key) { D[key] = 0; file[key] = 0; });
    var pour = mvs.map(function (m, j) { return keys.filter(function (key) { return groupes[key].indexOf(j) >= 0; }); });
    mvs.forEach(function (m, j) { if (!pour[j].length) { fait[j] = 1; reste--; } else if (m.sync && !cibleTous(m)) (liens[m.sync] = liens[m.sync] || []).push(j); });
    var freres = mvs.map(function (m) { return pareils(reprise, m).map(function (x) { return mvs.indexOf(x); }); });      // morceaux d'un mouvement scindé, encore identiques
    var fins = {}, joues = {}, principal = {};   // par piste : où elle en est, ses figures telles qu'elle les fait ; par figure : fin pour ceux qui la font comme dessinée
    keys.forEach(function (key) { joues[key] = {}; });
    function pret(j) { return pour[j].every(function (key) { return groupes[key][file[key]] === j; }); }
    function jouer(js) {
      var deb = 0; js.forEach(function (j) { pour[j].forEach(function (key) { deb = Math.max(deb, D[key]); }); if (!cibleTous(mvs[j]) && mvs[j].depuis > 0) deb = Math.max(deb, rdv + mvs[j].depuis); });
      js.forEach(function (j) { base.mouvements[j].rdv = rdv; });      // l'heure à partir de laquelle « depuis » est compté
      js.forEach(function (j) { pour[j].forEach(function (key) { if (deb - D[key] > 1e-3) attente[key][j] = deb - D[key]; 
        var x = depuisPosition(reprise, mvs[j], fins[key]), c = x.mv === mvs[j] ? base.mouvements[j] : calculerMouvement(reprise, x.mv), d = x.mv === mvs[j] ? dur[j] : c.duree;
        joues[key][j] = x; if (c.fin) fins[key] = { x: c.fin.x, y: c.fin.y, mode: modeEquipe(mvs[j]) }; if (!x.de) freres[j].forEach(function (q) { principal[q] = deb + d; });
        D[key] = deb + d; file[key]++; }); if (cibleTous(mvs[j])) rdv = Math.max.apply(null, pour[j].map(function (key) { return D[key]; })); fait[j] = 1; reste--; });
    }
    while (reste > 0) {
      var premier = -1, joue = false;
      for (k = 0; k < mvs.length && !joue; k++) {
        if (fait[k] || !pret(k)) continue;
        if (premier < 0) premier = k;
        var grp = mvs[k].sync && liens[mvs[k].sync] || [k];
        grp = grp.filter(function (j) { return !fait[j]; });
        if (grp.every(pret)) { jouer(grp); joue = true; }
      }
      if (!joue) jouer([premier]);               // liens contradictoires : la figure part sans attendre l'autre
    }
    /**
     * « Tous s'arrêtent avec le cheval de tête » : ceux qui ont fait la dernière figure depuis leur position, plus loin que les autres,
     * s'arrêtent en même temps que ceux qui l'ont faite comme elle est dessinée.
     */
    function arreterAvec(sc, key) {
      var der = sc.mouvements[sc.mouvements.length - 1], j = der && der.orig, t = principal[j];
      if (F.arrivee === 'lettre' || !der || !der.adapte || t == null || sc.total <= t + 1e-6 || !(der.duree > 0)) return;
      if (freres[j].some(function (q) { return pour[q].some(function (k2) { return !joues[k2][q].de && groupes[k2][groupes[k2].length - 1] !== q; }); })) return;      // les autres continuent : il ira au bout
      var trop = sc.total - t, m = trop * der.distance / der.duree, a = sc.parAllure[der.allureAff];
      der.t1 = sc.total = t; sc.distance -= m; if (a) { a.duree -= trop; a.distance -= m; } sc.repartition = repartition(sc.parAllure, sc.total, sc.distance); sc.arrete = true;
    }
    var subs = {}, total = 0;
    keys.forEach(function (key) {
      var liste = [], origs = [], ajout = [];
      groupes[key].forEach(function (j) {
        var wt = attente[key][j];
        if (wt > 0) {
          var prev = liste[liste.length - 1], ref = null;
          if (prev) ref = finRef(reprise, prev);
          liste.push({ id: 'att-' + j, nom: 'Attente', type: 'surplace', allure: 'arret', depart: ref || mvs[j].depart, dureeFixe: wt, attente: true });
          origs.push(origs.length ? origs[origs.length - 1] : j); ajout.push(null);
        }
        var cp = Object.assign({}, joues[key][j].mv); delete cp.cible; liste.push(cp); origs.push(j); ajout.push(plus ? plus[j] : null);
      });
      var sc = calculerSeq(Object.assign({}, reprise, { mouvements: liste }), ajout);
      sc.mouvements.forEach(function (c, q) {
        c.orig = origs[q]; c.attente = !!liste[q].attente; var de = !c.attente && joues[key][c.orig].de;
        if (de) { c.adapte = fmtNombre(de.x, 1) + ' ' + fmtNombre(de.y, 1); c.ecartDepart = de.ecart; }
      });
      arreterAvec(sc, key);
      sc.groupe = groupes[key].map(function (j) { return freres[j][0]; }).join(',');      // même groupe : mêmes figures, scindées ou non
      subs[key] = sc; total = Math.max(total, sc.total);
    });
    base.mouvements.forEach(function (c, j) {
      for (var q = 0; q < keys.length; q++) {
        var sc = subs[keys[q]], f = sc.mouvements.filter(function (x) { return x.orig === j && !x.attente; })[0];
        if (f) { c.t0 = f.t0; c.t1 = f.t1; break; }
      }
    });
    // continuité : jugée le long de chaque piste, et non dans l'ordre de la liste (les figures parallèles ne se suivent pas)
    base.mouvements.forEach(function (c, j) {
      c.avert = c.avert.filter(function (a) { return !/^Ne commence pas/.test(a); }); c.rupture = false;
      var parEcart = {}, partis = {}, total = 0, nPartis = 0;            // cavaliers concernés, groupés par écart (en mètres)
      keys.forEach(function (key) {
        if (groupes[key].indexOf(j) < 0) return;
        total++;
        var f = subs[key].mouvements.filter(function (x) { return x.orig === j && !x.attente; })[0];
        if (!f || !(f.rupture || f.adapte)) return;
        if (f.adapte) nPartis++;
        var e = Math.round(f.adapte ? f.ecartDepart : f.ecart), G = f.adapte ? partis : parEcart, L = G[e] = G[e] || []; cles.forEach(function (k2, i) { if (k2 === key) L.push(i); });
      });
      if (!total) c.avert.push('Ce tracé n’est plus attribué à personne : choisissez une équipe ou un cavalier.');
      function detail(G) {
        return Object.keys(G).sort(function (a, b) { return Math.min.apply(null, G[a]) - Math.min.apply(null, G[b]); }).map(function (e) { return quiEnClair(F, G[e]) + ' (écart d’environ ' + e + ' m)'; }).join(' ; ') + '.';
      }
      if (nPartis) c.info = { texte: 'Font cette figure depuis leur position actuelle, et non depuis le départ dessiné : ' + detail(partis), tous: nPartis === total };
      if (!Object.keys(parEcart).length) return;
      c.rupture = true;
      c.avert.push('Ne commence pas où le mouvement précédent se termine : ' + detail(parEcart));
    });
    base.total = total;
    base.cible = comparerCible(total, reprise.cibleSec, reprise.reglages.tolerance);
    base.musique = comparerMusique(total, reprise.musique, reprise.reglages.tolerance);
    base._pistes = { cles: cles, sub: cles.map(function (key) { return subs[key]; }) };
    keys.forEach(function (key) { subs[key]._voisins = base._pistes.sub; });
    return base;
  }

  /** Cavaliers en clair : « cavaliers 11, 12, 15 et 16 », « Équipe 1, cavaliers 1 à 4 » (équipes complètes seulement). */
  function quiEnClair(F, ids) {
    ids = ids.slice().sort(function (a, b) { return a - b; });
    var T = [], noms = [], complet = nbEquipes(F) > 1, e, k;
    for (k = 0; k < ids.length; k++) {
      var fin = k; while (ids[fin + 1] === ids[fin] + 1) fin++;
      if (fin - k >= 2) { T.push((ids[k] + 1) + ' à ' + (ids[fin] + 1)); k = fin; } else T.push(String(ids[k] + 1));
    }
    var txt = (ids.length > 1 ? 'cavaliers ' : 'cavalier ') + (T.length > 1 ? T.slice(0, -1).join(', ') + ' et ' + T[T.length - 1] : T[0]);
    if (complet) for (e = 0; e < nbEquipes(F); e++) {
      var eq = []; for (k = 0; k < F.nb; k++) if (equipeDe(F, k) === e) eq.push(k);
      var n = eq.filter(function (i) { return ids.indexOf(i) >= 0; }).length;
      if (n && n < eq.length) complet = false; else if (n) noms.push(nomEquipe(F, e));
    }
    return complet ? noms.join(', ') + ', ' + txt : txt;
  }

  function comparerCible(total, cible, tol) {
    if (!cible) return null;
    var diff = Math.round(total) - Math.round(cible);
    if (Math.abs(diff) <= tol) return { etat: 'ok', diff: diff, texte: 'Dans la durée souhaitée' + (diff ? ' (' + (diff > 0 ? '+' : '−') + fmtEcart(diff) + ')' : '') };
    if (diff < 0) return { etat: 'court', diff: diff, texte: 'Trop courte de ' + fmtEcart(diff) };
    return { etat: 'long', diff: diff, texte: 'Trop longue de ' + fmtEcart(diff) };
  }

  function comparerMusique(total, musique, tol) {
    if (!musique || !musique.duree) return null;
    var diff = Math.round(musique.duree) - Math.round(total);   // > 0 : la musique dépasse la reprise
    if (Math.abs(diff) <= tol) return { etat: 'ok', diff: diff, texte: 'Musique et reprise ont la même durée' + (diff ? ' (' + (diff > 0 ? '+' : '−') + fmtEcart(diff) + ')' : '') };
    if (diff > 0) return { etat: 'longue', diff: diff, texte: 'La musique dépasse la reprise de ' + fmtEcart(diff) };
    return { etat: 'courte', diff: diff, texte: 'La musique s’arrête ' + fmtEcart(diff) + ' avant la fin de la reprise' };
  }

  // Pourcentages entiers dont la somme fait exactement 100 (méthode du plus fort reste)
  function pourcentages(valeurs) {
    var tot = valeurs.reduce(function (a, b) { return a + b; }, 0);
    if (!(tot > 0)) return valeurs.map(function () { return 0; });
    var exact = valeurs.map(function (v) { return v / tot * 100; }), base = exact.map(Math.floor);
    var reste = 100 - base.reduce(function (a, b) { return a + b; }, 0);
    exact.map(function (e, i) { return [e - base[i], i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, reste).forEach(function (x) { base[x[1]]++; });
    return base;
  }
  // Répartition du mouvement (hors arrêts) par allure et par famille (pas = pas + pas allongé, trot = trot + trot allongé),
  // en temps et en distance. Les arrêts et mouvements sur place ne comptent pas dans les pourcentages.
  function repartition(par, total, distance) {
    var cles = ['pas', 'pasAllonge', 'trot', 'trotAllonge', 'galop'];
    var groupes = { pas: ['pas', 'pasAllonge'], trot: ['trot', 'trotAllonge'], galop: ['galop'] };
    var res = { allures: {}, familles: {}, arret: par.arret.duree };
    var pt = pourcentages(cles.map(function (a) { return par[a].duree; })), pd = pourcentages(cles.map(function (a) { return par[a].distance; }));
    cles.forEach(function (a, i) { res.allures[a] = { duree: par[a].duree, distance: par[a].distance, pctDuree: pt[i], pctDistance: pd[i] }; });
    var ks = Object.keys(groupes);
    function som(g, k) { return groupes[g].reduce(function (x, a) { return x + par[a][k]; }, 0); }
    var ft = pourcentages(ks.map(function (g) { return som(g, 'duree'); })), fd = pourcentages(ks.map(function (g) { return som(g, 'distance'); }));
    ks.forEach(function (g, i) { res.familles[g] = { duree: som(g, 'duree'), distance: som(g, 'distance'), pctDuree: ft[i], pctDistance: fd[i] }; });
    return res;
  }

  /* ---------- position pour la simulation ---------- */
  /**
   * Une transition n'a pas de tracé à elle, mais elle parcourt une distance : on la prend sur les figures voisines,
   * moitié avant la lettre, moitié après (tout avant pour un arrêt, tout après pour un départ de l'arrêt).
   * Les durées ne changent pas : les figures voisines commencent plus loin ou finissent plus tôt sur leur tracé.
   */
  function elans(calc) {
    if (calc._elans) return calc._elans;
    var L = calc.mouvements, E = L.map(function () { return { deb: 0, fin: 0 }; }), i, j, k;
    function long(m) { return m && m.poly && m.poly.total > 0.5 && m.duree > 0 && !m.trans ? m.poly.total : 0; }
    function bout(m, fin) { return m.poly.pts[fin ? m.poly.pts.length - 1 : 0]; }
    for (i = 0; i < L.length; i = j) {
      j = i + 1; if (!L[i].trans || !L[i].poly) continue;
      while (j < L.length && L[j].trans && L[j].poly) j++;
      var av = L[i - 1], ap = L[j], D = 0, ici = L[i].poly.pts[0], la = L[j - 1].poly.pts[0];
      for (k = i; k < j; k++) D += L[k].distance;
      var La = long(av) && Geo.dist(bout(av, true), ici) <= 2.5 ? long(av) : 0, Lb = long(ap) && Geo.dist(bout(ap, false), la) <= 2.5 ? long(ap) : 0;
      if (!(D > 0) || !(La + Lb)) continue;
      var a = La && Lb ? D / 2 : La ? D : 0, b = D - a, ma = La * 0.4, mb = Lb * 0.4;
      if (a > ma) { b += a - ma; a = ma; } if (b > mb) { a = Math.min(ma, a + b - mb); b = mb; }
      if (La) E[i - 1].fin = a; if (Lb) E[j].deb = b;
      var pts = [], q, n = 8;                            // chemin : fin de la figure précédente, lettre, début de la suivante
      if (La) for (q = 0; q <= n; q++) pts.push(Geo.pointA(av.poly, La - a + a * q / n)); else pts.push(ici);
      if (Lb) for (q = 0; q <= n; q++) pts.push(Geo.pointA(ap.poly, b * q / n)); else pts.push(la);
      var ch = Geo.construirePolyligne(pts, false), va = La ? La / av.duree : 0, vb = Lb ? Lb / ap.duree : 0, d = 0, T = 0, t = 0;
      for (k = i; k < j; k++) T += L[k].duree;
      for (k = i; k < j; k++) { E[k] = { deb: 0, fin: 0, chemin: ch, u0: T ? t / T : 0, u1: T ? (t + L[k].duree) / T : 1, va: va, vb: vb }; t += L[k].duree; }
    }
    calc._elans = E; return E;
  }

  function positionA(calc, t) {
    if (calc._pistes) {                         // tracés par équipe : la position « de référence » est celle du cheval de tête
      var s0 = calc._pistes.sub[0], p0 = positionA(s0, t);
      if (p0 && s0.mouvements[p0.index]) p0.index = s0.mouvements[p0.index].orig;
      return p0;
    }
    var L = calc.mouvements;
    if (!L.length) return null;
    t = Math.max(0, Math.min(calc.total, t));
    var i = 0;
    while (i < L.length - 1 && L[i].t1 <= t) i++;
    var c = L[i];
    if (!c.poly) return { x: 0, y: 0, index: i, cache: true };
    var frac = c.duree > 0 ? Math.min(1, Math.max(0, (t - c.t0) / c.duree)) : 1;
    var e = elans(calc)[i], p;
    if (e.chemin) {                             // vitesse qui passe régulièrement de celle d'avant à celle d'après
      var u = e.u0 + (e.u1 - e.u0) * frac, vm = (e.va + e.vb) / 2;
      p = Geo.pointA(e.chemin, e.chemin.total * (vm > 0 ? (e.va * u + (e.vb - e.va) * u * u / 2) / vm : u));
    } else p = Geo.pointA(c.poly, e.deb + (c.poly.total - e.deb - e.fin) * frac);
    return { x: p.x, y: p.y, index: i };
  }

  return {
    ALLURES: ALLURES, REGLAGES_DEFAUT: REGLAGES_DEFAUT,
    clone: clone, uid: uid, reglagesDefaut: reglagesDefaut,
    nouvelleReprise: nouvelleReprise, normaliser: normaliser, dupliquer: dupliquer,
    calculerMouvement: calculerMouvement, calculerReprise: calculerReprise, finRef: finRef,
    comparerCible: comparerCible, comparerMusique: comparerMusique, positionA: positionA, pourcentages: pourcentages, normaliserPara: normaliserPara, paraActif: paraActif, nomCrieur: nomCrieur, lettreCrieur: lettreCrieur, crieCrieur: crieCrieur, nbEquipes: nbEquipes, equipeDe: equipeDe, placeDans: placeDans, appliquerEffectif: appliquerEffectif, couleurEquipe: couleurEquipe, normaliserCible: normaliserCible, cibleTous: cibleTous, quiEnClair: quiEnClair, morceaux: morceaux, pareils: pareils, concerneGroupe: concerneGroupe, groupeTous: groupeTous, repereAttente: repereAttente, concerne: concerne, couleurMouvement: couleurMouvement, libelleCible: libelleCible, COULEURS_EQUIPES: COULEURS_EQUIPES, nomEquipe: nomEquipe, codeEquipe: codeEquipe, ISOMETRIES: ISOMETRIES, normaliserFormation: normaliserFormation, brancherArrivee: brancherArrivee, normaliserAttendre: normaliserAttendre, repereAttente: repereAttente, CHEVAL: CHEVAL, espaceLibre: espaceLibre, fmtEspace: fmtEspace, texteEspaces: texteEspaces, espaceMilieux: espaceMilieux, normaliserEspaces: normaliserEspaces, espacesUtiles: espacesUtiles, exceptionEspaces: exceptionEspaces, normaliserFfe: normaliserFfe,
    mentionVitesse: mentionVitesse, description: description, vitesseMoyenneTransition: vitesseMoyenneTransition,
    fmtNombre: fmtNombre, fmtMS: fmtMS, fmtLong: fmtLong, fmtEcart: fmtEcart, mainTxt: mainTxt
  };
}));
