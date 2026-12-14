'use strict';
// ═══════════════════════════════════════════════════════════════════
// VÉRIFICATIONS KULANZ / CIG — règles de l'outil GBS 1971
// « Outil d'aide à la décision pour Participations Commerciales » v2.15
// (onglets VW, VU, AUDI, SEAT, CUPRA, SKODA)
//
// Remplace les questions du point 3 (Kulanz) par celles de l'outil,
// avec les mêmes choix, les mêmes exclusions et les mêmes incohérences.
// Les questions OPTEVEN et « pièce liée à l'entretien » sont conservées.
// Point 3 CCR : résumé des réponses et des résultats Kulanz / CIG.
// ═══════════════════════════════════════════════════════════════════

var GBS_VERSION = '2.15';
var KULANZ_ANCIEN = KULANZ_BY_BRAND;   // anciennes questions (affichage des anciennes demandes)

var GBS_ON  = ['OUI', 'NON'];
var GBS_ONC = ['OUI', 'NON', 'NC'];
var GBS_LIB = {
  OUI: 'Oui', NON: 'Non', NC: 'Non concerné',
  PART: 'Particulier', LOUEUR: 'Loueur courte / longue durée', SOC: 'Société / Flotte',
  RESEAU_VO: 'Réseau Groupe VW (VO)', PRO_VO: "Pro de l'auto (VO)",
  COUVERT: 'Oui, et le dommage est couvert par le contrat',
  NON_COUVERT: "Oui, mais le dommage n'est pas couvert par le contrat",
  VWFS: 'Oui, avec un contrat de Garantie Volkswagen Financial Services',
  VW: 'VW (VP)', VU: 'VW Utilitaires (VU)', SEAT: 'SEAT', CUPRA: 'CUPRA'
};
function gbsLib(v) { return GBS_LIB[v] || v || ''; }

// Âge maximum (CIG / 70-30) par marque de l'outil
var GBS_AGE = { VW: 7, VU: 7, AUDI: 10, SEAT: 12, CUPRA: 15, SKODA: 10 };

// ── Questions ───────────────────────────────────────────────────────
function gbsQ(name, label, opts, extra) {
  var q = { name: name, label: label, opts: opts };
  for (var k in (extra || {})) q[k] = extra[k];
  return q;
}
var GBS_Q_DEBUT = [
  gbsQ('proprietaire', '1. Propriétaire au moment de la réparation ?', ['PART', 'LOUEUR', 'SOC', 'RESEAU_VO', 'PRO_VO'], { liste: true }),
  gbsQ('contrat_garantie', '2. Avec contrat de garantie ?', ['COUVERT', 'NON_COUVERT', 'NON', 'VWFS'], { liste: true }),
  gbsQ('defaut_garantie', '3. Le véhicule présente un défaut au sens de la garantie ?', GBS_ON),
  gbsQ('tuning', "4a. Un code « tuning » est enregistré dans SAGA/2 ou lors de l'interrogation ODIS ?", GBS_ON),
  gbsQ('tuning_lien', "4b. Si oui, un lien peut être établi entre le code tuning et l'avarie ?", GBS_ONC, { parent: 'tuning', ncSi: 'NON' }),
  gbsQ('piece_usure', "5a. La pièce concernée est une pièce d'usure ?", GBS_ON),
  gbsQ('usure_defaut', "5b. Si oui, la pièce d'usure présente un défaut imputable au fabricant ?", GBS_ONC, { parent: 'piece_usure', ncSi: 'NON' }),
  gbsQ('opteven', 'Garantie OPTEVEN visible dans ELSA ?', GBS_ON, { horsGbs: true }),
  gbsQ('piece_entretien', "La pièce concernée est liée à l'entretien ?", GBS_ON, { horsGbs: true })
];
var GBS_TPI_LBL = "Suivez-vous une TPI qui impose le strict respect des préconisations d'entretien ?";
var GBS_QUESTIONS = {
  VW: GBS_Q_DEBUT.concat([
    gbsQ('preconisations', '6. Les préconisations constructeur pour les entretiens sont toutes respectées, y compris le dernier ?', GBS_ON),
    gbsQ('dernier_manquant', '7a. Le dernier entretien est-il manquant ?', GBS_ON),
    gbsQ('vendu_client', '7b. Si oui, est-il vendu au client et réalisé en même temps que la réparation ?', GBS_ONC, { parent: 'dernier_manquant', ncSi: 'NON' }),
    gbsQ('tpi', '8. ' + GBS_TPI_LBL, GBS_ON),
    gbsQ('lien_entretien', "9. Un lien peut-il être établi entre la cause du dommage et l'entretien ?", GBS_ON)
  ]),
  AUDI: GBS_Q_DEBUT.concat([
    gbsQ('preconisations', '6. Les préconisations constructeur pour les entretiens sont toutes respectées, y compris le dernier ?', GBS_ON),
    gbsQ('dernier_audi', '7. Le dernier entretien a-t-il été fait chez Audi, ou est-il vendu au client lors de la réparation ?', GBS_ON),
    gbsQ('tpi', '8. ' + GBS_TPI_LBL, GBS_ON),
    gbsQ('lien_entretien', "9. Un lien peut-il être établi entre la cause du dommage et l'entretien ?", GBS_ON)
  ]),
  SEAT: GBS_Q_DEBUT.concat([
    gbsQ('preconisations', '6. Les préconisations constructeur pour les entretiens sont toutes respectées ?', GBS_ON),
    gbsQ('dernier_manquant', '7a. Le dernier entretien est-il manquant ?', GBS_ON),
    gbsQ('vendu_client', '7b. Si oui, est-il vendu au client et réalisé en même temps que la réparation ?', GBS_ONC, { parent: 'dernier_manquant', ncSi: 'NON' }),
    gbsQ('groupes_123', '7c. Si oui, le dommage concerne-t-il les groupes 1, 2 ou 3 ?', GBS_ONC, { parent: 'dernier_manquant', ncSi: 'NON', facultatif: true }),
    gbsQ('tpi', '8. ' + GBS_TPI_LBL, GBS_ON),
    gbsQ('lien_entretien', "9. Un lien peut-il être établi entre la cause du dommage et l'entretien ?", GBS_ON)
  ]),
  SKODA: GBS_Q_DEBUT.concat([
    gbsQ('preconisations', "6. Tous les entretiens ont-ils été réalisés en respectant les préconisations du constructeur (km / durée), sans entretien à faire ?", GBS_ON),
    gbsQ('entretien_a_faire', '7a. Un entretien est-il à faire au moment de la réparation (échéance non dépassée) ?', GBS_ON),
    gbsQ('vendu_client', '7b. Si oui, est-il vendu au client et réalisé en même temps que la réparation ?', GBS_ONC, { parent: 'entretien_a_faire', ncSi: 'NON' }),
    gbsQ('justificatifs', '8a. Disposez-vous des justificatifs des 2 derniers entretiens (hors entretien fait au moment de la réparation) ?', GBS_ON),
    gbsQ('justif_preco', '8b. Si oui, ont-ils été réalisés en respectant les préconisations du constructeur ?', GBS_ONC, { parent: 'justificatifs', ncSi: 'NON' }),
    gbsQ('tpi', '9. ' + GBS_TPI_LBL, GBS_ON),
    gbsQ('lien_entretien', "10. Si l'entretien est non conforme, un lien peut-il être établi entre la cause du dommage et la non-conformité de l'entretien ?", GBS_ONC, { parent: 'preconisations', ncSi: 'OUI' })
  ])
};
GBS_QUESTIONS.VU = GBS_QUESTIONS.VW;
GBS_QUESTIONS.CUPRA = GBS_QUESTIONS.SEAT;

