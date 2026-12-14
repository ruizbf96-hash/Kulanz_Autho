'use strict';
// ═══════════════════════════════════════════════════════════════════
// FICHE DGI (GBS) — depuis « Nature du dommage »
//
// Une fois le code dommage connu, le bouton ouvre GBS (gbs-garantie.fr,
// fiches pédagogiques) avec la recherche prête : marque (d'après le châssis),
// modèle (caractères 7-8 du châssis) et code dommage.
// La recherche est faite par le script DGI (Tampermonkey, dépôt gbs-fiches),
// le même que le bouton DGI d'ElsaPro : il lit l'adresse
//   https://www.gbs-garantie.fr/worksheets#gbs=m=…&mo=…&c=…
// Sans le script, GBS s'ouvre simplement et le code est copié pour la recherche.
// ═══════════════════════════════════════════════════════════════════
var DGI_GBS_URL = 'https://www.gbs-garantie.fr/worksheets';
var DGI_ELSA_URL = 'https://grp.volkswagenag.com/elsapro/';
// Page « Portail GBS » du portail GRP (bouton « Open ») : seule entrée qui connecte GBS
var DGI_GRP_GBS_URL = 'https://grp.global.volkswagenag.com/gui/eu-west-1/application/838';

// Marques GBS d'après le début du châssis (mêmes règles que le script DGI), sinon d'après le site
function dgiMarques(chassis, site) {
  var wmi = String(chassis || '').toUpperCase().slice(0, 3);
  if (wmi === 'TMB') return ['SKODA'];
  if (wmi === 'VSS') return ['SEAT', 'CUPRA'];
  if (['WAU', 'WUA', 'TRU', 'WA1'].indexOf(wmi) !== -1) return ['AUDI'];
  if (['WV1', 'WV2'].indexOf(wmi) !== -1) return ['VU', 'VW'];
  if (/^W/.test(wmi)) return ['VW'];
  var s = String(site || '').toUpperCase();
  if (/^AUDI/.test(s)) return ['AUDI'];
  if (/^SEAT/.test(s)) return ['SEAT', 'CUPRA'];
  if (/^SKODA/.test(s)) return ['SKODA'];
  return ['VW'];
}

function dgiCode() {
  var v = (ge('dom-val') && ge('dom-val').value || '').trim().toUpperCase();
  var m = v.match(/^[A-Z0-9]{4}/);
  return m && /\d/.test(m[0]) ? m[0] : '';
}

// Code moteur (LRM, 4 lettres) et code boîte (LBV, 3 caractères) : facultatifs, saisis dans l'encadré DGI
G._dgiMot = G._dgiMot || ''; G._dgiBoi = G._dgiBoi || '';
function dgiMoteur() { var v = String(G._dgiMot || '').trim().toUpperCase(); return /^[A-Z0-9]{3,4}$/.test(v) ? v : ''; }
function dgiBoite()  { var v = String(G._dgiBoi || '').trim().toUpperCase(); return /^[A-Z0-9]{3}$/.test(v) ? v : ''; }
function dgiSaisie(k, el) { el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (k === 'e') G._dgiMot = el.value; else G._dgiBoi = el.value; }

function dgiParams() {
  var ch = (ge('chassis') && ge('chassis').value || '').trim().toUpperCase();
  var site = ge('f-site') ? ge('f-site').value : '';
  var p = new URLSearchParams();
  p.set('m', dgiMarques(ch, site).join(','));
  if (ch.length === 17) p.set('mo', ch.slice(6, 8));
  if (dgiMoteur()) p.set('e', dgiMoteur());
  if (dgiBoite()) p.set('b', dgiBoite());
  p.set('c', dgiCode());
  return p;
}

// Script DGI (≥ 3.8) présent sur ce poste : il le signale par data-dgi sur la page
function dgiScript() { return document.documentElement.getAttribute('data-dgi') || ''; }

