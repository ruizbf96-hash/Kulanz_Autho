'use strict';
// ═══════════════════════════════════════════════════════════════════
// REMPLIR LE FORMULAIRE DEPUIS UNE CAPTURE DCS NET (OCR gratuit)
//
//  • La capture est lue DANS LE NAVIGATEUR (Tesseract.js) : aucune image,
//    aucun texte n'est envoyé sur Internet, pas de clé API, pas de quota.
//  • L'outil de lecture (~10 Mo) est téléchargé la 1re fois depuis
//    cdn.jsdelivr.net puis gardé en cache par le navigateur.
//  • Le nom, l'adresse et le téléphone du client ne sont jamais repris.
//  • Une fenêtre de vérification permet de corriger avant de remplir.
// ═══════════════════════════════════════════════════════════════════

var DCS_CDN = {
  script: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  worker: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
  core:   'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
  lang:   'https://cdn.jsdelivr.net/npm/@tesseract.js-data/fra@1.0.0/4.0.0_best_int'
};
// Débuts de châssis connus (marques du groupe) — pour choisir le bon VIN
var DCS_WMI = ['WVW','WV1','WV2','WV3','WVG','WAU','WA1','WUA','TMB','TMP','VSS','VSE','TRU','3VW','1VW','LSV','WVY','W1V','WP0','WP1'];

var _dcs = { images: [], worker: null, chargement: null, resultat: null };

// ── Chargement de l'outil de lecture ──
function dcsChargerTesseract(onProgress) {
  if (_dcs.worker) return Promise.resolve(_dcs.worker);
  if (_dcs.chargement) return _dcs.chargement;
  _dcs.chargement = new Promise(function (ok, ko) {
    if (window.Tesseract) return ok();
    var s = document.createElement('script');
    s.src = DCS_CDN.script; s.onload = function () { ok(); };
    s.onerror = function () { ko(new Error('reseau')); };
    document.head.appendChild(s);
  }).then(function () {
    return Tesseract.createWorker('fra', 1, {
      workerPath: DCS_CDN.worker, corePath: DCS_CDN.core, langPath: DCS_CDN.lang,
      logger: function (m) { if (onProgress && m && typeof m.progress === 'number') onProgress(m.status, m.progress); }
    });
  }).then(function (w) {
    return w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }).then(function () { _dcs.worker = w; return w; });
  }).catch(function (e) { _dcs.chargement = null; throw e; });
  return _dcs.chargement;
}

// ── Préparation de l'image : agrandie ×2, niveaux de gris, contraste ──
function dcsPreparer(src) {
  return new Promise(function (ok, ko) {
    var img = new Image();
    img.onload = function () {
      var f = img.width < 2200 ? 2 : 1;
      var c = document.createElement('canvas');
      c.width = img.width * f; c.height = img.height * f;
      var x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, c.width, c.height);
      var d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      for (var i = 0; i < p.length; i += 4) {
        // canal le plus clair : le fond turquoise des en-têtes devient clair, le texte noir reste noir
        var g = Math.max(p[i], p[i + 1], p[i + 2]);
        g = g > 150 ? 255 : g < 60 ? 0 : (g - 60) * 255 / 90;
        p[i] = p[i + 1] = p[i + 2] = g;
      }
      x.putImageData(d, 0, 0);
      ok(c);
    };
    img.onerror = function () { ko(new Error('image')); };
    img.src = src;
  });
}

// ═══════════════════════════════════════════════════════════════════
// LECTURE DU TEXTE (écran « Facturation / OR » de DCS Net)
// ═══════════════════════════════════════════════════════════════════
function dcsVIN(texte) {
  var cands = [];
  // Tous les groupes de 17 caractères alphanumériques (espaces parasites tolérés)
  var brut = texte.toUpperCase().replace(/[^A-Z0-9\n ]/g, ' ');
  var re = /[A-Z0-9]{17}/g, m, lignes = brut.split('\n');
  lignes.forEach(function (l) {
    var compact = l.replace(/ /g, '');
    [l, compact].forEach(function (s) {
      re.lastIndex = 0;
      while ((m = re.exec(s))) cands.push(m[0]);
    });
  });
  var vus = {}, meilleurs = [];
  cands.forEach(function (c) {
    var v = c.replace(/O/g, '0').replace(/I/g, '1').replace(/Q/g, '0');
    if (vus[v] || !/\d/.test(v) || !/[A-Z]/.test(v)) return; vus[v] = 1;
    var score = (DCS_WMI.indexOf(v.slice(0, 3)) >= 0 ? 10 : 0) + (/ZZZ/.test(v.slice(3, 6)) ? 3 : 0) + (/^\d{6}$/.test(v.slice(11)) ? 2 : 0);
    meilleurs.push({ v: v, s: score });
  });
  meilleurs.sort(function (a, b) { return b.s - a.s; });
  return meilleurs.length && meilleurs[0].s >= 10 ? meilleurs[0].v : (meilleurs[0] ? meilleurs[0].v : '');
}