// Choix de l'onglet pour les sites VW (VW / VU) et SEAT (SEAT / CUPRA)
var GBS_Q_MARQUE = {
  VW:   gbsQ('gbs_marque', 'Véhicule ?', ['VW', 'VU'], { horsGbs: true }),
  SEAT: gbsQ('gbs_marque', 'Véhicule ?', ['SEAT', 'CUPRA'], { horsGbs: true })
};

// Liste utilisée partout dans l'appli (brouillon, envoi, récapitulatif, fiche) :
// toutes les questions possibles de la marque du site (VW + VU, SEAT + CUPRA ont les mêmes)
KULANZ_BY_BRAND = {
  VW:    [GBS_Q_MARQUE.VW].concat(GBS_QUESTIONS.VW),
  Audi:  GBS_QUESTIONS.AUDI.slice(),
  SEAT:  [GBS_Q_MARQUE.SEAT].concat(GBS_QUESTIONS.SEAT),
  SKODA: GBS_QUESTIONS.SKODA.slice()
};

// Onglet GBS selon le site et la réponse « Véhicule »
function gbsOnglet(site, marqueChoisie) {
  var b = (typeof SITE_BRAND !== 'undefined' && SITE_BRAND[site]) || 'VW';
  if (b === 'Audi') return 'AUDI';
  if (b === 'SKODA') return 'SKODA';
  if (b === 'SEAT') return marqueChoisie === 'CUPRA' ? 'CUPRA' : 'SEAT';
  return marqueChoisie === 'VU' ? 'VU' : 'VW';
}

