'use strict';
// ═══════════════════════════════════════════════════════════════════
// CAPTURE ELSAPRO → véhicule pour la recherche DG IDEAL
//
// Comme « Remplir depuis DCS Net » : la capture est lue DANS LE NAVIGATEUR
// (Tesseract.js, même outil), rien n'est envoyé sur Internet.
// On lit l'en-tête véhicule d'ElsaPro :
//   (00000, TMBXXXXXXXX000000, KAROQ AMB TS110/1,5A7A, 2023, NU73MD, DXDB, VHQ, NOM PRENOM)
// → châssis, modèle (car. 7-8 du châssis), libellé, moteur (4 lettres), boîte (3 car.).
// Le nom du client et l'immatriculation ne sont JAMAIS repris.
// Plan B : bloc « Données véhicule » (N° châssis, Modèle, LRM, LBV).
// ═══════════════════════════════════════════════════════════════════
var _elsa = { images: [], resultat: null, texte: '' };

// Moteur : 4 lettres (l'OCR confond parfois 0/O, 1/I, 5/S, 8/B)
function elsaLettres(t) { return String(t || '').toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B'); }

function elsaAnalyser(texte) {
  var T = String(texte || '').replace(/[|]/g, 'I');
  var r = { vin: '', modele: '', type: '', libelle: '', annee: '', moteur: '', boite: '' };
  r.vin = (typeof dcsVIN === 'function' ? dcsVIN(T) : ((T.toUpperCase().match(/[A-HJ-NPR-Z0-9]{17}/) || [''])[0])) || '';
  // En-tête « ( n°, VIN, libellé, année, immat, MOTEUR, BOITE, nom ) »
  var lignes = T.split(/\n/), entete = '';
  for (var i = 0; i < lignes.length; i++) {
    var l = lignes[i].replace(/\s+/g, ' ');
    if (r.vin && l.toUpperCase().replace(/\s/g, '').indexOf(r.vin) !== -1 && /,/.test(l)) { entete = l; break; }
  }
  if (entete) {
    var apres = entete.toUpperCase().replace(/\s/g, ' ');
    var k = apres.replace(/\s/g, '').indexOf(r.vin);
    // on se place après le VIN dans la ligne (en ignorant les espaces)
    var n = 0, pos = 0;
    for (; pos < apres.length && n < k + 17; pos++) if (apres[pos] !== ' ') n++;
    var toks = apres.slice(pos).replace(/[()]/g, '').split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s !== ''; });
    var iAn = -1;
    toks.forEach(function (t, j) { if (iAn < 0 && /^(19|20)\d\d$/.test(t)) iAn = j; });
    if (iAn > 0) { r.libelle = toks.slice(0, iAn).join(',').replace(/^[^A-Z0-9]+/, '').trim(); r.annee = toks[iAn]; }
    // moteur = 4 lettres SUIVI de la boîte (3 caractères) : évite de prendre un nom de client de 4 lettres
    // Type véhicule (ex. CD13CM) : juste après l'année, 6 caractères — ses 2 premiers = code modèle
    var tt = iAn >= 0 && toks[iAn + 1] ? toks[iAn + 1].replace(/\s/g, '') : '';
    if (/^[A-Z0-9]{6}$/.test(tt) && /\d/.test(tt)) r.type = tt;
    for (var j = Math.max(iAn + 1, 0); j < toks.length - 1; j++) {
      var m4 = elsaLettres(toks[j]);
      if (/^[A-Z]{3,4}$/.test(m4) && /^[A-Z0-9]{3}$/.test(toks[j + 1])) { r.moteur = m4; r.boite = toks[j + 1]; break; }
    }
  }
  // Plan B : libellés du bloc « Données véhicule »
  var U = T.toUpperCase();
  // Lignes « LRM » / « LBV » : complètent l'en-tête ; si les deux lectures diffèrent, on le signale
  r.doute = {};
  // moteur : 3 lettres (anciens, ex. BXE) ou 4 (ex. DFGA)
  var mL = U.match(/\bL[RA]M\b\s*:?\s*([A-Z0-9]{3,4})\b/), mB = U.match(/\bL[BE8]V\b\s*:?\s*([A-Z0-9]{3})\b/);
  if (mL) { var lrm = elsaLettres(mL[1]); if (!r.moteur) r.moteur = lrm; else if (lrm !== r.moteur) r.doute.moteur = lrm; }
  if (mB) { if (!r.boite) r.boite = mB[1]; else if (mB[1] !== r.boite) r.doute.boite = mB[1]; }
  if (!r.libelle) { var mM = T.match(/Mod[eè]le\s*:?\s*([^\n]{3,40})/i); if (mM) r.libelle = mM[1].trim(); }
  // Ligne « Type : CD13CM » du bloc Données véhicule
  // (l'en-tête, en gras, est mieux lu : il prime ; la ligne sert de secours ou de contrôle)
  var mT = U.match(/\bTYPE\s*:?\s*([A-Z0-9]{6})\b/);
  if (mT && /\d/.test(mT[1])) { if (!r.type) r.type = mT[1]; else if (mT[1] !== r.type) r.doute.type = mT[1]; }
  // Code modèle GBS = 2 premiers caractères du Type (CD13CM → CD) ; à défaut, caractères 7-8 du châssis
  r.modele = r.type ? r.type.slice(0, 2) : (r.vin ? r.vin.slice(6, 8) : '');
  return r;
}

