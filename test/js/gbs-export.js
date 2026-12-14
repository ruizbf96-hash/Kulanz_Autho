'use strict';
// ═══════════════════════════════════════════════════════════════════
// EXPORT VERS L'OUTIL GBS 1971 (Excel) — option A
//
// Le site écrit un petit fichier texte de données dans
//   V:\GARANTIE\Demandes CCR\Import\
// puis, dans Excel, le classeur « Import demande CCR.xlsm » (macro séparée,
// l'outil GBS n'est jamais modifié) ouvre la version la plus récente de
// l'outil GBS 1971 du dossier et remplit les cellules jaunes.
//
// Format du fichier (UTF-8), une ligne par cellule :
//   colonne du libellé ; début du libellé (variantes séparées par |) ; colonne de la valeur ; valeur
//   Valeurs : D:jj/mm/aaaa = date, N:123 = nombre, sinon texte.
// La macro retrouve la ligne par son LIBELLÉ : elle reste valable si l'outil est mis à jour.
//
// Actif seulement sur /test2/ (ou avec ?gbs=1).
// ═══════════════════════════════════════════════════════════════════

var GBS_EXPORT = /\/test2\//.test(location.pathname) || /[?&]gbs=1\b/.test(location.search);
var GBS_DOSSIER_LABEL = 'V:\\GARANTIE\\Demandes CCR';

// Valeurs exactes attendues par les formules de l'outil
var GBS_XL = {
  PART: 'Particulier', LOUEUR: 'Loueur courte / Longue durée', SOC: 'Société / Flotte',
  RESEAU_VO: 'Réseau Groupe VW (VO) ', PRO_VO: "Pro de l'auto (VO)",
  COUVERT: 'OUI et le dommage est couvert par le contrat',
  NON_COUVERT: 'OUI mais le dommage n\u2019est pas couvert par le contrat',
  NON: 'NON', OUI: 'OUI', NC: 'Non concerné',
  VWFS: 'OUI et avec un contrat de Garantie Volkswagen Financial Services'
};
function gbsXl(v) { return GBS_XL.hasOwnProperty(v) ? GBS_XL[v] : (v || ''); }

// Où va chaque réponse : [colonne du libellé, début du libellé, colonne de la valeur]
function gbsCellules(onglet) {
  var skoda = onglet === 'SKODA', audi = onglet === 'AUDI', seat = (onglet === 'SEAT' || onglet === 'CUPRA');
  var c = {
    proprietaire:     ['B', '1. Propri', 'I'],
    contrat_garantie: ['B', '2. Avec contrat', 'G'],
    defaut_garantie:  ['B', '3. Le v', 'J'],
    tuning:           ['B', '4a.', 'E'],
    tuning_lien:      ['B', '4a.', 'J'],
    piece_usure:      ['B', '5a.', 'E'],
    usure_defaut:     ['B', '5a.', 'J'],
    preconisations:   ['B', '6.', 'J']
  };
  if (skoda) {
    c.entretien_a_faire = ['B', '7a.', 'E'];
    c.vendu_client      = ['B', '7a.', 'J'];
    c.justificatifs     = ['B', '8a.', 'E'];
    c.justif_preco      = ['B', '8a.', 'J'];
    c.tpi               = ['B', '9. Est ce que|9.', 'J'];
    c.lien_entretien    = ['B', '10.', 'J'];
  } else {
    if (audi) c.dernier_audi = ['B', '7.', 'J'];
    else { c.dernier_manquant = ['B', '7a.', 'E']; c.vendu_client = ['B', '7a.', 'J']; }
    if (seat) c.groupes_123 = ['F', '7c.', 'J'];
    c.tpi            = ['B', '8. Est ce que|8.', 'J'];
    c.lien_entretien = ['B', '9. Un lien|9.', 'J'];
  }
  return c;
}

function gbsDateFr(s) {
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || '');
}