// ── Calcul (reprise des formules de l'outil) ────────────────────────
function gbsDate(s) {
  if (!s) return null;
  var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/) || null;
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = String(s).match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
}
// a = réponses { nom: valeur }, ctx = { date_or, date_mec, km, chassis, or }
function gbsCalcul(onglet, a, ctx) {
  ctx = ctx || {};
  var dOr = gbsDate(ctx.date_or), dMec = gbsDate(ctx.date_mec);
  var age = (dOr && dMec) ? (dOr - dMec) / 86400000 / 365 : null;
  var km = parseInt(String(ctx.km || '').replace(/\D/g, ''), 10) || 0;
  var v = function (n) { return a[n] || ''; };
  var proprioOk = ['PART', 'SOC', 'LOUEUR'].indexOf(v('proprietaire')) !== -1;
  var proVO = ['RESEAU_VO', 'PRO_VO'].indexOf(v('proprietaire')) !== -1;
  var isSkoda = onglet === 'SKODA', isSeat = (onglet === 'SEAT' || onglet === 'CUPRA'), isAudi = onglet === 'AUDI';
  var ageMax = GBS_AGE[onglet];

  var cols = [
    { cle: 'kulanz', nom: 'KULANZ', motifs: [] },
    { cle: 'cig', nom: isAudi ? '70/30' : 'CIG', motifs: [] }
  ];
  if (isSeat) cols.push({ cle: 'budget07', nom: 'BUDGET 07', motifs: [] });
  if (isSkoda) cols.push({ cle: 'ig', nom: 'INDIVIDUAL GOODWILL', motifs: [] });
  var col = function (c) { for (var i = 0; i < cols.length; i++) if (cols[i].cle === c) return cols[i]; return null; };
  var x = function (c, cond, motif) { if (cond && col(c)) col(c).motifs.push(motif); };

  var M_PROP = "Propriétaire réseau Groupe VW (VO) ou pro de l'auto";
  var M_DEF = 'Pas de défaut au sens de la garantie';
  var M_TUN = "Code tuning lié à l'avarie";
  var M_USU = "Pièce d'usure sans défaut imputable au fabricant";
  var M_TPI = "TPI imposant le respect des entretiens, et entretiens non respectés";
  var tuningX = v('tuning') === 'OUI' && v('tuning_lien') === 'OUI';
  var usureX = v('piece_usure') === 'OUI' && v('usure_defaut') === 'NON';
  var tpiX = v('tpi') === 'OUI' && v('preconisations') === 'NON';

  if (isSkoda) {
    // N17 / P17 : propriétaire + contrat
    x('kulanz', !(proprioOk && ['NON', 'VWFS'].indexOf(v('contrat_garantie')) !== -1), 'Propriétaire ou contrat de garantie non éligible à la Kulanz');
    x('cig', !(proprioOk && ['NON', 'NON_COUVERT', 'VWFS'].indexOf(v('contrat_garantie')) !== -1), 'Propriétaire ou contrat de garantie non éligible au CIG');
    ['kulanz', 'cig'].forEach(function (c) {
      x(c, v('defaut_garantie') === 'NON', M_DEF);
      x(c, tuningX, M_TUN);
      x(c, usureX, M_USU);
      x(c, tpiX, M_TPI);
      x(c, v('lien_entretien') === 'OUI', "Lien entre le dommage et la non-conformité de l'entretien");
    });
    x('kulanz', v('entretien_a_faire') === 'OUI' && v('vendu_client') === 'NON', "Entretien à faire, non vendu lors de la réparation");
    x('kulanz', v('justificatifs') === 'NON', 'Pas de justificatifs des 2 derniers entretiens');
    x('kulanz', v('justificatifs') === 'OUI' && v('justif_preco') === 'NON', '2 derniers entretiens non conformes aux préconisations');
    x('cig', age !== null && age > ageMax, 'Véhicule de plus de ' + ageMax + ' ans');
    x('ig', proVO, M_PROP);
    x('ig', (age !== null && age > 5) || km > 200000, 'Véhicule de plus de 5 ans ou de plus de 200 000 km');
  } else {
    x('kulanz', proVO, M_PROP);
    x('cig', !(proprioOk && ['NON', 'NON_COUVERT'].indexOf(v('contrat_garantie')) !== -1), 'Propriétaire ou contrat de garantie non éligible');
    ['kulanz', 'cig'].forEach(function (c) {
      x(c, v('defaut_garantie') === 'NON', M_DEF);
      x(c, tuningX, M_TUN);
      x(c, v('preconisations') === 'NON' && v('lien_entretien') === 'OUI', "Entretiens non respectés, avec un lien avec le dommage");
    });
    x('kulanz', usureX, M_USU);
    if (!isSeat) x('cig', usureX, M_USU);   // SEAT / CUPRA : pas d'exclusion CIG pour l'usure dans l'outil
    var dernier;
    if (isAudi) dernier = v('dernier_audi') === 'NON';
    else if (isSeat) dernier = v('dernier_manquant') === 'OUI' && v('vendu_client') === 'NON' && v('groupes_123') === 'OUI';
    else dernier = v('dernier_manquant') === 'OUI' && v('vendu_client') === 'NON';
    var mDernier = isAudi ? "Dernier entretien ni fait chez Audi, ni vendu lors de la réparation"
      : isSeat ? 'Dernier entretien manquant, non vendu, dommage groupes 1, 2 ou 3'
      : 'Dernier entretien manquant et non vendu lors de la réparation';
    x('kulanz', dernier, mDernier);
    x('cig', dernier, mDernier);
    x('kulanz', tpiX, M_TPI);
    if (!isAudi) x('cig', tpiX, M_TPI);    // AUDI : pas d'exclusion 70/30 pour la TPI dans l'outil
    x('cig', age !== null && age > ageMax, 'Véhicule de plus de ' + ageMax + ' ans');
    if (isSeat) {
      x('budget07', proVO, M_PROP);
      x('budget07', v('defaut_garantie') === 'NON', M_DEF);
      x('budget07', tuningX, M_TUN);
      x('budget07', usureX, M_USU);
    }
  }

  // Incohérences (bloquent le résultat, comme dans l'outil)
  var inc = [];
  if (dOr && dMec && dOr < dMec) inc.push("Date : la réception (date de l'OR) ne peut pas avoir lieu avant la mise en circulation");
  if (v('tuning') === 'NON' && (v('tuning_lien') === 'OUI' || v('tuning_lien') === 'NON')) inc.push("Vous indiquez que le véhicule n'a pas de code tuning (4b)");
  if (v('tuning') === 'OUI' && v('tuning_lien') === 'NC') inc.push('4b : « Non concerné » impossible si le véhicule a un code tuning');
  if (v('piece_usure') === 'NON' && (v('usure_defaut') === 'OUI' || v('usure_defaut') === 'NON')) inc.push("Vous indiquez qu'il ne s'agit pas d'une pièce d'usure (5b)");
  if (v('piece_usure') === 'OUI' && v('usure_defaut') === 'NC') inc.push("5b : « Non concerné » impossible si la pièce est une pièce d'usure");
  if (!isAudi) {
    var q7 = isSkoda ? 'entretien_a_faire' : 'dernier_manquant';
    if (v('preconisations') === 'OUI' && v(q7) === 'OUI') inc.push('Toutes les préconisations sont respectées : 7a ne peut pas être « Oui »');
    var enf = isSeat ? ['vendu_client', 'groupes_123'] : ['vendu_client'];
    if (v(q7) === 'NON' && enf.some(function (n) { return v(n) === 'OUI' || v(n) === 'NON'; })) inc.push('7a est « Non » : la question 7b' + (isSeat ? '/7c' : '') + ' est « Non concerné »');
    if (v(q7) === 'OUI' && enf.some(function (n) { return v(n) === 'NC'; })) inc.push('7a est « Oui » : répondez à la question 7b' + (isSeat ? '/7c' : ''));
  }
  if (isSkoda) {
    if (v('justificatifs') === 'NON' && (v('justif_preco') === 'OUI' || v('justif_preco') === 'NON')) inc.push('Vous indiquez ne pas disposer de justificatifs (8b)');
    if (v('justificatifs') === 'OUI' && v('justif_preco') === 'NC') inc.push('Répondez à la question 8b');
    if (v('preconisations') === 'OUI' && (v('lien_entretien') === 'OUI' || v('lien_entretien') === 'NON')) inc.push('Vous indiquez que les entretiens sont conformes (10 = « Non concerné »)');
    if (v('preconisations') === 'NON' && v('lien_entretien') === 'NC') inc.push('10 : « Non concerné » impossible si les entretiens ne sont pas conformes');
  }

  // Réponses manquantes (mêmes cases que l'outil : dates, châssis, OR, km + questions)
  var manque = [];
  if (!ctx.date_or) manque.push("Date de l'OR");
  if (!ctx.date_mec) manque.push('Date de mise en circulation');
  if (!ctx.km) manque.push('Kilométrage');
  (GBS_QUESTIONS[onglet] || []).forEach(function (q) {
    if (!q.horsGbs && !q.facultatif && !v(q.name)) manque.push(q.label.replace(/\s*\?$/, ''));
  });

  var etat = manque.length ? 'incomplet' : inc.length ? 'incoherent' : 'ok';
  cols.forEach(function (c) {
    c.res = etat === 'incomplet' ? '—' : etat === 'incoherent' ? '—' : (c.motifs.length ? 'NON' : 'OUI');
  });
  if (isSkoda && etat === 'ok') {
    var cig = col('cig'), kul = col('kulanz');
    if (cig.res === 'OUI') cig.res = 'OUI sauf si KULANZ = 100 %';
    if (kul.motifs.length && cig.res.indexOf('OUI') === 0) kul.res = 'NON sauf si application du CIG à hauteur minimum de 16 %';
  }
  // OPTEVEN (hors outil, conservé) : la prise en charge OPTEVEN prime
  var opteven = a.opteven === 'OUI';
  var etude = etat === 'ok' && !isSkoda && !isSeat && col('kulanz').res === 'NON' && col('cig').res === 'NON' && v('proprietaire') !== 'PRO_VO';
  return {
    onglet: onglet, version: GBS_VERSION, etat: etat, cols: cols, incoherences: inc, manquantes: manque,
    age: age === null ? null : Math.floor(age * 10) / 10, ageMax: ageMax, opteven: opteven, etudeCCR: etude
  };
}

