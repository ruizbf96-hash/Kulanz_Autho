/* =============================================================
   Espace Technicien — saisie en ligne du commentaire technicien
   Trois volets : saisir un commentaire, consulter ceux déjà
   envoyés, installer l'application sur le téléphone.
   Entrée libre depuis l'écran de connexion, sans mot de passe.
   ============================================================= */

var TQ = { vue: 'saisie', d: null, pret: false };

var TECH_CONDITIONS = ['À froid','À chaud','Au démarrage','En roulant','À l\'arrêt','En charge',
  'Au freinage','En virage','Sur route dégradée','Sous la pluie','Intermittent','Permanent'];

// cases OUI / NON / N/A (les anciens dossiers ont true / false)
var TECH_TRI = ['videoCad','videoDefaut','protocole','td1','tpi','rappel','videoPiece','dgIdeal','adaptation','purge','codage','etalonnage',
  'ctrlDefaut','ctrlMemoire','ctrlEssai','ctrlAdas','cOr','cProto','cTpi','cVideoPiece','cServiceCam','cMagasin'];
// rubriques obligatoires : OUI ou NON seulement (pas de N/A)
var TECH_OBLIG = ['videoCad','videoDefaut','protocole','td1','ctrlDefaut','ctrlMemoire','ctrlEssai','cOr','cProto'];
function techNormTri(d) {
  if (!d) return d;
  TECH_OBLIG.forEach(function(k) { if (d[k] === 'na') d[k] = null; });
  if (d.adasSO === true && d.ctrlAdas !== true && d.ctrlAdas !== 'oui') d.ctrlAdas = 'na';
  TECH_TRI.forEach(function(k) { if (d[k] === true) d[k] = 'oui'; else if (d[k] === false || d[k] === undefined) d[k] = null; });
  d.adasSO = d.ctrlAdas === 'na';
  return d;
}
function techVide() {
  return techNormTri({
    or:'', vin:'', technicien:'', site:'',
    plainte:'', reproduit:null, conditions:[], conditionsTxt:'',
    videoDefaut:false, protocole:false, td1:false, tpi:false, tpiNum:'',
    rappel:null, drt:null, drtNum:'',
    tpiConstate:null, tpiApplicable:null, tpiType:null, svm:'', versionAvant:'', versionApres:'',
    rappelProbleme:'', kmInitial:'', kmFinal:'',
    codes:[{c:'',l:''},{c:'',l:''},{c:'',l:''}], valeurs:'',
    planLance:null, planAbouti:null, tests:'', causes:'',
    cause:'', refPiece:'', nature:[], constat:[], videoPiece:false,
    dgIdeal:false, dgIdealNum:'', codeDommage:'',
    deposes:'', adaptation:false, adaptationTxt:'', purge:false, purgeTxt:'',
    codage:false, codageTxt:'', etalonnage:false, etalonnageTxt:'', travaux:'', videoCad:null,
    ctrlDefaut:false, ctrlMemoire:false, ctrlEssai:false, ctrlAdas:false, adasSO:false,
    cOr:false, cProto:false, cTpi:false, cVideoPiece:false, cServiceCam:false, cMagasin:false,
    codeFab:'', sigTechNom:'', sigTechIni:'', sigMecaNom:'', sigMecaIni:'', sigChefNom:'', sigChefIni:'',
    partie:1, parties:{}, plainteN:1,
    source:'site'
  });
}

/* ---------- les 3 parties de la feuille -------------------
   Même découpage que l'application atelier : chaque personne
   remplit sa partie, signe (nom + initiales) et l'enregistre ;
   les 3 parties se rejoignent sous le même n° d'OR. */
var TECH_PARTIES = [
  { n:1, k:'diag', t:'Diagnostic',           qui:'technicien diagnostic', sig:'Tech', role:'technicien',  etapes:[1,2,3,4,5] },
  { n:2, k:'trav', t:'Travaux / Réparation', qui:'mécanicien',            sig:'Meca', role:'mecanicien',  etapes:[6,7] },
  { n:3, k:'ctrl', t:'Contrôle final',       qui:'chef d\'atelier',       sig:'Chef', role:'chefAtelier', etapes:[8] }
];
var TECH_CHAMPS = {
  diag: ['plainte','reproduit','conditions','conditionsTxt','videoDefaut','protocole','td1','tpi','tpiNum',
         'rappel','drt','drtNum','tpiConstate','tpiApplicable','tpiType','rappelProbleme',
         'codes','valeurs','planLance','planAbouti','tests','causes','cause','refPiece','nature','constat',
         'videoPiece','dgIdeal','dgIdealNum','codeDommage','sigTechNom','sigTechIni'],
  trav: ['tpiType','codes','svm','versionAvant','versionApres','kmInitial','kmFinal','deposes','adaptation','adaptationTxt','purge','purgeTxt','codage','codageTxt',
         'etalonnage','etalonnageTxt','travaux','videoCad','codeFab','ctrlDefaut','ctrlMemoire','ctrlEssai','ctrlAdas','adasSO',
         'sigMecaNom','sigMecaIni'],
  ctrl: ['cOr','cProto','cTpi','cVideoPiece','cServiceCam','cMagasin','sigChefNom','sigChefIni']
};
/* ---------- 3 types de feuille ------------------------------
   Le choix se fait à l'étape 2 :
   - TPI cochée          → feuille TPI (évaluation, puis mise à jour ou réparation)
   - Action rappel cochée → feuille Action rappel (problème constaté, travaux additionnels)
   - sinon               → feuille standard (diagnostic complet, étapes 1 à 8)
   Les étapes de chaque partie suivent le type ; la numérotation aussi. */
var TECH_ETAPES = {
  std:    { diag: [1, 2, 3, 4, 5],  trav: [6, 7],    ctrl: [8] },
  tpi:    { diag: [1, 2, 'T'],      trav: ['TT', 7], ctrl: [8] },
  rappel: { diag: [1, 2, 'A'],      trav: ['W', 7],  ctrl: [8] }
};
function techEtapes(k, d) { return TECH_ETAPES[typeFeuille(d || TQ.d || {})][k]; }
// numéro affiché de chaque étape (1, 2, 3… dans l'ordre de la feuille)
function techNumeros(d) {
  var t = TECH_ETAPES[typeFeuille(d || TQ.d || {})], seq = t.diag.concat(t.trav, t.ctrl), n = {};
  seq.forEach(function(e, i) { n[e] = i + 1; });
  return n;
}
var TECH_SIG_TITRE = {
  diag: 'Fin du diagnostic — nom et initiales du technicien',
  trav: 'Fin des travaux — nom et initiales du mécanicien',
  ctrl: 'Contrôle final — nom et initiales du chef d\'atelier'
};
function techPartie() { var d = TQ.d || {}; return TECH_PARTIES[Math.min(3, Math.max(1, +d.partie || 1)) - 1]; }
function techPartieFaite(k) { var p = (TQ.d && TQ.d.parties) || {}; return !!(p[k] && p[k].le); }
function techChoisirPartie(n) { TQ.d.partie = n; techSauveBrouillon(); renderTechCorps(); window.scrollTo(0, 0); }
function techDateCourte(iso) {
  var x = new Date(iso); if (isNaN(x)) return '';
  return x.toLocaleDateString('fr-FR') + ' ' + x.toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' });
}
// Nom + initiales en fin de partie : vaut signature sur le PC
function tSig(P, titre) {
  return '<div class="t-sig">'
    + '<div class="t-sig-h">✍ ' + titre + '</div>'
    + '<div class="t-grid2">'
    + '<div>' + tLb('Nom et prénom') + tInp('sig' + P.sig + 'Nom', '') + '</div>'
    + '<div>' + tLb('Initiales', '— valent signature') + tInp('sig' + P.sig + 'Ini', 'Ex. : P.D.', '140px') + '</div>'
    + '</div></div>';
}

// Téléphone ou tablette : le technicien va directement sur l'application atelier
// (plein écran, installable, fonctionne sans réseau), pas sur le site complet.
function estMobile() {
  try {
    return window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  } catch (e) { return false; }
}
// Session technicien de cet onglet : un rafraîchissement de la page
// revient sur l'onglet Technicien, avec la feuille en cours.
// (sessionStorage : oublié à la fermeture de l'onglet → nouvelle connexion = formulaire vide)
var TECH_SESSION = 'gea_tech_session', TECH_ENCOURS = 'gea_tech_encours';
function techOublierSession() {
  try { sessionStorage.removeItem(TECH_SESSION); sessionStorage.removeItem(TECH_ENCOURS); } catch (e) {}
}
function loginTech(restaurer) {
  if (G.test && estMobile()) { location.href = urlAtelier(); return; }
  try { sessionStorage.setItem(TECH_SESSION, '1'); } catch (e) {}
  G.role = 'tech';
  G.site = '';
  ouvrirApp();
  ge('h-role').textContent = '🔧 Technicien';
  var bd = ge('btn-debloquer'); if (bd) bd.style.display = 'none';
  ['tab-form','tab-demandes','tab-histo','tab-commentaires'].forEach(function(id) {
    var e = ge(id); if (e) e.style.display = 'none';
  });
  var sb = ge('site-bar'); if (sb) sb.style.display = 'none';
  var dw = ge('dash-wrap'); if (dw) dw.classList.remove('on');
  var nf = ge('nav-filtres'); if (nf) nf.style.display = 'none';
  var t = ge('tab-tech'); if (t) t.style.display = 'block';
  if (!TQ.d) TQ.d = techVide();
  // à chaque connexion : formulaire vide (les brouillons enregistrés restent dans la liste)
  TQ.d = techVide(); TQ.vue = 'saisie'; G._dgiVeh = null;
  try { localStorage.removeItem('gea_tech_brouillon'); } catch (e) {}
  if (restaurer === true) {
    // page rafraîchie : on reprend la feuille et la vue telles qu'elles étaient
    try {
      var enc = JSON.parse(sessionStorage.getItem(TECH_ENCOURS) || 'null');
      if (enc && enc.d) { TQ.d = techNormTri(enc.d); TQ.vue = enc.vue || 'saisie'; }
    } catch (e) {}
  }
  try { sessionStorage.removeItem(TECH_ENCOURS); } catch (e) {}
  TQ.site = techSiteMemo();
  if (typeof CT !== 'undefined') CT.site = TQ.site;
  if (TQ.site && !TQ.d.site) TQ.d.site = TQ.site;
  // Le technicien n'a pas de compte : on ouvre une session anonyme
  // pour que la base puisse refuser les écritures venues d'ailleurs.
  // Sans e-mail, ce compte n'obtient aucun droit TeamGarantie.
  if (typeof firebase !== 'undefined' && firebase.auth && !firebase.auth().currentUser) {
    firebase.auth().signInAnonymously()
      .then(function() { if (typeof startListenerCommentaires === 'function') startListenerCommentaires(); if (typeof startListenerPJ === 'function') startListenerPJ(); })
      .catch(function(e) {
        console.warn('Connexion anonyme refusée', e);
        toast('⚠ Activez la connexion anonyme dans Firebase → Authentication');
      });
  } else {
    if (typeof startListenerCommentaires === 'function') startListenerCommentaires();
    if (typeof startListenerPJ === 'function') startListenerPJ();
  }
  showPage('tech', ge('tab-tech'));
}

