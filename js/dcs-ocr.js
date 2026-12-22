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
        // fond turquoise des en-têtes → blanc ; le reste en niveaux de gris : le texte noir ET bleu
        // (N°OR, conseiller, plainte dans DCS Net) reste foncé
        var r = p[i], g = p[i + 1], b = p[i + 2];
        var v;
        if (b - r > 70 && b - g > 35) v = 0;                                          // texte bleu (N°OR, CCS, plainte), même clair
        else if (g > 110 && b > 110 && g - r > 50 && Math.abs(g - b) < 45) v = 255;  // fond turquoise des en-têtes
        else v = Math.min(255, Math.max(0, (0.299 * r + 0.587 * g + 0.114 * b - 40) * 255 / 160));
        p[i] = p[i + 1] = p[i + 2] = v;
      }
      x.putImageData(d, 0, 0);
      ok(c);
    };
    img.onerror = function () { ko(new Error('image')); };
    img.src = src;
  });
}

// Codes site DCS Net (1er mot de l'en-tête de l'OR). Codes relevés sur de vraies captures
// (outil Contrôle garantie) ; SEAT Illkirch et SKODA Obernai suivent la même règle.
var DCS_SITES = {
  GIDAAUDHOE: 'Audi Hœnheim', GIDAAUDOBE: 'Audi Obernai',
  GIDASEAHOE: 'SEAT Hœnheim', GIDASEAILL: 'SEAT Illkirch',
  GIDASKOHOE: 'SKODA Hœnheim', GIDASKOOBE: 'SKODA Obernai',
  GIDAVWBIS: 'VW Bischheim', GIDAVWILL: 'VW Illkirch', GIDAVWOBE: 'VW Obernai'
};
function dcsSite(code) {
  if (!code) return '';
  var c = String(code).toUpperCase().replace(/^G[1L]DA/, 'GIDA')
    .replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B');
  if (DCS_SITES[c]) return DCS_SITES[c];
  // lettre mal lue (GIDAVWEIS, GIDASK0HOE…) → code connu le plus proche (2 erreurs au plus)
  function dist(a, b) {
    var d = [], i, j;
    for (j = 0; j <= b.length; j++) d[j] = j;
    for (i = 1; i <= a.length; i++) {
      var prev = d[0]; d[0] = i;
      for (j = 1; j <= b.length; j++) { var t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
    }
    return d[b.length];
  }
  var best = '', bd = 3, ex = false;
  Object.keys(DCS_SITES).forEach(function (k) {
    var x = dist(c, k);
    if (x < bd) { bd = x; best = k; ex = false; } else if (x === bd) ex = true;
  });
  return best && !ex ? DCS_SITES[best] : '';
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

// Conseiller (CCS) : tolère « CC5 / CGS », « EOUIPE », noms collés (« PaulDUPONT »)
function dcsCCS(plat) {
  var STOP = /^([EÉ][QO0]U[I1l|!]?P[EÉ€]?S?|CAISSE|ORV|VIN|IMMAT|N[°º]|NOR|DATE|TEL|T[EÉ]L)\b/i;
  function lire(reste) {
    var mots = [], ws = reste.replace(/([A-Za-zÀ-ÿ])[\/\\]([A-Za-zÀ-ÿ])/g, '$1 $2').replace(/^[\s|:.\-–—_]*(\d{1,3})?[\s|:.\-–—_]*/, '').split(/\s+/);
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i].replace(/^[|:.\-–—_]+|[|:\-–—_]+$/g, '');
      if (!w || STOP.test(w) || /\d/.test(w) || /[|\[\]{}()]/.test(w) || mots.length >= 5) break;
      if (!/^[A-Za-zÀ-ÿ'’.\-]+$/.test(w)) break;
      mots.push(w);
    }
    return mots.join(' ').replace(/([a-zà-ÿ])([A-ZÀ-Þ]{2,})/g, '$1 $2').replace(/\s+/g, ' ').trim();
  }
  var nom = '', m = plat.match(/(?:^|[^A-Za-z])C\s?[CG]\s?[S5$](?![A-Za-z])(.{0,80})/i);
  if (m) nom = lire(m[1]);
  if (!nom) {
    var m2 = plat.match(/N\s*[°º"o0*]?\s*[O0]\s*R\s*[:|.]?\s*\d{5,7}\b(.{0,60}?)[EÉ][QO0]U[I1l|!]?P[EÉ€]/i);
    if (m2) { var m3 = m2[1].match(/\d{1,3}\s+([A-Za-zÀ-ÿ'’.\- ]{3,})$/); if (m3) nom = lire(m3[1]); }
  }
  return nom.replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 3 ? nom : '';
}

// Plainte : lignes de texte du tableau (colonne Désignation) au-dessus des lignes pièces.
// Repères, du plus sûr au moins sûr : en-tête « Référence / Désignation / Quantité… »,
// ligne d'intervention (« A DIAGNOSTIC … 90000G »), « Liste des interventions »,
// sinon « LE CLIENT … », sinon les lignes de texte juste au-dessus de la 1re ligne pièce.
function dcsPlainteTableau(lignes) {
  var reLigne = /^\S{0,3}\s*(N ?\d{6,9}|[0-9A-Z]{8,14}|[0-9A-Z]{3} [0-9A-Z]{3} [0-9A-Z]{3}(?: [A-Z]{1,3})?)\s+\S.*?\d+[.,]\d{2}\s*\S{0,3}$/i;
  var reImput = /\b9\d{3,4} ?[A-Z]{0,2}\b/;
  var reFin = /^(9\d{3,4} ?[A-Z]{0,2}\s|IMPUTATIONS)/i;
  var reEntete = /R[ée]f[ée]rence|D[ée]signation|Quantit[ée]|Prix\s*Unit|%\s*Remise|Code\s*TVA|Montant/i;
  var reListe = /Liste\s+des\s+interventions/i;
  var reBanal = /^(\*+|GARANTIE( CONSTRUCTEUR)?|[-_=. ]*)$/i;
  var reIQ = /^[lI1|]\s?Q\s*[:n°º]*\s*\d{9,10}\b/i;
  var n = lignes.length, i;
  var premierePiece = -1;
  for (i = 0; i < n; i++) if (reLigne.test(lignes[i])) { premierePiece = i; break; }
  var fin = premierePiece >= 0 ? premierePiece : n;
  function nettoie(l) {
    return l.replace(/^[^A-Za-zÀ-ÿ0-9]*\b[A-Za-z]?\.?\s+(?=[A-ZÀ-Ü]{2})/, '').replace(/^[|:.\-–—_\s]+/, '').replace(/\s*\*+\s*$/, '').trim();
  }
  function collecter(debut) {
    var txt = [];
    for (var k = debut; k < fin && txt.length < 4; k++) {
      var l = lignes[k];
      if (reFin.test(l)) break;
      if (reEntete.test(l) || reListe.test(l)) continue;
      var c = nettoie(l);
      if (reIQ.test(c) || reBanal.test(c)) continue;
      if ((c.match(/[A-Za-zÀ-ÿ]{3,}/g) || []).length >= 2) txt.push(c);
    }
    return txt.join(' ').toUpperCase();
  }
  var res = '';
  // 1) dernier en-tête de tableau avant la 1re ligne pièce
  var ent = -1;
  for (i = 0; i < fin; i++) if (reEntete.test(lignes[i]) && (lignes[i].match(reEntete) || []).length && /R[ée]f[ée]rence|D[ée]signation|Quantit/i.test(lignes[i])) ent = i;
  if (ent >= 0) res = collecter(ent + 1);
  // 2) ligne d'intervention
  if (!res) {
    for (i = 0; i < fin; i++) {
      var l = lignes[i];
      if (reImput.test(l) && !/^\d/.test(l) && !/\d{2}[\/.]\d{2}[\/.]\d{4}/.test(l) && /[A-Za-zÀ-ÿ]{3}/.test(l.replace(reImput, ''))) { res = collecter(i + 1); break; }
    }
  }
  // 3) « Liste des interventions »
  if (!res) for (i = 0; i < fin; i++) if (reListe.test(lignes[i])) { res = collecter(i + 2); break; }
  // 4) « LE CLIENT … » / « LA CLIENTE … »
  if (!res) {
    for (i = 0; i < n; i++) if (/\bL[AE] CLIENTE?\b|\bCLIENT SIGNALE\b/i.test(lignes[i])) {
      var bloc = [];
      for (var j = i; j < n && bloc.length < 6; j++) {
        var x = lignes[j];
        if (j > i && (/^\*+$/.test(x.replace(/\s/g, '')) || /GARANTIE|^IQ\b/i.test(x) || /\d+[.,]\d{2}\s*$/.test(x))) break;
        bloc.push(x.replace(/^.*?(L[AE] CLIENTE?)/i, '$1'));
      }
      res = bloc.join(' ').replace(/\s*\*+\s*$/, '').trim().toUpperCase();
      break;
    }
  }
  // 5) lignes de texte juste au-dessus de la 1re ligne pièce
  if (!res && premierePiece > 0) {
    var deb = premierePiece;
    while (deb > 0 && premierePiece - deb < 4 && !reEntete.test(lignes[deb - 1]) && !reImput.test(lignes[deb - 1]) && !/^[A-J]\s+[A-Z]{3,}\s+\S*\d/.test(lignes[deb - 1]) && !/N\s*[°º]?\s*[O0]\s*R\b|\bVIN\b/i.test(lignes[deb - 1])) deb--;
    res = collecter(deb);
  }
  return res;
}

// Libellé de l'intervention A (ex. « Diagnostic : bruit avd en roulant »), à droite des icônes OR / FAC,
// sous l'en-tête « LIBELLE » de la liste « Interventions »
function dcsNettoyerLibelle(l) {
  var reImput = /\b9\d{3,4} ?[A-Z]{0,2}\b/;
  var reStatut = /\s(CLOTUREE|CL[O0]TUR[EÉ]E|PIECES? SERVIES?|EN COURS|OUVERTE?|TERMINEE|FACTUREE)\b.*$/i;
  var mots = (' ' + l).replace(reStatut, '').replace(reImput, '').trim().split(/\s+/), k = 0;
  // icônes lues comme « OR) [Fac) », « +OR », « 0R », lettre de l'intervention
  while (k < mots.length && (/[\[\]\(\)|{}©®]/.test(mots[k]) || /^\+?(O|0)R\W*$|^\+?FAC\W*$|^\+$/i.test(mots[k]) || /^[A-J]\W?$/.test(mots[k]) || !/[A-Za-zÀ-ÿ0-9]/.test(mots[k]))) k++;
  return mots.slice(k).join(' ').replace(/\s*[:;.,\-]+\s*$/, '').trim();
}
function dcsLibelle(lignes) {
  var reEntete = /R[ée]f[ée]rence|D[ée]signation|Quantit[ée]|Prix\s*Unit/i;
  var reImput = /\b9\d{3,4} ?[A-Z]{0,2}\b/;
  var i, k, debut = -1;
  for (i = 0; i < lignes.length; i++) if (/(^|\W)LIBELL[EÉ](\W|$)/i.test(lignes[i])) { debut = i + 1; break; }
  if (debut < 0) for (i = 0; i < lignes.length - 1; i++) if (/^[A-J]$/.test(lignes[i])) { debut = i + 1; break; }
  if (debut < 0) for (i = 0; i < lignes.length; i++) {
    var l = lignes[i];
    if (reImput.test(l) && !/^\d/.test(l) && !/\d{2}[\/.]\d{2}[\/.]\d{4}/.test(l) && /[A-Za-zÀ-ÿ]{3}/.test(l.replace(reImput, ''))) { debut = i; break; }
  }
  if (debut < 0) return '';
  for (k = debut; k < lignes.length && k < debut + 4; k++) {
    if (/^[A-J]$/.test(lignes[k])) continue;
    if (reEntete.test(lignes[k])) break;
    var c = dcsNettoyerLibelle(lignes[k]);
    if (/[A-Za-zÀ-ÿ]{3,}/.test(c)) return c;
  }
  return '';
}
// Plainte = libellé de l'intervention (+ texte du tableau s'il y en a) ;
// libellé générique d'un seul mot (« DIAGNOSTIC ») → texte du tableau seul
function dcsPlainte(lignes) {
  var lib = dcsLibelle(lignes), tab = dcsPlainteTableau(lignes);
  var libUtile = (lib.match(/[A-Za-zÀ-ÿ]{3,}/g) || []).length >= 2;
  if (libUtile && tab && tab.toUpperCase().indexOf(lib.toUpperCase()) < 0) return (lib + ' — ' + tab).toUpperCase();
  if (libUtile) return lib.toUpperCase();
  return tab || lib.toUpperCase();
}

function dcsAnalyser(texte) {
  var t = String(texte || '').replace(/\r/g, '');
  var plat = t.replace(/\s+/g, ' ');
  var r = { pieces: [] };

  // N° OR (6 chiffres) : après « N°OR »
  var m = plat.match(/N\s*[°º"'’`o0*.]?\s*[O0Q]\s*R\s*[:|.;]?\s*(\d{5,7})(?!\d)/i)
    || plat.match(/\b[O0]\s*R\s*N\s*[°º"'’o0*•.]?\s*[:|.]?\s*(\d{5,7})(?!\d)/i)   // « OR N° 652811 »
    || plat.match(/\bG[I1l]DA[A-Z0-9]{3,8}\s+(?:N\S{0,4}\s+)?(\d{6})\b/)            // code site puis numéro
    || plat.match(/(?:^|\s)(\d{6})\s*[|:]?\s*C\s?[CG]\s?[S5$]\b/i);                // numéro juste avant « CCS »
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
  r.conseiller = dcsCCS(plat);

  // Modèle (« SKODA ELROQ 85 210/82 E1P » avant la date de livraison)
  m = plat.match(/\b((?:SKODA|ŠKODA|VW|VOLKSWAGEN|AUDI|SEAT|CUPRA)\b[^|]{2,40}?)\s+\d{2}[\/.]\d{2}[\/.]\d{4}/i);
  if (m) r.modele = m[1].trim();

  // Code site DCS (« GIDASKOHOE », 1er mot de la ligne « N°OR ») → site
  m = plat.match(/\b(G[I1l]DA[A-Z0-9]{3,8})\b/) || plat.match(/\b([A-Z]{6,14})\s+N\s*[°º"'o0*]?\s*[O0]\s*R\b/);
  if (m) r.code_site = m[1];
  r.site = dcsSite(r.code_site);

  // Plainte client : texte du tableau sous la 1re intervention (avant les lignes pièces),
  // sinon de « LE CLIENT … » jusqu'à « *** » ou « GARANTIE »
  var lignes = t.split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  r.plainte = dcsPlainte(lignes);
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
  { k: 'site',       nom: 'site',             l: 'Site' },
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
      : c.k === 'site'
        ? '<select id="dcs-v-site"' + (dcsSiteVerrouille() ? ' disabled' : '') + '><option value="">—</option>' + Object.keys(KVPS_MAP).map(function (s) {
            return '<option' + (s === v ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>'
          + (dcsSiteVerrouille() && v && actuel && v !== actuel ? '<div class="dcs-warn">⚠ La capture est un OR de ' + esc(v) + ', vous êtes connecté(e) sur ' + esc(actuel) + '</div>' : '')
        : '<input type="text" id="dcs-v-' + c.k + '" value="' + esc(v) + '">';
    var coche = v && !(c.k === 'site' && dcsSiteVerrouille());
    h += '<tr><td><input type="checkbox" id="dcs-c-' + c.k + '"' + (coche ? ' checked' : '') + (c.k === 'site' && dcsSiteVerrouille() ? ' disabled' : '') + '></td><td>' + c.l +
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

// Usager connecté sur un site : le site ne change pas (seule TeamGarantie choisit le site)
function dcsSiteVerrouille() { return typeof G !== 'undefined' && G.role !== 'team'; }

function dcsAppliquer() {
  var n = 0;
  DCS_CHAMPS.forEach(function (c) {
    var cb = ge('dcs-c-' + c.k), el = ge('dcs-v-' + c.k);
    if (!cb || !cb.checked || !el || !el.value.trim()) return;
    if (c.k === 'site') {
      if (dcsSiteVerrouille() || !KVPS_MAP[el.value]) return;
      if (typeof selectSite === 'function') selectSite(null, el.value); else sv('site', el.value);
      n++; return;
    }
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