// Texte court : « KULANZ : OUI · CIG : NON (Véhicule de plus de 7 ans) »
function gbsResumeTexte(r) {
  if (!r) return '';
  r = gbsNormRes(r);
  if (r.etat === 'incomplet') return 'Outil GBS : réponses incomplètes';
  if (r.etat === 'incoherent') return 'Outil GBS : incohérence de saisie';
  return r.cols.map(function (c) { return c.nom + ' : ' + c.res + (c.motifs.length ? ' (' + c.motifs.join(' ; ') + ')' : ''); }).join(' · ')
    + (r.opteven ? ' · OPTEVEN visible dans ELSA (prime sur la Kulanz)' : '');
}

// ── Lecture du formulaire ───────────────────────────────────────────
function gbsReponsesFormulaire() {
  var site = ge('f-site') ? ge('f-site').value : '';
  var qs = KULANZ_BY_BRAND[(SITE_BRAND[site] || 'VW')] || [];
  var a = {};
  qs.forEach(function (q) { var r = gr(q.name); if (r) a[q.name] = r; });
  return a;
}
function gbsContexteFormulaire() {
  return { date_or: gv('date_or'), date_mec: gv('date_mec'), km: gv('kilometrage') };
}
function gbsResultatFormulaire() {
  var site = ge('f-site') ? ge('f-site').value : '';
  var a = gbsReponsesFormulaire();
  return gbsCalcul(gbsOnglet(site, a.gbs_marque), a, gbsContexteFormulaire());
}
function gbsAuMoinsUneReponse(a) { for (var k in a) if (a[k]) return true; return false; }

