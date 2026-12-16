/* =============================================================
   Commentaires techniciens — réception et impression
   Les commentaires arrivent de l'app mobile dans la Realtime
   Database, sous le nœud commentaires_tech_test en mode test et
   commentaires_tech en production. La clé de chaque enregistrement
   est le n° d'OR : un ré-envoi depuis l'atelier met à jour la même
   fiche au lieu d'en créer une seconde.
   ============================================================= */

function nomNoeudCommentaires() { return G.test ? 'commentaires_tech_test' : 'commentaires_tech'; }

var CT = { liste: [], courant: null, listening: false, filtre: '' };

/* ---------- écoute temps réel ------------------------------- */
function startListenerCommentaires() {
  if (CT.listening || !db) return;
  CT.listening = true;
  db.ref(nomNoeudCommentaires()).on('value', function(snap) {
    CT.liste = [];
    snap.forEach(function(c) {
      var v = c.val() || {};
      v._cle = c.key;
      CT.liste.push(v);
    });
    CT.liste.sort(function(a, b) {
      return String(b.envoyeLe || '') > String(a.envoyeLe || '') ? 1 : -1;
    });
    majPastilleCommentaires();
    if (ge('page-commentaires') && ge('page-commentaires').classList.contains('active')) renderCommentaires();
  }, function(err) {
    console.warn('Commentaires : lecture refusée', err);
  });
}

function majPastilleCommentaires() {
  var el = ge('tab-commentaires-cnt');
  if (el) el.textContent = CT.liste.length ? '(' + CT.liste.length + ')' : '';
}

/* ---------- liste ------------------------------------------- */
function filtreCommentaires() {
  CT.filtre = (ge('ct-search') ? ge('ct-search').value : '').trim().toLowerCase();
  renderCommentaires();
}

// filtre par site : liste déroulante avec le nombre de dossiers de chaque site
function ctSiteSelect() {
  var n = {}; CT.liste.forEach(function(c) { var k = c.site || ''; n[k] = (n[k] || 0) + 1; });
  var autres = Object.keys(n).filter(function(k) { return k && SITES.indexOf(k) < 0; });
  return '<select id="ct-site" class="ct-site" onchange="CT.site=this.value;renderCommentaires()">'
    + '<option value="">Tous les sites (' + CT.liste.length + ')</option>'
    + SITES.concat(autres).map(function(st) {
        return '<option value="' + esc(st) + '"' + (CT.site === st ? ' selected' : '') + '>' + esc(st) + ' (' + (n[st] || 0) + ')</option>';
      }).join('')
    + '</select>';
}
function commentairesFiltres() {
  var l = CT.site ? CT.liste.filter(function(c) { return (c.site || '') === CT.site; }) : CT.liste;
  if (!CT.filtre) return l;
  return l.filter(function(c) {
    return [c.or, c.vin, c.technicien, c.site, c.codeFab, c.cause]
      .join(' ').toLowerCase().indexOf(CT.filtre) >= 0;
  });
}

function renderCommentaires() {
  var box = ge('ct-liste');
  if (!box) return;
  [].forEach.call(document.querySelectorAll('.ct-site-w'), function(w) { w.innerHTML = ctSiteSelect(); });
  var l = commentairesFiltres();
  if (!l.length) {
    box.innerHTML = '<div style="padding:40px 20px;text-align:center;color:var(--muted)">'
      + (CT.liste.length ? (CT.site && !CT.filtre ? 'Aucun commentaire pour le site ' + esc(CT.site) + '.' : 'Aucun commentaire ne correspond à cette recherche.')
                         : 'Aucun commentaire technicien reçu pour le moment.')
      + '</div>';
    return;
  }
  box.innerHTML = l.map(function(c, i) {
    var d = c.envoyeLe ? new Date(c.envoyeLe) : null;
    return '<button class="ct-row" data-ct="' + i + '">'
      + '<div class="ct-or">' + esc(c.or || c._cle) + '</div>'
      + '<div class="ct-mid"><b>' + esc(c.vin || '—') + '</b>'
      + '<span>' + esc(c.technicien || '—') + (c.site ? ' · ' + esc(c.site) : '') + '</span></div>'
      + '<div class="ct-plainte">' + (c.plainte ? esc(ctCourt(c.plainte, 140)) : '<span class="ct-vide">—</span>') + '</div>'
      + '<div class="ct-cause">' + esc((c.cause || '').slice(0, 90)) + partiesPastilles(c) + '</div>'
      + '<div class="ct-date">' + (d ? d.toLocaleDateString('fr-FR') + '<br><span>'
          + d.toLocaleTimeString('fr-FR', {hour:'2-digit',minute:'2-digit'}) + '</span>' : '—') + '</div>'
      + '</button>';
  }).join('');
  [].forEach.call(box.querySelectorAll('[data-ct]'), function(b) {
    b.onclick = function() { ouvrirCommentaire(l[+b.dataset.ct]); };
  });
}

