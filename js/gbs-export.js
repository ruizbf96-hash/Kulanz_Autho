'use strict';
// ═══════════════════════════════════════════════════════════════════
// FICHIER GBS 1971 REMPLI (Excel) — créé directement par le site
//
// Le site prend la version la plus récente de l'outil GBS 1971 dans
//   V:\GARANTIE\Demandes CCR
// remplit les cellules jaunes de l'onglet de la marque avec la demande,
// et enregistre la copie dans le DOSSIER DE LA DEMANDE (avec les documents) :
//   V:\GARANTIE\CCR\<SITE>\<réf>_OR<n>_<châssis>\GBS_<référence>_<châssis>.xlsm
// Créée par le bouton du panneau, ou automatiquement après l'enregistrement
// des documents (dépôt / archivage) si les accès aux dossiers sont déjà donnés.
// L'outil d'origine n'est jamais modifié ; ses macros sont conservées.
// À l'ouverture, Excel recalcule le résultat ; il reste à vérifier,
// enregistrer et exporter en PDF (Fichier > Exporter > PDF).
//
// Les lignes sont retrouvées par leur LIBELLÉ (« 4a. », « Kilom… ») :
// le remplissage reste valable quand l'outil est mis à jour.
// Actif partout (test et production) ; ?gbs=0 le désactive.
// ═══════════════════════════════════════════════════════════════════

var GBS_EXPORT = !/[?&]gbs=0\b/.test(location.search);   // actif partout (désactivable avec ?gbs=0)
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

// Cellules à remplir : { colLib, lib (variantes « a|b »), colVal, val } ; val : D:jj/mm/aaaa, N:123 ou texte
function gbsLignesCellules(d) {
  var x = gbsDonneesDemande(d), L = [];
  var ligne = function (colLib, lib, colVal, val) { if (val !== '' && val != null) L.push({ colLib: colLib, lib: lib, colVal: colVal, val: val }); };
  ligne('H', 'Date de r', 'J', d.date_or ? 'D:' + gbsDateFr(d.date_or) : '');
  ligne('H', 'Numéro de châssis|/!\\', 'J', d.chassis || '');
  ligne('H', "Numéro d'ordre", 'J', d.or || '');
  ligne('H', 'Kilom', 'J', d.kilometrage ? 'N:' + String(d.kilometrage).replace(/\D/g, '') : '');
  ligne('H', 'Date de mise en circulation', 'J', x.date_mec ? 'D:' + gbsDateFr(x.date_mec) : '');
  var cel = gbsCellules(x.onglet), nb = 0;
  Object.keys(cel).forEach(function (n) {
    if (x.a[n]) { ligne(cel[n][0], cel[n][1], cel[n][2], gbsXl(x.a[n])); nb++; }
  });
  return { onglet: x.onglet, lignes: L, nbReponses: nb, date_mec: x.date_mec };
}

