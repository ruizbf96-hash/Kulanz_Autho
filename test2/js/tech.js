/* =============================================================
   Espace Technicien — saisie en ligne du commentaire technicien
   Trois volets : saisir un commentaire, consulter ceux déjà
   envoyés, installer l'application sur le téléphone.
   Entrée libre depuis l'écran de connexion, sans mot de passe.
   ============================================================= */

var TQ = { vue: 'saisie', d: null, pret: false };

var TECH_CONDITIONS = ['À froid','À chaud','Au démarrage','En roulant','À l\'arrêt','En charge',
  'Au freinage','En virage','Sur route dégradée','Sous la pluie','Intermittent','Permanent'];

function techVide() {
  return {
    or:'', vin:'', technicien:'', site:'',
    plainte:'', reproduit:null, conditions:[], conditionsTxt:'',
    videoDefaut:false, protocole:false, td1:false, tpi:false, tpiNum:'',
    codes:[{c:'',l:''},{c:'',l:''},{c:'',l:''}], valeurs:'',
    planLance:null, planAbouti:null, tests:'', causes:'',
    cause:'', refPiece:'', nature:[], constat:[], videoPiece:false,
    dgIdeal:false, dgIdealNum:'', codeDommage:'',
    deposes:'', adaptation:false, adaptationTxt:'', purge:false, purgeTxt:'',
    codage:false, codageTxt:'', etalonnage:false, etalonnageTxt:'', travaux:'',
    ctrlDefaut:false, ctrlMemoire:false, ctrlEssai:false, ctrlAdas:false, adasSO:false,
    cOr:false, cProto:false, cTpi:false, cVideoPiece:false, cServiceCam:false, cMagasin:false,
    codeFab:'', sigTechNom:'', sigChefNom:'',
    source:'site'
  };
}