function chercherDGI() {
  var code = dgiCode();
  if (!code) { toast('⚠ Choisissez d\'abord la pièce / le code dommage.'); return; }
  if (dgiScript()) {
    // Exactement comme le bouton DGI d'ElsaPro : fiches affichées ici, sinon GBS avec connexion automatique via GRP
    var p = dgiParams(), lib = (ge('dom-lbl') && ge('dom-lbl').value) || '';
    var d = { m: p.get('m'), mo: p.get('mo') || '', e: dgiMoteur(), b: dgiBoite(), c: code, l: lib };
    document.dispatchEvent(new CustomEvent('dgi-chercher', { detail: JSON.stringify(d) }));
    return;
  }
  var url = DGI_GBS_URL + '#gbs=' + encodeURIComponent(dgiParams().toString());
  // onglet nommé comme celui du script DGI : les recherches suivantes réutilisent l'onglet GBS
  var w = window.open(url, 'gbsFiches');
  if (w) { try { w.focus(); } catch (e) { /* ignoré */ } }
  else { toast('⚠ Le navigateur a bloqué l\'ouverture de GBS : autorisez les pop-ups pour ce site.'); return; }
  try { if (navigator.clipboard) navigator.clipboard.writeText(code).catch(function () {}); } catch (e) { /* ignoré */ }
  toast('📘 Recherche des fiches DGI pour le code ' + code + ' (code copié) — si GBS affiche « déconnecté », faites ① puis ②');
  G._dgiConnexion = 0; _dgiEtat = ''; dgiMaj();
}

// Étape 1 : connexion à GBS via le portail GRP, dans l'onglet « gbsFiches »
// (l'étape 2 réutilise cet onglet, alors connecté)
function connecterGBS() {
  var w = window.open(DGI_GRP_GBS_URL, 'gbsFiches');
  if (w) { try { w.focus(); } catch (e) { /* ignoré */ } }
  else { toast('⚠ Le navigateur a bloqué l\'ouverture du portail GRP : autorisez les pop-ups pour ce site.'); return; }
  G._dgiConnexion = Date.now();
  _dgiEtat = ''; dgiMaj();
  toast('🔑 Portail GBS ouvert : cliquez sur « Open », puis revenez ici et cliquez sur ② Chercher la fiche DGI');
}

// Ouvre ElsaPro (onglet nommé : réutilisé s'il a déjà été ouvert depuis le site)
// et copie le châssis pour le coller dans la recherche véhicule.
function ouvrirElsaDGI() {
  var ch = (ge('chassis') && ge('chassis').value || '').trim().toUpperCase();
  var w = window.open(DGI_ELSA_URL, 'elsapro');
  if (w) { try { w.focus(); } catch (e) { /* ignoré */ } }
  else { toast('⚠ Le navigateur a bloqué l\'ouverture d\'ElsaPro : autorisez les pop-ups pour ce site.'); return; }
  if (ch) { try { if (navigator.clipboard) navigator.clipboard.writeText(ch).catch(function () {}); } catch (e) { /* ignoré */ } }
  toast('🔧 ElsaPro ouvert' + (ch ? ' — châssis ' + ch + ' copié : collez-le, puis cliquez sur DGI' : ' — ouvrez le véhicule puis cliquez sur DGI'));
}