function dcsFormatRef(r) { // 000915089BA → 000 915 089 BA
  r = r.replace(/\s/g, '');
  return r.length >= 9 ? (r.slice(0, 3) + ' ' + r.slice(3, 6) + ' ' + r.slice(6, 9) + (r.length > 9 ? ' ' + r.slice(9) : '')) : r;
}

function dcsAnalyser(texte) {
  var t = String(texte || '').replace(/\r/g, '');
  var plat = t.replace(/\s+/g, ' ');
  var r = { pieces: [] };

  // N° OR (6 chiffres) : après « N°OR »
  var m = plat.match(/N\s*[°º"o0*]?\s*[O0]\s*R\s*[:|.]?\s*(\d{5,7})/i);
  if (m) r.or = m[1].slice(-6);

  // Châssis
  r.chassis = dcsVIN(t);

  // Immatriculation
  m = plat.match(/\b([A-Z]{2})\s?-\s?(\d{3})\s?-\s?([A-Z]{2})\b/);
  if (m) r.immat = m[1] + '-' + m[2] + '-' + m[3];

  // Date de livraison + kilométrage (« 28/07/2026 4718 »)
  m = plat.match(/(\d{2})[\/.](\d{2})[\/.](\d{4})\s+(\d{1,3}(?:[ .]\d{3})+|\d{1,7})\b/);
  if (m) { r.date_liv = m[1] + '/' + m[2] + '/' + m[3]; r.km = m[4].replace(/[ .]/g, ''); }

  // Conseiller (CCS) : « CCS 19 Jeremy LE BRECH EQUIPE »
  m = plat.match(/CCS\s*[|:]?\s*\d{0,3}\s+([A-Za-zÀ-ÿ'’\-]+(?:\s+[A-Za-zÀ-ÿ'’\-]+){0,4}?)\s+[EÉ]QU[I1l]PE/i);
  if (m) r.conseiller = m[1].replace(/\s+/g, ' ').trim();

  // Modèle (« SKODA ELROQ 85 210/82 E1P » avant la date de livraison)
  m = plat.match(/\b((?:SKODA|ŠKODA|VW|VOLKSWAGEN|AUDI|SEAT|CUPRA)\b[^|]{2,40}?)\s+\d{2}[\/.]\d{2}[\/.]\d{4}/i);
  if (m) r.modele = m[1].trim();

  // Code site DCS (1er mot de la ligne « N°OR »)
  m = plat.match(/\b([A-Z]{6,14})\s+N\s*[°º"o0*]?\s*[O0]\s*R\b/);
  if (m) r.code_site = m[1];

  // Plainte client : de « LE CLIENT … » jusqu'à « *** » ou « GARANTIE »
  var lignes = t.split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); });
  var debut = -1;
  lignes.forEach(function (l, i) { if (debut < 0 && /\bLE CLIENT\b|\bCLIENT SIGNALE\b/i.test(l)) debut = i; });
  if (debut >= 0) {
    var bloc = [];
    for (var i = debut; i < lignes.length && bloc.length < 6; i++) {
      var l = lignes[i];
      if (i > debut && (/^\*+$/.test(l.replace(/\s/g, '')) || /GARANTIE|^IQ\b/i.test(l) || /\d+[.,]\d{2}\s*$/.test(l))) break;
      bloc.push(l.replace(/^.*?(LE CLIENT)/i, '$1'));
    }
    r.plainte = bloc.join(' ').replace(/\s*\*+\s*$/, '').trim().toUpperCase();
  }

  // N° IQ (9 chiffres)
  m = plat.match(/\bI\s?Q\s*[:n°º]*\s*(\d{9})\b/i);
  if (m) r.iq = m[1];

  // Lignes pièces / main-d'œuvre : « 000915089BA BATTERIE 1.0 269,04 … »
  lignes.forEach(function (l) {
    var p = l.match(/^([0-9A-Z]{8,14}|[0-9A-Z]{3} [0-9A-Z]{3} [0-9A-Z]{3}(?: [A-Z]{1,3})?)\s+(.+?)\s+(\d+[.,]\d+)\s+(\d[\d\s]*[.,]\d{2})/i);
    if (!p) return;
    var ref = p[1].replace(/\s/g, '').toUpperCase();
    var mo = /^\d{8}$/.test(ref); // codes temps (main-d'œuvre) = 8 chiffres
    r.pieces.push({ ref: ref, desig: p[2].trim(), qte: p[3].replace(',', '.'), mo: mo });
  });
  var pcs = r.pieces.filter(function (x) { return !x.mo; });
  if (pcs.length) r.ref_piece = dcsFormatRef(pcs[0].ref);
  return r;
}