// Téléphone ou tablette : le technicien va directement sur l'application atelier
// (plein écran, installable, fonctionne sans réseau), pas sur le site complet.
function estMobile() {
  try {
    return window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  } catch (e) { return false; }
}
function loginTech() {
  if (G.test && estMobile()) { location.href = urlAtelier(); return; }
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
  techChargerBrouillon();
  // Le technicien n'a pas de compte : on ouvre une session anonyme
  // pour que la base puisse refuser les écritures venues d'ailleurs.
  // Sans e-mail, ce compte n'obtient aucun droit TeamGarantie.
  if (typeof firebase !== 'undefined' && firebase.auth && !firebase.auth().currentUser) {
    firebase.auth().signInAnonymously()
      .then(function() { if (typeof startListenerCommentaires === 'function') startListenerCommentaires(); })
      .catch(function(e) {
        console.warn('Connexion anonyme refusée', e);
        toast('⚠ Activez la connexion anonyme dans Firebase → Authentication');
      });
  } else if (typeof startListenerCommentaires === 'function') startListenerCommentaires();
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
  return '<button type="button" class="t-chk' + (req ? ' t-req' : '') + '" data-tc="' + k + '">'
    + '<span class="t-bx"></span><span>' + txt + '</span></button>';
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
function renderTech() {
  var box = ge('page-tech');
  if (!box) return;
  box.innerHTML =
    '<div class="t-nav">'
    + '<button class="t-tab' + (TQ.vue === 'saisie' ? ' on' : '') + '" onclick="techVue(\'saisie\')">📝 Nouveau commentaire</button>'
    + '<button class="t-tab' + (TQ.vue === 'envoyes' ? ' on' : '') + '" onclick="techVue(\'envoyes\')">📥 Commentaires envoyés</button>'
    + '<button class="t-tab' + (TQ.vue === 'mobile' ? ' on' : '') + '" onclick="techVue(\'mobile\')">📱 Installer sur mobile</button>'
    + '<button class="t-tab t-tab-print" onclick="techImprimerVierge()" title="Modèle officiel recto-verso A4, à remplir à la main pendant l\'intervention">🖨 Imprimer une feuille vierge</button>'
    + '</div><div id="t-corps"></div>';
  renderTechCorps();
}
function techVue(v) { TQ.vue = v; renderTech(); }

function renderTechCorps() {
  var c = ge('t-corps');
  if (TQ.vue === 'mobile')  { c.innerHTML = techMobileHTML(); dessinerQR(); return; }
  if (TQ.vue === 'envoyes') { c.innerHTML = techEnvoyesHTML(); brancherEnvoyes(); return; }
  c.innerHTML = techFormHTML();
  brancherForm();
}

/* ---------- volet 1 : le formulaire -------------------------- */
function techFormHTML() {
  return '<div class="t-intro">Renseigner au fur et à mesure de l\'intervention. '
    + 'Le commentaire part vers la TeamGarantie, qui l\'imprime et le joint au dossier.</div>'

  + '<section class="t-etape"><div class="t-ec">'
    + '<div class="t-grid4">'
    + '<div>' + tLb('N° OR') + tInp('or','') + '</div>'
    + '<div>' + tLb('N° de châssis') + tInp('vin','17 caractères') + '</div>'
    + '<div>' + tLb('Technicien') + tInp('technicien','') + '</div>'
    + '<div>' + tLb('Site / marque') + tInp('site','') + '</div>'
    + '</div></div></section>'

  + tEtape(1, 'Plainte client',
      tLb('Plainte telle qu\'exprimée', '— ses mots, pas le code défaut')
      + tTa('plainte','Ex. : claquement à froid, roue avant droite, disparaissant après cinq minutes',3)
      + tQ('Défaut constaté et reproduit','reproduit')
      + tLb('Conditions d\'apparition') + tChips('conditions', TECH_CONDITIONS)
      + tTa('conditionsTxt','Précisions : vitesse, température, sollicitation…',2))

  + tEtape(2, 'Contrôles préalables à toute dépose',
      '<div class="t-grid2">'
      + tChk('videoDefaut','Vidéo du défaut réalisée',1) + tChk('protocole','Protocole effectué',1)
      + tChk('td1','Contrôle du TD1 via ODIS',1) + tChk('tpi','Recherche TPI / action technique')
      + '</div>' + tLb('N° de TPI','— laisser vide si aucune') + tInp('tpiNum','','220px'))

  + tEtape(3, 'Relevé du système de diagnostic',
      tLb('Codes défaut mémorisés','— laisser vide si aucun')
      + [0,1,2].map(function(i) {
          return '<div class="t-code"><span>' + (i+1) + '</span>'
            + '<input class="t-fld" data-tcode="' + i + '" data-f="c" placeholder="Code">'
            + '<input class="t-fld" data-tcode="' + i + '" data-f="l" placeholder="Description">'
            + '</div>'; }).join('')
      + tLb('Valeurs mesurées et blocs de valeurs','— ex. : tension d\'alimentation, résistance mesurée, pression')
      + tTa('valeurs','',3))

  + tEtape(4, 'Recherche de panne et contrôles effectués',
      '<div class="t-grid2">' + tQ('Plan de contrôle lancé','planLance')
      + '<span id="t-abouti" class="t-hide">' + tQ('Plan de contrôle abouti','planAbouti') + '</span></div>'
      + tLb('Contrôles effectués','— un par ligne : élément contrôlé, valeur relevée, valeur de consigne')
      + tTa('tests','',5)
      + '<div id="t-causes" class="t-hide">'
      + tLb('Si le plan de contrôle n\'aboutit pas','— causes envisagées et motifs de leur exclusion')
      + tTa('causes','',3) + '</div>')

  + tEtape(5, 'Cause du défaut retenue',
      tLb('Cause retenue') + tTa('cause','Ex. : compresseur de climatisation grippé, jeu axial en bout d\'arbre',3)
      + '<div class="t-grid2">'
      + '<div>' + tLb('Référence pièce') + tInp('refPiece','') + '</div>'
      + '<div>' + tLb('Nature') + tChips('nature',['Électrique','Mécanique','Liée à l\'entretien']) + '</div>'
      + '</div>'
      + tLb('Constat visuel') + tChips('constat',['Fuite','Écoulement','Rupture','Usure','Néant'])
      + '<div style="margin-top:12px">' + tChk('videoPiece','Vidéo de la pièce réalisée') + '</div>'
      + '<div class="t-dgi">'
        + '<div class="t-dgi-h"><b>DG IDEAL</b> — rechercher la fiche pédagogique avant de conclure</div>'
        + '<div class="t-dgi-row">'
          + '<input class="t-fld" data-tk="codeDommage" placeholder="Code dommage (ex. 5431)" style="max-width:190px">'
          + '<button type="button" class="dgi-btn dgi-btn-cap" onclick="ouvrirElsaCapture()">📸 ① Capture ElsaPro</button>'
          + '<button type="button" class="dgi-btn" onclick="techChercherDGI()">🔎 ② Chercher la DG IDEAL</button>'
        + '</div>'
        + '<div class="t-dgi-row" style="margin-top:8px"><span class="dgi-veh-lu" id="t-dgi-veh"></span></div>'
        + '<div class="dgi-script" id="t-dgi-script"></div>'
        + '<div class="t-dgi-row" style="margin-top:9px">'
          + tChk('dgIdeal','Contrôle DG Ideal effectué')
          + '<input class="t-fld" data-tk="dgIdealNum" placeholder="N° de la DG IDEAL (ex. SKODA-2114-NS-DXDB)">'
          + '<button type="button" class="t-btn" onclick="techOuvrirFicheDGI()">📄 Ouvrir la fiche</button>'
        + '</div>'
      + '</div>')

  + tEtape(6, 'Travaux de réparation effectués',
      tLb('Éléments déposés','— ex. : filtre à air → tuyau d\'admission → boîtier papillon')
      + tTa('deposes','',2)
      + tLb('Opérations complémentaires')
      + '<div class="t-ops">'
      + [['adaptation','Adaptation','Laquelle'],['purge','Purge','Quel système'],
         ['codage','Codage','Lequel'],['etalonnage','Étalonnage','Lequel']].map(function(o) {
          return '<div class="t-op">' + tChk(o[0], o[1]) + tInp(o[0]+'Txt', o[2]) + '</div>'; }).join('')
      + '</div>'
      + tLb('Description détaillée des travaux','— cheminement complet, dans l\'ordre des opérations')
      + tTa('travaux','',7))

  + tEtape(7, 'Contrôles consécutifs à la réparation',
      tChk('ctrlDefaut','Défaut non reproductible, testé dans les conditions relevées à l\'étape 1',1)
      + tChk('ctrlMemoire','Mémoire de défauts effacée puis relue : aucun code présent',1)
      + tChk('ctrlEssai','Essai routier effectué',1)
      + '<div class="t-warn">Calibrage ADAS et/ou géométrie au banc : le rapport comportant le n° de châssis est obligatoire.</div>'
      + '<div class="t-grid2">' + tChk('ctrlAdas','Rapport de calibrage joint au dossier')
      + tChk('adasSO','Sans objet — aucun calibrage') + '</div>')

  + tEtape(8, 'Clôture du dossier',
      '<div class="t-grid2">'
      + tChk('cOr','OR complet',1) + tChk('cVideoPiece','Vidéo de la pièce')
      + tChk('cProto','Protocole en statut « Terminé »',1) + tChk('cServiceCam','Vidéos et CàD sur ServiceCam')
      + tChk('cTpi','TPI imprimée et jointe au dossier') + tChk('cMagasin','Pièce restituée au magasin')
      + '</div>'
      + '<div class="t-grid3" style="margin-top:14px">'
      + '<div>' + tLb('Code fabricant') + tInp('codeFab','') + '</div>'
      + '<div>' + tLb('Nom du technicien') + tInp('sigTechNom','') + '</div>'
      + '<div>' + tLb('Nom du chef d\'atelier') + tInp('sigChefNom','') + '</div>'
      + '</div>', 1)

  + '<div class="t-actions">'
    + '<div id="t-manque" class="t-manque"></div>'
    + '<div class="t-actions-b">'
      + '<button type="button" class="t-btn t-btn-gho" onclick="techReinit()">Vider le formulaire</button>'
      + '<button type="button" class="t-btn t-btn-pri" id="t-save" onclick="techEnregistrer()">Enregistrer et envoyer</button>'
      + '<button type="button" class="t-btn t-btn-pri t-btn-print" id="t-save-print" onclick="techEnregistrer(true)">🖨 Enregistrer, envoyer et imprimer</button>'
    + '</div></div>';
}

/* ---------- liaison du formulaire --------------------------- */
function brancherForm() {
  var d = TQ.d;
  [].forEach.call(document.querySelectorAll('[data-tk]'), function(el) {
    el.value = d[el.dataset.tk] || '';
    el.oninput = function() { d[el.dataset.tk] = el.value; techSauveBrouillon(); };
  });
  [].forEach.call(document.querySelectorAll('[data-tcode]'), function(el) {
    el.value = d.codes[+el.dataset.tcode][el.dataset.f] || '';
    el.oninput = function() { d.codes[+el.dataset.tcode][el.dataset.f] = el.value; techSauveBrouillon(); };
  });
  [].forEach.call(document.querySelectorAll('[data-tv]'), function(b) {
    b.classList.toggle('on', d[b.dataset.tv] === b.dataset.v);
    b.onclick = function() {
      d[b.dataset.tv] = (d[b.dataset.tv] === b.dataset.v) ? null : b.dataset.v;
      techSauveBrouillon(); brancherForm();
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
  var ab = ge('t-abouti'); if (ab) ab.classList.toggle('t-hide', d.planLance !== 'oui');
  var ca = ge('t-causes'); if (ca) ca.classList.toggle('t-hide', !(d.planLance === 'non' || d.planAbouti === 'non'));
  techMajManques();
  if (typeof dgiMajVehicule === 'function') dgiMajVehicule();
  if (typeof dgiMajScript === 'function') dgiMajScript();
}

function techSauveBrouillon() {
  try { localStorage.setItem('gea_tech_brouillon', JSON.stringify(TQ.d)); } catch (e) {}
  techMajManques();
}
function techChargerBrouillon() {
  try {
    var b = localStorage.getItem('gea_tech_brouillon');
    if (b) TQ.d = JSON.parse(b);
  } catch (e) {}
  if (!TQ.d) TQ.d = techVide();
}
function techReinit() {
  if (!confirm('Vider le formulaire ? Les saisies non envoyées seront perdues.')) return;
  TQ.d = techVide(); G._dgiVeh = null;
  try { localStorage.removeItem('gea_tech_brouillon'); } catch (e) {}
  renderTechCorps();
  toast('Formulaire vidé');
}

/* ---------- contrôle de complétude -------------------------- */
function techManques() {
  var d = TQ.d, m = [];
  if (!String(d.or).trim())  m.push('N° d\'OR');
  if (!String(d.vin).trim()) m.push('N° de châssis');
  if (!String(d.technicien).trim()) m.push('Nom du technicien');
  if (!String(d.plainte).trim()) m.push('Plainte client');
  if (!d.reproduit) m.push('Défaut constaté et reproduit');
  if (!d.videoDefaut) m.push('Vidéo du défaut');
  if (!d.protocole)  m.push('Protocole effectué');
  if (!d.td1)        m.push('Contrôle du TD1 via ODIS');
  if (!String(d.tests).trim()) m.push('Contrôles effectués');
  if ((d.planLance === 'non' || d.planAbouti === 'non') && !String(d.causes).trim())
    m.push('Causes envisagées et motifs d\'exclusion');
  if (!String(d.cause).trim()) m.push('Cause du défaut retenue');
  if (!(d.nature || []).length) m.push('Nature du défaut');
  if (!String(d.travaux).trim()) m.push('Description détaillée des travaux');
  if (!d.ctrlDefaut)  m.push('Défaut non reproductible');
  if (!d.ctrlMemoire) m.push('Mémoire effacée puis relue');
  if (!d.ctrlEssai)   m.push('Essai routier');
  if (!d.ctrlAdas && !d.adasSO) m.push('Calibrage ADAS : rapport joint ou sans objet');
  if (!d.cOr)    m.push('OR complet');
  if (!d.cProto) m.push('Protocole en statut « Terminé »');
  if (!String(d.codeFab).trim()) m.push('Code fabricant');
  if (!String(d.sigTechNom).trim()) m.push('Nom du technicien (clôture)');
  if (!String(d.sigChefNom).trim()) m.push('Nom du chef d\'atelier');
  return m;
}
function techMajManques() {
  var el = ge('t-manque'); if (!el) return;
  var m = techManques();
  if (!m.length) {
    el.className = 't-manque t-ok';
    el.innerHTML = '✓ Dossier complet — prêt à être envoyé.';
  } else {
    el.className = 't-manque';
    el.innerHTML = '<b>' + m.length + ' rubrique' + (m.length > 1 ? 's' : '') + ' à compléter :</b> ' + esc(m.join(' · '));
  }
  var b = ge('t-save'); if (b) b.disabled = m.length > 0;
  var bp = ge('t-save-print'); if (bp) bp.disabled = m.length > 0;
}

/* ---------- envoi ------------------------------------------- */
function techCle() {
  return String(TQ.d.or || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-') || ('SANS-OR-' + Date.now());
}
// Feuille vierge : à imprimer et remplir à la main pendant l'intervention
// Modèle officiel « Commentaire technicien — guide de diagnostic » (PDF recto-verso A4)
var TECH_FEUILLE_VIERGE = 'img/feuille-commentaire-technicien.pdf';
function techImprimerVierge() {
  var w = window.open(TECH_FEUILLE_VIERGE + '?v=1', '_blank');
  if (!w) { toast('⚠ Autorisez les fenêtres pop-up pour ouvrir la feuille'); return; }
  toast('🖨 Feuille vierge ouverte : imprimez-la en recto-verso (Ctrl + P)');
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
  var doc = JSON.parse(JSON.stringify(TQ.d));
  doc.orKey = techCle();
  doc.envoyeLe = new Date().toISOString();
  doc.source = 'site-tech';
  doc.signatures = { technicien: '', chefAtelier: '' };
  // update (et non set) : les parties déjà enregistrées depuis l'app restent intactes ;
  // sur le PC, une seule personne remplit les trois parties
  var qui = { par: doc.technicien || '', le: doc.envoyeLe };
  doc['parties/diag'] = qui; doc['parties/trav'] = qui; doc['parties/ctrl'] = qui;
  db.ref(nomNoeudCommentaires() + '/' + doc.orKey).update(doc)
    .then(function() {
      toast('✓ Commentaire envoyé — OR ' + doc.or);
      if (wp) imprimerFeuille(doc, wp);
      TQ.d = techVide(); G._dgiVeh = null;
      try { localStorage.removeItem('gea_tech_brouillon'); } catch (e) {}
      TQ.vue = 'envoyes';
      renderTech();
    })
    .catch(function(err) {
      console.error(err);
      toast('⚠ Envoi refusé : vérifiez les règles Firebase sur ' + nomNoeudCommentaires());
      if (wp) { try { wp.close(); } catch (e) { /* ignoré */ } }
      if (b) { b.disabled = false; b.textContent = 'Enregistrer et envoyer'; }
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
    + '<div class="ct-bar"><input type="text" id="ct-search" oninput="filtreCommentaires()" '
    + 'placeholder="🔍 N° OR, châssis, technicien, code fabricant…"></div>'
    + '<div class="ct-th"><div>N° OR</div><div>Véhicule et technicien</div><div>Cause retenue</div><div>Reçu le</div></div>'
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