// ── Lecture / écriture du classeur (.xlsm = archive zip de fichiers XML) ──
function gbsDecode(t) {
  return String(t).replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); })
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function gbsEncode(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function gbsColNum(c) { var n = 0; for (var i = 0; i < c.length; i++) n = n * 26 + (c.charCodeAt(i) - 64); return n; }
function gbsSerie(dfr) { var p = dfr.split('/'); return Math.round((Date.UTC(+p[2], +p[1] - 1, +p[0]) - Date.UTC(1899, 11, 30)) / 86400000); }

// Remplit le classeur : buf = contenu du fichier GBS ; renvoie { donnees (Uint8Array), ok, erreurs }
function gbsRemplirClasseur(JSZipLib, buf, onglet, lignes) {
  var zip, wbXml, relsXml, chemins = {}, ordre = [], partages = [];
  return JSZipLib.loadAsync(buf).then(function (z) {
    zip = z;
    return Promise.all([zip.file('xl/workbook.xml').async('string'), zip.file('xl/_rels/workbook.xml.rels').async('string'),
      zip.file('xl/sharedStrings.xml') ? zip.file('xl/sharedStrings.xml').async('string') : Promise.resolve('')]);
  }).then(function (t) {
    wbXml = t[0]; relsXml = t[1];
    var m, re = /<si>([\s\S]*?)<\/si>/g;
    while ((m = re.exec(t[2]))) {
      var txt = '', mt, rt = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      var si = m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '');
      while ((mt = rt.exec(si))) txt += mt[1];
      partages.push(gbsDecode(txt));
    }
    var rels = {}; re = /<Relationship\s[^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"/g;
    while ((m = re.exec(relsXml))) rels[m[1]] = m[2];
    re = /<Relationship\s[^>]*?Target="([^"]+)"[^>]*?Id="([^"]+)"/g;
    while ((m = re.exec(relsXml))) rels[m[2]] = m[1];
    re = /<sheet\s[^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g;
    while ((m = re.exec(wbXml))) { var n = gbsDecode(m[1]); ordre.push(n); chemins[n] = 'xl/' + rels[m[2]].replace(/^\/?xl\//, ''); }
    if (!chemins[onglet]) throw new Error('onglet « ' + onglet + ' » introuvable dans l\'outil GBS');
    return Promise.all(ordre.map(function (n) { return zip.file(chemins[n]).async('string'); }));
  }).then(function (xmls) {
    var idx = ordre.indexOf(onglet), xml = xmls[idx], erreurs = [], ok = 0;
    // Texte des cellules (pour retrouver les libellés)
    var textes = {}, m, re = /<c r="([A-Z]+)(\d+)"((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    while ((m = re.exec(xml))) {
      var attrs = m[3] || '', inner = m[4] || '', v = '';
      var mv = inner.match(/<v>([\s\S]*?)<\/v>/);
      if (/t="s"/.test(attrs) && mv) v = partages[+mv[1]] || '';
      else if (/t="inlineStr"/.test(attrs)) { var mt2 = inner.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/); v = mt2 ? gbsDecode(mt2[1]) : ''; }
      else if (mv) v = gbsDecode(mv[1]);
      textes[m[1] + m[2]] = v;
    }
    var trouver = function (col, libs) {
      var alts = libs.split('|');
      for (var a = 0; a < alts.length; a++) for (var r = 1; r <= 150; r++) {
        var t = String(textes[col + r] || '').replace(/^\s+|\s+$/g, '');
        if (t.toLowerCase().indexOf(alts[a].toLowerCase()) === 0) return r;
      }
      return 0;
    };
    lignes.forEach(function (l) {
      var r = trouver(l.colLib, l.lib);
      if (!r) { erreurs.push('libellé « ' + l.lib.split('|')[0] + ' » introuvable'); return; }
      var ref = l.colVal + r, contenu;
      if (/^D:/.test(l.val)) contenu = '><v>' + gbsSerie(l.val.slice(2)) + '</v></c>';
      else if (/^N:/.test(l.val)) contenu = '><v>' + parseInt(l.val.slice(2), 10) + '</v></c>';
      else contenu = ' t="inlineStr"><is><t xml:space="preserve">' + gbsEncode(l.val) + '</t></is></c>';
      var reC = new RegExp('<c r="' + ref + '"((?:\\s[^>]*?)?)(\\/>|>[\\s\\S]*?<\\/c>)');
      var mc = xml.match(reC);
      if (mc) {
        var ms = (mc[1] || '').match(/\ss="(\d+)"/);
        xml = xml.replace(reC, '<c r="' + ref + '"' + (ms ? ' s="' + ms[1] + '"' : '') + contenu);
      } else {
        // Cellule absente : ajout dans sa ligne, à la bonne place
        var reRow = new RegExp('(<row r="' + r + '"[^>]*?)(\\/>|>([\\s\\S]*?)<\\/row>)'), mr = xml.match(reRow);
        if (!mr) { erreurs.push(ref + ' : ligne absente'); return; }
        var cells = mr[3] || '', cn = gbsColNum(l.colVal), pos = cells.length, mm, rc = /<c r="([A-Z]+)\d+"/g;
        while ((mm = rc.exec(cells))) if (gbsColNum(mm[1]) > cn) { pos = mm.index; break; }
        var neuf = '<c r="' + ref + '"' + contenu;
        xml = xml.replace(reRow, mr[1] + '>' + cells.slice(0, pos) + neuf + cells.slice(pos) + '</row>');
      }
      ok++;
    });
    // Ouvrir le classeur sur l'onglet de la marque
    xmls.forEach(function (x, i) {
      var y = (i === idx ? xml : x).replace(/\stabSelected="1"/g, '');
      if (i === idx) y = y.replace(/<sheetView(\s|>)/, '<sheetView tabSelected="1"$1');
      zip.file(chemins[ordre[i]], y, { createFolders: false });
    });
    // Recalcul complet à l'ouverture + onglet actif
    var wb = wbXml.replace(/<calcPr([^>]*?)(\/?)>/, function (a, at, sl) {
      return '<calcPr' + at.replace(/\sfullCalcOnLoad="[^"]*"/, '') + ' fullCalcOnLoad="1"' + sl + '>';
    }).replace(/<workbookView([^>]*?)(\/?)>/, function (a, at, sl) {
      return '<workbookView' + at.replace(/\sactiveTab="[^"]*"/, '') + ' activeTab="' + idx + '"' + sl + '>';
    });
    zip.file('xl/workbook.xml', wb, { createFolders: false });
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }).then(function (u8) { return { donnees: u8, ok: ok, erreurs: erreurs }; });
  });
}

var GBS_JSZIP = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
function gbsChargerJSZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  return new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = GBS_JSZIP;
    s.onload = function () { window.JSZip ? res(window.JSZip) : rej(new Error('JSZip')); };
    s.onerror = function () { rej(new Error('chargement JSZip impossible')); };
    document.head.appendChild(s);
  });
}