// Affichage : la ligne apparaît dès que le code dommage est connu
var _dgiEtat = '';
function dgiMaj() {
  var box = ge('dgi-box'); if (!box) return;
  var code = dgiCode();
  var ch = (ge('chassis') && ge('chassis').value || '').trim();
  // autre véhicule : moteur / boîte remis à zéro
  var chU = ch.toUpperCase();
  if (chU !== (G._dgiCh || '')) { if (G._dgiCh) { G._dgiMot = ''; G._dgiBoi = ''; } G._dgiCh = chU; }
  var etat = code + '|' + ch + '|' + (ge('f-site') ? ge('f-site').value : '') + '|' + dgiScript();
  if (etat === _dgiEtat) return;
  _dgiEtat = etat;
  if (!code) { box.style.display = 'none'; return; }
  var lib = (ge('dom-lbl') && ge('dom-lbl').value) || '';
  var mq = dgiMarques(ch, ge('f-site') ? ge('f-site').value : '').join(' / ');
  box.style.display = 'flex';
  box.innerHTML = '<div class="dgi-txt"><strong>Fiche DGI (GBS)</strong> — code dommage <b>' + esc(code) + '</b>'
    + (lib ? ' · ' + esc(lib) : '') + ' · ' + esc(mq)
    + '<div class="dgi-aide">Vérifie dans GBS s\'il existe une fiche pédagogique (DG IDEAL) pour ce dommage.</div>'
    + '<div class="dgi-veh"><span>Modèle <b>' + esc(ch.length === 17 ? ch.slice(6, 8).toUpperCase() : '—') + '</b> <small>(châssis)</small></span>'
    + '<label>Code moteur <input type="text" maxlength="4" placeholder="ex. DXDB" value="' + esc(G._dgiMot) + '" oninput="dgiSaisie(\'e\',this)"></label>'
    + '<label>Code boîte <input type="text" maxlength="3" placeholder="ex. VHQ" value="' + esc(G._dgiBoi) + '" oninput="dgiSaisie(\'b\',this)"></label></div>'
    + '<div class="dgi-aide">Moteur et boîte : en-tête véhicule d\'ElsaPro ou carte de données du véhicule. Facultatifs : vides, toutes les fiches du code et du modèle sont proposées.</div>'
    + (dgiScript()
      ? '<div class="dgi-ok">✔ Script DGI v' + esc(dgiScript()) + ' actif : même recherche que le bouton DGI d\'ElsaPro (connexion GBS automatique).</div></div>'
        + '<div class="dgi-btns"><button type="button" class="dgi-btn" onclick="chercherDGI()">📘 Chercher la fiche DGI</button>'
        + '<button type="button" class="dgi-btn dgi-btn3" onclick="ouvrirElsaDGI()">🔧 Ouvrir ElsaPro</button></div>'
      : '<div class="dgi-note">ℹ Pour que ce bouton fonctionne comme le bouton <b>DGI</b> d\'ElsaPro (connexion GBS automatique), '
        + 'le script DGI doit être en <b>version 3.8 ou plus</b>. En attendant : si GBS affiche « déconnecté », cliquez sur <b>① Se connecter à GBS</b>, '
        + 'puis <b>« Open »</b> dans le portail, revenez ici et cliquez sur <b>② Chercher la fiche DGI</b>.</div></div>'
        + '<div class="dgi-btns">'
        + '<button type="button" class="dgi-btn dgi-btn2" onclick="connecterGBS()">🔑 ① Se connecter à GBS</button>'
        + '<button type="button" class="dgi-btn' + (G._dgiConnexion ? ' dgi-pulse' : '') + '" onclick="chercherDGI()">📘 ② Chercher la fiche DGI</button>'
        + '<button type="button" class="dgi-btn dgi-btn3" onclick="ouvrirElsaDGI()">🔧 Ouvrir ElsaPro</button></div>');
}
document.addEventListener('DOMContentLoaded', function () {
  dgiMaj();
  setInterval(dgiMaj, 700);   // le code dommage change par plusieurs chemins (pièce, saisie, copie, brouillon)
});

// Moteur / boîte enregistrés avec la demande et restaurés à la réouverture
(function () {
  var _snap = formSnapshot;
  formSnapshot = function () { var b = _snap.apply(this, arguments); b.code_moteur = dgiMoteur(); b.code_boite = dgiBoite(); return b; };
  var _fill = fillFormFromRecord;
  fillFormFromRecord = function (b) { _fill.apply(this, arguments); G._dgiCh = String((b && b.chassis) || '').trim().toUpperCase(); G._dgiMot = (b && b.code_moteur) || ''; G._dgiBoi = (b && b.code_boite) || ''; _dgiEtat = ''; dgiMaj(); };
})();
