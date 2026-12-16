'use strict';
// ═══════════════════════════════════════════════════════════════════
// DG IDEAL — dans « Nature du dommage »
//
// Dès que le code dommage est connu :
//   ① bouton « Ouvrir ElsaPro » (châssis copié) ; ② recherche avec le bouton DGI
//   d'ElsaPro ; ③ question obligatoire « DG IDEAL : Oui / Non » et, si Oui,
//   le n° de la DG IDEAL (collé depuis DGI).
// La réponse est enregistrée avec la demande (Kulanz et CCR), mise dans les e-mails
// et le récapitulatif, affichée dans le panneau TeamGarantie, et notée dans le
// dossier de la demande quand les documents y sont enregistrés (raccourci vers la fiche).
// ═══════════════════════════════════════════════════════════════════
// Adresse d'ouverture d'ElsaPro : par défaut le portail GRP (d'où l'on ouvre ElsaPro) ;
// chaque poste peut enregistrer l'adresse exacte de sa page ElsaPro (⚙ Adresse ElsaPro).
var DGI_GRP_URL = 'https://grp.global.volkswagenag.com/gui/eu-west-1/';
function dgiElsaUrl() { try { return localStorage.getItem('gea_elsa_url') || ''; } catch (e) { return ''; } }
function dgiRegler() {
  var cur = dgiElsaUrl();
  var v = prompt('Adresse ElsaPro de ce poste\n\nOuvrez ElsaPro, copiez l\'adresse dans la barre du navigateur (Ctrl+L puis Ctrl+C) et collez-la ici.\nLaissez vide pour revenir au portail GRP.', cur);
  if (v === null) return;
  v = v.trim();
  if (v && !/^https:\/\/[^\/]*volkswagenag\.com\//i.test(v)) { alert('⚠ Adresse non reconnue : elle doit commencer par https:// et contenir volkswagenag.com'); return; }
  if (v && /\/isam\/|authsvc|logininitial|saml/i.test(v)) {
    alert('⚠ Cette adresse est la page de CONNEXION GRP, pas ElsaPro.\n\nConnectez-vous, ouvrez ElsaPro depuis le portail, puis copiez l\'adresse affichée quand ElsaPro est ouvert.');
    return;
  }
  try { if (v) localStorage.setItem('gea_elsa_url', v); else localStorage.removeItem('gea_elsa_url'); } catch (e) { /* ignoré */ }
  dgiMajBouton();
  toast(v ? '✔ Adresse ElsaPro enregistrée sur ce poste' : '✔ Le bouton ouvrira le portail GRP');
}
function dgiMajBouton() {
  var b = ge('dgi-elsa-btn'); if (b) b.textContent = dgiElsaUrl() ? '🔧 Ouvrir ElsaPro' : '🔧 Ouvrir ElsaPro (portail GRP)';
}
var DGI_GBS_URL  = 'https://www.gbs-garantie.fr/worksheets';

function dgiCode() {
  var v = (ge('dom-val') && ge('dom-val').value || '').trim().toUpperCase();
  var m = v.match(/^[A-Z0-9]{4}/);
  return m && /\d/.test(m[0]) ? m[0] : '';
}
function dgiActif() { return !!dgiCode(); }

// N° collé : on retire « .pdf », un éventuel chemin et les espaces
function dgiNettoyer(v) {
  v = String(v || '').trim();
  v = v.replace(/^.*[\/\\]/, '').replace(/\.pdf$/i, '').replace(/\s+/g, '');
  return v.toUpperCase();
}
function dgiNumSaisie(el) {
  var c = dgiNettoyer(el.value);
  if (c !== el.value && !/\s$/.test(el.value)) el.value = c;
  el.classList.remove('field-error');
}
function dgiReponse() {
  var oui = gr('dg_ideal') === 'OUI';
  var w = ge('dgi-num-wrap'); if (w) w.style.display = oui ? 'block' : 'none';
  if (!oui && ge('dg_ideal_num')) ge('dg_ideal_num').value = '';
  var q = document.querySelector('.dgi-q'); if (q) q.classList.remove('field-error');
  if (oui) setTimeout(function () { var i = ge('dg_ideal_num'); if (i) i.focus(); }, 50);
}
function dgiValeur() {
  var r = gr('dg_ideal') || '';
  return { dg_ideal: r, dg_ideal_num: r === 'OUI' ? dgiNettoyer(gv('dg_ideal_num')) : '' };
}
function dgiTexte(d) {
  if (!d || !d.dg_ideal) return '';
  return d.dg_ideal === 'OUI' ? 'Oui — n° ' + (d.dg_ideal_num || '?') : 'Non';
}

// ① ElsaPro (onglet nommé : réutilisé s'il a déjà été ouvert depuis le site) + châssis copié
function ouvrirElsaDGI() {
  var ch = (ge('chassis') && ge('chassis').value || '').trim().toUpperCase();
  var url = dgiElsaUrl() || DGI_GRP_URL;
  var w = window.open(url, 'elsapro');
  if (w) { try { w.focus(); } catch (e) { /* ignoré */ } }
  else { toast('⚠ Le navigateur a bloqué l\'ouverture d\'ElsaPro : autorisez les pop-ups pour ce site.'); return; }
  if (ch) { try { if (navigator.clipboard) navigator.clipboard.writeText(ch).catch(function () {}); } catch (e) { /* ignoré */ } }
  toast((dgiElsaUrl() ? '🔧 ElsaPro ouvert' : '🔧 Portail GRP ouvert : ouvrez ElsaPro')
    + (ch ? ' — châssis ' + ch + ' copié : collez-le, puis cliquez sur DGI' : ' — ouvrez le véhicule puis cliquez sur DGI'));
}

// Affichage : l'encadré apparaît dès que le code dommage est connu
var _dgiEtat = '';
function dgiMaj() {
  var box = ge('dgi-box'); if (!box) return;
  var code = dgiCode();
  var lib = (ge('dom-lbl') && ge('dom-lbl').value) || '';
  var etat = code + '|' + lib;
  if (etat === _dgiEtat) return;
  _dgiEtat = etat;
  box.style.display = code ? 'flex' : 'none';
  var t = ge('dgi-titre'); if (t) t.innerHTML = 'code dommage <b>' + esc(code) + '</b>' + (lib ? ' · ' + esc(lib) : '');
}
document.addEventListener('DOMContentLoaded', function () {
  dgiMaj(); dgiMajBouton();
  setInterval(dgiMaj, 700);   // le code dommage change par plusieurs chemins (pièce, saisie, copie, brouillon)
});

// ── Véhicule lu sur la capture ElsaPro + recherche DG IDEAL ─────────
// Marque(s) GBS d'après le constructeur (3 premiers caractères du châssis), comme le script DGI
function dgiMarques(vin) {
  var w = String(vin || '').toUpperCase().slice(0, 3);
  if (w === 'TMB') return 'SKODA';
  if (w === 'VSS') return 'SEAT,CUPRA';
  if (/^(WAU|WUA|TRU|WA1)$/.test(w)) return 'AUDI';
  if (w === 'WV1' || w === 'WV2') return 'VU,VW';
  return 'VW';
}
function dgiMajVehicule() {
  if (ge('t-dgi-veh') && ge('dgi-veh-lu') !== ge('t-dgi-veh')) dgiMajVehiculeDans(ge('t-dgi-veh'));
  dgiMajVehiculeDans(ge('dgi-veh-lu'));
}
function dgiMajVehiculeDans(el) {
  if (!el) return;
  var v = G._dgiVeh;
  if (!v) { el.className = 'dgi-veh-lu'; el.innerHTML = 'Véhicule pas encore lu — dans ElsaPro, faites la sélection du véhicule puis capturez l\'écran.'; return; }
  el.className = 'dgi-veh-lu ok';
  el.innerHTML = '✔ ' + (v.libelle ? '<b>' + esc(v.libelle) + '</b> · ' : '')
    + (v.type ? 'type <b>' + esc(v.type) + '</b> · ' : '') + 'code modèle <b>' + esc(v.modele || '?') + '</b> · moteur <b>' + esc(v.moteur || '?') + '</b> · boîte <b>' + esc(v.boite || '?') + '</b>';
}
// Espace Technicien ou demande Kulanz : châssis de référence pour la DG IDEAL
function dgiEspaceTech() { return G.role === 'tech' && typeof TQ !== 'undefined' && TQ.d; }
function dgiChassisCourant() {
  return String((dgiEspaceTech() ? TQ.d.vin : gv('chassis')) || '').trim().toUpperCase();
}
function dgiChercher() {
  var code = dgiCode();
  if (!code) { toast('⚠ Choisissez d\'abord le code dommage'); return; }
  dgiLancer(code);
}
function dgiLancer(code) {
  var v = G._dgiVeh;
  if (!v && !confirm('Le véhicule n\'a pas encore été lu (① Capture ElsaPro).\n\nSans modèle / moteur / boîte, la recherche montrera toutes les fiches de ce code dommage.\n\nChercher quand même ?')) return;
  v = v || {};
  var vin = v.vin || dgiChassisCourant();
  var d = { m: dgiMarques(vin), mo: v.modele || (vin.length === 17 ? vin.slice(6, 8) : ''), mv: vin.length === 17 ? vin.slice(6, 8) : '', e: v.moteur || '', b: v.boite || '', c: code, l: v.libelle || '' };
  // Script DGI ≥ 3.10 présent sur ce poste : recherche sur place, exactement comme le bouton DGI d'ElsaPro
  if (document.documentElement.getAttribute('data-dgi')) {
    document.dispatchEvent(new CustomEvent('dgi-chercher', { detail: JSON.stringify(d) }));
    return;
  }
  // Script absent : l'assistant d'installation s'ouvre (sauf si ce poste a choisi « ne plus proposer »)
  var nePlus = false; try { nePlus = localStorage.getItem('gea_dgi_sans') === '1'; } catch (e) { /* ignoré */ }
  if (!nePlus && typeof dgiInstaller === 'function') { dgiInstaller(function () { dgiChercherGBS(d); }); return; }
  dgiChercherGBS(d);
}
// Sans script DGI : GBS s'ouvre directement sur la recherche (session GBS ouverte nécessaire)
function dgiChercherGBS(d) {
  var code = d.c;
  var q = 'm=' + encodeURIComponent(d.m) + '&mo=' + encodeURIComponent(d.mo) + '&e=' + encodeURIComponent(d.e)
    + '&b=' + encodeURIComponent(d.b) + '&c=' + encodeURIComponent(d.c);
  // Secours si la recherche automatique ne se lance pas (navigateur sans script DGI) : code dommage copié
  try { if (navigator.clipboard) navigator.clipboard.writeText(code).catch(function () {}); } catch (e) { /* ignoré */ }
  // GBS s'ouvre dans une petite fenêtre à droite : la page Kulanz reste ouverte et visible
  var W = Math.min(900, Math.round(screen.availWidth * 0.5)), H = screen.availHeight - 40;
  var L = (screen.availLeft || 0) + screen.availWidth - W, T = (screen.availTop || 0);
  var w = window.open(DGI_GBS_URL + '#gbs=' + encodeURIComponent(q), 'gbsFiches',
    'popup=yes,width=' + W + ',height=' + H + ',left=' + L + ',top=' + T);
  if (!w) { toast('⚠ Le navigateur a bloqué l\'ouverture de GBS : autorisez les pop-ups pour ce site.'); return; }
  setTimeout(function () { try { window.focus(); } catch (e) { /* ignoré */ } }, 300);
  toast('🔎 GBS ouvert à côté sur le code ' + code + (d.mo ? ' · modèle ' + d.mo : '') + (d.e ? ' · moteur ' + d.e : '')
    + ' (code copié : Ctrl+V dans la recherche GBS si la liste ne se filtre pas). Si GBS affiche « déconnecté », ouvrez GBS depuis le portail GRP puis recliquez.');
}
// Fiche pédagogique GBS du n° saisi (PDF), dans la fenêtre GBS à côté
function dgiOuvrirFiche() {
  var n = dgiNettoyer(gv('dg_ideal_num'));
  if (!n) { toast('⚠ Indiquez d\'abord le n° de la DG IDEAL'); return; }
  var W = Math.min(900, Math.round(screen.availWidth * 0.5)), H = screen.availHeight - 40;
  var w = window.open(DGI_GBS_URL + '/' + encodeURIComponent(n) + '.pdf', 'gbsFiches',
    'popup=yes,width=' + W + ',height=' + H + ',left=' + ((screen.availLeft || 0) + screen.availWidth - W) + ',top=' + (screen.availTop || 0));
  if (!w) toast('⚠ Le navigateur a bloqué l\'ouverture : autorisez les pop-ups pour ce site.');
}
// Script DGI (≥ 3.8) : un clic sur une fiche proposée dans son panneau remplit la réponse « Oui » + n°
document.addEventListener('click', function (e) {
  var a = e.target && e.target.closest && e.target.closest('#gbs-auto-panel a[data-fiche]');
  if (!a) return;
  var n = dgiNettoyer(a.textContent || a.getAttribute('href') || '');
  if (!n) return;
  if (dgiEspaceTech()) {
    TQ.d.dgIdeal = 'oui'; TQ.d.dgIdealNum = n;
    if (typeof techSauveBrouillon === 'function') techSauveBrouillon();
    if (typeof brancherForm === 'function' && document.querySelector('[data-tk="dgIdealNum"]')) brancherForm();
    toast('✔ DG IDEAL ' + n + ' reprise dans le commentaire');
    return;
  }
  if (!dgiActif()) return;
  var oui = document.querySelector('[name="dg_ideal"][value="OUI"]'); if (oui) oui.checked = true;
  dgiReponse();
  if (ge('dg_ideal_num')) { ge('dg_ideal_num').value = n; ge('dg_ideal_num').classList.remove('field-error'); }
  if (typeof saveDraft === 'function') saveDraft();
  toast('✔ DG IDEAL ' + n + ' reprise dans la demande');
}, true);
// Si le châssis de la demande change, le véhicule lu ne correspond plus
setInterval(function () {
  var v = G._dgiVeh; if (!v || !v.vin) return;
  var ch = dgiChassisCourant();
  if (ch && ch !== v.vin) { G._dgiVeh = null; dgiMajVehicule(); }
}, 1000);

// ── Enregistrement, réouverture, e-mails ────────────────────────────
(function () {
  var _snap = formSnapshot;
  formSnapshot = function () {
    var b = _snap.apply(this, arguments);
    if (dgiActif()) { var v = dgiValeur(); b.dg_ideal = v.dg_ideal; b.dg_ideal_num = v.dg_ideal_num; }
    else { b.dg_ideal = ''; b.dg_ideal_num = ''; }
    b.dgi_veh = G._dgiVeh || null;   // châssis, libellé, modèle, moteur, boîte (jamais le nom ni l'immat)
    return b;
  };
  var _fill = fillFormFromRecord;
  fillFormFromRecord = function (b) {
    _fill.apply(this, arguments);
    [].forEach.call(document.querySelectorAll('[name="dg_ideal"]'), function (r) { r.checked = !!b && r.value === b.dg_ideal; });
    if (ge('dg_ideal_num')) ge('dg_ideal_num').value = (b && b.dg_ideal_num) || '';
    G._dgiVeh = (b && b.dgi_veh) || null; dgiMajVehicule();
    dgiReponse(); _dgiEtat = ''; dgiMaj();
  };
  var _collect = collectData;
  collectData = function () {
    var d = _collect.apply(this, arguments);
    if (dgiActif()) {
      var t = dgiTexte(dgiValeur()), i = -1;
      d.fields.forEach(function (f, k) { if (f.l === 'Code dommage') i = k; });
      d.fields.splice(i + 1, 0, { l: 'DG IDEAL', v: t });
    }
    return d;
  };
  // Contrôle avant l'envoi : réponse obligatoire (et n° si Oui)
  var _envoyer = envoyerFormulaire;
  envoyerFormulaire = function (confirme) {
    if (dgiActif()) {
      var v = dgiValeur();
      if (!v.dg_ideal) {
        var q = document.querySelector('.dgi-q'); if (q) q.classList.add('field-error');
        alert('⚠ DG IDEAL : indiquez si une DG IDEAL existe pour ce dommage (Oui / Non).\n\n① Capture ElsaPro (sélection du véhicule) → ② Chercher la DG IDEAL → ③ répondez.');
        try { ge('dgi-box').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* ignoré */ }
        return;
      }
      if (v.dg_ideal === 'OUI' && !v.dg_ideal_num) {
        var n = ge('dg_ideal_num'); if (n) { n.classList.add('field-error'); n.focus(); }
        alert('⚠ DG IDEAL : collez le n° de la DG IDEAL trouvée.');
        return;
      }
    }
    return _envoyer.apply(this, arguments);
  };
  // Nouvelle demande : on efface la réponse
  if (typeof nouvelleDemande === 'function') {
    var _nv = nouvelleDemande;
    nouvelleDemande = function () {
      var r = _nv.apply(this, arguments);
      [].forEach.call(document.querySelectorAll('[name="dg_ideal"]'), function (x) { x.checked = false; });
      if (ge('dg_ideal_num')) ge('dg_ideal_num').value = '';
      G._dgiVeh = null; dgiMajVehicule();
      dgiReponse(); _dgiEtat = ''; dgiMaj();
      return r;
    };
  }
})();

// ── Panneau TeamGarantie : ligne DG IDEAL ───────────────────────────
(function () {
  var _open = openSP;
  openSP = function () {
    var r = _open.apply(this, arguments);
    try {
      var d = getDemandeById(G.activeId), sec = ge('sp-dgi-sec');
      if (!sec) {
        var k = ge('sp-kulanz-sec');
        if (k) { sec = document.createElement('div'); sec.className = 'sp-sec'; sec.id = 'sp-dgi-sec'; k.parentNode.insertBefore(sec, k); }
      }
      if (sec) {
        var t = dgiTexte(d);
        sec.style.display = t ? 'block' : 'none';
        if (t) sec.innerHTML = '<div class="sp-sec-title">DG IDEAL</div><div class="dgi-sp ' + (d.dg_ideal === 'OUI' ? 'oui' : 'non') + '">'
          + (d.dg_ideal === 'OUI' ? '📘 <b>' + esc(d.dg_ideal_num || '?') + '</b>' : 'Pas de DG IDEAL pour ce dommage') + '</div>';
      }
    } catch (e) { console.warn('Bloc DG IDEAL:', e); }
    return r;
  };
})();

// ── Dossier de la demande : raccourci vers la fiche DG IDEAL ────────
// Appelé après l'enregistrement des documents (dépôt / archivage), comme le fichier GBS.
function dgiDossier(d) {
  if (!d || d.dg_ideal !== 'OUI' || !d.dg_ideal_num || G.role !== 'team' || typeof ouvrirSousDossier !== 'function') return Promise.resolve(false);
  var nom = nomPropre('DG IDEAL ' + d.dg_ideal_num) + '.url';
  var dir;
  return ouvrirSousDossier(d, true).then(function (h) {
    dir = h;
    return dir.getFileHandle(nom).then(function () { return true; }, function () { return false; });
  }).then(function (existe) {
    if (existe) return false;
    var contenu = '[InternetShortcut]\r\nURL=' + DGI_GBS_URL + '/' + encodeURIComponent(d.dg_ideal_num) + '.pdf\r\n';
    return dir.getFileHandle(nom, { create: true }).then(function (fh) { return fh.createWritable(); })
      .then(function (w) { return w.write(new Blob([contenu], { type: 'text/plain' })).then(function () { return w.close(); }); })
      .then(function () { return true; });
  }).catch(function (e) { console.warn('DG IDEAL dossier:', e); return false; });
}