// Données d'une demande enregistrée (Kulanz : ses réponses ; CCR : réponses de la Kulanz reprises)
function gbsDonneesDemande(d) {
  var a = {}, dateMec = d.date_mec || '';
  if (d.type === 'CCR') {
    var ck = d.ccr_kulanz || {};
    a = ck.reponses || {};
    dateMec = dateMec || ck.date_mec || '';
  } else {
    for (var k in d) if (k.indexOf('k_') === 0 && d[k]) a[k.slice(2)] = d[k];
  }
  return { a: a, onglet: gbsOnglet(d.site, a.gbs_marque), date_mec: dateMec };
}

function gbsFichierTexte(d) {
  var x = gbsDonneesDemande(d);
  var L = ['# Team Garantie GEA - données pour l\'outil GBS 1971 - ne pas modifier',
    'REF;' + (refDemande(d) || ('OR ' + (d.or || ''))),
    'ONGLET;' + x.onglet,
    'SITE;' + (d.site || '')];
  var ligne = function (colLib, lib, colVal, val) { if (val !== '' && val != null) L.push([colLib, lib, colVal, val].join(';')); };
  ligne('H', 'Date de r', 'J', d.date_or ? 'D:' + gbsDateFr(d.date_or) : '');
  ligne('H', 'Numéro de châssis|/!\\', 'J', d.chassis || '');
  ligne('H', "Numéro d'ordre", 'J', d.or || '');
  ligne('H', 'Kilom', 'J', d.kilometrage ? 'N:' + String(d.kilometrage).replace(/\D/g, '') : '');
  ligne('H', 'Date de mise en circulation', 'J', x.date_mec ? 'D:' + gbsDateFr(x.date_mec) : '');
  var cel = gbsCellules(x.onglet);
  Object.keys(cel).forEach(function (n) {
    if (x.a[n]) ligne(cel[n][0], cel[n][1], cel[n][2], gbsXl(x.a[n]));
  });
  return { texte: L.join('\r\n') + '\r\n', nbReponses: Object.keys(cel).filter(function (n) { return x.a[n]; }).length, onglet: x.onglet };
}

// ── Dossier « Demandes CCR » (mémorisé comme le dossier CCR) ────────
var _gbsRoot = null;
function gbsIdb(op, val) {
  return new Promise(function (resolve, reject) {
    var req = indexedDB.open('gea-gbs', 1);
    req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
    req.onerror = function () { reject(req.error); };
    req.onsuccess = function () {
      var tx = req.result.transaction('kv', op === 'get' ? 'readonly' : 'readwrite');
      var st = tx.objectStore('kv');
      var r = (op === 'get') ? st.get('racine') : st.put(val, 'racine');
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    };
  });
}
function gbsChargerDossier() {
  if (_gbsRoot) return Promise.resolve(_gbsRoot);
  if (typeof window.showDirectoryPicker !== 'function' || !window.indexedDB) return Promise.resolve(null);
  return gbsIdb('get').then(function (h) { _gbsRoot = h || null; return _gbsRoot; }).catch(function () { return null; });
}
function gbsChoisirDossier() {
  if (typeof window.showDirectoryPicker !== 'function') { toast('⚠ Utilisez Chrome ou Edge.'); return Promise.reject(new Error('fs')); }
  return window.showDirectoryPicker({ id: 'gea-gbs', mode: 'readwrite' }).then(function (h) {
    _gbsRoot = h; return gbsIdb('put', h).then(function () { gbsMajBloc(); return h; });
  });
}
// À appeler depuis un clic : obtient le dossier avec l'accès en écriture
function gbsDossierAutorise() {
  return gbsChargerDossier().then(function (h) {
    if (!h) return gbsChoisirDossier();
    return h.queryPermission({ mode: 'readwrite' }).then(function (p) {
      if (p === 'granted') return h;
      return h.requestPermission({ mode: 'readwrite' }).then(function (p2) {
        if (p2 === 'granted') return h;
        throw new Error('refus');
      });
    });
  });
}

function gbsNomFichier(d) {
  var r = (refDemande(d) || ('OR' + (d.or || ''))).replace(/[^A-Za-z0-9\-]/g, '');
  return 'GBS_' + r + '_' + String(d.chassis || '').replace(/[^A-Za-z0-9]/g, '') + '.txt';
}

