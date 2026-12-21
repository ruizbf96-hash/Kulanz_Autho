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

/* ---------- plusieurs plaintes client sur un même OR ----------
   Chaque plainte a sa propre feuille (3 parties) :
     plainte 1 → clé « OR »          (comme avant)
     plainte 2 → clé « OR_P2 », etc.                               */
var CT_PLAINTES_MAX = 12;
// plaintes nommées par lettre : 1 → A, 2 → B…
function plLettre(n) { n = +n || 1; return n >= 1 && n <= 26 ? String.fromCharCode(64 + n) : String(n); }
function cleOR(or) { return String(or || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-'); }
function cleCommentaire(or, n) { var k = cleOR(or); return k && +n > 1 ? k + '_P' + (+n) : k; }
function plainteNum(c) {
  if (c && +c.plainteN > 0) return +c.plainteN;
  var m = String((c && c._cle) || '').match(/_P(\d+)$/);
  return m ? +m[1] : 1;
}
// toutes les plaintes enregistrées pour un OR → [{ n, cle, v }]
function ctPlaintesOR(or) {
  var k = cleOR(or);
  if (!k || typeof db === 'undefined' || !db) return Promise.resolve([]);
  var l = [];
  for (var n = 1; n <= CT_PLAINTES_MAX; n++) l.push(n);
  return Promise.all(l.map(function(n) {
    var cle = cleCommentaire(k, n);
    return db.ref(nomNoeudCommentaires() + '/' + cle).once('value')
      .then(function(s) { var v = s.val(); return v ? { n: n, cle: cle, v: Object.assign({ _cle: cle }, v) } : null; })
      .catch(function() { return null; });
  })).then(function(r) { return r.filter(Boolean); });
}
// statut d'une plainte : la première partie qui reste à faire
function ctStatut(c) {
  for (var i = 0; i < CT_PARTIES.length; i++) {
    if (!partieInfo(c, CT_PARTIES[i].k)) return { k: CT_PARTIES[i].k, t: CT_PARTIES[i].t + ' à faire' };
  }
  return { k: 'ok', t: '✔ Terminé' };
}
function ctStatutHTML(c) { var s = ctStatut(c); return '<span class="ct-st ct-st-' + s.k + '">' + s.t + '</span>'; }
// « Plainte 2 » (seulement si l'OR en a plusieurs)
function ctPlaintesDe(c) {
  var k = cleOR(c.or || String(c._cle || '').replace(/_P\d+$/, ''));
  return CT.liste.filter(function(x) { return cleOR(x.or || String(x._cle || '').replace(/_P\d+$/, '')) === k; })
    .sort(function(a, b) { return plainteNum(a) - plainteNum(b); });
}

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
  var n = (typeof pjAArchiver === 'function' && typeof G !== 'undefined' && G.role === 'team') ? pjAArchiver().length : 0;
  if (el) el.textContent = (CT.liste.length ? '(' + CT.liste.length + ')' : '') + (n ? ' · 📥 ' + n : '');
  if (el) el.title = n ? n + ' pièce(s) jointe(s) à archiver' : '';
}

/* ---------- liste ------------------------------------------- */
function filtreCommentaires() {
  CT.filtre = (ctEl('ct-search') ? ctEl('ct-search').value : '').trim().toLowerCase();
  renderCommentaires();
}

// filtre par site : liste déroulante avec le nombre de dossiers de chaque site
function ctSiteSelect() {
  var n = {}; CT.liste.forEach(function(c) { var k = c.site || ''; n[k] = (n[k] || 0) + 1; });
  var autres = Object.keys(n).filter(function(k) { return k && SITES.indexOf(k) < 0; });
  return '<select id="ct-site" class="ct-site" onchange="CT.site=this.value;CT.pjSeul=false;renderCommentaires()">'
    + '<option value="">Tous les sites (' + CT.liste.length + ')</option>'
    + SITES.concat(autres).map(function(st) {
        return '<option value="' + esc(st) + '"' + (CT.site === st ? ' selected' : '') + '>' + esc(st) + ' (' + (n[st] || 0) + ')</option>';
      }).join('')
    + '</select>';
}
function commentairesFiltres() {
  var l = CT.site ? CT.liste.filter(function(c) { return (c.site || '') === CT.site; }) : CT.liste;
  if (CT.pjSeul) l = l.filter(ctPJEnAttente);
  if (!CT.filtre) return l;
  return l.filter(function(c) {
    return [c.or, c.vin, c.technicien, c.site, c.codeFab, c.cause]
      .join(' ').toLowerCase().indexOf(CT.filtre) >= 0;
  });
}

// la liste existe en double (onglet Commentaires tech et espace Technicien) :
// on prend celle de la page affichée
function ctEl(id) { return document.querySelector('.page.active #' + id) || ge(id); }
function renderCommentaires() {
  var box = ctEl('ct-liste');
  if (!box) return;
  [].forEach.call(document.querySelectorAll('.ct-site-w'), function(w) { w.innerHTML = ctSiteSelect(); });
  if (typeof G !== 'undefined' && G.role === 'team' && typeof renderDash === 'function') { try { renderDash(); } catch (e) { console.error('Tableau des sites', e); } }
  var l = commentairesFiltres();
  if (!l.length) {
    box.innerHTML = '<div style="padding:40px 20px;text-align:center;color:var(--muted)">'
      + (CT.liste.length ? (CT.site && !CT.filtre ? 'Aucun commentaire pour le site ' + esc(CT.site) + '.' : 'Aucun commentaire ne correspond à cette recherche.')
                         : 'Aucun commentaire technicien reçu pour le moment.')
      + '</div>';
    return;
  }
  // les plaintes d'un même OR se suivent (plainte 1, 2, 3…), l'OR le plus récent en premier
  var recent = {};
  l.forEach(function(c) { var k = cleOR(c.or || c._cle); if (!recent[k] || String(c.envoyeLe || '') > recent[k]) recent[k] = String(c.envoyeLe || ''); });
  l = l.slice().sort(function(a, b) {
    var ka = cleOR(a.or || a._cle), kb = cleOR(b.or || b._cle);
    if (ka !== kb) return recent[kb] > recent[ka] ? 1 : recent[kb] < recent[ka] ? -1 : (kb > ka ? 1 : -1);
    return plainteNum(a) - plainteNum(b);
  });
  var bandeau = ''; try { bandeau = ctPJBandeau(); } catch (e) { console.error('Bandeau pièces jointes', e); }
  var nbOR = {}; CT.liste.forEach(function(c) { var k = cleOR(c.or || c._cle); nbOR[k] = (nbOR[k] || 0) + 1; });
  box.innerHTML = l.map(function(c, i) {
   try {
    var d = c.envoyeLe ? new Date(c.envoyeLe) : null, k = cleOR(c.or || c._cle), N = plainteNum(c);
    var suite = i > 0 && cleOR(l[i - 1].or || l[i - 1]._cle) === k;
    return '<div class="ct-row' + (suite ? ' ct-row-suite' : '') + '" role="button" tabindex="0" data-ct="' + i + '">'
      + '<div class="ct-or">' + esc(c.or || c._cle)
        + ((nbOR[k] || 1) > 1 || N > 1 ? '<small class="ct-pl-n">Plainte ' + plLettre(N) + (nbOR[k] > 1 ? ' · ' + nbOR[k] + ' plaintes' : '') + '</small>' : '')
        + ctStatutHTML(c) + ctPJPastille(c) + '</div>'
      + '<div class="ct-plainte">' + (c.plainte ? esc(ctCourt(c.plainte, 140)) : '<span class="ct-vide">—</span>') + '</div>'
      + '<div class="ct-cause">' + (typeFeuille(c) !== 'std' ? '<span class="ct-type ct-type-' + typeFeuille(c) + '">' + TYPE_NOM[typeFeuille(c)] + '</span> ' : '')
          + esc(ctCourt(ctResume(c), 90)) + partiesPastilles(c) + '</div>'
      + '<div class="ct-mid"><b>' + esc(String(c.vin || '—').toUpperCase()) + '</b>'
      + '<span>' + esc(c.technicien || '—') + (c.site ? '<br>' + esc(c.site) : '') + '</span></div>'
      + '<div class="ct-date">' + (d ? d.toLocaleDateString('fr-FR') + '<br><span>'
          + d.toLocaleTimeString('fr-FR', {hour:'2-digit',minute:'2-digit'}) + '</span>' : '—')
          + (ctPeutSupprimer() ? '<button type="button" class="ct-row-suppr" data-ctx="' + i + '" title="Supprimer ce dossier">🗑 Supprimer</button>' : '') + '</div>'
      + '</div>';
   } catch (e) {
    // un dossier mal formé ne doit jamais vider toute la liste
    console.error('Commentaire illisible', c && (c._cle || c.or), e);
    return '<div class="ct-row" role="button" tabindex="0" data-ct="' + i + '"><div class="ct-or">' + esc((c && (c.or || c._cle)) || '?') + '</div>'
      + '<div class="ct-plainte"><span class="ct-vide">⚠ Affichage incomplet de ce dossier (' + esc(e && e.message || e) + ')</span></div><div></div><div class="ct-mid"><b>' + esc(String((c && c.vin) || '—').toUpperCase()) + '</b></div><div></div></div>';
   }
  }).join('');
  if (bandeau) box.insertAdjacentHTML('afterbegin', bandeau);
  [].forEach.call(box.querySelectorAll('[data-ct]'), function(b) {
    b.onclick = function(e) {
      if (e.target.closest('.ct-row-suppr')) return;
      ouvrirCommentaire(l[+b.dataset.ct]);
    };
    b.onkeydown = function(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrirCommentaire(l[+b.dataset.ct]); } };
  });
  [].forEach.call(box.querySelectorAll('[data-ctx]'), function(b) {
    b.onclick = function(e) { e.stopPropagation(); ctSupprimerDossier(l[+b.dataset.ctx]); };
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
  return u + '?or=' + encodeURIComponent(c.or || c._cle || '') + (plainteNum(c) > 1 ? '&pl=' + plainteNum(c) : '') + (suiv ? '&p=' + suiv.n : '');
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
    techChargerDossier(or, n, plainteNum(c));
    return;
  }
  if (typeof G !== 'undefined' && G.role === 'team' && typeof techEditionTeam === 'function') {
    fermerCommentaire();
    techEditionTeam(or, n, plainteNum(c));
    return;
  }
  var u = ctLienAtelier(c).replace(/&p=\d+$/, '') + '&p=' + n;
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
  var T = typeFeuille(c), drt = c.drt === 'oui' ? 'nécessaire' + (c.drtNum ? ', n° ' + net(c.drtNum) : '') : '';
  var parts = T === 'tpi' ? [
    ['Plainte client', net(c.plainte)],
    ['TPI', (net(c.tpiNum) || 'n° non renseigné')
      + (c.tpiConstate === 'oui' ? ', plainte constatée' : c.tpiConstate === 'non' ? ', plainte non constatée' : '')
      + (c.tpiApplicable === 'oui' ? ', applicable' : c.tpiApplicable === 'non' ? ', non applicable' : '')],
    ['Mise à jour', tpiMaj(c.tpiType) ? ['SVM ' + net(c.svm), net(c.versionAvant) && net(c.versionApres) ? 'version ' + net(c.versionAvant) + ' → ' + net(c.versionApres) : ''].filter(function(x) { return x && x !== 'SVM '; }).join(', ') : ''],
    ['Codes défaut', tpiRep(c.tpiType) ? codes : ''],
    ['Éléments déposés', tpiRep(c.tpiType) ? net(c.deposes) : ''],
    ['Travaux', tpiRep(c.tpiType) ? net(c.travaux) : ''],
    ['DRT / IOAR', drt]
  ] : T === 'rappel' ? [
    ['Plainte client', net(c.plainte)],
    ['Action rappel — problème constaté', net(c.rappelProbleme)],
    ['Travaux additionnels', net(c.travaux)],
    ['DRT / IOAR', drt]
  ] : [
    ['Plainte client', net(c.plainte)],
    ['Codes défaut', codes || 'aucun défaut mémorisé'],
    ['Valeurs', net(c.valeurs)],
    ['Plan de contrôle', plan],
    ['Cause', net(c.cause) + (c.refPiece ? ' (réf. ' + net(c.refPiece) + ')' : '')],
    ['Éléments déposés', net(c.deposes)],
    ['Travaux', net(c.travaux)],
    ['DRT / IOAR', drt]
  ];
  parts = parts.filter(function(x) { return x[1]; });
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
  if (typeof startListenerPJ === 'function') startListenerPJ();
  var m = ge('ct-modal');
  var N = plainteNum(c), nb = ctPlaintesDe(c).length;
  ge('ct-modal-titre').textContent = 'OR ' + (c.or || c._cle)
    + (nb > 1 || N > 1 ? ' — Plainte ' + plLettre(N) + (c.plainte ? ' : ' + ctCourt(c.plainte, 60) : '') : '');
  ge('ct-modal-corps').innerHTML = ficheHTML(c);
  m.style.display = 'flex';
}
function fermerCommentaire() { ge('ct-modal').style.display = 'none'; CT.courant = null; }

// cases OUI / NON / N/A (les anciens dossiers ont true / false)
function triV(v) { return v === true ? 'oui' : (v === 'oui' || v === 'non' || v === 'na') ? v : ''; }
// type de feuille : TPI, Action rappel ou standard (choisi à l'étape 2)
// type de TPI : mise à jour, réparation, ou les deux (certaines TPI demandent les deux)
function tpiMaj(t) { return t === 'maj' || t === 'mr'; }
function tpiRep(t) { return t === 'rep' || t === 'mr'; }
var TPI_LIB = { maj: 'Mise à jour', rep: 'Réparation', mr: 'Mise à jour + réparation' };
function typeFeuille(d) {
  d = d || {};
  return triV(d.tpi) === 'oui' ? 'tpi' : triV(d.rappel) === 'oui' ? 'rappel' : 'std';
}
var TYPE_NOM = { std: 'Standard', tpi: 'TPI', rappel: 'Action rappel' };
// résumé d'une ligne : cause retenue, ou TPI, ou problème constaté (action rappel)
function ctResume(c) {
  var T = typeFeuille(c);
  if (T === 'tpi') return 'TPI' + (c.tpiNum ? ' n° ' + c.tpiNum : '')
    + (TPI_LIB[c.tpiType] ? ' — ' + TPI_LIB[c.tpiType].toLowerCase() + (tpiMaj(c.tpiType) && c.versionApres ? ' (→ ' + c.versionApres + ')' : '') : '');
  if (T === 'rappel') return 'Action rappel' + (c.rappelProbleme ? ' — ' + String(c.rappelProbleme).replace(/\s+/g, ' ') : '');
  return c.cause || '';
}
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

// étapes de chaque type de feuille (même découpage que le formulaire)
var CT_ETAPES = {
  std:    { diag: [1, 2, 3, 4, 5],  trav: [6, 7],    ctrl: [8] },
  tpi:    { diag: [1, 2, 'T'],      trav: ['TT', 7], ctrl: [8] },
  rappel: { diag: [1, 2, 'A'],      trav: ['W', 7],  ctrl: [8] }
};
function ctNumeros(c) {
  var t = CT_ETAPES[typeFeuille(c)], seq = t.diag.concat(t.trav, t.ctrl), n = {};
  seq.forEach(function(e, i) { n[e] = i + 1; });
  return n;
}
function ficheHTML(c) {
  var T = typeFeuille(c), NUM = ctNumeros(c);
  var codes = (c.codes || []).filter(function(x) { return x && (x.c || x.l); });
  var ops = ['adaptation','purge','codage','etalonnage'].filter(function(k) { return triV(c[k]) === 'oui'; })
    .map(function(k) { return k.charAt(0).toUpperCase() + k.slice(1) + (c[k+'Txt'] ? ' : ' + esc(c[k+'Txt']) : ''); });
  var tabCodes = codes.length
    ? '<table class="ct-tab"><tr><th>Code</th><th>Description</th></tr>'
      + codes.map(function(x) { return '<tr><td>' + esc(x.c) + '</td><td>' + esc(x.l) + '</td></tr>'; }).join('')
      + '</table>'
    : '<div class="ct-txt ct-vide">Aucun défaut mémorisé</div>';
  var km = (c.kmInitial || c.kmFinal) ? ' &nbsp; ' + esc(c.kmInitial || '—') + ' km → ' + esc(c.kmFinal || '—') + ' km' : '';

  var F = {};
  F[1] = ['Plainte client',
        bloc(c.plainte)
        + ligne('Défaut constaté et reproduit', ouiNon(c.reproduit))
        + ligne('Conditions d\'apparition',
            esc([(c.conditions || []).join(' · '), c.conditionsTxt].filter(Boolean).join(' — ')))];
  F[2] = ['Contrôles préalables à toute dépose',
        ligne('Vidéo plainte client réalisée', ctVidOuiNon(c, 'defaut'))
        + ligne('Protocole effectué', ouiNon(c.protocole))
        + ligne('Contrôle du TD1 via ODIS', ouiNon(c.td1))
        + ligne('TPI — recherche TPI / action technique', ouiNon(c.tpi) + (c.tpiNum ? ' &nbsp; n° ' + esc(c.tpiNum) : ''))
        + ligne('Action rappel — travaux additionnels', ouiNon(c.rappel))
        + ligne('DRT / IOAR nécessaire', ouiNon(c.drt) + (c.drtNum ? ' &nbsp; n° ' + esc(c.drtNum) : ''))
        + ligne('Type de feuille', '<b>' + TYPE_NOM[T] + '</b>')];
  F[3] = ['Relevé du système de diagnostic', tabCodes + '<div class="ct-sl">Valeurs mesurées</div>' + bloc(c.valeurs)];
  F[4] = ['Recherche de panne et contrôles effectués',
        ligne('Plan de contrôle lancé', ouiNon(c.planLance))
        + ligne('Plan de contrôle abouti', ouiNon(c.planAbouti))
        + (c.causes ? '<div class="ct-sl">Si le plan de contrôle n\'aboutit pas — causes écartées et motifs</div>' + bloc(c.causes) : '')
        + '<div class="ct-sl">Description de la recherche de panne</div>' + bloc(c.tests)];
  F[5] = ['Cause du défaut retenue',
        bloc(c.cause)
        + ligne('Référence pièce', esc(c.refPiece))
        + ligne('Nature', esc((c.nature || []).join(', ')))
        + ligne('Constat visuel', esc((c.constat || []).join(', ')))
        + ligne('Vidéo pièce', ctVidOuiNon(c, 'piece'))
        + ligne('Contrôle DG Ideal', ouiNon(c.dgIdeal) + (c.dgIdealNum ? ' &nbsp; n° ' + esc(c.dgIdealNum) : ''))];
  F[6] = ['Travaux de réparation effectués',
        '<div class="ct-sl">Éléments déposés</div>' + bloc(c.deposes)
        + ligne('Opérations complémentaires', ops.length ? ops.join('<br>') : '')
        + '<div class="ct-sl">Description détaillée</div>' + bloc(c.travaux)
        + ligne('Vidéo CàD de la pièce d\'origine (causant le défaut)', ctVidOuiNon(c, 'cad'))];
  F[7] = ['Contrôles consécutifs à la réparation',
        ligne('Défaut non reproductible', ouiNon(c.ctrlDefaut))
        + ligne('Mémoire effacée puis relue', ouiNon(c.ctrlMemoire))
        + ligne('Essai routier', ouiNon(c.ctrlEssai) + km)
        + ligne('Calibrage ADAS / géométrie : rapport joint', ouiNon(c.adasSO && triV(c.ctrlAdas) !== 'oui' ? 'na' : c.ctrlAdas))
        + ligne('<b>Code fabricant</b>', '<b>' + esc(c.codeFab) + '</b>')];
  F[8] = ['Contrôle final — clôture du dossier',
        ligne('OR complet', ouiNon(c.cOr))
        + ligne('Protocole en statut « Terminé »', ouiNon(c.cProto))
        + ligne('TPI imprimée et jointe', ouiNon(c.cTpi))
        + ligne('Vidéo de la pièce', ouiNon(c.cVideoPiece))
        + ligne('Vidéos et CàD sur ServiceCam', ouiNon(c.cServiceCam))
        + ligne('Pièce restituée au magasin', ouiNon(c.cMagasin))];
  F.T = ['Évaluation de la TPI',
        ligne('N° de TPI', esc(c.tpiNum))
        + ligne('La plainte client a été constatée', ouiNon(c.tpiConstate))
        + ligne('La TPI est applicable selon sa description', ouiNon(c.tpiApplicable))
        + ligne('Type de TPI', TPI_LIB[c.tpiType] ? '<b>' + TPI_LIB[c.tpiType] + '</b>' : '')];
  var ttMaj = ligne('Code SVM', esc(c.svm)) + ligne('Version du calculateur concerné', esc(c.versionAvant)) + ligne('Nouvelle version', '<b>' + esc(c.versionApres) + '</b>');
  var ttRep = '<div class="ct-sl">Codes défaut</div>' + tabCodes
        + '<div class="ct-sl">Éléments déposés</div>' + bloc(c.deposes)
        + '<div class="ct-sl">Description des travaux</div>' + bloc(c.travaux)
        + ligne('Opérations complémentaires', ops.length ? ops.join('<br>') : '');
  F.TT = c.tpiType === 'mr'
    ? ['Travaux TPI — mise à jour + réparation',
        '<div class="ct-sl">1 — Mise à jour</div>' + ttMaj + '<div class="ct-sl">2 — Réparation</div>' + ttRep]
    : c.tpiType === 'maj' ? ['Travaux TPI — mise à jour', ttMaj]
    : ['Travaux TPI — réparation', ttRep];
  F.A = ['Action rappel — problème constaté', bloc(c.rappelProbleme)];
  F.W = ['Travaux additionnels suite à l\'action rappel', '<div class="ct-sl">Description des travaux</div>' + bloc(c.travaux)];

  var qr = ctQR(c), suiv = CT_PARTIES.filter(function(P) { return !partieInfo(c, P.k); })[0];
  var corps = CT_PARTIES.map(function(P) {
    return ctTitrePartie(c, P)
      + CT_ETAPES[T][P.k].map(function(e) { return etape(NUM[e], F[e][0], F[e][1]); }).join('')
      + '<div class="ct-etape ct-sigw">' + ctSignature(c, P) + '</div>';
  }).join('');
  var peutSuppr = ctPeutSupprimer();
  return '<div class="ct-head-w" id="ct-haut"><div class="ct-head">'
      + ligne('N° OR', '<b class="ct-or-g">' + esc(c.or) + '</b>') + ligne('N° de châssis', esc(String(c.vin || '').toUpperCase()))
      + ligne('Technicien', esc(c.technicien)) + ligne('Site', esc(c.site))
      + ligne('Type de feuille', '<span class="ct-type ct-type-' + T + '">' + TYPE_NOM[T] + '</span>')
      + ligne('Plainte client', '<b>' + plLettre(plainteNum(c)) + '</b> &nbsp;' + ctStatutHTML(c))
    + '</div>'
    + (qr ? '<a class="ct-qr" href="' + esc(ctLienAtelier(c)) + '" target="_blank" rel="noopener" title="Ouvrir ce dossier dans l\'application atelier">'
        + qr + '<span>' + (suiv ? 'Scanner pour reprendre :<br><b>' + suiv.t + '</b>' : 'Scanner pour<br>ouvrir le dossier') + '</span></a>' : '')
    + '</div>'
    + ctPlaintesBloc(c)
    + '<div id="ct-pj">' + ctPJBloc(c) + '</div>'
    + partiesBloc(c)
    + extraitBloc(c)
    + corps
    + '</div>'
    + (peutSuppr ? '<div class="ct-suppr-w"><button type="button" class="ct-suppr" onclick="ctSupprimerDossier()">🗑 Supprimer le dossier</button></div>' : '');
}

// suppression d'un dossier : TeamGarantie, deux confirmations
// TeamGarantie et postes atelier (Technicien) : suppression possible, toujours avec deux confirmations
// les plaintes du même OR, chacune avec son statut (clic = ouvrir sa fiche)
function ctPlaintesBloc(c) {
  var l = ctPlaintesDe(c), N = plainteNum(c);
  if (!l.length) l = [c];
  var ajout = typeof G !== 'undefined' && G.role === 'tech' && typeof techAjouterPlainte === 'function';
  if (l.length < 2 && !ajout) return '';
  return '<div class="ct-plaintes"><div class="ct-plaintes-h"><b>Plaintes client de l\'OR ' + esc(c.or || '') + '</b> (' + l.length + ')'
    + (ajout ? '<button type="button" class="ct-pl-add" onclick="ctAjouterPlainte()">＋ Ajouter une plainte client</button>' : '') + '</div>'
    + l.map(function(x) {
        var n = plainteNum(x), on = n === N;
        return '<button type="button" class="ct-pl' + (on ? ' on' : '') + '" data-ctpl="' + n + '"' + (on ? ' disabled' : '') + ' onclick="ctOuvrirPlainte(' + n + ')">'
          + '<b>Plainte ' + plLettre(n) + '</b><span class="ct-pl-t">' + esc(ctCourt(x.plainte || '—', 110)) + '</span>' + ctStatutHTML(x)
          + (on ? '<em>affichée</em>' : '') + '</button>';
      }).join('') + '</div>';
}
function ctOuvrirPlainte(n) {
  var c = CT.courant; if (!c) return;
  var x = ctPlaintesDe(c).filter(function(y) { return plainteNum(y) === n; })[0];
  if (x) ouvrirCommentaire(x);
}
function ctAjouterPlainte() {
  var c = CT.courant; if (!c || typeof techAjouterPlainte !== 'function') return;
  if (typeof techFormEntame === 'function' && techFormEntame()
      && !confirm('Le formulaire en cours sera remplacé par une nouvelle plainte pour l\'OR ' + c.or + '.\nPour le garder, annulez puis cliquez « Enregistrer le brouillon ».')) return;
  fermerCommentaire();
  if (TQ.vue !== 'saisie') { TQ.vue = 'saisie'; renderTech(); }
  techAjouterPlainte({ or: c.or, vin: c.vin, site: c.site }, true);
}
function ctPeutSupprimer() { return typeof G !== 'undefined' && (G.role === 'team' || G.role === 'tech'); }
function ctSupprimerDossier(c) {
  c = c || CT.courant; if (!c) return;
  var or = (c.or || c._cle) + (plainteNum(c) > 1 || ctPlaintesDe(c).length > 1 ? ' — plainte ' + plLettre(plainteNum(c)) : '');
  if (!confirm('Supprimer le dossier OR ' + or + ' ?')) return;
  if (!confirm('Vous allez supprimer un dossier (OR ' + or + ').\nCette action est définitive.\n\nVoulez-vous continuer ?')) return;
  if (!db) { toast('⚠ Base indisponible — réessayez dans un instant'); return; }
  var cle = c._cle || cleCommentaire(c.or, plainteNum(c));
  db.ref(nomNoeudCommentaires() + '/' + cle).remove().then(function() {
    if (G.role === 'team' && typeof pjSupprimerDossier === 'function') pjSupprimerDossier(cle);
    if (CT.courant) fermerCommentaire();
    toast('🗑 Dossier OR ' + or + ' supprimé');
  }).catch(function(e) {
    console.error(e);
    toast('⚠ Suppression refusée : vérifiez les règles Firebase sur ' + nomNoeudCommentaires());
  });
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

// la feuille A4 elle-même (3 types) : js/feuille-a4.js, partagée avec l'application atelier

/* ---------- pièces jointes (vidéos, fiche DG IDEAL) ---------- */
function ctCleDe(c) { return c._cle || cleCommentaire(c.or, plainteNum(c)); }
function ctPJBloc(c) {
  if (typeof pjDe !== 'function') return '';
  var l = pjDe(ctCleDe(c)); if (!l.length) return '';
  var team = typeof G !== 'undefined' && G.role === 'team';
  var reste = l.filter(function(m) { return m.etat !== 'archive'; }).length;
  return '<div class="ct-pj"><div class="ct-pj-h"><b>📎 Pièces jointes</b> (' + l.length + ')'
    + (team && reste ? '<button type="button" class="pj-b pj-b-a" onclick="pjArchiverDossier(\'' + esc(ctCleDe(c)) + '\')">📥 Archiver tout (' + reste + ')</button>' : '')
    + '</div>'
    + l.map(function(m) { return pjLigneHTML(m, team); }).join('')
    + (team ? '<div class="ct-pj-note">Archivage dans ' + esc(PJ_DOSSIER_LABEL) + '\\' + esc(((typeof KVPS_MAP !== 'undefined' && KVPS_MAP[c.site]) || 'KVPS') + '-VIDEO-PHOTO ' + String(c.site || 'site').replace(/œ/g, 'oe')) + '\\' + esc(String(c.or || c.vin || '').toUpperCase()) + ' — le fichier est ensuite effacé de Firebase.'
        + (typeof _clePrivee !== 'undefined' && !_clePrivee ? ' Clé CCR à déverrouiller pour ouvrir ou archiver.' : '') + '</div>'
      : '<div class="ct-pj-note">🔐 Archivage par la TeamGarantie : espace TeamGarantie → onglet <b>🔧 Atelier-Tech</b>.</div>')
    + '</div>';
}
function ctPJPastille(c) {
  if (typeof pjDe !== 'function') return '';
  var l = pjDe(ctCleDe(c)); if (!l.length) return '';
  var v = l.filter(function(m) { return m.type === 'video'; }).length, g = l.length - v;
  var reste = l.filter(function(m) { return m.etat !== 'archive'; }).length;
  var txt = (v ? '🎬 ' + v + ' vidéo' + (v > 1 ? 's' : '') : '') + (v && g ? ' · ' : '') + (g ? '📄 DG IDEAL' : '');
  return '<small class="ct-pj-p' + (reste ? ' ct-pj-p-new' : ' ct-pj-p-ok') + '" title="' + (reste ? reste + ' à archiver' : 'Archivé dans ' + esc(PJ_DOSSIER_LABEL)) + '">'
    + txt + (reste ? ' · à archiver' : ' · ✔ archivé') + '</small>';
}
// case « vidéo réalisée » : la vidéo reçue par l'application compte comme OUI
function ctVidOuiNon(c, k) {
  var T = typeof PJ_TYPES !== 'undefined' ? PJ_TYPES[k] : null, v = T ? c[T.champ] : null;
  var m = (typeof pjDernier === 'function') ? pjDernier(ctCleDe(c), k) : null;
  if (!m) return ouiNon(v);
  var team = typeof G !== 'undefined' && G.role === 'team';
  return ouiNon('oui') + ' <span class="ct-vid">🎬 ' + (m.etat === 'archive' ? 'vidéo archivée' : 'vidéo reçue') + '</span>'
    + (team ? ' <button type="button" class="pj-b" onclick="event.stopPropagation();pjVoir(\'' + esc(m._cle) + '\',\'' + esc(m._fid) + '\')">▶ Voir</button>' : '');
}
function ctPJBandeau() {
  if (typeof pjAArchiver !== 'function' || typeof G === 'undefined' || G.role !== 'team') return '';
  var n = pjAArchiver().length, vert = typeof pjJournalHTML === 'function' ? pjJournalHTML() : '';
  if (!n) return vert;
  return vert + '<div class="ct-pj-band">📥 <b>' + n + ' pièce(s) jointe(s)</b> (vidéos, fiches DG IDEAL) à archiver dans ' + esc(PJ_DOSSIER_LABEL)
    + ' <button type="button" class="pj-b pj-b-a" onclick="pjArchiverTout()">' + (pjCleDispo() ? 'Tout archiver' : '🔑 Déverrouiller') + '</button>'
    + (pjCleDispo() ? '' : '<div style="font-size:11.5px;margin-top:3px">Une fois la clé déverrouillée (et le dossier V:\\ autorisé), les vidéos et fiches s\'enregistrent <b>automatiquement</b> dans le dossier du site.</div>')
    + '</div>';
}
function ctMajPJ() {
  majPastilleCommentaires();
  if (CT.courant && ge('ct-pj')) { var h = ctPJBloc(CT.courant); if (ge('ct-pj').innerHTML !== h) ge('ct-pj').innerHTML = h; }
  if (ge('page-commentaires') && ge('page-commentaires').classList.contains('active')) renderCommentaires();
}

/* ---------- tableau des sites (TeamGarantie, onglet Commentaires tech) ----------
   Une carte par site : dossiers en cours et pièces jointes en attente
   d'archivage. Clic sur la carte = filtrer la liste sur ce site.      */
function ctPJEnAttente(c) {
  return typeof pjDe === 'function' && pjDe(ctCleDe(c)).some(function(m) { return m.etat !== 'archive'; });
}
function ctNbPJEnAttente(c) {
  return typeof pjDe === 'function' ? pjDe(ctCleDe(c)).filter(function(m) { return m.etat !== 'archive'; }).length : 0;
}
function renderDashCommentaires(grid) {
  var cur = CT.site || '';
  var t = document.querySelector('.dash-title');
  if (t) t.innerHTML = cur
    ? 'Site sélectionné' + (CT.pjSeul ? ' — pièces jointes à archiver' : '') + ' — <a href="#" onclick="event.preventDefault();ctDashSite(\'\')">↩ voir tous les sites</a>'
    : 'Choisissez un site — commentaires tech par site';
  var html = '';
  SITES.forEach(function(site) {
    if (cur && site !== cur) return;
    var l = CT.liste.filter(function(c) { return (c.site || '') === site; });
    var enCours = l.filter(function(c) { return ctStatut(c).k !== 'ok'; }).length;
    var arch = l.reduce(function(n, c) { return n + ctNbPJEnAttente(c); }, 0);
    var sA = esc(site);
    html += '<div class="d-card' + (arch ? ' pending' : '') + (cur === site ? ' sel' : '') + '" data-site="' + sA + '" onclick="ctDashSite(this.getAttribute(\'data-site\'))">'
      + '<div class="d-name">' + sA + '</div>'
      + '<div class="d-rappels">'
        + '<button type="button" class="d-rappel dr-kul' + (enCours ? ' on' : '') + '" data-site="' + sA + '" onclick="event.stopPropagation();ctDashSite(this.getAttribute(\'data-site\'),false,true)" title="Dossiers dont une partie reste à remplir"><b>' + enCours + '</b> en cours</button>'
        + '<button type="button" class="d-rappel dr-ccr' + (arch ? ' on' : '') + '" data-site="' + sA + '" onclick="event.stopPropagation();ctDashSite(this.getAttribute(\'data-site\'),true,true)" title="Vidéos et fiches DG IDEAL à archiver"><b>' + arch + '</b> en attente d\'archivage</button>'
      + '</div>'
      + '<div class="d-nums d-nums-mini"><span>Total <b>' + l.length + '</b></span><span>Terminés <b class="dv-ok">' + (l.length - enCours) + '</b></span></div>'
      + '<div class="d-dot' + (arch ? ' w' : l.length ? ' ok' : '') + '"></div>'
      + '</div>';
  });
  grid.innerHTML = html;
  grid.classList.toggle('dash-plat', !!cur);
  var dw = ge('dash-wrap'); if (dw) dw.classList.toggle('dash-plat-wrap', !!cur);
}
// pjSeul : n'afficher que les dossiers ayant des pièces jointes à archiver
function ctDashSite(site, pjSeul, garder) {
  if (!garder && site && CT.site === site && !CT.pjSeul) site = '';   // 2e clic sur la carte : tous les sites
  CT.site = site || '';
  CT.pjSeul = !!(site && pjSeul);
  renderCommentaires();
}