// ═══════════════════════════════════════════════════════════════════
// FENÊTRE
// ═══════════════════════════════════════════════════════════════════
function ouvrirDCS() {
  _dcs.images = []; _dcs.resultat = null;
  ge('dcs-resultat').innerHTML = ''; ge('dcs-etat').textContent = '';
  ge('dcs-appliquer').style.display = 'none';
  dcsGalerie();
  ge('dcs-modal').classList.add('open');
  // Préchargement discret de l'outil de lecture
  dcsChargerTesseract().catch(function () {});
}
function fermerDCS() { ge('dcs-modal').classList.remove('open'); }

function dcsAjouterImage(src) {
  _dcs.images.push(src); dcsGalerie();
  dcsLire();
}
function dcsAjouterFichiers(files) {
  [].forEach.call(files || [], function (f) {
    if (!/^image\//.test(f.type)) return;
    var rd = new FileReader();
    rd.onload = function () { dcsAjouterImage(rd.result); };
    rd.readAsDataURL(f);
  });
}
function dcsGalerie() {
  var g = ge('dcs-galerie');
  g.innerHTML = _dcs.images.map(function (s, i) {
    return '<div class="dcs-vign"><img src="' + s + '" alt=""><button type="button" onclick="dcsRetirer(' + i + ')" title="Retirer">✕</button></div>';
  }).join('');
  ge('dcs-zone-txt').innerHTML = _dcs.images.length
    ? '➕ Ajouter une autre capture (si l\'OR est long) : <strong>Ctrl+V</strong>, glisser ou cliquer'
    : '<strong>Ctrl+V</strong> (après Windows + Maj + S), glisser une image ou <strong>cliquer</strong>';
}
function dcsRetirer(i) { _dcs.images.splice(i, 1); dcsGalerie(); if (_dcs.images.length) dcsLire(); else { ge('dcs-resultat').innerHTML = ''; ge('dcs-appliquer').style.display = 'none'; } }

// Capture d'une fenêtre (Edge / Chrome) : l'utilisateur choisit l'onglet ou la fenêtre DCS Net
function dcsCapturer() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { toast('Capture non disponible : utilisez Windows + Maj + S puis Ctrl+V'); return; }
  navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'window' }, audio: false }).then(function (flux) {
    var v = document.createElement('video');
    v.srcObject = flux; v.muted = true;
    return v.play().then(function () {
      return new Promise(function (ok) { setTimeout(ok, 350); });
    }).then(function () {
      var c = document.createElement('canvas');
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      flux.getTracks().forEach(function (tr) { tr.stop(); });
      dcsAjouterImage(c.toDataURL('image/png'));
    });
  }).catch(function () { /* annulé */ });
}

function dcsLire() {
  var etat = ge('dcs-etat');
  var n = _dcs.images.length, textes = [];
  ge('dcs-appliquer').style.display = 'none';
  etat.innerHTML = '<span class="dcs-spin"></span> Préparation de l\'outil de lecture…';
  var noms = { 'loading tesseract core': 'Chargement de l\'outil', 'loading language traineddata': 'Chargement du français', 'recognizing text': 'Lecture' };
  dcsChargerTesseract(function (st, p) {
    if (noms[st]) etat.innerHTML = '<span class="dcs-spin"></span> ' + noms[st] + '… ' + Math.round(p * 100) + ' %';
  }).then(function (w) {
    var suite = Promise.resolve();
    _dcs.images.forEach(function (src, i) {
      suite = suite.then(function () {
        etat.innerHTML = '<span class="dcs-spin"></span> Lecture de la capture ' + (i + 1) + ' / ' + n + '…';
        return dcsPreparer(src).then(function (c) { return w.recognize(c); }).then(function (res) { textes.push(res.data.text); });
      });
    });
    return suite;
  }).then(function () {
    _dcs.texte = textes.join('\n');
    _dcs.resultat = dcsAnalyser(_dcs.texte);
    dcsAfficher(_dcs.resultat);
    etat.textContent = '';
  }).catch(function (e) {
    etat.innerHTML = e && e.message === 'reseau'
      ? '⚠ Impossible de charger l\'outil de lecture (réseau de l\'entreprise ?). Saisissez les champs à la main.'
      : '⚠ Lecture impossible : ' + esc(e && e.message || e);
  });
}