function gbsExporter() {
  var d = getDemandeById(G.activeId);
  if (!d) return;
  var f = gbsFichierTexte(d);
  if (!f.nbReponses) { toast('⚠ Aucune réponse Kulanz / CIG pour cette demande.'); return; }
  var nom = gbsNomFichier(d), racine;
  gbsDossierAutorise().then(function (h) {
    racine = h;
    if (!/demandes\s*ccr/i.test(h.name) && !confirm('Le dossier choisi s\'appelle « ' + h.name + ' ».\nLe dossier attendu est ' + GBS_DOSSIER_LABEL + '.\n\nContinuer quand même ?')) throw new Error('annule');
    return h.getDirectoryHandle('Import', { create: true });
  }).then(function (dir) {
    return dir.getFileHandle(nom, { create: true });
  }).then(function (fh) { return fh.createWritable(); })
    .then(function (w) {
      // BOM UTF-8 : la macro lit le fichier en UTF-8 (accents)
      return w.write(new Blob(['\ufeff' + f.texte], { type: 'text/plain;charset=utf-8' })).then(function () { return w.close(); });
    }).then(function () {
      var up = {}; tracer(up, 'Données envoyées vers l\'outil GBS 1971 (Excel) : ' + nom);
      if (demandesRef) demandesRef.child(cleDemande(d)).update(up);
      toast('✔ Prêt pour Excel : ' + racine.name + '\\Import\\' + nom + ' — ouvrez « Import demande CCR.xlsm » et cliquez sur Importer');
      gbsMajBloc();
    }).catch(function (e) {
      if (e && (e.name === 'AbortError' || e.message === 'annule')) return;
      console.warn('Export GBS:', e);
      toast('❌ Impossible d\'écrire dans le dossier (' + (e && e.message || e) + ').');
    });
}

// ── Bloc dans la fiche TeamGarantie ─────────────────────────────────
function gbsMajBloc() {
  var sec = ge('sp-gbs-sec');
  if (!sec) return;
  var d = getDemandeById(G.activeId);
  if (!GBS_EXPORT || G.role !== 'team' || !d) { sec.style.display = 'none'; return; }
  var f = gbsFichierTexte(d);
  sec.style.display = 'block';
  gbsChargerDossier().then(function (h) {
    var dossier = h ? '« ' + esc(h.name) + ' » · <a href="#" onclick="event.preventDefault();gbsChoisirDossier()">Changer</a>'
      : '<em>pas encore choisi</em> — il sera demandé au premier envoi (' + esc(GBS_DOSSIER_LABEL) + ')';
    var envois = 0; for (var k in (d.historique || {})) if (/outil GBS 1971/.test(d.historique[k].action || '')) envois++;
    sec.innerHTML = '<div class="sp-sec-title">Outil GBS 1971 (Excel)</div>'
      + (f.nbReponses
        ? '<button type="button" class="gbs-btn-export" onclick="gbsExporter()">📤 Préparer pour Excel — onglet ' + esc(f.onglet) + ' (' + f.nbReponses + ' réponses)</button>'
        : '<div class="gbs-vide">Aucune réponse Kulanz / CIG enregistrée pour cette demande.</div>')
      + '<div class="gbs-exp-aide">Dossier : ' + dossier + (envois ? ' · déjà envoyé ' + envois + ' fois' : '') + '<br>'
      + 'Puis, dans Excel : ouvrir <strong>Import demande CCR.xlsm</strong> → <strong>Importer</strong>. L\'outil GBS le plus récent du dossier est ouvert et rempli.</div>';
  });
}

if (GBS_EXPORT) {
  (function () {
    var _open = openSP;
    openSP = function () { var r = _open.apply(this, arguments); gbsCreerBloc(); gbsMajBloc(); return r; };
  })();
}
function gbsCreerBloc() {
  if (ge('sp-gbs-sec')) return;
  var k = ge('sp-kulanz-sec'); if (!k) return;
  var s = document.createElement('div');
  s.className = 'sp-sec'; s.id = 'sp-gbs-sec'; s.style.display = 'none';
  k.parentNode.insertBefore(s, k.nextSibling);
}