// Version la plus récente de l'outil GBS 1971 dans le dossier (l outil s appelle GBS_1971_… ; les copies remplies GBS_<réf>_… sont exclues)
function gbsDernierOutil(dir) {
  var it = dir.values(), meilleur = null;
  var suivant = function () {
    return it.next().then(function (r) {
      if (r.done) return meilleur;
      var h = r.value;
      if (h.kind !== 'file' || !/1971.*\.xls[mx]$/i.test(h.name) || /^GBS_(?!1971)/i.test(h.name) || /^~\$/.test(h.name)) return suivant();
      return h.getFile().then(function (f) {
        if (!meilleur || f.lastModified > meilleur.date) meilleur = { handle: h, nom: h.name, date: f.lastModified, fichier: f };
        return suivant();
      });
    });
  };
  return suivant();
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
  var r = ((typeof refDossier === 'function' ? refDossier(d) : refDemande(d)) || ('OR' + (d.or || ''))).replace(/[^A-Za-z0-9\-]/g, '');
  return 'GBS_' + r + '_' + String(d.chassis || '').replace(/[^A-Za-z0-9]/g, '') + '.xlsm';
}

// Génère le classeur rempli et l'écrit dans le DOSSIER DE LA DEMANDE
// (le même que celui des documents : V:\GARANTIE\CCR\<SITE>\<réf>_OR<n>_<châssis>).
// opts.auto : appel automatique après l'enregistrement des documents →
//   silencieux, et ne remplace jamais un fichier existant (il a pu être complété dans Excel).
function gbsGenerer(d, sourceDir, opts) {
  opts = opts || {};
  var x = gbsLignesCellules(d);
  var nom = gbsNomFichier(d), dest, outil, res;
  return ouvrirSousDossier(d, true).then(function (h) {
    dest = h;
    return dest.getFileHandle(nom).then(function () { return true; }, function () { return false; });
  }).then(function (existe) {
    if (existe && opts.auto) throw new Error('existe');
    if (existe && !confirm('Le fichier « ' + nom + ' » existe déjà dans le dossier de la demande.\nLe remplacer par une nouvelle version ?')) throw new Error('annule');
    return gbsDernierOutil(sourceDir);
  }).then(function (o) {
    if (!o) throw new Error('aucun outil GBS 1971 (.xlsm) dans « ' + sourceDir.name + ' » — choisissez le dossier ' + GBS_DOSSIER_LABEL);
    outil = o;
    return Promise.all([gbsChargerJSZip(), o.fichier.arrayBuffer()]);
  }).then(function (t) {
    return gbsRemplirClasseur(t[0], t[1], x.onglet, x.lignes);
  }).then(function (r) {
    res = r;
    return dest.getFileHandle(nom, { create: true });
  }).then(function (fh) { return fh.createWritable(); })
    .then(function (w) { return w.write(res.donnees).then(function () { return w.close(); }); })
    .then(function () {
      var up = { gbs_fichier: cheminAffiche(d) + '\\' + nom, dossier_docs: sousDossier(d) };
      tracer(up, 'Fichier GBS rempli ' + (opts.auto ? 'créé automatiquement' : 'créé') + ' : ' + nom + ' (depuis ' + outil.nom + ')');
      if (demandesRef) demandesRef.child(cleDemande(d)).update(up);
      d.gbs_fichier = up.gbs_fichier; d.dossier_docs = up.dossier_docs;
      return { nom: nom, res: res };
    });
}

// Bouton du panneau
// Réservé à la TeamGarantie : les usagers (sites) ne créent ni dossier ni fichier GBS.
function gbsCreerFichier() {
  if (G.role !== 'team') return;
  var d = getDemandeById(G.activeId);
  if (!d) return;
  if (!gbsLignesCellules(d).nbReponses) { toast('⚠ Aucune réponse Kulanz / CIG pour cette demande.'); return; }
  toast('Création du fichier GBS…');
  // 1) accès au dossier CCR des demandes (celui des documents)
  chargerDossierV().then(function (v) {
    if (!v) throw new Error('choisissez d\'abord le dossier CCR des demandes (section Documents)');
    return v.queryPermission({ mode: 'readwrite' }).then(function (p) {
      return p === 'granted' ? p : v.requestPermission({ mode: 'readwrite' });
    }).then(function (p) { if (p !== 'granted') throw new Error('accès au dossier des demandes refusé'); });
  }).then(function () {
    // 2) accès au dossier « Demandes CCR » où se trouve l'outil GBS 1971
    return gbsDossierAutorise();
  }).then(function (src) {
    return gbsGenerer(d, src);
  }).then(function (r) {
    toast('✔ ' + r.nom + ' créé dans le dossier de la demande — ' + r.res.ok + ' cellules remplies'
      + (r.res.erreurs.length ? ' · ⚠ ' + r.res.erreurs.join(' ; ') : ''));
    gbsMajBloc();
    if (typeof rafraichirDocsSP === 'function') setTimeout(rafraichirDocsSP, 300);
  }).catch(function (e) {
    if (e && (e.name === 'AbortError' || e.message === 'annule')) return;
    console.warn('Fichier GBS:', e);
    toast('❌ Fichier GBS : ' + (e && e.message || e) + ' — réessayez le bouton');
  });
}