/* ---------- trois parties : diagnostic, travaux, contrôle final ----
   Chaque partie est enregistrée à part (souvent par une personne et
   un téléphone différents), toujours sous le même n° d'OR.        */
var CT_PARTIES = [
  { k: 'diag', n: 1, t: 'Diagnostic',           sig: 'Tech', role: 'technicien',  qui: 'Technicien' },
  { k: 'trav', n: 2, t: 'Travaux / Réparation', sig: 'Meca', role: 'mecanicien',  qui: 'Mécanicien' },
  { k: 'ctrl', n: 3, t: 'Contrôle final',       sig: 'Chef', role: 'chefAtelier', qui: 'Chef d\'atelier' }
];
function ctDate(iso) {
  var d = new Date(iso); if (isNaN(d)) return '';
  return d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
}
// « Partie 1 — Diagnostic · généré par … le … »
function ctTitrePartie(c, P) {
  var i = partieInfo(c, P.k);
  return (P.n > 1 ? '</div>' : '') + '<div class="ct-zone ct-z-' + P.k + '" id="ct-zone-' + P.k + '">'
    + '<button type="button" class="ct-haut" onclick="ctAllerPartie()" title="Revenir en haut de la fiche">↑ Haut</button>'
    + '<div class="ct-ph">Partie ' + P.n + ' — ' + P.t
    + (i ? '<span class="ct-ph-par">généré par ' + esc(i.par || '—') + (i.ini ? ' (' + esc(i.ini) + ')' : '')
           + ' le ' + ctDate(i.le) + (i.modifPar ? ' · modifié par ' + esc(i.modifPar) + ' (TeamGarantie)' + (i.modifLe ? ' le ' + ctDate(i.modifLe) : '') : '') + '</span>'
         : '<span class="ct-ph-par ct-vide">pas encore enregistrée</span>') + '</div>';
}
// nom + initiales (site) ou signature manuscrite (application)
function ctSignature(c, P) {
  var nom = c['sig' + P.sig + 'Nom'] || (partieInfo(c, P.k) || {}).par || '';
  var ini = c['sig' + P.sig + 'Ini'] || (partieInfo(c, P.k) || {}).ini || '';
  var img = (c.signatures || {})[P.role] || '';
  if (!nom && !ini && !img) return ligne(P.qui + ' — nom et signature', '');
  return ligne(P.qui + ' — nom et signature',
    esc(nom) + (ini ? ' &nbsp;·&nbsp; initiales <b>' + esc(ini) + '</b>' : '')
    + (img ? '<br><img src="' + img + '" alt="signature" class="ct-sig-img">' : ''));
}
// lien vers l'application atelier, ouverte sur ce dossier (partie suivante)
function ctLienAtelier(c) {
  var u = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '') + 'atelier/';
  var suiv = CT_PARTIES.filter(function(P) { return !partieInfo(c, P.k); })[0];
  return u + '?or=' + encodeURIComponent(c.or || c._cle || '') + (suiv ? '&p=' + suiv.n : '');
}
function ctQR(c) {
  if (typeof qrcode !== 'function' || !(c.or || c._cle)) return '';
  try {
    var q = qrcode(0, 'M'); q.addData(ctLienAtelier(c)); q.make();
    return q.createSvgTag({ cellSize: 3, margin: 2, scalable: true });
  } catch (e) { return ''; }
}
// texte raccourci au mot près
function ctCourt(t, n) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  return t.slice(0, n).replace(/\s+\S*$/, '') + '…';
}
function partieInfo(c, k) {
  var p = c.parties && c.parties[k];
  if (p && p.le) return p;
  // ancien format (avant les 3 parties) : une seule personne pour tout le dossier
  if (!c.parties && c.envoyeLe) return { par: c.technicien || '', le: c.envoyeLe };
  return null;
}
// une ligne par partie : « Diagnostic effectué par X (XX) le 16/12/2026 à 08:16 »
var CT_FAIT = { diag: 'Diagnostic effectué', trav: 'Travaux effectués', ctrl: 'Contrôle final effectué' };
function partiesPastilles(c) {
  return '<div class="ct-pp">' + CT_PARTIES.map(function(P) {
    var i = partieInfo(c, P.k), d = i ? new Date(i.le) : null;
    if (!i) return '<span class="ct-z-' + P.k + '">' + P.n + ' ' + P.t + ' — à faire</span>';
    return '<span class="ct-z-' + P.k + ' ok">✔ ' + CT_FAIT[P.k] + ' par <b>' + esc(i.par || '—') + (i.ini ? ' (' + esc(i.ini) + ')' : '') + '</b>'
      + (isNaN(d) ? '' : ' le ' + d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}))
      + (i.modifPar ? ' · modifié par ' + esc(i.modifPar) + ' (TeamGarantie)' + (i.modifLe ? ' le ' + ctDate(i.modifLe) : '') : '') + '</span>';
  }).join('') + '</div>';
}
function partiesBloc(c) {
  return '<div class="ct-parties">' + CT_PARTIES.map(function(P) {
    var i = partieInfo(c, P.k), d = i ? new Date(i.le) : null;
    return '<div class="ct-partie ct-z-' + P.k + (i ? ' ok' : '') + '">'
      + '<b>' + P.n + '. ' + P.t + '</b>'
      + (i ? '<span>' + esc(i.par || '—') + (i.ini ? ' (' + esc(i.ini) + ')' : '') + ' · ' + d.toLocaleDateString('fr-FR') + ' '
             + d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}) + '</span>'
           : '<span class="ct-vide">pas encore enregistrée</span>')
      + '<div class="ct-p-btns">'
      + '<button type="button" class="ct-aller" onclick="ctAllerPartie(\'' + P.k + '\')" title="Aller à la partie ' + P.t + ' dans la fiche">Voir ↓</button>'
      + '<button type="button" class="ct-modif" data-ctmod="' + P.n + '" onclick="ctModifierPartie(' + P.n + ')" title="Ouvrir la partie ' + P.t + ' dans le formulaire">✏ ' + (i ? 'Modifier' : 'Remplir') + '</button>'
      + '</div></div>';
  }).join('') + '</div>';
}
// fait défiler la fiche jusqu'à la partie choisie (et retour en haut)
function ctAllerPartie(k) {
  var z = document.getElementById(k ? 'ct-zone-' + k : 'ct-haut');
  if (z) z.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
// ouvre la partie n du dossier en modification
//  - poste atelier (Technicien) : dans le formulaire du site
//  - TeamGarantie : dans le même formulaire, en mode « modification »
function ctModifierPartie(n) {
  var c = CT.courant; if (!c) return;
  var or = c.or || c._cle;
  if (typeof G !== 'undefined' && G.role === 'tech' && typeof techChargerDossier === 'function') {
    if (typeof techFormEntame === 'function' && techFormEntame()
        && !confirm('Le formulaire en cours sera remplacé par le dossier OR ' + or + '.\nPour le garder, annulez puis cliquez « Enregistrer le brouillon ».')) return;
    fermerCommentaire();
    techChargerDossier(or, n);
    return;
  }
  if (typeof G !== 'undefined' && G.role === 'team' && typeof techEditionTeam === 'function') {
    fermerCommentaire();
    techEditionTeam(or, n);
    return;
  }
  var u = ctLienAtelier(c).replace(/&p=\d+/, '') + '&p=' + n;
  var w = window.open(u, '_blank');
  if (!w) toast('⚠ Autorisez les fenêtres pop-up pour ouvrir l\'app atelier');
}

/* ---------- extrait : 300 à 500 caractères -------------------
   Plainte + codes défaut + valeurs + plan de contrôle + cause +
   éléments déposés + travaux. Au-delà de 500 caractères, la
   rubrique la plus longue est raccourcie, mot par mot.          */
function extraitCommentaire(c) {
  function net(s) { return String(s || '').replace(/\s*\n+\s*/g, ' ; ').replace(/\s+/g, ' ').trim().replace(/[\s.;,]+$/, ''); }
  var codes = (c.codes || []).filter(function(x) { return x && (x.c || x.l); })
    .map(function(x) { return net(x.c) + (x.l ? ' (' + net(x.l) + ')' : ''); }).join(', ');
  var plan = c.planLance === 'oui' ? 'lancé' + (c.planAbouti === 'oui' ? ', abouti' : c.planAbouti === 'non' ? ', non abouti' : '')
           : c.planLance === 'non' ? 'non lancé' : '';
  var parts = [
    ['Plainte client', net(c.plainte)],
    ['Codes défaut', codes || 'aucun défaut mémorisé'],
    ['Valeurs', net(c.valeurs)],
    ['Plan de contrôle', plan],
    ['Cause', net(c.cause) + (c.refPiece ? ' (réf. ' + net(c.refPiece) + ')' : '')],
    ['Éléments déposés', net(c.deposes)],
    ['Travaux', net(c.travaux)]
  ].filter(function(x) { return x[1]; });
  function texte() {
    var t = parts.map(function(x) { return x[0] + ' : ' + x[1]; }).join('. ');
    return /…$/.test(t) ? t : t + '.';
  }
  var t = texte(), garde = 0;
  while (t.length > 500 && garde++ < 60) {
    var l = parts.reduce(function(a, b) { return b[1].length > a[1].length ? b : a; });
    var cible = Math.max(30, l[1].length - (t.length - 500) - 1);
    l[1] = l[1].slice(0, cible).replace(/\s+\S*$/, '').replace(/[ ,;.]+$/, '') + '…';
    t = texte();
  }
  return t.length > 500 ? t.slice(0, 499) + '…' : t;
}
function extraitBloc(c) {
  var e = extraitCommentaire(c), n = e.length;
  return '<div class="ct-extrait"><div class="ct-ext-h"><b>Extrait du dossier</b>'
    + '<span class="' + (n < 300 ? 'court' : '') + '">' + n + ' caractères'
    + (n < 300 ? ' — court : dossier peu détaillé' : '') + '</span>'
    + '<button type="button" class="btn btn-sm" onclick="copierExtrait()">📋 Copier</button></div>'
    + '<textarea id="ct-extrait" rows="5" readonly>' + esc(e) + '</textarea></div>';
}
function copierExtrait() {
  var t = ge('ct-extrait'); if (!t) return;
  var ok = function() { toast('✓ Extrait copié'); };
  if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(ok, function() { t.select(); document.execCommand('copy'); ok(); });
  else { t.select(); document.execCommand('copy'); ok(); }
}

/* ---------- fiche détaillée --------------------------------- */
function ouvrirCommentaire(c) {
  CT.courant = c;
  var m = ge('ct-modal');
  ge('ct-modal-titre').textContent = 'OR ' + (c.or || c._cle);
  ge('ct-modal-corps').innerHTML = ficheHTML(c);
  m.style.display = 'flex';
}
function fermerCommentaire() { ge('ct-modal').style.display = 'none'; CT.courant = null; }

// cases OUI / NON / N/A (les anciens dossiers ont true / false)
function triV(v) { return v === true ? 'oui' : (v === 'oui' || v === 'non' || v === 'na') ? v : ''; }
function ouiNon(v) {
  if (v === 'na') return '<span class="ct-na">N/A</span>';
  if (v === 'oui' || v === true)  return '<span class="ct-oui">OUI</span>';
  if (v === 'non' || v === false) return '<span class="ct-non">NON</span>';
  return '<span class="ct-vide">non renseigné</span>';
}
function ligne(lbl, val) {
  return '<div class="ct-l"><span class="ct-lb">' + lbl + '</span><span class="ct-lv">'
    + (val || '<span class="ct-vide">—</span>') + '</span></div>';
}
function bloc(txt) {
  return txt ? '<div class="ct-txt">' + esc(txt).replace(/\n/g, '<br>') + '</div>'
             : '<div class="ct-txt ct-vide">Non renseigné</div>';
}
function etape(n, titre, corps) {
  return '<div class="ct-etape"><div class="ct-eh"><span class="ct-en">' + n + '</span>'
    + titre + '</div>' + corps + '</div>';
}

function ficheHTML(c) {
  var codes = (c.codes || []).filter(function(x) { return x && (x.c || x.l); });
  var ops = ['adaptation','purge','codage','etalonnage'].filter(function(k) { return triV(c[k]) === 'oui'; })
    .map(function(k) { return k.charAt(0).toUpperCase() + k.slice(1) + (c[k+'Txt'] ? ' : ' + esc(c[k+'Txt']) : ''); });

  var qr = ctQR(c), suiv = CT_PARTIES.filter(function(P) { return !partieInfo(c, P.k); })[0];
  return '<div class="ct-head-w" id="ct-haut"><div class="ct-head">'
      + ligne('N° OR', '<b class="ct-or-g">' + esc(c.or) + '</b>') + ligne('N° de châssis', esc(c.vin))
      + ligne('Technicien', esc(c.technicien)) + ligne('Site', esc(c.site))
    + '</div>'
    + (qr ? '<a class="ct-qr" href="' + esc(ctLienAtelier(c)) + '" target="_blank" rel="noopener" title="Ouvrir ce dossier dans l\'application atelier">'
        + qr + '<span>' + (suiv ? 'Scanner pour reprendre :<br><b>' + suiv.t + '</b>' : 'Scanner pour<br>ouvrir le dossier') + '</span></a>' : '')
    + '</div>'
    + partiesBloc(c)
    + extraitBloc(c)

    + ctTitrePartie(c, CT_PARTIES[0])

    + etape(1, 'Plainte client',
        bloc(c.plainte)
        + ligne('Défaut constaté et reproduit', ouiNon(c.reproduit))
        + ligne('Conditions d\'apparition',
            esc([(c.conditions || []).join(' · '), c.conditionsTxt].filter(Boolean).join(' — '))))

    + etape(2, 'Contrôles préalables à toute dépose',
        ligne('Vidéo du défaut réalisée', ouiNon(c.videoDefaut))
        + ligne('Protocole effectué', ouiNon(c.protocole))
        + ligne('Contrôle du TD1 via ODIS', ouiNon(c.td1))
        + ligne('Recherche TPI / action technique', ouiNon(c.tpi) + (c.tpiNum ? ' &nbsp; n° ' + esc(c.tpiNum) : '')))

    + etape(3, 'Relevé du système de diagnostic',
        (codes.length
          ? '<table class="ct-tab"><tr><th>Code</th><th>Description</th></tr>'
            + codes.map(function(x) { return '<tr><td>' + esc(x.c) + '</td><td>' + esc(x.l) + '</td></tr>'; }).join('')
            + '</table>'
          : '<div class="ct-txt ct-vide">Aucun défaut mémorisé</div>')
        + '<div class="ct-sl">Valeurs mesurées</div>' + bloc(c.valeurs))

    + etape(4, 'Recherche de panne et contrôles effectués',
        ligne('Plan de contrôle lancé', ouiNon(c.planLance))
        + ligne('Plan de contrôle abouti', ouiNon(c.planAbouti))
        + (c.causes ? '<div class="ct-sl">Si le plan de contrôle n\'aboutit pas — causes écartées et motifs</div>' + bloc(c.causes) : '')
        + '<div class="ct-sl">Description de la recherche de panne</div>' + bloc(c.tests))

    + etape(5, 'Cause du défaut retenue',
        bloc(c.cause)
        + ligne('Référence pièce', esc(c.refPiece))
        + ligne('Nature', esc((c.nature || []).join(', ')))
        + ligne('Constat visuel', esc((c.constat || []).join(', ')))
        + ligne('Vidéo de la pièce', ouiNon(c.videoPiece))
        + ligne('Contrôle DG Ideal', ouiNon(c.dgIdeal) + (c.dgIdealNum ? ' &nbsp; n° ' + esc(c.dgIdealNum) : ''))
        + ctSignature(c, CT_PARTIES[0]))

    + ctTitrePartie(c, CT_PARTIES[1])
    + etape(6, 'Travaux de réparation effectués',
        '<div class="ct-sl">Éléments déposés</div>' + bloc(c.deposes)
        + ligne('Opérations complémentaires', ops.length ? ops.join('<br>') : '')
        + '<div class="ct-sl">Description détaillée</div>' + bloc(c.travaux)
        + ligne('Vidéo CàD de la pièce d\'origine (causant le défaut)', ouiNon(c.videoCad)))

    + etape(7, 'Contrôles consécutifs à la réparation',
        ligne('Défaut non reproductible', ouiNon(c.ctrlDefaut))
        + ligne('Mémoire effacée puis relue', ouiNon(c.ctrlMemoire))
        + ligne('Essai routier', ouiNon(c.ctrlEssai))
        + ligne('Calibrage ADAS / géométrie : rapport joint', ouiNon(c.adasSO && triV(c.ctrlAdas) !== 'oui' ? 'na' : c.ctrlAdas))
        + ctSignature(c, CT_PARTIES[1]))

    + ctTitrePartie(c, CT_PARTIES[2])
    + etape(8, 'Contrôle final — clôture du dossier',
        ligne('OR complet', ouiNon(c.cOr))
        + ligne('Protocole en statut « Terminé »', ouiNon(c.cProto))
        + ligne('TPI imprimée et jointe', ouiNon(c.cTpi))
        + ligne('Vidéo de la pièce', ouiNon(c.cVideoPiece))
        + ligne('Vidéos et CàD sur ServiceCam', ouiNon(c.cServiceCam))
        + ligne('Pièce restituée au magasin', ouiNon(c.cMagasin))
        + ligne('<b>Code fabricant</b>', '<b>' + esc(c.codeFab) + '</b>')
        + ctSignature(c, CT_PARTIES[2]))
    + '</div>';
}

/* ---------- impression au format de la feuille papier -------- */
function imprimerCommentaire() {
  var c = CT.courant;
  if (!c) return;
  imprimerFeuille(c);
}
// Feuille A4 du commentaire technicien. w : fenêtre déjà ouverte (ouverte au clic pour éviter le blocage pop-up)
function imprimerFeuille(c, w) {
  w = w || window.open('', '_blank', 'width=900,height=1000');
  if (!w) { toast('⚠ Autorisez les fenêtres pop-up pour imprimer'); return; }
  w.document.open();
  w.document.write(feuilleA4(c));
  w.document.close();
  w.focus();
  setTimeout(function() { w.print(); }, 350);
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

function feuilleA4(c) {
  var codes = [0,1,2].map(function(i) { return (c.codes && c.codes[i]) || {c:'',l:''}; });
  var ops = [['Adaptation','adaptation'],['Purge','purge'],['Codage','codage'],['Étalonnage','etalonnage']]
    .map(function(o) {
      return '<div class="po"><b style="width:68px;flex:none">' + o[0] + '</b>' + ptri(c[o[1]]) + '<span class="pv" style="flex:1">'
        + esc(c[o[1]+'Txt'] || '') + '</span></div>';
    }).join('');
  var sig = c.signatures || {};
  var dt = c.envoyeLe ? new Date(c.envoyeLe).toLocaleDateString('fr-FR') : '';

  return '<!doctype html><html lang="fr"><head><meta charset="utf-8">'
  + '<title>Commentaire technicien — OR ' + esc(c.or) + '</title><style>'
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

  + '<div class="pg"><div class="ph1"><div style="flex:1">'
  + '<div class="psub">Grand Est Automobiles</div><h1>COMMENTAIRE TECHNICIEN</h1>'
  + '<div style="font-size:9.5px;color:#55503F">Document à joindre à tout dossier Garantie · Kulanz · CCR</div></div>'
  + '<div style="width:410px;display:flex;flex-direction:column;gap:7px">'
  + '<div style="display:flex;align-items:flex-end;gap:8px"><span class="psub">N° OR</span>'
  + '<span class="pul" style="width:110px">' + esc(c.or) + '</span><span class="psub">Technicien</span>'
  + '<span class="pul" style="flex:1">' + esc(c.technicien) + '</span></div>'
  + '<div style="display:flex;align-items:flex-end;gap:8px"><span class="psub">N° de châssis</span>'
  + pvin(c.vin, 'flex:1;min-height:20px;font-size:13px;letter-spacing:.12em') + '</div></div></div>'
  + '<div class="pband" style="display:flex;gap:10px"><span style="flex:1">Document à renseigner au fur et à mesure de l\'intervention. Toute rubrique non renseignée rend le dossier irrecevable.</span>'
  + (dt ? '<span style="font-weight:400;opacity:.8">Saisi le ' + dt + '</span>' : '') + '</div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">1</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Plainte client</div>'
  + '<div class="phelp">Reprendre les termes employés par le client. Exemple : « claquement à froid, roue avant droite ».</div>' + pw(c.plainte, 2)
  + '<div class="prow" style="margin-top:4px;border-bottom:none"><span style="font-weight:700">Défaut constaté et reproduit</span>'
  + '<span style="flex:1;border-bottom:1.5px dashed #8E897D;margin:0 8px 4px"></span>'
  + pyn(c.reproduit) + '</div><div class="phelp">Conditions d\'apparition : température moteur, vitesse, conditions climatiques, sollicitation particulière.</div>'
  + pw([(c.conditions||[]).join(' · '), c.conditionsTxt].filter(Boolean).join(' — '), 1) + '</div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">2</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Contrôles préalables à toute dépose</div>'
  + '<div class="phelp">Opérations à réaliser véhicule complet, avant toute dépose. Rubriques obligatoires.</div>'
  + '<div style="display:flex;gap:5px">'
  + pli(c.videoDefaut, 'Vidéo du défaut réalisée<span class="pss">n° de châssis visible, plaque masquée</span>', 'pchk', 'flex:1', 1)
  + pli(c.protocole, 'Protocole effectué', 'pchk', 'flex:1', 1) + '</div>'
  + '<div style="display:flex;gap:5px">'
  + pli(c.td1, 'Contrôle du TD1 via ODIS', 'pchk', 'flex:1', 1)
  + pli(c.tpi, 'Recherche TPI / action technique', 'pchk', 'flex:1') + '</div>'
  + '<div class="prow" style="border-bottom:none"><span class="pl5" style="width:auto;flex:none">N° TPI / ACTION TECHNIQUE</span>'
  + '<span class="pv" style="flex:1;min-height:17px">' + esc(c.tpiNum||'') + '</span></div>'
  + '</div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">3</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Relevé du système de diagnostic</div>'
  + '<div class="phelp">Relevé effectué sous ODIS préalablement à toute intervention. Reproduire les codes à l\'identique.</div>'
  + '<div class="plb">CODES DÉFAUT MÉMORISÉS <span class="pex">— à défaut, mentionner « aucun défaut mémorisé »</span></div>'
  + '<div style="border:1.5px solid #141413;padding:0 8px">'
  + codes.map(function(x, i) {
      return '<div class="pr"><span class="pn">' + (i+1) + '</span><span class="pf">Code</span>'
        + '<span class="pv" style="width:120px">' + esc(x.c) + '</span><span class="pf">Description</span>'
        + '<span class="pv" style="flex:1">' + esc(x.l) + '</span></div>'; }).join('')
  + '</div><div class="plb">VALEURS MESURÉES ET BLOCS DE VALEURS <span class="pex">— ex. : tension d\'alimentation, résistance mesurée, pression</span></div>' + pw(c.valeurs, 2) + '</div></div>'

  + '<div class="pstp" style="flex:1"><div class="prail"><div class="pnum">4</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Recherche de panne et contrôles effectués</div>'
  + '<div class="prow" style="margin:3px 0"><span style="flex:none;font-weight:700;width:152px">Plan de contrôle lancé</span>'
  + pyn(c.planLance) + '<span style="flex:none;font-weight:700;width:152px">Plan de contrôle abouti</span>' + pyn(c.planAbouti) + '</div>'
  + '<div class="plb">SI LE PLAN DE CONTRÔLE N\'ABOUTIT PAS <span class="pex">— causes envisagées et motifs de leur exclusion</span></div>'
  + pw(c.causes, 2)
  + '<div class="plb">DESCRIPTION DE LA RECHERCHE DE PANNE <span class="pex">— un contrôle par ligne : élément contrôlé, valeur relevée, valeur de consigne</span></div>'
  + pw(c.tests, 4) + '</div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">5</div></div><div class="pbod">'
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
  + '</div></div>'
  + '<div style="display:flex;align-items:center;padding-left:57px;font-size:9.5px;font-weight:700;color:#55503F">'
  + '<span style="flex:1">Étapes 1 à 5 — travaux de réparation et contrôles au verso.</span><span style="font-size:20px;color:#141413">⟶</span></div></div>'

  + '<div class="pg"><div style="display:flex;align-items:center;gap:10px;border-bottom:3px solid #141413;padding-bottom:6px">'
  + '<h1 style="font-size:14px;letter-spacing:.04em">COMMENTAIRE TECHNICIEN — VERSO</h1>'
  + '<div style="margin-left:auto;display:flex;gap:7px;align-items:flex-end">'
  + '<span class="psub">N° OR</span><span class="pul" style="width:88px">' + esc(c.or) + '</span>'
  + '<span class="psub">Châssis</span>' + pvin(c.vin, 'width:200px;letter-spacing:.08em') + '</div></div>'

  + '<div class="pstp" style="flex:1"><div class="prail"><div class="pnum">6</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Travaux de réparation effectués</div>'
  + '<div class="phelp">Décrire le cheminement de la réparation dans l\'ordre chronologique des opérations.</div>'
  + '<div class="plb" style="margin-top:0">ÉLÉMENTS DÉPOSÉS <span class="pex">— ex. : dépose filtre à air → tuyau d\'admission → boîtier papillon → …</span></div>' + pw(c.deposes, 2)
  + '<div class="plb">OPÉRATIONS COMPLÉMENTAIRES <span class="pex">— cocher et préciser</span></div>'
  + '<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:5px">' + ops + '</div>'
  + '<div class="plb">DESCRIPTION DÉTAILLÉE DES TRAVAUX <span class="pex">— cheminement complet, dans l\'ordre des opérations</span></div>'
  + '<div class="pw" style="flex:1">' + (c.travaux ? esc(c.travaux).replace(/\n/g,'<br>') : '') + '</div>'
  + pli(c.videoCad, 'Vidéo CàD de la pièce d\'origine (causant le défaut)', 'pchk', 'margin:5px 0 0', 1) + '</div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">7</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Contrôles consécutifs à la réparation</div>'
  + '<div class="phelp">Ces contrôles attestent de la résolution du défaut. Leur absence entraîne le rejet du dossier.</div><div>'
  + pli(c.ctrlDefaut, 'Défaut non reproductible dans les conditions d\'apparition relevées à l\'étape 1', 0, 0, 1)
  + pli(c.ctrlMemoire, 'Mémoire de défauts effacée puis relue : aucun code présent', 0, 0, 1)
  + pli(c.ctrlEssai, 'Essai routier effectué', 0, 0, 1)
  + pli(c.adasSO && triV(c.ctrlAdas) !== 'oui' ? 'na' : c.ctrlAdas,
      'Calibrage des aides à la conduite et/ou géométrie au banc : rapport joint au dossier, avec le n° de châssis <span style="font-weight:400">(N/A = sans objet)</span>', 'pchk', 'border-width:2.5px')
  + '</div></div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum k">8</div></div><div class="pbod">'
  + '<div style="display:flex;align-items:center;gap:10px;background:#141413;color:#fff;padding:6px 10px">'
  + '<span style="font-size:13px;font-weight:800;letter-spacing:.08em">CLÔTURE DU DOSSIER</span>'
  + '<span style="margin-left:auto;font-size:9px;font-weight:700;text-align:right">La clôture de l\'OR est subordonnée<br>au visa du chef d\'atelier</span></div>'
  + '<div style="border:2px solid #141413;border-top:none;padding:7px 10px;display:flex;gap:14px"><div style="flex:1">'
  + '<div style="display:flex;gap:14px">'
  + '<div style="flex:1;font-size:11px;font-weight:700">'
  + pli(c.cOr, 'OR complet', 'pcl', 0, 1) + pli(c.cProto, 'Protocole « Terminé »', 'pcl', 0, 1) + pli(c.cTpi, 'TPI imprimée et jointe', 'pcl') + '</div>'
  + '<div style="flex:1;font-size:11px;font-weight:700">'
  + pli(c.cVideoPiece, 'Vidéo de la pièce', 'pcl') + pli(c.cServiceCam, 'Vidéos et CàD sur ServiceCam', 'pcl') + pli(c.cMagasin, 'Pièce restituée au magasin', 'pcl') + '</div></div>'
  + '<div style="border-top:1px solid #D5D1C8;padding-top:7px;margin-top:7px;display:flex;align-items:center;gap:9px">'
  + '<span class="pl5">CODE FABRICANT</span>' + bx(!!c.codeFab) + '<span class="pul" style="flex:1">' + esc(c.codeFab) + '</span></div></div>'
  + '<div style="width:108px;flex:none;border:1.5px dashed #141413;display:flex;align-items:center;'
  + 'justify-content:center;text-align:center;font-size:8.5px;font-weight:700;color:#55503F">TAMPON<br>MAGASIN</div>'
  + '</div></div></div>'

  + '<div style="display:flex;gap:7px;padding-left:57px">'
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