// ── Affichage du point 3 Kulanz ─────────────────────────────────────
function gbsRadios(q) {
  var h = '<div class="radio-g gbs-radios' + (q.liste ? ' gbs-liste' : '') + '">';
  q.opts.forEach(function (o) {
    h += '<label class="r-item"><input type="radio" name="' + q.name + '" value="' + o + '" onchange="gbsChange(this)"> ' + esc(gbsLib(o)) + '</label>';
  });
  return h + '</div>';
}
// « 4a. Un code… » → pastille « 4a » + texte (pour les présentations A / B)
function gbsLabelHtml(l) {
  var m = String(l || '').match(/^(\d+[a-z]?)\.\s*(.*)$/);
  return m ? '<span class="gbs-n">' + esc(m[1]) + '</span><span class="gbs-lt">' + esc(m[2]) + '</span>' : '<span class="gbs-lt">' + esc(l) + '</span>';
}
function gbsQuestionHtml(q, onglet) {
  var cls = 'field gbs-q' + (q.horsGbs ? ' gbs-hors' : '') + (q.parent ? ' gbs-enfant' : '');
  var h = '<div class="' + cls + '" id="gbs-q-' + q.name + '" data-onglets="' + (q.onglets || '') + '">'
    + '<label>' + gbsLabelHtml(q.label) + (q.horsGbs && q.name !== 'gbs_marque' ? ' <span class="gbs-tag">hors outil GBS</span>' : '') + '</label>'
    + gbsRadios(q)
    + '<div class="knok-item" id="knok-item-' + q.name + '" style="display:none;margin-top:8px"></div>'
    + '</div>';
  if (q.name === 'tpi') {
    h += '<div id="tpi-num-field" class="field" style="display:none;margin-top:-4px">'
      + '<label>Numéro de TPI</label><input type="text" name="num_tpi" placeholder="TPI-2025-0042"></div>';
  }
  return h;
}

renderKulanzForm = function (site) {
  var zone = ge('kulanz-questions');
  if (!zone) return;
  // Garder les réponses déjà données (ex. retour Kulanz ↔ CCR, même marque)
  var avant = {};
  [].forEach.call(zone.querySelectorAll('input[type=radio]:checked'), function (r) { avant[r.name] = r.value; });
  var tpiNum = gv('num_tpi');

  var brand = SITE_BRAND[site] || 'VW';
  var qs = KULANZ_BY_BRAND[brand] || KULANZ_BY_BRAND.VW;
  var title = ge('kulanz-title');
  if (title) title.textContent = 'Vérifications KULANZ / CIG — ' + brand;

  var h = '<div id="entretien-banner" class="info-box" style="display:none;background:var(--amber-soft);border:1px solid var(--amber-line);color:var(--amber);margin-bottom:14px;font-weight:600">'
    + '⚠️ Sous réserve que l\'entretien soit à jour.</div>'
    + '<div class="gbs-intro">Questions de l\'<strong>outil GBS 1971</strong> (v' + GBS_VERSION + ') — le résultat Kulanz / CIG se calcule en direct en bas de la section.'
    + ' La <strong>date de mise en circulation</strong> (point 1) sert à calculer l\'âge du véhicule.</div>';
  h += '<div class="kq-barre"><div class="kq-prog" id="kq-prog"></div>'
    + '<div class="kq-choix" id="kq-choix"' + (G.test ? '' : ' style="display:none"') + '>Présentation : '
    + '<button type="button" data-v="a" onclick="kqPresentation(\'a\')">A · Cartes</button>'
    + '<button type="button" data-v="b" onclick="kqPresentation(\'b\')">B · Liste</button>'
    + '<button type="button" data-v="0" onclick="kqPresentation(\'0\')">Actuelle</button></div></div>';
  h += '<div class="kq-qs">';
  qs.forEach(function (q) { h += gbsQuestionHtml(q); });
  h += '</div><div class="gbs-age" id="gbs-age"></div>';
  zone.innerHTML = h;
  kqPresentation();

  for (var n in avant) {
    var r = zone.querySelector('input[name="' + n + '"][value="' + avant[n] + '"]');
    if (r) r.checked = true;
  }
  if (tpiNum) sv('num_tpi', tpiNum);
  gbsMajAffichage();
  if (typeof updateEntretienBanner === 'function') updateEntretienBanner();
  var alertZone = ge('kulanz-nok-alert');
  if (alertZone) { alertZone.classList.remove('show'); alertZone.innerHTML = ''; }
};