/* ---------- briques ----------------------------------------- */
function tLb(t, ex) {
  return '<div class="t-lb">' + t + (ex ? ' <span class="t-ex">' + ex + '</span>' : '') + '</div>';
}
function tInp(k, ph, w) {
  return '<input class="t-fld" data-tk="' + k + '" placeholder="' + esc(ph || '') + '"'
    + (w ? ' style="max-width:' + w + '"' : '') + ' autocomplete="off">';
}
function tTa(k, ph, rows) {
  return '<textarea class="t-fld t-ta" data-tk="' + k + '" rows="' + (rows || 3) + '" placeholder="'
    + esc(ph || '') + '"></textarea>';
}
function tQ(txt, k) {
  return '<div class="t-q"><span class="t-qt">' + txt + '</span>'
    + '<span class="t-seg"><button type="button" class="t-y" data-tv="' + k + '" data-v="oui">OUI</button>'
    + '<button type="button" class="t-n" data-tv="' + k + '" data-v="non">NON</button></span></div>';
}
function tChk(k, txt, req) {
  return '<div class="t-q t-tri' + (req ? ' t-req' : '') + '"><span class="t-qt">' + txt + (req ? ' <b class="t-oblig">*</b>' : '') + '</span>'
    + '<span class="t-seg"><button type="button" class="t-y" data-tv="' + k + '" data-v="oui">OUI</button>'
    + '<button type="button" class="t-n" data-tv="' + k + '" data-v="non">NON</button>'
    + (req === 1 ? '' : '<button type="button" class="t-na" data-tv="' + k + '" data-v="na">N/A</button>') + '</span></div>';
}
// vidéos longues ou détaillées : ServiceCam, nommées « N° OR Plainte A »
function tNoteSC() {
  var d = TQ.d || {}, nom = (String(d.or || '').trim() || 'N° OR') + ' Plainte ' + plLettre(d.plainteN);
  return '<div class="t-sc-note">Pour des vidéos plus longues ou détaillées, merci d\'utiliser <b>ServiceCam</b> avec le N° OR + plainte : <b class="t-sc-nom">' + esc(nom) + '</b></div>';
}
function techMajNomSC() {
  var d = TQ.d || {}, nom = (String(d.or || '').trim() || 'N° OR') + ' Plainte ' + plLettre(d.plainteN);
  [].forEach.call(document.querySelectorAll('.t-sc-nom'), function(b) { b.textContent = nom; });
}
/* ---------- vidéos filmées au téléphone (code QR) ----------
   Case « Vidéo … réalisée » sur OUI → un code QR ouvre l'application
   atelier directement sur la bonne vidéo (OR, plainte, châssis
   pré-remplis). La vidéo filmée est chiffrée, nommée
   automatiquement, et la réception s'affiche ici en direct.       */
function tVidPJ(k) { return '<div class="t-vpj" data-tvk="' + k + '"></div>'; }
function techUrlVideo(k) {
  var d = TQ.d || {};
  return urlAtelier() + '?or=' + encodeURIComponent(String(d.or || '').trim()) + '&pl=' + (+d.plainteN || 1)
    + (d.vin ? '&vin=' + encodeURIComponent(String(d.vin).trim()) : '')
    + (d.site ? '&site=' + encodeURIComponent(d.site) : '') + '&vid=' + k;
}
function techQRVideo(k) {
  if (typeof qrcode !== 'function') return '';
  try { var q = qrcode(0, 'M'); q.addData(techUrlVideo(k)); q.make(); return q.createSvgTag({ cellSize: 2, margin: 1, scalable: true }); }
  catch (e) { return ''; }
}
function techHeure(iso) {
  var d = iso ? new Date(iso) : null;
  return d ? d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
}
var _techPJT = null;
function techMajPJBientot() { clearTimeout(_techPJT); _techPJT = setTimeout(techMajPJ, 500); }
function techMajPJ() {
  var d = TQ.d; if (!d || typeof PJ_TYPES === 'undefined') return;
  var cle = cleCommentaire(d.or, d.plainteN), aOR = !!String(d.or || '').trim();
  [].forEach.call(document.querySelectorAll('[data-tvk]'), function(box) {
    var k = box.dataset.tvk, T = PJ_TYPES[k], m = cle ? pjDernier(cle, k) : null, h = '';
    if (m) {
      if (d[T.champ] !== 'oui') { d[T.champ] = 'oui'; techSauveBrouillon(); [].forEach.call(document.querySelectorAll('[data-tv="' + T.champ + '"]'), function(b) { b.classList.toggle('on', b.dataset.v === 'oui'); }); }
      h = '<div class="t-vpj-ok">🎬 <b>' + esc(T.nom) + ' reçue</b> · ' + pjTaille(m.taille || 0) + ' · ' + esc(techHeure(m.t))
        + (m.etat === 'archive' ? ' · <span class="t-vpj-arch">✔ archivée</span>' : '')
        + ' <button type="button" class="t-vpj-re" data-tvqr="' + k + '">📱 Refaire</button></div>'
        + (box.dataset.ouvert === '1' ? techVidQRHTML(k, aOR) : '');
    } else if (d[T.champ] === 'oui') {
      h = techVidQRHTML(k, aOR);
    }
    if (box.innerHTML !== h) box.innerHTML = h;
  });
  [].forEach.call(document.querySelectorAll('[data-tvqr]'), function(b) {
    b.onclick = function() { var box = b.closest('[data-tvk]'); box.dataset.ouvert = box.dataset.ouvert === '1' ? '' : '1'; techMajPJ(); };
  });
  techMajDGI(cle, aOR);
}
function techVidQRHTML(k, aOR) {
  var d = TQ.d, T = PJ_TYPES[k];
  if (!aOR) return '<div class="t-vpj-qr t-vpj-wait">📱 Saisissez le N° OR (étape 1) pour afficher le code QR de la vidéo.</div>';
  var nom = pjNomFichier(k, d.or, d.plainteN, 'video/mp4', null, null, d.vin);
  return '<div class="t-vpj-qr"><a href="' + esc(techUrlVideo(k)) + '" target="_blank" rel="noopener" class="t-vpj-code" title="Ouvrir l\'application atelier sur cette vidéo">' + techQRVideo(k) + '</a>'
    + '<div class="t-vpj-tx"><b>📱 Scannez avec le téléphone</b> : l\'application s\'ouvre sur « ' + esc(T.nom) + ' » (' + VID_MAX_TXT + ').'
    + '<br>Nom automatique : <b class="t-vpj-nom">' + esc(nom) + '</b>'
    + '<br><span class="t-vpj-att">⏳ En attente de la vidéo…</span></div></div>';
}
var VID_MAX_TXT = '30 s max.';

/* ---------- fiche DG IDEAL jointe (PDF) --------------------- */
function techMajDGI(cle, aOR) {
  var box = ge('t-pj-dgi'); if (!box) return;
  var d = TQ.d, m = cle ? pjDernier(cle, 'dgi') : null, h;
  if (TQ.envoiDGI) h = '<div class="t-drop t-drop-on">⏳ ' + esc(TQ.envoiDGI) + '</div>';
  else if (m) h = '<div class="t-vpj-ok">📄 <b>Fiche DG IDEAL jointe</b> · ' + pjTaille(m.taille || 0) + ' · ' + esc(techHeure(m.t))
      + (m.etat === 'archive' ? ' · <span class="t-vpj-arch">✔ archivée</span>' : '')
      + ' <label class="t-vpj-re">Remplacer<input type="file" accept="application/pdf,.pdf" hidden data-tdgif></label></div>';
  else h = '<label class="t-drop" id="t-drop-dgi">📎 <b>Joindre la fiche DG IDEAL (PDF)</b> — cliquer ou glisser le fichier ici'
      + (aOR ? '<br><small>Nom automatique : ' + esc(pjNomFichier('dgi', d.or, d.plainteN, 'application/pdf', d.dgIdealNum, null, d.vin)) + '</small>' : '<br><small>Saisissez d\'abord le N° OR (étape 1)</small>')
      + '<input type="file" accept="application/pdf,.pdf" hidden data-tdgif></label>';
  if (box.innerHTML !== h) box.innerHTML = h;
  var inp = box.querySelector('[data-tdgif]');
  if (inp) inp.onchange = function() { if (inp.files && inp.files[0]) techJoindreDGI(inp.files[0]); inp.value = ''; };
  var z = ge('t-drop-dgi');
  if (z && !z._ok) {
    z._ok = true;
    z.ondragover = function(e) { e.preventDefault(); z.classList.add('t-drop-on'); };
    z.ondragleave = function() { z.classList.remove('t-drop-on'); };
    z.ondrop = function(e) { e.preventDefault(); z.classList.remove('t-drop-on'); var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) techJoindreDGI(f); };
  }
}
function techJoindreDGI(f) {
  var d = TQ.d;
  if (!String(d.or || '').trim()) { toast('⚠ Saisissez d\'abord le N° OR (étape 1)'); return; }
  if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) { toast('⚠ La fiche DG IDEAL doit être un fichier PDF'); return; }
  if (f.size > PJ_MAX_DGI) { toast('⚠ Fichier trop lourd (' + pjTaille(f.size) + ', 10 Mo au plus)'); return; }
  if (!pjChiffrementPret()) { toast('⚠ Envoi chiffré indisponible : clé publique TeamGarantie absente'); return; }
  var blob = f.type ? f : new Blob([f], { type: 'application/pdf' });
  TQ.envoiDGI = 'Chiffrement et envoi de la fiche…'; techMajPJ();
  pjEnvoyerSite(blob, { k: 'dgi', or: d.or, vin: d.vin, n: d.plainteN, par: d.technicien || d.sigTechNom, site: d.site, extra: d.dgIdealNum }, function(i, n) {
    TQ.envoiDGI = 'Envoi de la fiche… ' + Math.round(i / n * 100) + ' %'; techMajPJ();
  }).then(function(p) {
    TQ.envoiDGI = null;
    if (d.dgIdeal !== 'oui') d.dgIdeal = 'oui';
    techSauveBrouillon(); brancherForm();
    toast('📄 Fiche DG IDEAL envoyée : ' + p.nom, 4000);
  }).catch(function(e) {
    TQ.envoiDGI = null; techMajPJ();
    var m = String((e && (e.code || e.message)) || e);
    toast(/permission/i.test(m) ? '⚠ Envoi refusé : règles Firebase des pièces jointes à mettre à jour' : '⚠ Envoi impossible : ' + m, 5000);
  });
}