function ouvrirElsaCapture() {
  _elsa.images = []; _elsa.resultat = null;
  ge('elsa-resultat').innerHTML = ''; ge('elsa-etat').textContent = '';
  ge('elsa-appliquer').style.display = 'none';
  elsaGalerie();
  ge('elsa-modal').classList.add('open');
  if (typeof dcsChargerTesseract === 'function') dcsChargerTesseract().catch(function () {});
}
// À la fermeture, la capture et le texte lu (qui contiennent le nom du client) sont oubliés
function fermerElsaCapture() { ge('elsa-modal').classList.remove('open'); _elsa.images = []; _elsa.texte = ''; ge('elsa-resultat').innerHTML = ''; elsaGalerie(); }
function elsaAjouterImage(src) { _elsa.images = [src]; elsaGalerie(); elsaLire(); }
function elsaAjouterFichiers(files) {
  [].forEach.call(files || [], function (f) {
    if (!/^image\//.test(f.type)) return;
    var rd = new FileReader(); rd.onload = function () { elsaAjouterImage(rd.result); }; rd.readAsDataURL(f);
  });
}
function elsaGalerie() {
  ge('elsa-galerie').innerHTML = _elsa.images.map(function (s) { return '<div class="dcs-vign"><img src="' + s + '" alt=""></div>'; }).join('');
  ge('elsa-zone-txt').innerHTML = _elsa.images.length
    ? '🔁 Remplacer la capture : <strong>Ctrl+V</strong>, glisser ou cliquer'
    : '<strong>Ctrl+V</strong> (après Windows + Maj + S), glisser une image ou <strong>cliquer</strong>';
}
// Capture de l'onglet ou de la fenêtre ElsaPro SANS quitter la page Kulanz :
// CaptureController « no-focus-change » empêche Chrome / Edge de basculer sur l'onglet capturé.
function elsaRevenir() { try { window.focus(); } catch (e) { /* ignoré */ } }
function elsaCapturer() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { toast('Capture non disponible : utilisez Windows + Maj + S puis Ctrl+V'); return; }
  var cc = null;
  try { if (window.CaptureController) cc = new CaptureController(); } catch (e) { cc = null; }
  var opts = { video: true, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude' };
  if (cc) opts.controller = cc;
  navigator.mediaDevices.getDisplayMedia(opts).then(function (flux) {
    // doit être appelé tout de suite après le choix, sinon le navigateur a déjà changé d'onglet
    try { if (cc && cc.setFocusBehavior) cc.setFocusBehavior('no-focus-change'); } catch (e) { /* ignoré */ }
    elsaRevenir();
    var v = document.createElement('video'); v.srcObject = flux; v.muted = true;
    return v.play().then(function () { return new Promise(function (ok) { setTimeout(ok, 400); }); }).then(function () {
      var c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      flux.getTracks().forEach(function (tr) { tr.stop(); });
      elsaRevenir();
      elsaAjouterImage(c.toDataURL('image/png'));
    });
  }).catch(function () { elsaRevenir(); });
}
// Préparation propre à ElsaPro : agrandie, en simple niveaux de gris.
// (Le seuillage fort de DCS Net abîme le petit texte gris des champs ElsaPro :
// « 1K212A » devenait « 1K2125 », « BXE » n'était pas reconnu.)
function elsaPreparer(src) {
  return new Promise(function (ok, ko) {
    var img = new Image();
    img.onload = function () {
      var f = img.width < 1000 ? 3 : img.width < 2200 ? 2 : 1;
      var c = document.createElement('canvas');
      c.width = img.width * f; c.height = img.height * f;
      var x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, c.width, c.height);
      var d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      for (var i = 0; i < p.length; i += 4) {
        var g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
        p[i] = p[i + 1] = p[i + 2] = g;
      }
      x.putImageData(d, 0, 0);
      ok(c);
    };
    img.onerror = function () { ko(new Error('image')); };
    img.src = src;
  });
}
function elsaLire() {
  var etat = ge('elsa-etat');
  ge('elsa-appliquer').style.display = 'none';
  etat.innerHTML = '<span class="dcs-spin"></span> Préparation de l\'outil de lecture…';
  dcsChargerTesseract(function (st, p) {
    if (st === 'recognizing text') etat.innerHTML = '<span class="dcs-spin"></span> Lecture… ' + Math.round(p * 100) + ' %';
  }).then(function (w) {
    return elsaPreparer(_elsa.images[0]).then(function (c) { return w.recognize(c); });
  }).then(function (res) {
    _elsa.texte = res.data.text;
    _elsa.resultat = elsaAnalyser(_elsa.texte);
    elsaAfficher(_elsa.resultat);
    etat.textContent = '';
  }).catch(function (e) {
    etat.innerHTML = e && e.message === 'reseau'
      ? '⚠ Impossible de charger l\'outil de lecture (réseau de l\'entreprise ?). Saisissez les champs à la main ci-dessous.'
      : '⚠ Lecture impossible : ' + esc(e && e.message || e);
    elsaAfficher(elsaAnalyser(''));
  });
}
var ELSA_CHAMPS = [
  { k: 'vin', l: 'Châssis' }, { k: 'libelle', l: 'Véhicule' }, { k: 'type', l: 'Type véhicule' }, { k: 'modele', l: 'Code modèle (2 premiers car. du Type)' },
  { k: 'moteur', l: 'Moteur (LRM)' }, { k: 'boite', l: 'Boîte (LBV)' }
];
function elsaAfficher(r) {
  var tech = typeof dgiEspaceTech === 'function' && dgiEspaceTech();
  var chForm = typeof dgiChassisCourant === 'function' ? dgiChassisCourant() : (gv('chassis') || '').toUpperCase();
  var h = '<table class="dcs-tab"><tr><th>Champ</th><th>Lu sur ElsaPro (modifiable)</th></tr>';
  ELSA_CHAMPS.forEach(function (c) {
    var v = r[c.k] || '';
    h += '<tr><td>' + c.l + (c.k === 'vin' && v && chForm && v !== chForm ? ' <span class="dcs-warn">≠ châssis de la demande (' + esc(chForm) + ')</span>' : '')
      + (c.k !== 'libelle' && c.k !== 'type' && !v ? ' <span class="dcs-warn">non lu</span>' : '')
      + (r.doute && r.doute[c.k] ? ' <span class="dcs-warn">à vérifier : lu aussi « ' + esc(r.doute[c.k]) + ' »</span>' : '') + '</td>'
      + '<td><input type="text" id="elsa-v-' + c.k + '" value="' + esc(v) + '"' + (c.k === 'vin' || c.k === 'type' ? ' oninput="elsaMajModele()"' : '') + '></td></tr>';
  });
  h += '</table>';
  if (_elsa.texte) h += '<details class="dcs-brut"><summary>Texte lu (pour contrôle)</summary><pre>' + esc(_elsa.texte) + '</pre></details>';
  ge('elsa-resultat').innerHTML = h;
  ge('elsa-appliquer').style.display = '';
}
function elsaMajModele() {
  var t = (ge('elsa-v-type') && ge('elsa-v-type').value || '').trim().toUpperCase();
  var v = (ge('elsa-v-vin').value || '').trim().toUpperCase();
  if (t.length >= 2) ge('elsa-v-modele').value = t.slice(0, 2);
  else if (v.length === 17) ge('elsa-v-modele').value = v.slice(6, 8);
}
function elsaAppliquer() {
  var g = function (k) { return (ge('elsa-v-' + k).value || '').trim(); };
  var veh = { vin: g('vin').toUpperCase(), libelle: g('libelle'), modele: g('modele').toUpperCase(), type: g('type').toUpperCase(),
    moteur: elsaLettres(g('moteur')).replace(/[^A-Z]/g, '').slice(0, 4), boite: g('boite').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) };
  var tech = typeof dgiEspaceTech === 'function' && dgiEspaceTech();
  var chForm = typeof dgiChassisCourant === 'function' ? dgiChassisCourant() : (gv('chassis') || '').toUpperCase();
  if (veh.vin && chForm && veh.vin !== chForm && !confirm('Le châssis lu sur ElsaPro (' + veh.vin + ') est différent de celui ' + (tech ? 'du commentaire' : 'de la demande') + ' (' + chForm + ').\n\nUtiliser quand même ce véhicule pour la recherche ?')) return;
  if (veh.vin && !chForm && tech) {
    TQ.d.vin = veh.vin;
    var iv = document.querySelector('[data-tk="vin"]'); if (iv) iv.value = veh.vin;
    if (typeof techSauveBrouillon === 'function') techSauveBrouillon();
    if (typeof techMajManques === 'function') techMajManques();
  } else if (veh.vin && !chForm) { sv('chassis', veh.vin); try { ge('chassis').dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* ignoré */ } }
  G._dgiVeh = veh;
  fermerElsaCapture();
  if (typeof dgiMajVehicule === 'function') dgiMajVehicule();
  toast('✔ Véhicule ElsaPro lu : modèle ' + (veh.modele || '?') + ' · moteur ' + (veh.moteur || '?') + ' · boîte ' + (veh.boite || '?'));
}
document.addEventListener('paste', function (e) {
  var m = ge('elsa-modal');
  if (!m || !m.classList.contains('open')) return;
  var items = (e.clipboardData && e.clipboardData.items) || [], trouve = false;
  [].forEach.call(items, function (it) { if (it.kind === 'file' && /^image\//.test(it.type)) { trouve = true; elsaAjouterFichiers([it.getAsFile()]); } });
  if (trouve) e.preventDefault();
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && ge('elsa-modal') && ge('elsa-modal').classList.contains('open')) fermerElsaCapture();
});