// Sous-questions : « Non concerné » automatique quand la question parente ne s'applique pas
function gbsMajAffichage() {
  var zone = ge('kulanz-questions'); if (!zone) return;
  var site = ge('f-site') ? ge('f-site').value : '';
  var qs = KULANZ_BY_BRAND[SITE_BRAND[site] || 'VW'] || [];
  qs.forEach(function (q) {
    if (!q.parent) return;
    var bloc = ge('gbs-q-' + q.name); if (!bloc) return;
    var p = gr(q.parent);
    var nc = zone.querySelector('input[name="' + q.name + '"][value="NC"]');
    if (p === q.ncSi) {
      if (nc) nc.checked = true;
      bloc.style.display = 'none';
    } else {
      bloc.style.display = '';
      if (nc && nc.checked && p) nc.checked = false;   // la question s'applique : il faut répondre
      // « Non concerné » reste possible seulement si l'outil l'autorise (pas quand le parent est répondu)
      var lblNc = nc && nc.parentNode; if (lblNc) lblNc.style.display = p ? 'none' : '';
    }
  });
  var tf = ge('tpi-num-field'); if (tf) tf.style.display = gr('tpi') === 'OUI' ? 'block' : 'none';
  kqProgression();
}
// ── Présentation du questionnaire (propositions A / B, choix enregistré sur le poste) ──
function kqPresentation(v) {
  var zone = ge('kulanz-questions'); if (!zone) return;
  try {
    if (v) localStorage.setItem('gea_kq', v);
    v = localStorage.getItem('gea_kq') || (G.test ? 'a' : '0');
  } catch (e) { v = v || '0'; }
  zone.classList.toggle('kq-a', v === 'a'); zone.classList.toggle('kq-b', v === 'b');
  [].forEach.call(zone.querySelectorAll('#kq-choix button'), function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); });
}
function kqProgression() {
  var zone = ge('kulanz-questions'), el = ge('kq-prog'); if (!zone || !el) return;
  var tot = 0, ok = 0;
  [].forEach.call(zone.querySelectorAll('.gbs-q'), function (b) {
    if (b.style.display === 'none') return;
    tot++;
    var rep = !!b.querySelector('input[type=radio]:checked');
    b.classList.toggle('kq-ok', rep);
    if (rep) ok++;
  });
  el.innerHTML = '<span class="kq-prog-t">' + ok + ' / ' + tot + ' réponses</span><span class="kq-prog-b"><i style="width:' + (tot ? Math.round(ok * 100 / tot) : 0) + '%"></i></span>';
  el.classList.toggle('fini', tot > 0 && ok === tot);
}

function gbsChange(el) {
  gbsMajAffichage();
  if (typeof saveDraft === 'function') saveDraft();
  checkKulanzNok();
}
// Le TPI de l'ancienne version utilisait toggleTpiField : on garde la fonction compatible
toggleTpiField = function (show) { var f = ge('tpi-num-field'); if (f) f.style.display = show ? 'block' : 'none'; };