function tChoix(k, txt, opts) {
  return '<div class="t-q t-choix"><span class="t-qt">' + txt + ' <b class="t-oblig">*</b></span><span class="t-seg">'
    + opts.map(function(o) { return '<button type="button" class="t-c" data-tv="' + k + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('')
    + '</span></div>';
}
function tChips(k, list) {
  return '<div class="t-chips">' + list.map(function(o) {
    return '<button type="button" class="t-chip" data-tch="' + k + '" data-v="' + esc(o) + '">' + esc(o) + '</button>';
  }).join('') + '</div>';
}
function tEtape(n, titre, corps, noir) {
  return '<section class="t-etape"><div class="t-eh"><span class="t-en' + (noir ? ' k' : '') + '">' + n
    + '</span><h3>' + titre + '</h3></div><div class="t-ec">' + corps + '</div></section>';
}

/* ---------- la page ----------------------------------------- */
/* ---------- site de l'atelier --------------------------------
   Chaque poste choisit son site une fois (mémorisé) : la feuille
   est rattachée à ce site et la liste n'affiche que ses dossiers. */
function techSiteMemo() { try { return localStorage.getItem('gea_tech_site') || ''; } catch (e) { return ''; } }
function techChoisirSite(site) {
  TQ.site = site;
  try { localStorage.setItem('gea_tech_site', site); } catch (e) {}
  // nouveau site : formulaire vide
  TQ.d = techVide(); TQ.d.site = site; TQ.vue = 'saisie'; G._dgiVeh = null;
  if (typeof CT !== 'undefined') CT.site = site;
  renderTech();
  toast('📍 Site : ' + site);
}
// une feuille commencée et pas enregistrée en brouillon serait perdue
function techEmpreinte(d) {
  var o = {}; Object.keys(d || {}).sort().forEach(function(k) { if (k.charAt(0) !== '_' && k !== 'partie') o[k] = d[k]; });
  return JSON.stringify(o);
}
function techFormEntame() {
  var d = TQ.d; if (!d) return false;
  if (d._orig && d._orig === techEmpreinte(d)) return false;   // dossier rechargé, pas modifié
  var enBr = d._bcle && techBrouillons()[d._bcle];
  return !enBr && !!(String(d.or || '').trim() || String(d.vin || '').trim() || String(d.plainte || '').trim() || String(d.travaux || '').trim());
}
function techChangerSite() {
  if (techFormEntame() && !confirm('Le formulaire en cours sera vidé.\nPour le garder, annulez puis cliquez « Enregistrer le brouillon ».')) return;
  TQ.site = ''; renderTech();
}
function techSitesHTML() {
  return '<div class="t-sites"><h3>📍 Choisissez votre site</h3>'
    + '<p>La feuille commentaire sera rattachée à ce site, et vous ne verrez que les dossiers de ce site. '
    + 'Ce choix est mémorisé sur ce poste.</p>'
    + '<div class="t-sites-g">' + SITES.map(function(st) {
        return '<button type="button" class="t-site-b' + (st === techSiteMemo() ? ' on' : '') + '" data-tsite="' + esc(st) + '">' + esc(st) + '</button>';
      }).join('') + '</div></div>';
}

function renderTech() {
  var box = ge('page-tech');
  if (!box) return;
  if (TQ.edition) {
    // TeamGarantie corrige une partie d'un dossier, directement sur le site
    box.innerHTML = '<div class="t-edit-bar">✏ <b>Modification TeamGarantie</b> — dossier OR ' + esc(TQ.edition.or)
      + ((TQ.edition.pl || 1) > 1 ? ' · plainte ' + plLettre(TQ.edition.pl) : '')
      + (TQ.d && TQ.d.site ? ' · ' + esc(TQ.d.site) : '')
      + '<button type="button" class="t-btn t-btn-gho" onclick="techFinEdition(true)">← Retour aux commentaires</button></div>'
      + '<div id="t-corps"></div>';
    TQ.vue = 'saisie';
    renderTechCorps();
    return;
  }
  if (!TQ.site) {
    box.innerHTML = techSitesHTML();
    [].forEach.call(box.querySelectorAll('[data-tsite]'), function(b) {
      b.onclick = function() { techChoisirSite(b.dataset.tsite); };
    });
    return;
  }
  if (typeof CT !== 'undefined' && CT.site === undefined) CT.site = TQ.site;
  var hn = ge('h-site-name'); if (hn) hn.textContent = TQ.site;
  box.innerHTML =
    '<div class="t-site-bar">📍 <b>' + esc(TQ.site) + '</b>'
    + '<button type="button" class="t-btn t-btn-gho" onclick="techChangerSite()">Changer de site</button></div>'
    + '<div class="t-nav">'
    + '<button class="t-tab' + (TQ.vue === 'saisie' ? ' on' : '') + '" onclick="techVue(\'saisie\')">📝 Nouveau commentaire</button>'
    + '<button class="t-tab' + (TQ.vue === 'envoyes' ? ' on' : '') + '" onclick="techVue(\'envoyes\')">📥 Commentaires envoyés</button>'
    + '<button class="t-tab' + (TQ.vue === 'mobile' ? ' on' : '') + '" onclick="techVue(\'mobile\')">📱 Installer sur mobile</button>'
    + '<button class="t-tab t-tab-print" onclick="techImprimerVierge()" title="Modèle officiel recto-verso A4, à remplir à la main pendant l\'intervention">🖨 Imprimer une feuille vierge</button>'
    + '</div><div id="t-corps"></div>';
  renderTechCorps();
}
function techVue(v) { TQ.vue = v; renderTech(); }

/* ---------- modification par la TeamGarantie ----------------
   Depuis la fiche d'un dossier (onglet Commentaires tech), le bouton
   « Modifier » ouvre la partie dans ce même formulaire. À
   l'enregistrement, seule cette partie est mise à jour, puis on
   revient à la fiche du dossier.                                 */
function techEditionTeam(or, n, pl) {
  if (TQ.edition && techFormEntame()
      && !confirm('Une modification est en cours sur l\'OR ' + TQ.edition.or + '.\nLa remplacer par l\'OR ' + or + ' ?')) return;
  TQ.edition = { or: String(or), pl: +pl || 1 };
  TQ.d = techVide();
  var t = ge('tab-tech');
  if (t) { t.style.display = ''; t.textContent = '✏ Modification OR ' + or; }
  var dw = ge('dash-wrap'); if (dw) dw.classList.remove('on');   // tableau des sites masqué pendant la modification
  showPage('tech', t);
  techChargerDossier(or, n, +pl || 1);
}
function techFinEdition(demander, rouvrir) {
  if (!TQ.edition) return;
  if (demander && techFormEntame() && !confirm('Les modifications non enregistrées seront perdues.\nRevenir aux commentaires ?')) return;
  var or = TQ.edition.or, pl = TQ.edition.pl || 1;
  TQ.edition = null; TQ.d = techVide(); G._dgiVeh = null;
  var t = ge('tab-tech');
  if (t) { t.style.display = 'none'; t.textContent = '🔧 Commentaire technicien'; }
  var dw = ge('dash-wrap'); if (dw && G.role === 'team') dw.classList.add('on');
  showPage('commentaires', ge('tab-commentaires'));
  if (rouvrir && db) {
    db.ref(nomNoeudCommentaires() + '/' + cleCommentaire(or, pl)).once('value').then(function(snap) {
      var v = snap.val(); if (v) ouvrirCommentaire(Object.assign({ _cle: snap.key || or }, v));
    });
  }
}

function renderTechCorps() {
  var c = ge('t-corps');
  if (TQ.vue === 'mobile')  { c.innerHTML = techMobileHTML(); dessinerQR(); return; }
  if (TQ.vue === 'envoyes') { c.innerHTML = techEnvoyesHTML(); brancherEnvoyes(); return; }
  c.innerHTML = techFormHTML();
  brancherForm();
}

/* ---------- volet 1 : le formulaire -------------------------- */
function techFormHTML() {
  var d = TQ.d, P = techPartie(), pp = d.parties || {};
  var E = {};
  var NPL = +d.plainteN || 1, plusieurs = NPL > 1 || techPlaintesConnues().length > 1;
  E[1] = tEtape(1, 'Plainte client' + (plusieurs ? ' ' + plLettre(NPL) : ''),
      tLb('Plainte telle qu\'exprimée', '— ses mots, pas le code défaut')
      + tTa('plainte','Ex. : claquement à froid, roue avant droite, disparaissant après cinq minutes',3)
      + tQ('Défaut constaté et reproduit','reproduit')
      + tLb('Conditions d\'apparition') + tChips('conditions', TECH_CONDITIONS)
      + tTa('conditionsTxt','Précisions : vitesse, température, sollicitation…',2));

  var TYPE = typeFeuille(d), NUM = techNumeros(d);
  E[2] = tEtape(2, 'Contrôles préalables à toute dépose',
      '<div class="t-grid2">'
      + tChk('videoDefaut','Vidéo plainte client réalisée',1) + tChk('protocole','Protocole effectué',1)
      + tChk('td1','Contrôle du TD1 via ODIS',1) + '<div></div>'
      + tChk('tpi','TPI — recherche TPI / action technique')
      + tChk('rappel','Action rappel — travaux additionnels suite à l\'action')
      + '</div>' + tVidPJ('defaut') + tNoteSC() + tLb('N° de TPI','— laisser vide si aucune') + tInp('tpiNum','N° de la TPI ou de l\'action technique','420px')
      + '<div class="t-grid2 t-drt">' + tChk('drt','DRT / IOAR nécessaire',1)
      + '<div id="t-drtnum" class="t-hide">' + tInp('drtNum','N° DRT / IOAR') + '</div></div>'
      + '<div class="t-type t-type-' + TYPE + '">Type de feuille : <b>'
      + { std: 'Standard — diagnostic complet', tpi: 'TPI — évaluation, puis mise à jour et/ou réparation', rappel: 'Action rappel — travaux additionnels' }[TYPE]
      + '</b></div>');

  var CHOIX_TPI = tChoix('tpiType', 'La TPI est de type', [['maj', 'Mise à jour (MAJ)'], ['rep', 'Réparation'], ['mr', 'Les deux']]);
  var CODES = [0,1,2].map(function(i) {
          return '<div class="t-code"><span>' + (i+1) + '</span>'
            + '<input class="t-fld" data-tcode="' + i + '" data-f="c" placeholder="Code">'
            + '<input class="t-fld" data-tcode="' + i + '" data-f="l" placeholder="Description">'
            + '</div>'; }).join('');
  var OPS = '<div class="t-ops">'
      + [['adaptation','Adaptation','Laquelle'],['purge','Purge','Quel système'],
         ['codage','Codage','Lequel'],['etalonnage','Étalonnage','Lequel']].map(function(o) {
          return '<div class="t-op">' + tChk(o[0], o[1]) + tInp(o[0]+'Txt', o[2]) + '</div>'; }).join('')
      + '</div>';
  // feuille TPI
  E.T = tEtape('§', 'Évaluation de la TPI',
      tQ('La plainte client a été constatée','tpiConstate')
      + tQ('La TPI est applicable selon sa description','tpiApplicable')
      + CHOIX_TPI);
  E.TT = tEtape('§', 'Travaux TPI' + (TPI_LIB[d.tpiType] ? ' — ' + TPI_LIB[d.tpiType].toLowerCase() : ''),
      CHOIX_TPI
      + (!d.tpiType ? '<div class="t-warn">Choisissez le type de TPI : mise à jour, réparation ou les deux.</div>' : '')
      + (tpiMaj(d.tpiType)
        ? (d.tpiType === 'mr' ? '<div class="t-sous">1 — Mise à jour</div>' : '')
          + '<div class="t-grid3">'
          + '<div>' + tLb('Code SVM') + tInp('svm','') + '</div>'
          + '<div>' + tLb('Version du calculateur concerné') + tInp('versionAvant','') + '</div>'
          + '<div>' + tLb('Nouvelle version') + tInp('versionApres','') + '</div></div>'
        : '')
      + (tpiRep(d.tpiType)
        ? (d.tpiType === 'mr' ? '<div class="t-sous">2 — Réparation</div>' : '')
          + tLb('Codes défaut','— si applicable') + CODES
          + tLb('Éléments déposés','— ex. : filtre à air → tuyau d\'admission → boîtier papillon') + tTa('deposes','',2)
          + tLb('Description des travaux','— cheminement complet, dans l\'ordre des opérations') + tTa('travaux','',6)
          + tLb('Opérations complémentaires') + OPS
        : ''));
  // feuille Action rappel
  E.A = tEtape('§', 'Action rappel — problème constaté',
      tLb('Problème constaté','— texte libre') + tTa('rappelProbleme','',5));
  E.W = tEtape('§', 'Travaux additionnels suite à l\'action rappel',
      tLb('Description des travaux','— texte libre') + tTa('travaux','',7));

  E[3] = tEtape(3, 'Relevé du système de diagnostic',
      tLb('Codes défaut mémorisés','— laisser vide si aucun')
      + CODES
      + tLb('Valeurs mesurées et blocs de valeurs','— ex. : tension d\'alimentation, résistance mesurée, pression')
      + tTa('valeurs','',3));

  E[4] = tEtape(4, 'Recherche de panne et contrôles effectués',
      '<div class="t-grid2">' + tQ('Plan de contrôle lancé','planLance')
      + '<span id="t-abouti" class="t-hide">' + tQ('Plan de contrôle abouti','planAbouti') + '</span></div>'
      + '<div id="t-causes" class="t-hide">'
      + tLb('Si le plan de contrôle n\'aboutit pas','— causes envisagées et motifs de leur exclusion')
      + tTa('causes','',3) + '</div>'
      + tLb('Description de la recherche de panne','— un contrôle par ligne : élément contrôlé, valeur relevée, valeur de consigne')
      + tTa('tests','',6));

  E[5] = tEtape(5, 'Cause du défaut retenue',
      tLb('Cause retenue') + tTa('cause','Ex. : compresseur de climatisation grippé, jeu axial en bout d\'arbre',3)
      + '<div class="t-grid2">'
      + '<div>' + tLb('Référence pièce') + tInp('refPiece','') + '</div>'
      + '<div>' + tLb('Nature') + tChips('nature',['Électrique','Mécanique','Liée à l\'entretien']) + '</div>'
      + '</div>'
      + tLb('Constat visuel') + tChips('constat',['Fuite','Écoulement','Rupture','Usure','Néant'])
      + '<div style="margin-top:12px">' + tChk('videoPiece','Vidéo pièce réalisée') + tVidPJ('piece') + '</div>'
      + '<div class="t-dgi">'
        + '<div class="t-dgi-h"><b>DG IDEAL</b> <b class="t-oblig">— obligatoire</b> : rechercher la fiche pédagogique avant de conclure, répondre OUI / NON et, si OUI, indiquer le N° de la DG IDEAL</div>'
        + '<div class="t-dgi-row">'
          + '<input class="t-fld" data-tk="codeDommage" placeholder="Code dommage (ex. 5431)" style="max-width:190px">'
          + '<button type="button" class="dgi-btn dgi-btn-cap" onclick="ouvrirElsaCapture()">📸 ① Capture ElsaPro</button>'
          + '<button type="button" class="dgi-btn" onclick="techChercherDGI()">🔎 ② Chercher la DG IDEAL</button>'
        + '</div>'
        + '<div class="t-dgi-row dgi-ref-row"><input type="text" id="t-dgi-ref" class="dgi-ref" placeholder="ou par n° TPI, réf. pièce, fonction assistée (ex. 2074137/11, 0P2121014M)" autocomplete="off" onkeydown="if(event.key===\'Enter\'){event.preventDefault();dgiChercherRef(\'t-dgi-ref\')}">'
          + '<button type="button" class="dgi-btn" onclick="dgiChercherRef(\'t-dgi-ref\')">🔎 Chercher</button></div>'
        + '<div class="t-dgi-row" style="margin-top:8px"><span class="dgi-veh-lu" id="t-dgi-veh"></span></div>'
        + '<div class="dgi-script" id="t-dgi-script"></div>'
        + '<div class="t-dgi-row" style="margin-top:9px">'
          + tChk('dgIdeal','Contrôle DG Ideal effectué',1)
          + '<input class="t-fld" data-tk="dgIdealNum" placeholder="N° de la DG IDEAL (ex. SKODA-2114-NS-DXDB)">'
          + '<button type="button" class="t-btn" onclick="techOuvrirFicheDGI()">📄 Ouvrir la fiche</button>'
        + '</div>'
        + '<div class="t-pj-dgi" id="t-pj-dgi"></div>'
      + '</div>');

  E[6] = tEtape(6, 'Travaux de réparation effectués',
      tLb('Éléments déposés','— ex. : filtre à air → tuyau d\'admission → boîtier papillon')
      + tTa('deposes','',2)
      + tLb('Opérations complémentaires')
      + OPS
      + tLb('Description détaillée des travaux','— cheminement complet, dans l\'ordre des opérations')
      + tTa('travaux','',7)
      + tChk('videoCad','Vidéo CàD de la pièce d\'origine (causant le défaut)',1) + tVidPJ('cad') + tNoteSC());

  E[7] = tEtape(7, 'Contrôles consécutifs à la réparation',
      tChk('ctrlDefaut','Défaut non reproductible, testé dans les conditions relevées à l\'étape 1',1)
      + tChk('ctrlMemoire','Mémoire de défauts effacée puis relue : aucun code présent',1)
      + tChk('ctrlEssai','Essai routier effectué',1)
      + '<div class="t-grid2 t-km">'
      + '<div>' + tLb('Kilométrage initial') + tInp('kmInitial','km au départ de l\'essai') + '</div>'
      + '<div>' + tLb('Kilométrage final') + tInp('kmFinal','km au retour') + '</div></div>'
      + '<div class="t-warn">Calibrage ADAS et/ou géométrie au banc : le rapport comportant le n° de châssis est obligatoire.</div>'
      + tChk('ctrlAdas','Rapport de calibrage / géométrie joint au dossier — N/A si sans objet',2)
      + '<div style="margin-top:14px;max-width:260px">' + tLb('Code fabricant', '— 3 caractères, lettres et chiffres')
      + tInp('codeFab','HV4, SBZ, TK6…').replace('class="t-fld"', 'class="t-fld t-codefab" maxlength="3"') + '</div>');

  E[8] = tEtape(8, 'Contrôle final — clôture du dossier',
      '<div class="t-grid2">'
      + tChk('cOr','OR complet',1) + tChk('cVideoPiece','Vidéo de la pièce')
      + tChk('cProto','Protocole en statut « Terminé »',1) + tChk('cServiceCam','Vidéos et CàD sur ServiceCam')
      + tChk('cTpi','TPI imprimée et jointe au dossier') + tChk('cMagasin','Pièce restituée au magasin')
      + '</div>', 1);

  // bandeau des 3 parties : un clic n'ouvre que la partie choisie
  var bandeau = '<div class="t-parts">' + TECH_PARTIES.map(function(Q) {
      var ok = techPartieFaite(Q.k), i = pp[Q.k] || {};
      return '<button type="button" class="t-part t-z-' + Q.k + (Q.n === P.n ? ' on' : ok ? ' ok' : '') + '" data-tpart="' + Q.n + '">'
        + '<b>' + (ok ? '✔' : Q.n) + ' ' + Q.t + '</b>'
        + '<small>' + (ok ? 'par ' + esc(i.par || '') + (i.ini ? ' (' + esc(i.ini) + ')' : '') + ' — ' + techDateCourte(i.le) : 'à remplir par le ' + Q.qui) + '</small>'
        + '</button>';
    }).join('') + '</div>';

  // reprendre un dossier déjà commencé (app ou autre poste) par son n° d'OR
  var reprise = '<div class="t-reprise"><span>↻ Reprendre un dossier commencé</span>'
    + '<input class="t-fld" id="t-rep-or" placeholder="N° d\'OR" style="max-width:170px">'
    + '<button type="button" class="t-btn t-btn-gho" onclick="techReprendre()">Charger</button></div>';

  var ident = '<section class="t-etape"><div class="t-ec">'
    + '<div class="t-grid3" style="grid-template-columns:1fr 1.7fr 1fr">'
    + '<div>' + tLb('N° OR') + tInp('or','') + '</div>'
    + '<div>' + tLb('N° de châssis') + tInp('vin','17 caractères').replace('class="t-fld"', 'class="t-fld t-vin" maxlength="17"') + '</div>'
    + '<div>' + tLb('Site') + '<select class="t-fld" data-tk="site">'
        + (d.site && SITES.indexOf(d.site) < 0 ? '<option>' + esc(d.site) + '</option>' : '')
        + SITES.map(function(st) { return '<option' + ((d.site || TQ.site) === st ? ' selected' : '') + '>' + esc(st) + '</option>'; }).join('')
        + '</select></div>'
    + '</div>'
    + '<div id="t-plaintes" class="t-plaintes">' + techPlaintesHTML() + '</div>'
    + (P.n > 1 ? '<div class="t-repris"><b>Dossier repris</b>'
        + (techPartieFaite('diag') || d.cause || d.rappelProbleme || d.tpiNum
            ? '<div><span>' + (TYPE === 'tpi' ? 'TPI' : TYPE === 'rappel' ? 'Action rappel' : 'Cause retenue') + ' :</span> ' + esc(ctResume(d)) + '</div>'
            : '<div class="t-warn" style="margin:6px 0 0">Partie Diagnostic pas encore enregistrée.</div>')
        + (P.n > 2 && d.travaux ? '<div><span>Travaux :</span> ' + esc(String(d.travaux).slice(0, 220)) + (String(d.travaux).length > 220 ? '…' : '') + '</div>' : '')
        + '</div>' : '')
    + '</div></section>';

  var faite = techPartieFaite(P.k);
  return '<div class="t-intro">La feuille se remplit en <b>3 parties</b> : chaque personne remplit la sienne, '
    + 'signe avec son nom et ses initiales, puis l\'enregistre. Les 3 parties se rejoignent sous le même n° d\'OR '
    + 'et partent vers la TeamGarantie.</div>'
    + techBrouillonsHTML()
    + bandeau + (TQ.edition ? '' : reprise)
    + '<div class="t-zone t-z-' + P.k + '"><div class="t-ph">Partie ' + P.n + ' — ' + P.t
        + (plusieurs ? '<span class="t-ph-pl">Plainte client ' + plLettre(NPL) + '</span>' : '') + '</div>'
    + ident
    + techEtapes(P.k, d).map(function(n) {
        return (E[n] || '').replace(/(<span class="t-en[^"]*">)[^<]*(<\/span>)/, '$1' + NUM[n] + '$2'); }).join('')
    + tSig(P, TECH_SIG_TITRE[P.k]) + '</div>'
    + '<div class="t-actions">'
    + (faite ? '<div class="t-manque t-ok" style="margin-bottom:8px">✔ Partie déjà enregistrée par ' + esc(pp[P.k].par || '')
        + ' le ' + techDateCourte(pp[P.k].le) + ' — un nouvel enregistrement la met à jour.</div>' : '')
    + '<div id="t-manque" class="t-manque"></div>'
    + '<div class="t-actions-b">'
      + (TQ.edition
          ? '<button type="button" class="t-btn t-btn-gho" onclick="techFinEdition(true)">Annuler la modification</button>'
          : '<button type="button" class="t-btn t-btn-gho" onclick="techReinit()">Nouveau dossier</button>'
            + '<button type="button" class="t-btn t-btn-sec" id="t-brouillon" onclick="techEnregistrerBrouillon()">💾 Enregistrer le brouillon</button>')
      + '<button type="button" class="t-btn t-btn-pri" id="t-save" onclick="techEnregistrer()">✔ Enregistrer la partie « ' + P.t + ' »</button>'
      + (P.n === 3 ? '<button type="button" class="t-btn t-btn-pri t-btn-print" id="t-save-print" onclick="techEnregistrer(true)">🖨 Enregistrer et imprimer la feuille</button>' : '')
    + '</div></div>';
}

/* ---------- liaison du formulaire --------------------------- */
function brancherForm() {
  var d = TQ.d;
  if (!d.site && TQ.site) d.site = TQ.site;
  [].forEach.call(document.querySelectorAll('[data-tk]'), function(el) {
    el.value = d[el.dataset.tk] || '';
    el.oninput = function() { if (el.dataset.tk === 'vin') techMaj(el); d[el.dataset.tk] = el.value; techSauveBrouillon(); if (el.dataset.tk === 'or') { techMajPlaintesBientot(); techMajNomSC(); } if (/^(or|vin|dgIdealNum)$/.test(el.dataset.tk)) techMajPJBientot(); };
  });
  [].forEach.call(document.querySelectorAll('[data-tpl]'), function(b) {
    b.onclick = function() { techOuvrirPlainte(+b.dataset.tpl); };
  });
  var bpl = ge('t-pl-add'); if (bpl) bpl.onclick = function() { techAjouterPlainte(); };
  [].forEach.call(document.querySelectorAll('[data-tcode]'), function(el) {
    el.value = d.codes[+el.dataset.tcode][el.dataset.f] || '';
    el.oninput = function() { d.codes[+el.dataset.tcode][el.dataset.f] = el.value; techSauveBrouillon(); };
  });
  [].forEach.call(document.querySelectorAll('[data-tv]'), function(b) {
    b.classList.toggle('on', d[b.dataset.tv] === b.dataset.v);
    b.onclick = function() {
      var k = b.dataset.tv, avant = typeFeuille(d), tt = d.tpiType;
      d[k] = (d[k] === b.dataset.v) ? null : b.dataset.v;
      if (k === 'ctrlAdas') d.adasSO = d.ctrlAdas === 'na';
      // TPI et Action rappel : un seul type de feuille à la fois
      if (k === 'tpi' && d.tpi === 'oui' && triV(d.rappel) === 'oui') { d.rappel = 'non'; toast('Action rappel décochée : la feuille passe en type TPI'); }
      if (k === 'rappel' && d.rappel === 'oui' && triV(d.tpi) === 'oui') { d.tpi = 'non'; toast('TPI décochée : la feuille passe en type Action rappel'); }
      techSauveBrouillon();
      if (typeFeuille(d) !== avant || d.tpiType !== tt) renderTechCorps(); else brancherForm();
    };
  });
  [].forEach.call(document.querySelectorAll('[data-tc]'), function(b) {
    b.classList.toggle('on', !!d[b.dataset.tc]);
    b.onclick = function() {
      d[b.dataset.tc] = !d[b.dataset.tc];
      if (b.dataset.tc === 'ctrlAdas' && d.ctrlAdas) d.adasSO = false;
      if (b.dataset.tc === 'adasSO' && d.adasSO) d.ctrlAdas = false;
      techSauveBrouillon(); brancherForm();
    };
  });
  [].forEach.call(document.querySelectorAll('[data-tch]'), function(b) {
    var a = d[b.dataset.tch] || [];
    b.classList.toggle('on', a.indexOf(b.dataset.v) >= 0);
    b.onclick = function() {
      var arr = d[b.dataset.tch] || (d[b.dataset.tch] = []);
      var i = arr.indexOf(b.dataset.v);
      if (i < 0) arr.push(b.dataset.v); else arr.splice(i, 1);
      techSauveBrouillon(); brancherForm();
    };
  });
  [].forEach.call(document.querySelectorAll('[data-tbr]'), function(b) {
    b.onclick = function() { techOuvrirBrouillon(b.dataset.tbr); };
  });
  [].forEach.call(document.querySelectorAll('[data-tbrx]'), function(b) {
    b.onclick = function() { techSupprimerBrouillon(b.dataset.tbrx); };
  });
  [].forEach.call(document.querySelectorAll('[data-tpart]'), function(b) {
    b.onclick = function() { techChoisirPartie(+b.dataset.tpart); };
  });
  // code fabricant : 3 caractères alphanumériques au maximum, en majuscules
  [].forEach.call(document.querySelectorAll('[data-tk="codeFab"]'), function(el) {
    el.oninput = function() {
      var v = el.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
      if (el.value !== v) el.value = v;
      d.codeFab = v; techSauveBrouillon();
    };
  });
  [].forEach.call(document.querySelectorAll('[data-tk$="Ini"]'), function(el) {
    el.maxLength = 6; el.style.textTransform = 'uppercase';
    el.oninput = function() { d[el.dataset.tk] = el.value.toUpperCase(); techSauveBrouillon(); };
  });
  var dn = ge('t-drtnum'); if (dn) dn.classList.toggle('t-hide', d.drt !== 'oui');
  var ab = ge('t-abouti'); if (ab) ab.classList.toggle('t-hide', d.planLance !== 'oui');
  var ca = ge('t-causes'); if (ca) ca.classList.toggle('t-hide', !(d.planLance === 'non' || d.planAbouti === 'non'));
  techMajManques();
  techMajPlaintes();
  if (typeof dgiMajVehicule === 'function') dgiMajVehicule();
  if (typeof dgiMajScript === 'function') dgiMajScript();
  techMajPJ();
}

/* ---------- plusieurs plaintes client sur le même OR --------
   Chaque plainte a sa propre feuille (3 parties). Le bandeau
   « Plaintes client de cet OR » montre chaque plainte avec son
   statut ; « + Ajouter une plainte client » ouvre une nouvelle
   feuille pour le même OR et le même véhicule.                 */
function techPlaintesConnues() {
  var d = TQ.d || {}, k = cleOR(d.or);
  return (TQ.plaintes && k && TQ.plaintes.k === k) ? TQ.plaintes.l : [];
}
var _techPlT = null;
function techMajPlaintesBientot() { clearTimeout(_techPlT); _techPlT = setTimeout(function() { TQ.plaintes = null; techMajPlaintes(); }, 600); }
function techMajPlaintes() {
  var d = TQ.d || {}, k = cleOR(d.or);
  if (!k) { TQ.plaintes = null; techDessinePlaintes(); return; }
  if (TQ.plaintes && TQ.plaintes.k === k) { techDessinePlaintes(); return; }
  if (TQ._plCharge === k) return;
  TQ._plCharge = k;
  ctPlaintesOR(k).then(function(l) {
    TQ._plCharge = null;
    if (cleOR((TQ.d || {}).or) !== k) return;
    var avant = techPlaintesConnues().length > 1 || (+TQ.d.plainteN || 1) > 1;
    TQ.plaintes = { k: k, l: l };
    var apres = l.length > 1 || (+TQ.d.plainteN || 1) > 1;
    if (avant !== apres && TQ.vue === 'saisie') { var y = window.scrollY; renderTechCorps(); window.scrollTo(0, y); }
    else techDessinePlaintes();
  });
}
function techDessinePlaintes() {
  var box = ge('t-plaintes'); if (!box) return;
  box.innerHTML = techPlaintesHTML();
  [].forEach.call(box.querySelectorAll('[data-tpl]'), function(b) { b.onclick = function() { techOuvrirPlainte(+b.dataset.tpl); }; });
  var bpl = ge('t-pl-add'); if (bpl) bpl.onclick = function() { techAjouterPlainte(); };
}
function techPlaintesHTML() {
  var d = TQ.d || {}; if (!cleOR(d.or)) return '';
  var N = +d.plainteN || 1, l = techPlaintesConnues().slice();
  var enBase = l.some(function(x) { return x.n === N; });
  // la plainte affichée existe déjà en base alors que la feuille n'a pas été chargée : risque d'écraser
  var conflit = enBase && !d._orig && !TQ.edition;
  if (!enBase) l.push({ n: N, v: Object.assign({}, d, { parties: d.parties || {} }), nouv: true });
  l.sort(function(a, b) { return a.n - b.n; });
  if (l.length < 2 && !conflit) {
    return TQ.edition ? '' : '<button type="button" class="t-btn t-btn-gho t-pl-add" id="t-pl-add" title="Une autre réclamation du client sur le même OR : nouvelle feuille">＋ Ajouter une plainte client (même OR)</button>';
  }
  return '<div class="t-pl-h"><b>Plaintes client de l\'OR ' + esc(d.or) + '</b> (' + l.length + ') — une feuille par plainte'
    + (TQ.edition ? '' : '<button type="button" class="t-btn t-btn-gho t-pl-add" id="t-pl-add">＋ Ajouter une plainte client</button>') + '</div>'
    + (conflit ? '<div class="t-warn" style="margin:6px 0">⚠ La plainte ' + plLettre(N) + ' de cet OR est déjà enregistrée : ouvrez-la ci-dessous pour la compléter, ou ajoutez une nouvelle plainte.</div>' : '')
    + '<div class="t-pl-l">' + l.map(function(x) {
        var on = x.n === N;
        return '<button type="button" class="t-pl' + (on ? ' on' : '') + '"' + (on && !conflit ? ' disabled' : ' data-tpl="' + x.n + '"') + '>'
          + '<b>Plainte ' + plLettre(x.n) + '</b><span class="t-pl-t">' + esc(ctCourt(x.v.plainte || (x.nouv ? 'nouvelle plainte' : '—'), 80)) + '</span>'
          + (x.nouv ? '<span class="ct-st ct-st-diag">non enregistrée</span>' : ctStatutHTML(x.v))
          + (on ? '<em>' + (conflit ? 'déjà enregistrée — ouvrir' : 'en cours') + '</em>' : '') + '</button>';
      }).join('') + '</div>';
}
function techOuvrirPlainte(n) {
  var d = TQ.d || {};
  if (techFormEntame() && !confirm('Le formulaire en cours sera remplacé par la plainte ' + plLettre(n) + ' de l\'OR ' + d.or + '.\nPour le garder, annulez puis cliquez « Enregistrer le brouillon ».')) return;
  techChargerDossier(d.or, 0, n);
}
// nouvelle feuille pour une autre plainte du même OR (même véhicule)
function techAjouterPlainte(base, dejaConfirme) {
  var d = base || TQ.d || {};
  if (!cleOR(d.or)) { toast('⚠ Saisissez d\'abord le n° d\'OR'); return; }
  if (!dejaConfirme && !base && techFormEntame() && !(d._orig && techEmpreinte(d) === d._orig)
      && !confirm('La plainte en cours n\'est pas enregistrée.\nPour la garder, annulez puis cliquez « Enregistrer le brouillon » ou enregistrez la partie.\n\nOuvrir quand même une nouvelle plainte ?')) return;
  var or = String(d.or).trim(), vin = d.vin || '', site = d.site || TQ.site || '', cour = +d.plainteN || 1;
  ctPlaintesOR(or).then(function(l) {
    var max = l.reduce(function(m, x) { return Math.max(m, x.n); }, cour);
    var b = techBrouillons();
    Object.keys(b).forEach(function(k) { var x = b[k].d || {}; if (cleOR(x.or) === cleOR(or)) max = Math.max(max, +x.plainteN || 1); });
    if (max >= CT_PLAINTES_MAX) { toast('⚠ ' + CT_PLAINTES_MAX + ' plaintes au maximum par OR'); return; }
    var nd = techVide();
    nd.or = or; nd.vin = vin; nd.site = site; nd.plainteN = max + 1;
    nd._orig = techEmpreinte(nd);   // rien de saisi pour cette plainte : pas d'alerte « formulaire entamé »
    TQ.d = nd; TQ.plaintes = { k: cleOR(or), l: l };
    techSauveBrouillon(); renderTechCorps(); window.scrollTo(0, 0);
    toast('＋ Plainte client ' + plLettre(nd.plainteN) + ' — nouvelle feuille pour l\'OR ' + or);
  });
}

// châssis : majuscules automatiques, sans espaces (le curseur reste en place)
function techMaj(el) {
  var v = el.value.toUpperCase().replace(/\s+/g, '');
  if (v === el.value) return;
  var pos = el.selectionStart; el.value = v;
  try { el.setSelectionRange(pos, pos); } catch (e) {}
}
/* ---------- brouillons (sur ce poste) -----------------------
   « Enregistrer le brouillon » garde la feuille en cours, même
   incomplète, pour la reprendre plus tard ; plusieurs dossiers
   peuvent rester en brouillon, rangés par site. */
function techBrouillons() {
  try { return JSON.parse(localStorage.getItem('gea_tech_brouillons') || '{}') || {}; } catch (e) { return {}; }
}
function techEcrireBrouillons(b) {
  var s = JSON.stringify(b);
  try { localStorage.setItem('gea_tech_brouillons', s); return true; } catch (e) {
    // mémoire du navigateur pleine : on libère la copie locale des demandes (simple cache) et on réessaie
    try { localStorage.removeItem('gea_demandes'); localStorage.setItem('gea_tech_brouillons', s); return true; } catch (e2) { return false; }
  }
}
function techCleBrouillon(d) {
  if (!d._bid) d._bid = 'b' + Date.now().toString(36);
  return String(d.or || '').trim() ? cleCommentaire(d.or, d.plainteN) : d._bid;
}
function techEnregistrerBrouillon(auto) {
  var d = TQ.d; if (!d) return;
  var b = techBrouillons(), cle = techCleBrouillon(d);
  if (d._bcle && d._bcle !== cle) delete b[d._bcle];      // l'OR a été saisi depuis
  var nouveau = d._bcle !== cle;
  d._bcle = cle; delete d._sansAutoBr;
  b[cle] = { d: JSON.parse(JSON.stringify(d)), le: new Date().toISOString(), site: d.site || TQ.site || '' };
  if (!techEcrireBrouillons(b)) {
    if (!auto || !TQ._brErr) alert('⚠ Brouillon NON enregistré : la mémoire du navigateur est pleine sur ce poste.\nEnregistrez la partie pour ne rien perdre.');
    TQ._brErr = true; return;
  }
  TQ._brErr = false;
  if (auto) {
    // enregistrement automatique : pas de nouvel affichage pendant la saisie, sauf 1re apparition dans la liste
    if (nouveau) techMajListeBrouillons();
    return;
  }
  techMajManques();
  renderTechCorps();
  toast('💾 Brouillon enregistré' + (d.or ? ' — OR ' + d.or : ''));
}
function techMajListeBrouillons() {
  var intro = document.querySelector('.t-intro'); if (!intro) return;
  var old = document.querySelector('.t-brouillons'); if (old) old.parentNode.removeChild(old);
  intro.insertAdjacentHTML('afterend', techBrouillonsHTML());
  var l = document.querySelector('.t-brouillons'); if (!l) return;
  [].forEach.call(l.querySelectorAll('[data-tbr]'), function(b) { b.onclick = function() { techOuvrirBrouillon(b.dataset.tbr); }; });
  [].forEach.call(l.querySelectorAll('[data-tbrx]'), function(b) { b.onclick = function() { techSupprimerBrouillon(b.dataset.tbrx); }; });
}
function techOuvrirBrouillon(cle) {
  var e = techBrouillons()[cle]; if (!e) return;
  TQ.d = techNormTri(e.d); G._dgiVeh = null;
  var v = techVide(); Object.keys(v).forEach(function(k) { if (TQ.d[k] === undefined) TQ.d[k] = v[k]; });
  techSauveBrouillon(); renderTechCorps(); window.scrollTo(0, 0);
  toast('📂 Brouillon ouvert' + (TQ.d.or ? ' — OR ' + TQ.d.or : ''));
}
function techSupprimerBrouillon(cle) {
  if (!confirm('Supprimer ce brouillon ?')) return;
  var b = techBrouillons(); delete b[cle]; techEcrireBrouillons(b);
  // feuille ouverte : plus d'enregistrement automatique (jusqu'au prochain « Enregistrer le brouillon »)
  if (TQ.d && TQ.d._bcle === cle) { delete TQ.d._bcle; TQ.d._sansAutoBr = true; clearTimeout(_techBrT); }
  renderTechCorps();
}
function techBrouillonsHTML() {
  var b = techBrouillons(), l = Object.keys(b).filter(function(k) { return !TQ.site || !b[k].site || b[k].site === TQ.site; })
    .sort(function(x, y) { return b[x].le < b[y].le ? 1 : -1; });
  if (!l.length) return '';
  return '<div class="t-brouillons"><div class="t-brouillons-h">💾 Brouillons sur ce poste (' + l.length + ')</div>'
    + l.map(function(k) {
        var e = b[k], d = e.d || {}, P = TECH_PARTIES[Math.min(3, Math.max(1, +d.partie || 1)) - 1];
        var cours = TQ.d && TQ.d._bcle === k;
        return '<div class="t-brouillon' + (cours ? ' on' : '') + '">'
          + '<b>' + esc(d.or || 'OR non renseigné') + ((+d.plainteN || 1) > 1 ? ' · plainte ' + plLettre(d.plainteN) : '') + '</b>'
          + '<span>' + esc(d.vin || '') + ' · partie ' + P.n + ' ' + P.t + ' · ' + techDateCourte(e.le) + '</span>'
          + (cours ? '<em>ouvert</em>' : '<button type="button" class="t-btn t-btn-gho" data-tbr="' + esc(k) + '">Ouvrir</button>')
          + '<button type="button" class="t-btn t-btn-gho t-br-x" data-tbrx="' + esc(k) + '" title="Supprimer le brouillon">✕</button>'
          + '</div>';
      }).join('') + '</div>';
}

// Enregistrement automatique du brouillon (sur ce poste) après chaque saisie,
// dès que le n° d'OR est rempli ou que la feuille est déjà en brouillon
var _techBrT = null;
function techSauveBrouillon() {
  techMajManques();
  var d = TQ.d;
  if (!d || TQ.edition || d._sansAutoBr) return;
  if (!d._bcle && !String(d.or || '').trim()) return;
  clearTimeout(_techBrT);
  _techBrT = setTimeout(function() { if (TQ.d === d && !TQ.edition) techEnregistrerBrouillon(true); }, 800);
}
function techChargerBrouillon() {
  try {
    var b = localStorage.getItem('gea_tech_brouillon');
    if (b) TQ.d = techNormTri(JSON.parse(b));
  } catch (e) {}
  if (!TQ.d) TQ.d = techVide();
  // ancien brouillon (avant les 3 parties)
  var v = techVide();
  Object.keys(v).forEach(function(k) { if (TQ.d[k] === undefined) TQ.d[k] = v[k]; });
}
function techReinit() {
  var enBr = TQ.d && TQ.d._bcle && techBrouillons()[TQ.d._bcle];
  if (!enBr && !confirm('Commencer un nouveau dossier ? Les saisies non enregistrées en brouillon seront perdues.')) return;
  TQ.d = techVide(); TQ.d.site = TQ.site || ''; G._dgiVeh = null;
  try { localStorage.removeItem('gea_tech_brouillon'); } catch (e) {}
  renderTechCorps();
  toast('Nouveau dossier');
}

/* ---------- contrôle de complétude -------------------------- */
function techManques() {
  var d = TQ.d, P = techPartie(), m = [], T = typeFeuille(d);
  function vide(k) { return !String(d[k] == null ? '' : d[k]).trim(); }
  function rep(k) { return d[k] === 'oui' || d[k] === 'non' || d[k] === true; }
  if (vide('or'))  m.push('N° d\'OR');
  if (vide('vin')) m.push('N° de châssis');
  if (P.k === 'diag') {
    if (vide('plainte')) m.push('Plainte client');
    if (!d.reproduit) m.push('Défaut constaté et reproduit');
    if (!rep('videoDefaut')) m.push('Vidéo plainte client');
    if (!rep('protocole'))  m.push('Protocole effectué');
    if (!rep('td1'))        m.push('Contrôle du TD1 via ODIS');
    if (!rep('drt')) m.push('DRT / IOAR nécessaire : OUI ou NON');
    else if (d.drt === 'oui' && vide('drtNum')) m.push('N° DRT / IOAR');
    if (T === 'tpi') {
      if (vide('tpiNum')) m.push('N° de TPI');
      if (!rep('tpiConstate')) m.push('Plainte client constatée');
      if (!rep('tpiApplicable')) m.push('TPI applicable selon sa description');
      if (!d.tpiType) m.push('Type de TPI : mise à jour ou réparation');
    } else if (T === 'rappel') {
      if (vide('rappelProbleme')) m.push('Problème constaté');
    } else {
      if (vide('tests')) m.push('Description de la recherche de panne');
      if ((d.planLance === 'non' || d.planAbouti === 'non') && vide('causes'))
        m.push('Causes envisagées et motifs d\'exclusion');
      if (vide('cause')) m.push('Cause du défaut retenue');
      if (!(d.nature || []).length) m.push('Nature du défaut');
      if (!rep('dgIdeal')) m.push('Contrôle DG IDEAL : OUI ou NON');
      else if (d.dgIdeal === 'oui' && vide('dgIdealNum')) m.push('N° de la DG IDEAL');
    }
  } else if (P.k === 'trav') {
    if (T === 'tpi') {
      if (!d.tpiType) m.push('Type de TPI : mise à jour ou réparation');
      else {
        if (tpiMaj(d.tpiType)) {
          if (vide('svm')) m.push('Code SVM');
          if (vide('versionAvant')) m.push('Version du calculateur concerné');
          if (vide('versionApres')) m.push('Nouvelle version');
        }
        if (tpiRep(d.tpiType) && vide('travaux')) m.push('Description des travaux');
      }
    } else if (T === 'rappel') {
      if (vide('travaux')) m.push('Description des travaux');
    } else {
      if (vide('travaux')) m.push('Description détaillée des travaux');
      if (!rep('videoCad')) m.push('Vidéo CàD de la pièce d\'origine');
    }
    if (!rep('ctrlDefaut'))  m.push('Défaut non reproductible');
    if (!rep('ctrlMemoire')) m.push('Mémoire effacée puis relue');
    if (!rep('ctrlEssai'))   m.push('Essai routier');
    if (d.ctrlEssai === 'oui') {
      if (vide('kmInitial')) m.push('Kilométrage initial');
      if (vide('kmFinal'))   m.push('Kilométrage final');
    }
    if (!d.ctrlAdas) m.push('Calibrage ADAS : OUI, NON ou N/A');
    if (vide('codeFab')) m.push('Code fabricant');
    else if (!/^[A-Z0-9]{3}$/.test(String(d.codeFab).trim().toUpperCase())) m.push('Code fabricant : 3 caractères (lettres et chiffres)');
  } else {
    if (!rep('cOr'))    m.push('OR complet');
    if (!rep('cProto')) m.push('Protocole en statut « Terminé »');
  }
  if (vide('sig' + P.sig + 'Nom')) m.push('Nom du ' + P.qui);
  if (vide('sig' + P.sig + 'Ini')) m.push('Initiales du ' + P.qui);
  return m;
}
function techMajManques() {
  var el = ge('t-manque'); if (!el) return;
  var m = techManques();
  if (!m.length) {
    el.className = 't-manque t-ok';
    el.innerHTML = '✓ Partie « ' + techPartie().t + ' » complète — prête à être enregistrée.';
  } else {
    el.className = 't-manque';
    el.innerHTML = '<b>' + m.length + ' rubrique' + (m.length > 1 ? 's' : '') + ' à compléter :</b> ' + esc(m.join(' · '));
  }
  var b = ge('t-save'); if (b) b.disabled = m.length > 0;
  var bp = ge('t-save-print'); if (bp) bp.disabled = m.length > 0;
}

/* ---------- envoi ------------------------------------------- */
function techCle() {
  return cleCommentaire(TQ.d.or, TQ.d.plainteN) || ('SANS-OR-' + Date.now());
}
// Feuille vierge : à imprimer et remplir à la main pendant l'intervention
// Modèle officiel « Commentaire technicien — guide de diagnostic » (PDF recto-verso A4)
var TECH_FEUILLE_VIERGE = 'img/feuille-commentaire-technicien.pdf';
function techImprimerVierge() {
  var w = window.open(TECH_FEUILLE_VIERGE + '?v=4', '_blank');
  if (!w) { toast('⚠ Autorisez les fenêtres pop-up pour ouvrir la feuille'); return; }
  toast('🖨 Feuille vierge ouverte : imprimez-la en recto-verso (Ctrl + P)');
}
function techReprendre() {
  var or = (ge('t-rep-or') ? ge('t-rep-or').value : '').trim();
  if (!or) { toast('⚠ Saisissez le n° d\'OR'); return; }
  techChargerDossier(or, 0);   // plusieurs plaintes : la première qui reste à faire
}
// Charge un dossier enregistré dans le formulaire, sur la partie n
// (0 = la première partie qui reste à faire)
function techChargerDossier(or, n, pl) {
  if (!db) { toast('⚠ Base indisponible — réessayez dans un instant'); return; }
  if (!(+pl >= 1)) {
    // plainte non précisée : on cherche les plaintes de l'OR, et on ouvre la première qui reste à faire
    ctPlaintesOR(or).then(function(l) {
      if (!l.length) { toast('Aucun dossier enregistré pour l\'OR ' + or); return; }
      TQ.plaintes = { k: cleOR(or), l: l };
      var x = l.filter(function(y) { return ctStatut(y.v).k !== 'ok'; })[0] || l[0];
      techChargerDossier(or, n, x.n);
      if (l.length > 1) setTimeout(function() { toast('OR ' + or + ' : ' + l.length + ' plaintes client — plainte ' + plLettre(x.n) + ' ouverte (les autres sont en haut du formulaire)'); }, 900);
    }).catch(function(e) { console.error(e); toast('⚠ Lecture refusée : vérifiez la connexion'); });
    return;
  }
  var cle = cleCommentaire(or, pl);
  db.ref(nomNoeudCommentaires() + '/' + cle).once('value').then(function(snap) {
    var v = snap.val();
    if (!v) { toast('Aucun dossier enregistré pour l\'OR ' + or + (+pl > 1 ? ' (plainte ' + plLettre(pl) + ')' : '')); return; }
    var d = techVide();
    Object.keys(v).forEach(function(k) { if (k !== 'signatures' && k.charAt(0) !== '_') d[k] = v[k]; });
    if (!d.codes || !d.codes.length) d.codes = techVide().codes;
    while (d.codes.length < 3) d.codes.push({ c:'', l:'' });
    d.parties = v.parties || {};
    d.plainteN = +v.plainteN || +pl || 1;
    techNormTri(d);
    if (n >= 1 && n <= 3) d.partie = n;
    else {
      // la première partie qui reste à faire
      d.partie = 1;
      for (var i = 0; i < TECH_PARTIES.length; i++) { if (!(d.parties[TECH_PARTIES[i].k] || {}).le) { d.partie = i + 1; break; } if (i === 2) d.partie = 3; }
    }
    d._orig = techEmpreinte(d);   // pour savoir si la personne a modifié quelque chose
    TQ.d = d; G._dgiVeh = null;
    if (TQ.edition) { renderTech(); }
    else if (TQ.vue !== 'saisie') { TQ.vue = 'saisie'; renderTech(); }
    else { techSauveBrouillon(); renderTechCorps(); }
    window.scrollTo(0, 0);
    var P = techPartie();
    toast((techPartieFaite(P.k) ? '✏ Modification' : '↻ Dossier OR ' + v.or + ' chargé') + (d.plainteN > 1 ? ' · plainte ' + plLettre(d.plainteN) : '') + ' — partie « ' + P.t + ' »');
  }).catch(function(e) { console.error(e); toast('⚠ Lecture refusée : vérifiez la connexion'); });
}
function techEnregistrer(imprimer) {
  var m = techManques();
  if (m.length) { toast('⚠ ' + m.length + ' rubrique(s) à compléter'); return; }
  if (!db) { toast('⚠ Base indisponible — réessayez dans un instant'); return; }
  // La fenêtre d'impression s'ouvre tout de suite (sinon le navigateur la bloque après l'envoi)
  var wp = null;
  if (imprimer) {
    wp = window.open('', '_blank', 'width=900,height=1000');
    if (wp) wp.document.write('<p style="font:16px system-ui;padding:30px">Envoi du commentaire… la feuille s\'affiche dans un instant.</p>');
    else toast('⚠ Autorisez les fenêtres pop-up pour imprimer');
  }
  var b = ge('t-save'); if (b) { b.disabled = true; b.textContent = 'Envoi…'; }
  var bp = ge('t-save-print'); if (bp) bp.disabled = true;
  var d = TQ.d, P = techPartie(), maintenant = new Date().toISOString();
  var nom = String(d['sig' + P.sig + 'Nom'] || '').trim(), ini = String(d['sig' + P.sig + 'Ini'] || '').trim().toUpperCase();
  // seulement les champs de la partie : les autres parties (app ou autre poste) restent intactes
  var doc = {
    or: String(d.or).trim(), vin: String(d.vin).trim(), site: d.site || TQ.site || '',
    orKey: techCle(), plainteN: +d.plainteN || 1, envoyeLe: maintenant, source: 'site-tech'
  };
  if (P.k === 'diag' || !String(d.technicien || '').trim()) doc.technicien = nom;
  TECH_CHAMPS[P.k].forEach(function(f) { doc[f] = d[f] === undefined ? null : JSON.parse(JSON.stringify(d[f])); });
  doc['sig' + P.sig + 'Ini'] = ini;
  doc['parties/' + P.k] = { par: nom, ini: ini, le: maintenant, depuis: 'site' };
  if (TQ.edition) {
    var dej = (d.parties || {})[P.k];
    if (dej && dej.le) {   // la partie a été faite par l'atelier : on garde sa date, on note la correction
      doc['parties/' + P.k].le = dej.le;
      doc['parties/' + P.k].modifLe = maintenant;
    }
    doc['parties/' + P.k].depuis = 'teamgarantie';
    doc['parties/' + P.k].modifPar = (typeof monPrenom === 'function' && monPrenom()) || (typeof emailConnecte === 'function' && emailConnecte()) || 'TeamGarantie';
    doc.source = 'site-teamgarantie';
  }
  // partie signée sur le mobile par quelqu'un d'autre : sa signature manuscrite ne vaut plus
  var avant = (d.parties || {})[P.k];
  if (avant && avant.par && String(avant.par).trim().toLowerCase() !== nom.toLowerCase())
    doc['signatures/' + P.role] = null;
  db.ref(nomNoeudCommentaires() + '/' + doc.orKey).update(doc)
    .then(function() {
      if (!d.parties) d.parties = {};
      d.parties[P.k] = doc['parties/' + P.k];
      if (doc.technicien) d.technicien = doc.technicien;
      d._orig = techEmpreinte(d);   // ce qui est en base = ce qui est à l'écran
      TQ.plaintes = null;
      var tout = TECH_PARTIES.every(function(Q) { return techPartieFaite(Q.k); });
      if (wp) db.ref(nomNoeudCommentaires() + '/' + doc.orKey).once('value').then(function(s2) { imprimerFeuille(s2.val() || d, wp); });
      var bb = techBrouillons();
      var bk = (d._bcle && bb[d._bcle]) ? d._bcle : doc.orKey;   // dossier repris par OR : même clé
      if (bb[bk]) {
        d._bcle = bk;
        if (tout) delete bb[bk];
        else bb[bk] = { d: JSON.parse(JSON.stringify(d)), le: new Date().toISOString(), site: d.site || TQ.site || '' };
        techEcrireBrouillons(bb);
      }
      if (TQ.edition) {
        toast('✓ Partie « ' + P.t + ' » modifiée — OR ' + doc.or);
        techFinEdition(false, true);
        return;
      }
      if (tout) {
        toast('✓ Feuille complète (3 parties) — OR ' + doc.or + (doc.plainteN > 1 ? ' · plainte ' + plLettre(doc.plainteN) : ''));
        TQ.d = techVide(); TQ.d.site = TQ.site || ''; G._dgiVeh = null;
        try { localStorage.removeItem('gea_tech_brouillon'); } catch (e) {}
        TQ.vue = 'envoyes';
        renderTech();
      } else {
        var suiv = TECH_PARTIES[P.n] || TECH_PARTIES.filter(function(Q) { return !techPartieFaite(Q.k); })[0];
        toast('✓ Partie « ' + P.t + ' » enregistrée — OR ' + doc.or + (suiv ? ' · suite : ' + suiv.t : ''));
        if (suiv) d.partie = suiv.n;
        techSauveBrouillon(); renderTechCorps(); window.scrollTo(0, 0);
      }
    })
    .catch(function(err) {
      console.error(err);
      toast('⚠ Envoi refusé : vérifiez les règles Firebase sur ' + nomNoeudCommentaires());
      if (wp) { try { wp.close(); } catch (e) { /* ignoré */ } }
      if (b) { b.disabled = false; b.textContent = '✔ Enregistrer la partie « ' + techPartie().t + ' »'; }
      if (bp) bp.disabled = false;
    });
}

/* ---------- DG IDEAL depuis le formulaire ------------------- */
function techChercherDGI() {
  var m = String(TQ.d.codeDommage || '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^[A-Z0-9]{4}/);
  var code = m && /\d/.test(m[0]) ? m[0] : '';
  if (!code) { toast('⚠ Saisissez d\'abord le code dommage (4 caractères, ex. 5431)'); return; }
  if (typeof dgiLancer === 'function') dgiLancer(code);
  else toast('⚠ Module DGI indisponible');
}
function techOuvrirFicheDGI() {
  var n = typeof dgiNettoyer === 'function' ? dgiNettoyer(TQ.d.dgIdealNum || '') : String(TQ.d.dgIdealNum || '').trim().toUpperCase();
  if (!n) { toast('⚠ Saisissez le n° de la DG IDEAL'); return; }
  var W = Math.min(900, Math.round(screen.availWidth * 0.5)), H = screen.availHeight - 40;
  var w = window.open('https://www.gbs-garantie.fr/worksheets/' + encodeURIComponent(n) + '.pdf', 'gbsFiches',
    'popup=yes,width=' + W + ',height=' + H + ',left=' + ((screen.availLeft || 0) + screen.availWidth - W) + ',top=' + (screen.availTop || 0));
  if (!w) toast('⚠ Le navigateur a bloqué l\'ouverture : autorisez les pop-ups pour ce site.');
}

/* ---------- volet 2 : commentaires envoyés ------------------ */
function techEnvoyesHTML() {
  return '<div class="t-intro">Commentaires déjà transmis, saisis sur ce site ou depuis l\'application atelier. '
    + 'Cliquez une ligne pour relire la fiche ou l\'imprimer.</div>'
    + '<div class="ct-bar"><span class="ct-site-w"></span><input type="text" id="ct-search" oninput="filtreCommentaires()" '
    + 'placeholder="🔍 N° OR, châssis, technicien, code fabricant…"></div>'
    + '<div class="ct-th"><div>N° OR</div><div>Réclamation client</div><div>Cause retenue</div><div class="ct-th-d">Véhicule et technicien</div><div>Reçu le</div></div>'
    + '<div id="ct-liste"></div>';
}
function brancherEnvoyes() { if (typeof renderCommentaires === 'function') renderCommentaires(); }

/* ---------- volet 3 : installation sur mobile --------------- */
function urlAtelier() {
  var u = location.href.split('#')[0].split('?')[0];
  return u.replace(/[^/]*$/, '') + 'atelier/';
}
function techMobileHTML() {
  var u = urlAtelier();
  return '<div class="t-mob">'
    + '<div class="t-mob-qr"><div id="t-qr"></div>'
      + '<div class="t-mob-url"><code>' + esc(u) + '</code>'
      + '<button type="button" class="t-btn t-btn-gho" onclick="techCopierUrl()">Copier le lien</button></div></div>'
    + '<div class="t-mob-txt">'
      + '<h3>Installer l\'application sur le téléphone</h3>'
      + '<p>Scannez le code avec l\'appareil photo du téléphone, ou ouvrez le lien ci-contre.</p>'
      + '<ol class="t-steps">'
        + '<li><b>iPhone</b> — ouvrir le lien dans <b>Safari</b>, puis bouton Partager → <b>Sur l\'écran d\'accueil</b>.</li>'
        + '<li><b>Android</b> — ouvrir le lien dans <b>Chrome</b>, puis menu ⋮ → <b>Installer l\'application</b>.</li>'
      + '</ol>'
      + '<p class="t-note">Une fois installée, elle s\'ouvre en plein écran et fonctionne sans réseau : '
      + 'la saisie est enregistrée sur le téléphone et part dès que la connexion revient.</p>'
      + '<p class="t-note"><b>Autorisations</b> — à la première utilisation, le téléphone demande l\'accès à '
      + 'l\'appareil photo pour scanner le n° de châssis. Si la demande n\'apparaît pas, vérifiez '
      + 'Réglages → Safari (ou Chrome) → Appareil photo.</p>'
    + '</div></div>';
}
function techCopierUrl() {
  var u = urlAtelier();
  if (navigator.clipboard) navigator.clipboard.writeText(u).then(function() { toast('Lien copié'); });
  else toast(u);
}
function dessinerQR() {
  var box = ge('t-qr'); if (!box) return;
  var u = urlAtelier();
  function tracer() {
    box.innerHTML = '';
    try {
      new QRCode(box, { text: u, width: 210, height: 210, correctLevel: QRCode.CorrectLevel.M });
    } catch (e) {
      box.innerHTML = '<div class="t-qr-ko">Code QR indisponible hors ligne.<br>Utilisez le lien ci-dessous.</div>';
    }
  }
  if (typeof QRCode !== 'undefined') { tracer(); return; }
  var s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  s.onload = tracer;
  s.onerror = function() {
    box.innerHTML = '<div class="t-qr-ko">Code QR indisponible : la bibliothèque n\'a pas pu être chargée.<br>Utilisez le lien ci-dessous.</div>';
  };
  document.head.appendChild(s);
}

// fermeture / rechargement de la page : prévenir si une feuille commencée n'est pas en brouillon
window.addEventListener('beforeunload', function(e) {
  if (typeof G !== 'undefined' && (G.role === 'tech' || TQ.edition) && techFormEntame()) { e.preventDefault(); e.returnValue = ''; }
});

// rafraîchissement : la feuille en cours est gardée le temps du rechargement
window.addEventListener('pagehide', function() {
  if (typeof G === 'undefined' || G.role !== 'tech' || !TQ.d) return;
  try { sessionStorage.setItem(TECH_ENCOURS, JSON.stringify({ d: TQ.d, vue: TQ.vue })); } catch (e) {}
});
document.addEventListener('DOMContentLoaded', function() {
  var ok = false; try { ok = sessionStorage.getItem(TECH_SESSION) === '1'; } catch (e) {}
  if (ok) setTimeout(function() { if (!G.role) loginTech(true); }, 0);
});