var DCS_CHAMPS = [
  { k: 'chassis',    nom: 'chassis',          l: 'Châssis' },
  { k: 'or',         nom: 'or_number',        l: 'N° OR' },
  { k: 'km',         nom: 'kilometrage',      l: 'Kilométrage' },
  { k: 'date_liv',   nom: 'date_mec',         l: 'Mise en circulation (livraison)' },
  { k: 'conseiller', nom: 'conseiller_client', l: 'Conseiller (CCS)' },
  { k: 'plainte',    nom: 'plainte_client',   l: 'Plainte client', long: true },
  { k: 'ref_piece',  nom: 'ref_piece',        l: 'Référence pièce' },
  { k: 'iq',         nom: 'iq_num',           l: 'N° IQ (CCR)' }
];

function dcsAfficher(r) {
  var h = '<table class="dcs-tab"><tr><th></th><th>Champ</th><th>Lu sur DCS Net (modifiable)</th></tr>';
  var trouves = 0;
  DCS_CHAMPS.forEach(function (c) {
    var v = r[c.k] || '';
    if (v) trouves++;
    var actuel = gv(c.nom);
    var input = c.long
      ? '<textarea id="dcs-v-' + c.k + '" rows="2">' + esc(v) + '</textarea>'
      : '<input type="text" id="dcs-v-' + c.k + '" value="' + esc(v) + '">';
    h += '<tr><td><input type="checkbox" id="dcs-c-' + c.k + '"' + (v ? ' checked' : '') + '></td><td>' + c.l +
      (c.k === 'chassis' && v && !isValidVIN(v) ? ' <span class="dcs-warn">à vérifier</span>' : '') +
      (actuel && v && actuel !== v ? '<div class="dcs-act">actuel : ' + esc(actuel) + '</div>' : '') +
      '</td><td>' + input + '</td></tr>';
  });
  h += '</table>';
  var info = [];
  if (r.immat) info.push('Immat. ' + esc(r.immat));
  if (r.modele) info.push(esc(r.modele));
  if (r.date_liv) info.push('Livré le ' + esc(r.date_liv));
  if (r.code_site) info.push('Site DCS ' + esc(r.code_site));
  if (info.length) h += '<div class="dcs-info">' + info.join(' · ') + '</div>';
  var pcs = r.pieces || [];
  if (pcs.length) {
    h += '<div class="dcs-info"><strong>Lignes lues :</strong> ' + pcs.map(function (p) {
      return (p.mo ? '🔧 ' : '📦 ') + esc(p.mo ? p.ref : dcsFormatRef(p.ref)) + ' ' + esc(p.desig);
    }).join(' · ') + '</div>';
  }
  h += '<details class="dcs-brut"><summary>Texte lu (pour contrôle)</summary><pre>' + esc(_dcs.texte) + '</pre></details>';
  if (!trouves) h = '<div class="dcs-warn" style="margin:8px 0">Aucun champ reconnu. Vérifiez que la capture montre l\'écran de l\'OR (en-tête N°OR / VIN visible), en taille normale.</div>' + h;
  ge('dcs-resultat').innerHTML = h;
  ge('dcs-appliquer').style.display = trouves ? '' : 'none';
}

function dcsAppliquer() {
  var n = 0;
  DCS_CHAMPS.forEach(function (c) {
    var cb = ge('dcs-c-' + c.k), el = ge('dcs-v-' + c.k);
    if (!cb || !cb.checked || !el || !el.value.trim()) return;
    var cible = document.querySelector('#mainForm [name="' + c.nom + '"]');
    if (!cible) return;
    var val = el.value.trim();
    // Champ date du formulaire : JJ/MM/AAAA → AAAA-MM-JJ
    var md = c.nom === 'date_mec' && val.match(/^(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})$/);
    if (md) val = md[3] + '-' + md[2] + '-' + md[1];
    sv(c.nom, val); n++;
  });
  if (ge('chassis')) onChassis(ge('chassis'));
  if (ge('or-num')) onOR(ge('or-num'));
  if (ge('iq-num') && ge('iq-num').value) onIqInput(ge('iq-num'));
  var ac = ge('chassis-ac'); if (ac) ac.classList.remove('open');
  if (typeof checkKulanzNok === 'function') checkKulanzNok();
  if (typeof saveDraft === 'function') saveDraft();
  if (typeof updateFormProgress === 'function') updateFormProgress();
  fermerDCS();
  toast('✔ ' + n + ' champ(s) rempli(s) depuis DCS Net — vérifiez et complétez');
}

// Ctrl+V et glisser-déposer quand la fenêtre est ouverte
document.addEventListener('paste', function (e) {
  var m = ge('dcs-modal');
  if (!m || !m.classList.contains('open')) return;
  var items = (e.clipboardData && e.clipboardData.items) || [];
  var trouve = false;
  [].forEach.call(items, function (it) {
    if (it.kind === 'file' && /^image\//.test(it.type)) { trouve = true; dcsAjouterFichiers([it.getAsFile()]); }
  });
  if (trouve) e.preventDefault();
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && ge('dcs-modal') && ge('dcs-modal').classList.contains('open')) fermerDCS();
});