// ── Résultat en direct (bloc sous les questions) ────────────────────
// Firebase n'enregistre pas les listes vides (motifs: [] disparaît) : on
// remet des valeurs par défaut avant tout affichage d'un résultat relu.
function gbsNormRes(r) {
  r = r || {};
  var cols = (r.cols && typeof r.cols === 'object') ? Object.keys(r.cols).map(function (k) { return r.cols[k]; }) : [];
  return { onglet: r.onglet || '', etat: r.etat || 'ok', age: r.age, ageMax: r.ageMax, opteven: !!r.opteven, etudeCCR: !!r.etudeCCR,
    incoherences: [].concat(r.incoherences || []), manquantes: [].concat(r.manquantes || []),
    cols: cols.filter(Boolean).map(function (c) { return { nom: c.nom || '', res: String(c.res || '—'), motifs: [].concat(c.motifs || []) }; }) };
}
function gbsResultatHtml(r, compact) {
  r = gbsNormRes(r);
  var h = '<div class="gbs-res' + (compact ? ' gbs-compact' : '') + '">'
    + '<div class="gbs-res-t">Résultat outil GBS 1971 — ' + esc(r.onglet) + (r.age !== null && r.age !== undefined ? ' · véhicule de ' + String(r.age).replace('.', ',') + ' an(s)' : '') + '</div>';
  if (r.etat === 'incomplet') {
    h += '<div class="gbs-msg gbs-msg-w">Merci de répondre à toutes les questions (' + r.manquantes.length + ' manquante' + (r.manquantes.length > 1 ? 's' : '') + ')'
      + (compact ? '' : ' : ' + esc(r.manquantes.slice(0, 4).join(' · ')) + (r.manquantes.length > 4 ? '…' : '')) + '</div>';
  } else if (r.etat === 'incoherent') {
    h += '<div class="gbs-msg gbs-msg-ko">Incohérence de saisie — merci de corriger :<ul>'
      + r.incoherences.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
  } else {
    h += '<div class="gbs-cols">';
    r.cols.forEach(function (c) {
      var ok = c.res.indexOf('OUI') === 0, sauf = / sauf /.test(c.res);
      h += '<div class="gbs-col ' + (ok ? (sauf ? 'sauf' : 'ok') : 'ko') + '"><div class="gbs-col-n">' + esc(c.nom) + '</div>'
        + '<div class="gbs-col-r">' + esc(c.res) + '</div>'
        + (c.motifs.length ? '<ul>' + c.motifs.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' : '')
        + '</div>';
    });
    h += '</div>';
    if (r.etudeCCR) h += '<div class="gbs-msg">Une étude commerciale via le CCR (budget France) reste envisageable.</div>';
  }
  if (r.opteven) h += '<div class="gbs-msg gbs-msg-ko">🚫 Garantie OPTEVEN visible dans ELSA : la prise en charge OPTEVEN prime, la Kulanz ne peut pas être appliquée.</div>';
  return h + '</div>';
}

checkKulanzNok = function () {
  var zone = ge('kulanz-nok-alert');
  if (!zone || !ge('kulanz-questions')) return;
  [].forEach.call(document.querySelectorAll('#kulanz-questions .knok-item'), function (el) { el.style.display = 'none'; el.innerHTML = ''; });
  var optevenVal = gr('opteven');
  if (optevenVal === 'OUI' && G._lastOpteven !== 'OUI') {
    alert('🚫 Garantie OPTEVEN détectée\n\nUne garantie OPTEVEN est visible dans ELSA.\nLa prise en charge OPTEVEN prime : la KULANZ ne peut pas être appliquée.\n\n→ Orientez le dossier vers la garantie OPTEVEN.');
  }
  G._lastOpteven = optevenVal;
  var a = gbsReponsesFormulaire();
  var r = gbsResultatFormulaire();
  var ag = ge('gbs-age');
  if (ag) ag.innerHTML = r.age === null ? '<span class="hint">Âge du véhicule : renseignez la date de l\'OR et la date de mise en circulation (point 1).</span>'
    : 'Âge du véhicule : <strong>' + String(r.age).replace('.', ',') + ' an(s)</strong> — limite ' + (r.onglet === 'AUDI' ? '70/30' : 'CIG') + ' : ' + r.ageMax + ' ans';
  if (!gbsAuMoinsUneReponse(a)) { zone.classList.remove('show'); zone.innerHTML = ''; return; }
  var html = gbsResultatHtml(r);
  if (r.etat === 'ok' && r.cols[0].res.indexOf('OUI') !== 0 && typeof BRAND_TEXTS !== 'undefined') {
    var bk = r.onglet === 'SKODA' ? 'skoda' : r.onglet === 'AUDI' ? 'audi' : (r.onglet === 'SEAT' || r.onglet === 'CUPRA') ? 'seat' : 'vw';
    var b = BRAND_TEXTS[bk];
    if (b) html += '<div class="knok-brand"><div class="knok-brand-title">' + b.title + '</div><div class="knok-brand-txt">' + b.text + '</div></div>';
  }
  zone.innerHTML = html;
  zone.classList.add('show');
};

// Points d'attention repris dans le mail, le récapitulatif et l'écran « Demande envoyée »
collectKulanzMotifs = function () {
  if (!ge('kulanz-questions')) return [];
  var a = gbsReponsesFormulaire();
  if (!gbsAuMoinsUneReponse(a)) return [];
  var r = gbsResultatFormulaire();
  var out = ['Résultat outil GBS (' + r.onglet + ') — ' + gbsResumeTexte(r)];
  if (r.etat === 'incoherent') r.incoherences.forEach(function (t) { out.push(t); });
  if (r.etudeCCR) out.push('Une étude commerciale via le CCR (budget France) reste envisageable');
  return out;
};

// ── Enregistrement : date de mise en circulation + résultat GBS ─────
(function () {
  var _snap = formSnapshot;
  formSnapshot = function () {
    var b = _snap.apply(this, arguments);
    b.date_mec = gv('date_mec') || '';
    if (b.type === 'CCR') {
      var rs = gbsResumeCCR();
      if (rs) { b.ccr_kulanz = rs; }
    } else {
      var a = gbsReponsesFormulaire();
      if (gbsAuMoinsUneReponse(a)) { var r = gbsResultatFormulaire(); b.gbs = gbsPourEnregistrer(r); b.gbs_resume = gbsResumeTexte(r); }
    }
    return b;
  };
  var _fill = fillFormFromRecord;
  fillFormFromRecord = function (b) {
    _fill.apply(this, arguments);
    if (b && b.date_mec) { sv('date_mec', b.date_mec); }
    gbsMajAffichage(); checkKulanzNok(); gbsMajResumeCCR();
  };
  var _collect = collectData;
  collectData = function () {
    var d = _collect.apply(this, arguments);
    var iKm = -1;
    d.fields.forEach(function (f, i) { if (f.l === 'Kilométrage') iKm = i; });
    if (gv('date_mec')) d.fields.splice(iKm + 1, 0, { l: 'Date de mise en circulation', v: gv('date_mec') });
    if (d.type === 'Kulanz') {
      // Libellés des choix (« Particulier » au lieu de « PART »), et résultat de l'outil
      var lib = {}; (KULANZ_BY_BRAND[SITE_BRAND[d.site] || 'VW'] || []).forEach(function (q) { lib[q.label] = 1; });
      d.fields.forEach(function (f) { if (lib[f.l] && f.v) f.v = gbsLib(f.v); });
      var a = gbsReponsesFormulaire();
      if (gbsAuMoinsUneReponse(a)) d.fields.push({ l: 'Résultat outil GBS', v: gbsResumeTexte(gbsResultatFormulaire()) });
    } else {
      var rs = gbsResumeCCR();
      if (rs) d.fields.push({ l: 'Résumé Kulanz / CIG', v: rs.texte });
    }
    return d;
  };
  var _saveK = saveKulanz;
  saveKulanz = function () {
    _saveK.apply(this, arguments);
    G.kulanzData.date_mec = gv('date_mec');
    var a = gbsReponsesFormulaire();
    if (gbsAuMoinsUneReponse(a)) {
      G.kulanzData.reponses = a;
      G.kulanzData.num_tpi = gv('num_tpi');
    }
  };
  var _copy = copyKulanz;
  copyKulanz = function () {
    saveKulanz();
    var k = G.kulanzData || {};
    var rep = k.reponses, tpi = k.num_tpi;
    _copy.apply(this, arguments);
    if (k.date_mec) sv('date_mec', k.date_mec);
    // copyKulanz réaffiche les questions : on remet les réponses (le résumé CCR les utilise)
    if (rep) {
      for (var n in rep) { var r = document.querySelector('#kulanz-questions input[name="' + n + '"][value="' + rep[n] + '"]'); if (r) r.checked = true; }
      if (tpi) sv('num_tpi', tpi);
      gbsMajAffichage();
    }
    gbsMajResumeCCR();
  };
  var _setType = setType;
  setType = function (t) {
    _setType.apply(this, arguments);
    if (t === 'C') gbsMajResumeCCR();
  };
})();
function gbsPourEnregistrer(r) {
  return { onglet: r.onglet, version: r.version, etat: r.etat, age: r.age,
    cols: gbsNormRes(r).cols };
}

// ── Point 3 CCR : résumé des réponses Kulanz / CIG ──────────────────
// Source : 1) réponses Kulanz du formulaire (copie Kulanz → CCR),
//          2) dernière demande Kulanz enregistrée pour ce châssis.
function gbsResumeCCR() {
  var site = ge('f-site') ? ge('f-site').value : '';
  var a = gbsReponsesFormulaire(), ctx = gbsContexteFormulaire(), source = 'formulaire', dem = null;
  if (!gbsAuMoinsUneReponse(a)) {
    var ch = (gv('chassis') || '').toUpperCase();
    if (ch.length !== 17) return null;
    (G.demandes || []).forEach(function (d) {
      if (d.type === 'Kulanz' && String(d.chassis || '').toUpperCase() === ch && (!dem || String(d.id) > String(dem.id))) dem = d;
    });
    if (!dem) return null;
    a = {};
    for (var k in dem) if (k.indexOf('k_') === 0 && dem[k]) a[k.slice(2)] = dem[k];
    if (!gbsAuMoinsUneReponse(a)) return null;
    site = dem.site || site;
    ctx = { date_or: dem.date_or, date_mec: dem.date_mec || gv('date_mec'), km: dem.kilometrage };
    source = 'demande';
  }
  var r = gbsCalcul(gbsOnglet(site, a.gbs_marque), a, ctx);
  var qs = KULANZ_BY_BRAND[SITE_BRAND[site] || 'VW'] || [];
  var lignes = [];
  qs.forEach(function (q) { if (a[q.name] && a[q.name] !== 'NC') lignes.push({ l: q.label, v: gbsLib(a[q.name]) }); });
  var ref = dem ? ('Kulanz du ' + (dem.date || '') + (dem.or ? ' — OR ' + dem.or : '')) : 'Réponses de la demande Kulanz copiée';
  return { source: source, ref: ref, resultat: gbsPourEnregistrer(r), lignes: lignes,
    texte: gbsResumeTexte(r) + ' — ' + ref,
    reponses: a, date_mec: ctx.date_mec || '' };   // réponses brutes : remplissage de l'outil GBS (Excel)
}
function gbsMajResumeCCR() {
  var box = ge('ccr-kulanz-resume'); if (!box) return;
  var rs = gbsResumeCCR();
  if (!rs) {
    box.innerHTML = '<div class="gbs-vide">Aucune réponse Kulanz / CIG trouvée pour ce châssis. Faites d\'abord la demande Kulanz, '
      + 'puis utilisez « Copier vers une demande CCR ➜ » : le résumé s\'affichera ici.</div>';
    return;
  }
  var r = rs.resultat;
  var h = '<div class="gbs-resume-t">📋 Résumé Kulanz / CIG <span>— ' + esc(rs.ref) + '</span></div>'
    + gbsResultatHtml({ onglet: r.onglet, etat: r.etat, cols: r.cols, age: r.age, incoherences: [], manquantes: [], etudeCCR: false }, true)
    + '<details class="gbs-det"><summary>Voir les ' + (rs.lignes = rs.lignes || []).length + ' réponses</summary>'
    + rs.lignes.map(function (x) { return '<div class="gbs-l"><span>' + esc(x.l) + '</span><strong>' + esc(x.v) + '</strong></div>'; }).join('')
    + '</details>';
  box.innerHTML = h;
  var kd = document.querySelector('[name="kulanz_done"][value="OUI"]'); if (kd && !gr('kulanz_done')) kd.checked = true;
}
document.addEventListener('input', function (e) {
  if (!e.target || !e.target.closest || !e.target.closest('#mainForm')) return;
  var n = e.target.name;
  if (n === 'date_or' || n === 'date_mec' || n === 'kilometrage') checkKulanzNok();
  if (n === 'chassis' && ge('f-type') && ge('f-type').value === 'CCR') gbsMajResumeCCR();
});

// ── Fiche TeamGarantie : réponses (nouvelles + anciennes questions) ─
function gbsLignesDemande(d) {
  var qs = (KULANZ_BY_BRAND[SITE_BRAND[d.site] || 'VW'] || []).slice();
  var vus = {}; qs.forEach(function (q) { vus[q.name] = 1; });
  // Anciennes demandes : questions de l'ancienne version
  var anc = KULANZ_ANCIEN[SITE_BRAND[d.site] || 'VW'] || [];
  anc.forEach(function (q) { if (!vus[q.name] && d['k_' + q.name]) { qs.push(q); vus[q.name] = 1; } });
  var out = [];
  qs.forEach(function (q) {
    var val = d['k_' + q.name];
    if (!val || val === 'NC') return;
    out.push({ l: q.label, v: gbsLib(val), nok: !!(q.nok && val === q.nok) });
  });
  return out;
}