// Création automatique, appelée après l'enregistrement des documents d'une demande.
// Sans clic, le navigateur ne peut pas demander d'accès : on ne fait rien si les
// accès ne sont pas déjà donnés (le bouton du panneau reste disponible).
function gbsAuto(d) {
  if (!GBS_EXPORT || G.role !== 'team' || !d || !gbsLignesCellules(d).nbReponses) return Promise.resolve(false);
  var src;
  return gbsChargerDossier().then(function (h) {
    if (!h) throw new Error('pas de dossier');
    src = h;
    return h.queryPermission({ mode: 'readwrite' });
  }).then(function (p) {
    if (p !== 'granted') throw new Error('pas d\'accès');
    return gbsGenerer(d, src, { auto: true });
  }).then(function (r) {
    toast('📄 ' + r.nom + ' créé dans le dossier de la demande');
    if (G.activeId === d.id) { gbsMajBloc(); if (typeof rafraichirDocsSP === 'function') setTimeout(rafraichirDocsSP, 300); }
    return true;
  }).catch(function (e) {
    if (!/existe|pas de dossier|pas d'accès/.test(e && e.message || '')) console.warn('GBS auto:', e);
    return false;
  });
}

// ── Bloc dans la fiche TeamGarantie ─────────────────────────────────
function gbsMajBloc() {
  var sec = ge('sp-gbs-sec');
  if (!sec) return;
  var d = getDemandeById(G.activeId);
  if (!GBS_EXPORT || G.role !== 'team' || !d) { sec.style.display = 'none'; return; }
  var x = gbsLignesCellules(d);
  sec.style.display = 'block';
  gbsChargerDossier().then(function (h) {
    var dossier = h ? '« ' + esc(h.name) + ' » · <a href="#" onclick="event.preventDefault();gbsChoisirDossier()">Changer</a>'
      : '<em>pas encore choisi</em> — choisissez ' + esc(GBS_DOSSIER_LABEL) + ' au premier clic';
    sec.innerHTML = '<div class="sp-sec-title">Outil GBS 1971 (Excel)</div>'
      + (x.nbReponses
        ? '<button type="button" class="gbs-btn-export" onclick="gbsCreerFichier()">📄 Créer le fichier GBS rempli — onglet ' + esc(x.onglet) + '</button>'
        : '<div class="gbs-vide">Aucune réponse Kulanz / CIG enregistrée pour cette demande.</div>')
      + (d.gbs_fichier ? '<div class="gbs-exp-ok">✔ Déjà créé : ' + esc(d.gbs_fichier) + '</div>' : '')
      + '<div class="gbs-exp-aide">Outil GBS 1971 pris dans : ' + dossier + '<br>'
      + 'Le site prend l\'outil le plus récent, le remplit et l\'enregistre <strong>dans le dossier de la demande</strong>, avec les documents : <strong>'
      + esc(cheminAffiche(d) + '\\' + gbsNomFichier(d)) + '</strong>. Il est aussi créé automatiquement quand les documents sont enregistrés.'
      + ' Ouvrez-le dans Excel, vérifiez, cochez l\'engagement « 0. », enregistrez, puis <strong>Fichier › Exporter › PDF</strong>.</div>';
  });
}

if (GBS_EXPORT) {
  (function () {
    var _open = openSP;
    openSP = function () { var r = _open.apply(this, arguments); try { gbsCreerBloc(); gbsMajBloc(); } catch (e) { console.warn('Bloc GBS:', e); } return r; };
  })();
}
function gbsCreerBloc() {
  if (ge('sp-gbs-sec')) return;
  var k = ge('sp-kulanz-sec'); if (!k) return;
  var s = document.createElement('div');
  s.className = 'sp-sec'; s.id = 'sp-gbs-sec'; s.style.display = 'none';
  k.parentNode.insertBefore(s, k.nextSibling);
}
