/* =============================================================
   Feuille A4 « Commentaire technicien » — recto / verso
   Partagée par le site (impression, feuille vierge) et par
   l'application atelier (aperçu et impression PDF) : la même
   feuille partout, pour les 3 types de dossier :
   - standard      : diagnostic complet (étapes 1 à 8)
   - TPI           : évaluation de la TPI, puis mise à jour ou réparation
   - action rappel : problème constaté, travaux additionnels
   Autonome : aucune dépendance (fonctionne hors ligne dans l'app).
   feuilleA4(c) → document HTML complet.
   ============================================================= */
(function () {
  'use strict';
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function triV(v) { return v === true ? 'oui' : (v === 'oui' || v === 'non' || v === 'na') ? v : ''; }
  function tpiMaj(t) { return t === 'maj' || t === 'mr'; }
  function tpiRep(t) { return t === 'rep' || t === 'mr'; }
  function typeFeuille(d) {
    d = d || {};
    return triV(d.tpi) === 'oui' ? 'tpi' : triV(d.rappel) === 'oui' ? 'rappel' : 'std';
  }
  var CT_ETAPES = {
    std:    { diag: [1, 2, 3, 4, 5],  trav: [6, 7],    ctrl: [8] },
    tpi:    { diag: [1, 2, 'T'],      trav: ['TT', 7], ctrl: [8] },
    rappel: { diag: [1, 2, 'A'],      trav: ['W', 7],  ctrl: [8] }
  };
  var CT_PARTIES = [
    { k: 'diag', n: 1, t: 'Diagnostic',           sig: 'Tech', role: 'technicien',  qui: 'Technicien' },
    { k: 'trav', n: 2, t: 'Travaux / Réparation', sig: 'Meca', role: 'mecanicien',  qui: 'Mécanicien' },
    { k: 'ctrl', n: 3, t: 'Contrôle final',       sig: 'Chef', role: 'chefAtelier', qui: 'Chef d\'atelier' }
  ];
  function partieInfo(c, k) {
    var p = c.parties && c.parties[k];
    if (p && p.le) return p;
    if (!c.parties && c.envoyeLe) return { par: c.technicien || '', le: c.envoyeLe };
    return null;
  }

  // n° de châssis : sur la feuille vierge, 17 cases (3 + 6 + 8) pour l'écrire à la main
  function pvin(v, st) {
    if (v) return '<span class="pul" style="' + st + '">' + esc(v) + '</span>';
    var h = '';
    for (var i = 0; i < 17; i++) h += '<span class="pvc' + (i === 3 || i === 9 ? ' pvg' : '') + '"></span>';
    return '<span class="pvin">' + h + '</span>';
  }
  function bx(on) { return '<span class="pbx">' + (on ? '✕' : '') + '</span>'; }
  function ptri(v, oblig) {
    var t = triV(v);
    return '<span class="ptri">' + bx(t === 'oui') + '<i>OUI</i>' + bx(t === 'non') + '<i>NON</i>'
      + (oblig ? '' : bx(t === 'na') + '<i>N/A</i>') + '</span>';
  }
  // rubriques obligatoires : OUI ou NON seulement
  var CT_OBLIG = ['videoCad','videoDefaut','protocole','td1','ctrlDefaut','ctrlMemoire','ctrlEssai','cOr','cProto'];
  // une ligne : texte à gauche, OUI / NON / N/A à droite
  function pli(v, txt, cls, st, oblig) {
    return '<div class="' + (cls || 'pchk') + ' ptr"' + (st ? ' style="' + st + '"' : '') + '><span class="ptxt">' + txt + '</span>' + ptri(v, oblig) + '</div>';
  }
  function pyn(v) { return bx(v === 'oui' || v === true) + '<span class="pl">OUI</span>'
                         + bx(v === 'non' || v === false) + '<span class="pl">NON</span>'; }
  function psel(sel, all) {
    return all.map(function(o) { return bx((sel || []).indexOf(o) >= 0) + '<span class="pl">' + o + '</span>'; }).join('');
  }
  function pw(txt, n) {
    return '<div class="pw" style="min-height:' + (n * 22 + 4) + 'px">'
      + (txt ? esc(txt).replace(/\n/g, '<br>') : '') + '</div>';
  }

  function pLettre(n) { n = +n || 1; return n >= 1 && n <= 26 ? String.fromCharCode(64 + n) : String(n); }
  function feuilleA4(c) {
    var codes = [0,1,2].map(function(i) { return (c.codes && c.codes[i]) || {c:'',l:''}; });
    var ops = [['Adaptation','adaptation'],['Purge','purge'],['Codage','codage'],['Étalonnage','etalonnage']]
      .map(function(o) {
        return '<div class="po"><b style="width:68px;flex:none">' + o[0] + '</b>' + ptri(c[o[1]]) + '<span class="pv" style="flex:1">'
          + esc(c[o[1]+'Txt'] || '') + '</span></div>';
      }).join('');
    var sig = c.signatures || {};
    var dt = c.envoyeLe ? new Date(c.envoyeLe).toLocaleDateString('fr-FR') : '';


    var T = typeFeuille(c), N = {}, ordre = CT_ETAPES[T];
    ordre.diag.concat(ordre.trav, ordre.ctrl).forEach(function(e, i) { N['e' + e] = i + 1; });
    var ptxt = function(lbl, ex, v, n, flex) {
      return '<div class="plb">' + lbl + (ex ? ' <span class="pex">— ' + ex + '</span>' : '') + '</div>'
        + (flex ? '<div class="pw" style="flex:1;min-height:' + (n * 22 + 4) + 'px">' + (v ? esc(v).replace(/\n/g, '<br>') : '') + '</div>' : pw(v, n));
    };
    var prow = function(lbl, v) {
      return '<div class="prow"><span class="pl5">' + lbl + '</span><span class="pv" style="flex:1">' + esc(v || '') + '</span></div>';
    };
    var pstp = function(e, titre, corps, flex, pipe) {
      return '<div class="pstp"' + (flex ? ' style="flex:1"' : '') + '><div class="prail"><div class="pnum">' + N['e' + e] + '</div>'
        + (pipe ? '<div class="ppipe"></div>' : '') + '</div><div class="pbod">'
        + '<div class="pti">' + titre + '</div>' + corps + '</div></div>';
    };
    var S1 = '<div class="pstp"><div class="prail"><div class="pnum">' + N.e1 + '</div><div class="ppipe"></div></div><div class="pbod">'
    + '<div class="pti">Plainte client</div>'
    + '<div class="phelp">Reprendre les termes employés par le client. Exemple : « claquement à froid, roue avant droite ».</div>' + pw(c.plainte, 2)
    + '<div class="prow" style="margin-top:4px;border-bottom:none"><span style="font-weight:700">Défaut constaté et reproduit</span>'
    + '<span style="flex:1;border-bottom:1.5px dashed #8E897D;margin:0 8px 4px"></span>'
    + pyn(c.reproduit) + '</div><div class="phelp">Conditions d\'apparition : température moteur, vitesse, conditions climatiques, sollicitation particulière.</div>'
    + pw([(c.conditions||[]).join(' · '), c.conditionsTxt].filter(Boolean).join(' — '), 1) + '</div></div>';
    var S2 = '<div class="pstp"><div class="prail"><div class="pnum">' + N.e2 + '</div><div class="ppipe"></div></div><div class="pbod">'
    + '<div class="pti">Contrôles préalables à toute dépose</div>'
    + '<div class="phelp">Opérations à réaliser véhicule complet, avant toute dépose. Rubriques obligatoires.</div>'
    + '<div style="display:flex;gap:5px">'
    + pli(c.videoDefaut, 'Vidéo du défaut réalisée<span class="pss">n° de châssis visible, plaque masquée</span>', 'pchk', 'flex:1', 1)
    + pli(c.protocole, 'Protocole effectué', 'pchk', 'flex:1', 1) + '</div>'
    + '<div style="display:flex;gap:5px">'
    + pli(c.td1, 'Contrôle du TD1 via ODIS', 'pchk', 'flex:1', 1)
    + pli(c.tpi, 'TPI — recherche TPI / action technique', 'pchk', 'flex:1') + '</div>'
    + (T === 'rappel' ? pli(c.rappel, 'Action rappel — travaux additionnels suite à l\'action', 'pchk', 0) : '')
    + '<div class="prow" style="border-bottom:none"><span class="pl5" style="width:auto;flex:none">N° TPI / ACTION TECHNIQUE</span>'
    + '<span class="pv" style="flex:1;min-height:17px">' + esc(c.tpiNum||'') + '</span></div>'
    + '<div class="prow" style="border-bottom:none"><span class="pl5" style="width:auto;flex:none">DRT / IOAR</span>' + pyn(c.drt)
    + '<span class="pf">N°</span><span class="pv" style="flex:1;min-height:17px">' + esc(c.drtNum||'') + '</span></div>'
    + '</div></div>';
    var S345 = '<div class="pstp"><div class="prail"><div class="pnum">' + N.e3 + '</div><div class="ppipe"></div></div><div class="pbod">'
    + '<div class="pti">Relevé du système de diagnostic</div>'
    + '<div class="phelp">Relevé effectué sous ODIS préalablement à toute intervention. Reproduire les codes à l\'identique.</div>'
    + '<div class="plb">CODES DÉFAUT MÉMORISÉS <span class="pex">— à défaut, mentionner « aucun défaut mémorisé »</span></div>'
    + '<div style="border:1.5px solid #141413;padding:0 8px">'
    + codes.map(function(x, i) {
        return '<div class="pr"><span class="pn">' + (i+1) + '</span><span class="pf">Code</span>'
          + '<span class="pv" style="width:120px">' + esc(x.c) + '</span><span class="pf">Description</span>'
          + '<span class="pv" style="flex:1">' + esc(x.l) + '</span></div>'; }).join('')
    + '</div><div class="plb">VALEURS MESURÉES ET BLOCS DE VALEURS <span class="pex">— ex. : tension d\'alimentation, résistance mesurée, pression</span></div>' + pw(c.valeurs, 2) + '</div></div>'

    + '<div class="pstp" style="flex:1"><div class="prail"><div class="pnum">' + N.e4 + '</div><div class="ppipe"></div></div><div class="pbod">'
    + '<div class="pti">Recherche de panne et contrôles effectués</div>'
    + '<div class="prow" style="margin:3px 0"><span style="flex:none;font-weight:700;width:152px">Plan de contrôle lancé</span>'
    + pyn(c.planLance) + '<span style="flex:none;font-weight:700;width:152px">Plan de contrôle abouti</span>' + pyn(c.planAbouti) + '</div>'
    + '<div class="plb">SI LE PLAN DE CONTRÔLE N\'ABOUTIT PAS <span class="pex">— causes envisagées et motifs de leur exclusion</span></div>'
    + pw(c.causes, 2)
    + '<div class="plb">DESCRIPTION DE LA RECHERCHE DE PANNE <span class="pex">— un contrôle par ligne : élément contrôlé, valeur relevée, valeur de consigne</span></div>'
    + pw(c.tests, 3) + '</div></div>'

    + '<div class="pstp"><div class="prail"><div class="pnum">' + N.e5 + '</div></div><div class="pbod">'
    + '<div class="pti">Cause du défaut retenue</div>'
    + '<div class="phelp">Désigner l\'organe en cause et la nature de l\'avarie. Exemple : « compresseur de climatisation grippé, jeu axial en bout d\'arbre ».</div>' + pw(c.cause, 3)
    + '<div class="prow" style="margin-top:4px"><span class="pl5">RÉFÉRENCE PIÈCE</span>'
    + '<span class="pv" style="flex:1">' + esc(c.refPiece) + '</span></div>'
    + '<div class="prow"><span class="pl5">NATURE</span><span style="flex:1">'
    + psel(c.nature, ['Électrique','Mécanique','Liée à l\'entretien']) + '</span>'
    + '<span class="pl" style="margin-right:4px">Vidéo de la pièce</span>' + ptri(c.videoPiece) + '</div>'
    + '<div class="prow"><span class="pl5">CONSTAT VISUEL</span><span style="flex:1">'
    + psel(c.constat, ['Fuite','Écoulement','Rupture','Usure','Néant']) + '</span></div>'
    + '<div class="prow" style="border-bottom:none"><span class="pl5">CONTRÔLE DG IDEAL</span>' + ptri(c.dgIdeal)
    + '<span class="pf">N°</span><span class="pv" style="flex:1">' + esc(c.dgIdealNum||'') + '</span></div>'
    + '</div></div>';
    var S6 = '<div class="pstp" style="flex:1"><div class="prail"><div class="pnum">' + N.e6 + '</div><div class="ppipe"></div></div><div class="pbod">'
    + '<div class="pti">Travaux de réparation effectués</div>'
    + '<div class="phelp">Décrire le cheminement de la réparation dans l\'ordre chronologique des opérations.</div>'
    + '<div class="plb" style="margin-top:0">ÉLÉMENTS DÉPOSÉS <span class="pex">— ex. : dépose filtre à air → tuyau d\'admission → boîtier papillon → …</span></div>' + pw(c.deposes, 2)
    + '<div class="plb">OPÉRATIONS COMPLÉMENTAIRES <span class="pex">— cocher et préciser</span></div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:5px">' + ops + '</div>'
    + '<div class="plb">DESCRIPTION DÉTAILLÉE DES TRAVAUX <span class="pex">— cheminement complet, dans l\'ordre des opérations</span></div>'
    + '<div class="pw" style="flex:1">' + (c.travaux ? esc(c.travaux).replace(/\n/g,'<br>') : '') + '</div>'
    + pli(c.videoCad, 'Vidéo CàD de la pièce d\'origine (causant le défaut)', 'pchk', 'margin:5px 0 0', 1) + '</div></div>';
    var S7 = '<div class="pstp"><div class="prail"><div class="pnum">' + N.e7 + '</div><div class="ppipe"></div></div><div class="pbod">'
    + '<div class="pti">Contrôles consécutifs à la réparation</div>'
    + '<div class="phelp">Ces contrôles attestent de la résolution du défaut. Leur absence entraîne le rejet du dossier.</div><div>'
    + pli(c.ctrlDefaut, 'Défaut non reproductible dans les conditions d\'apparition relevées à l\'étape 1', 0, 0, 1)
    + pli(c.ctrlMemoire, 'Mémoire de défauts effacée puis relue : aucun code présent', 0, 0, 1)
    + pli(c.ctrlEssai, 'Essai routier effectué &nbsp; <span style="font-weight:400">km initial</span> <span class="pv" style="display:inline-block;width:86px">' + esc(c.kmInitial||'') + '</span>'
        + ' <span style="font-weight:400">km final</span> <span class="pv" style="display:inline-block;width:86px">' + esc(c.kmFinal||'') + '</span>', 0, 0, 1)
    + pli(c.adasSO && triV(c.ctrlAdas) !== 'oui' ? 'na' : c.ctrlAdas,
        'Calibrage des aides à la conduite et/ou géométrie au banc : rapport joint au dossier, avec le n° de châssis <span style="font-weight:400">(N/A = sans objet)</span>', 'pchk', 'border-width:2.5px')
    + '<div style="margin-top:6px;display:flex;align-items:center;gap:9px">'
    + '<span class="pl5">CODE FABRICANT</span>' + bx(!!c.codeFab) + '<span class="pul" style="flex:1;max-width:220px">' + esc(c.codeFab) + '</span></div>'
    + '</div></div></div>';
    var S8 = '<div class="pstp"><div class="prail"><div class="pnum k">' + N.e8 + '</div></div><div class="pbod">'
    + '<div style="display:flex;align-items:center;gap:10px;background:#141413;color:#fff;padding:6px 10px">'
    + '<span style="font-size:13px;font-weight:800;letter-spacing:.08em">CLÔTURE DU DOSSIER</span>'
    + '<span style="margin-left:auto;font-size:9px;font-weight:700;text-align:right">La clôture de l\'OR est subordonnée<br>au visa du chef d\'atelier</span></div>'
    + '<div style="border:2px solid #141413;border-top:none;padding:7px 10px;display:flex;gap:14px"><div style="flex:1">'
    + '<div style="display:flex;gap:14px">'
    + '<div style="flex:1;font-size:11px;font-weight:700">'
    + pli(c.cOr, 'OR complet', 'pcl', 0, 1) + pli(c.cProto, 'Protocole « Terminé »', 'pcl', 0, 1) + pli(c.cTpi, 'TPI imprimée et jointe', 'pcl') + '</div>'
    + '<div style="flex:1;font-size:11px;font-weight:700">'
    + pli(c.cVideoPiece, 'Vidéo de la pièce', 'pcl') + pli(c.cServiceCam, 'Vidéos et CàD sur ServiceCam', 'pcl') + pli(c.cMagasin, 'Pièce restituée au magasin', 'pcl') + '</div></div>'
    + '</div>'
    + '<div style="width:108px;flex:none;border:1.5px dashed #141413;display:flex;align-items:center;'
    + 'justify-content:center;text-align:center;font-size:8.5px;font-weight:700;color:#55503F">TAMPON<br>MAGASIN</div>'
    + '</div></div></div>';
    var opsTxt = '<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:5px">' + ops + '</div>';
    var codesTab = '<div style="border:1.5px solid #141413;padding:0 8px">'
      + codes.map(function(x, i) {
          return '<div class="pr"><span class="pn">' + (i+1) + '</span><span class="pf">Code</span>'
            + '<span class="pv" style="width:120px">' + esc(x.c) + '</span><span class="pf">Description</span>'
            + '<span class="pv" style="flex:1">' + esc(x.l) + '</span></div>'; }).join('') + '</div>';
    var ST = pstp('T', 'Évaluation de la TPI',
        '<div class="phelp">La TPI doit correspondre à la plainte client et s\'appliquer au véhicule selon sa description.</div>'
        + prow('N° DE TPI', c.tpiNum)
        + '<div class="prow"><span style="flex:1;font-weight:700">La plainte client a été constatée</span>' + pyn(c.tpiConstate) + '</div>'
        + '<div class="prow"><span style="flex:1;font-weight:700">La TPI est applicable selon sa description</span>' + pyn(c.tpiApplicable) + '</div>'
        + '<div class="prow" style="border-bottom:none"><span style="flex:1;font-weight:700">La TPI est de type</span>'
        + bx(tpiMaj(c.tpiType)) + '<span class="pl">MISE À JOUR → ' + N.eTT + '.1</span>' + bx(tpiRep(c.tpiType)) + '<span class="pl">RÉPARATION → ' + N.eTT + '.2</span></div>'
        + ptxt('OBSERVATIONS', 'facultatif', '', 4, 1), 1, 0);
    var STT = pstp('TT', 'Travaux TPI',
        '<div class="plb" style="margin-top:2px">' + bx(tpiMaj(c.tpiType)) + ' ' + N.eTT + '.1 — MISE À JOUR</div>'
        + '<div style="border:1.5px solid #141413;padding:2px 8px;margin-bottom:4px">'
        + prow('CODE SVM', c.svm) + prow('VERSION CALCULATEUR', c.versionAvant)
        + '<div class="prow" style="border-bottom:none"><span class="pl5">NOUVELLE VERSION</span><span class="pv" style="flex:1">' + esc(c.versionApres || '') + '</span></div></div>'
        + '<div class="plb">' + bx(tpiRep(c.tpiType)) + ' ' + N.eTT + '.2 — RÉPARATION</div>'
        + '<div class="plb" style="margin-top:0">CODES DÉFAUT <span class="pex">— si applicable</span></div>' + codesTab
        + ptxt('ÉLÉMENTS DÉPOSÉS', 'ex. : dépose filtre à air → tuyau d\'admission → …', tpiRep(c.tpiType) ? c.deposes : '', 2)
        + ptxt('DESCRIPTION DES TRAVAUX', 'cheminement complet, dans l\'ordre des opérations', tpiRep(c.tpiType) ? c.travaux : '', 3, 1)
        + '<div class="plb">OPÉRATIONS COMPLÉMENTAIRES <span class="pex">— cocher et préciser</span></div>' + opsTxt, 1, 1);
    var SA = pstp('A', 'Action rappel — problème constaté',
        '<div class="phelp">Travaux additionnels suite à l\'action rappel : décrire le problème constaté.</div>'
        + ptxt('PROBLÈME CONSTATÉ', 'texte libre', c.rappelProbleme, 6, 1), 1, 0);
    var SW = pstp('W', 'Travaux additionnels suite à l\'action rappel',
        ptxt('DESCRIPTION DES TRAVAUX', 'texte libre', c.travaux, 6, 1), 1, 1);
    var PAGE1 = '<div class="pg"><div class="ph1"><div style="flex:1">'
    + '<div class="psub">Grand Est Automobiles</div><h1>COMMENTAIRE TECHNICIEN</h1>'
    + '<div style="font-size:9.5px;color:#55503F">Document à joindre à tout dossier Garantie · Kulanz · CCR</div></div>'
    + '<div style="width:410px;display:flex;flex-direction:column;gap:7px">'
    + '<div style="display:flex;align-items:flex-end;gap:8px"><span class="psub">N° OR</span>'
    + '<span class="pul" style="width:110px">' + esc(c.or) + '</span>'
    + (+c.plainteN > 0 ? '<span class="psub">Plainte</span><span class="pul" style="width:26px;text-align:center">' + pLettre(c.plainteN) + '</span>' : '')
    + '<span class="psub">Technicien</span>'
    + '<span class="pul" style="flex:1">' + esc(c.technicien) + '</span></div>'
    + '<div style="display:flex;align-items:flex-end;gap:8px"><span class="psub">N° de châssis</span>'
    + pvin(c.vin, 'flex:1;min-height:20px;font-size:13px;letter-spacing:.12em') + '</div></div></div>'
    + '<div class="pband" style="display:flex;gap:10px"><span style="flex:1">Document à renseigner au fur et à mesure de l\'intervention. Toute rubrique non renseignée rend le dossier irrecevable.</span>'
    + (dt ? '<span style="font-weight:400;opacity:.8">Saisi le ' + dt + '</span>' : '') + '</div>'
      + S1 + S2 + (T === 'tpi' ? ST : T === 'rappel' ? SA : S345)
      + '<div style="display:flex;align-items:center;padding-left:57px;font-size:9.5px;font-weight:700;color:#55503F">'
    + '<span style="flex:1">' + (T === 'std' ? 'Étapes 1 à 5' : 'Étapes 1 à 3') + ' — travaux et contrôles au verso.</span><span style="font-size:20px;color:#141413">⟶</span></div></div>';
    var PAGE2 = '<div class="pg"><div style="display:flex;align-items:center;gap:10px;border-bottom:3px solid #141413;padding-bottom:6px">'
    + '<h1 style="font-size:14px;letter-spacing:.04em">COMMENTAIRE TECHNICIEN — VERSO</h1>'
    + '<div style="margin-left:auto;display:flex;gap:7px;align-items:flex-end">'
    + '<span class="psub">N° OR</span><span class="pul" style="width:88px">' + esc(c.or) + '</span>'
    + (+c.plainteN > 0 ? '<span class="psub">Plainte</span><span class="pul" style="width:22px;text-align:center">' + pLettre(c.plainteN) + '</span>' : '')
    + '<span class="psub">Châssis</span>' + pvin(c.vin, 'width:200px;letter-spacing:.08em') + '</div></div>'
      + (T === 'tpi' ? STT : T === 'rappel' ? SW : S6) + S7 + S8;
    return '<!doctype html><html lang="fr"><head><meta charset="utf-8">'
    + '<title>Commentaire technicien — OR ' + esc(c.or) + (+c.plainteN > 1 ? ' — plainte ' + pLettre(c.plainteN) : '') + '</title><style>'
    + '@page{size:A4;margin:0}'
    + 'body{margin:0;font:12px/1.35 Inter,system-ui,-apple-system,sans-serif;color:#141413;background:#eee}'
    + '.pg{width:794px;height:1123px;padding:28px 40px 32px;background:#fff;display:flex;flex-direction:column;'
    + 'gap:5px;margin:0 auto 16px;overflow:hidden;page-break-after:always}'
    + '.pg:last-child{page-break-after:auto;margin-bottom:0}'
    + '@media print{body{background:#fff}.pg{margin:0}}'
    + '.ph1{display:flex;align-items:flex-end;gap:12px;border-bottom:3px solid #141413;padding-bottom:6px}'
    + '.psub{font-size:9.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#6B6558;white-space:nowrap}'
    + 'h1{margin:1px 0;font-size:22px;font-weight:800;letter-spacing:-.015em}'
    + '.pul{border-bottom:1.5px solid #141413;min-height:16px;padding:0 3px;font-weight:700}'
    + '.pband{background:#141413;color:#fff;padding:4px 10px;font-size:10.5px;font-weight:700}'
    + '.pstp{display:flex;gap:11px}.prail{width:46px;display:flex;flex-direction:column;align-items:center;flex:none}'
    + '.pnum{width:34px;height:34px;border-radius:50%;background:#C2410C;color:#fff;display:flex;'
    + 'align-items:center;justify-content:center;font-size:17px;font-weight:800;flex:none}'
    + '.pnum.k{background:#141413}.ppipe{flex:1;width:3px;background:#C2410C;margin-top:4px}'
    + '.pbod{flex:1;min-width:0;display:flex;flex-direction:column}'
    + '.pti{font-size:14.5px;font-weight:800}'
    + '.plb{font-size:10px;font-weight:800;letter-spacing:.05em;margin:4px 0 2px}'
    + '.pw{border:1.5px solid #141413;padding:2px 7px;font-size:11.5px;line-height:22px;white-space:pre-wrap;'
    + 'word-break:break-word;background-image:repeating-linear-gradient(#fff 0 21px,#C4BFB4 21px 22px)}'
    + '.pbx{display:inline-block;width:15px;height:15px;border:2px solid #141413;margin-right:4px;'
    + 'vertical-align:-3px;text-align:center;font-size:12px;line-height:12px;font-weight:800}'
    + '.pl{font-size:10.5px;font-weight:700;margin-right:12px}'
    + '.pvin{display:inline-flex;gap:2px;flex:none}.pvc{width:13px;height:20px;border:1.3px solid #141413;border-radius:2px;background:#fff}.pvg{margin-left:5px}'
    + '.ptri{display:inline-flex;align-items:center;flex:none;white-space:nowrap}'
    + '.ptri .pbx{width:13px;height:13px;margin-right:2px;font-size:10px;line-height:10px;vertical-align:0}'
    + '.ptri i{font-style:normal;font-size:8.5px;font-weight:800;margin-right:7px}.ptri i:last-child{margin-right:0}'
    + '.ptr{display:flex;align-items:center;gap:8px}.ptr .ptxt{flex:1;min-width:0}'
    + '.pcl{min-height:22px;border-bottom:1px dotted #D5D1C8}'
    + '.prow{display:flex;align-items:center;gap:8px;min-height:23px;border-bottom:1px solid #D5D1C8;font-size:11px}'
    + '.pl5{font-size:10px;font-weight:800;letter-spacing:.05em;width:118px;flex:none}'
    + '.pv{border-bottom:1px dotted #8E897D;min-height:15px;font-weight:700;font-size:11px;padding:0 3px}'
    + '.pr{display:flex;align-items:center;gap:7px;height:26px;border-bottom:1px solid #C4BFB4}'
    + '.pn{width:14px;font-size:10px;font-weight:800;color:#55503F}'
    + '.pf{font-size:9.5px;font-weight:700;color:#55503F}'
    + '.po{display:flex;align-items:center;gap:8px;border:1.5px solid #141413;padding:4px 8px;margin-bottom:5px;font-size:11.5px}'
    + '.pchk{border:1.5px solid #141413;padding:5px 8px;margin-bottom:5px;font-size:11.5px;font-weight:700}'
    + '.psig{border:1.5px solid #141413;padding:5px 9px;flex:1}.psig.k{border-width:2.5px}'
    + '.psig img{height:38px;display:block}'
    + '.phelp{font-size:9.5px;color:#55503F;margin:0 0 3px}.pex{font-weight:400;letter-spacing:0;text-transform:none;color:#55503F}'
    + '.pss{font-size:8.5px;font-weight:400;color:#55503F;display:block;margin-left:19px}'
    + '.psl{display:flex;align-items:flex-end;gap:6px;font-size:9.5px;font-weight:700;color:#55503F;margin-top:6px}'
    + '.psl span.pul{flex:1;color:#141413;font-size:11px}'
    + '</style></head><body>'


    + PAGE1 + PAGE2  + '<div style="display:flex;gap:7px;padding-left:57px">'
    + CT_PARTIES.map(function(P) {
        var inf = partieInfo(c, P.k) || {}, img = sig[P.role];
        var nom = c['sig' + P.sig + 'Nom'] || inf.par || '', ini = c['sig' + P.sig + 'Ini'] || inf.ini || '';
        var dd = inf.le ? new Date(inf.le).toLocaleDateString('fr-FR') : dt;
        return '<div class="psig' + (P.k === 'ctrl' ? ' k' : '') + '"><div class="psub"' + (P.k === 'ctrl' ? ' style="color:#141413"' : '') + '>'
          + P.n + '. ' + P.t + ' — ' + P.qui + '</div>'
          + '<div class="psl">Nom <span class="pul">' + esc(nom) + '</span> Date <span class="pul" style="flex:none;width:62px">' + dd + '</span></div>'
          + '<div class="psl">Signature ' + (img ? '<img src="' + img + '" alt="" style="height:30px">'
              : ini ? '<span class="pul" style="font-weight:800;letter-spacing:.06em">' + esc(ini) + '</span>'
              : '<span class="pul" style="height:22px"></span>') + '</div></div>';
      }).join('')
    + '</div></div></body></html>';
  }

  window.feuilleA4 = feuilleA4;
  window.feuilleType = typeFeuille;
})();
