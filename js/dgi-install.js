// ═══════════════════════════════════════════════════════════════════
// Script DGI (Tampermonkey) : état sur ce poste + assistant d'installation pas à pas
// Le script DGI ≥ 3.10 signale sa présence par l'attribut data-dgi sur <html>.
// ═══════════════════════════════════════════════════════════════════
var DGI_SITE = 'https://ruizbf96-hash.github.io/gbs-fiches/';
var DGI_STORE = {
  edge: 'https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd',
  chrome: 'https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo'
};
var _dgiInst = { nav: '', i: 0, suite: null };

function dgiVersion() { return document.documentElement.getAttribute('data-dgi') || ''; }
function dgiNavActuel() {
  var ua = navigator.userAgent;
  return /Edg\//.test(ua) ? 'edge' : (/Chrome\//.test(ua) && !/OPR\//.test(ua) ? 'chrome' : '');
}

// Ligne d'état dans l'encadré DG IDEAL
function dgiMajScript() {
  var v = dgiVersion();
  var h = ge('h-dgi');
  if (h && h.getAttribute('data-v') !== v) {
    h.setAttribute('data-v', v);
    h.className = 'h-dgi' + (v ? ' ok' : '');
    h.textContent = v ? '✔ DGI v' + v : '⬇ Installer DGI';
    h.title = v ? 'Script DGI actif sur ce poste' : 'Installer le bouton DGI : fiches pédagogiques GBS sur cette page';
  }
  var html = v
    ? '<span class="dgi-sc-ok">✔ Script DGI v' + esc(v) + ' actif : les fiches s\'affichent sur cette page</span>'
    : '<span class="dgi-sc-ko">Script DGI non installé sur ce poste</span> <button type="button" class="dgi-sc-btn" onclick="dgiInstaller()">⬇ Installer le bouton DGI</button>';
  ['dgi-script', 't-dgi-script'].forEach(function (id) {
    var el = ge(id); if (!el) return;
    if (el.getAttribute('data-v') !== v || !el.innerHTML) { el.innerHTML = html; el.setAttribute('data-v', v); }
  });
}
setInterval(dgiMajScript, 1500);
document.addEventListener('DOMContentLoaded', function () { setTimeout(dgiMajScript, 300); });

// Étapes (texte adapté à Edge ou Chrome), mêmes captures que le guide d'installation DGI
function dgiEtapes(nav) {
  var E = nav === 'edge', N = E ? 'Edge' : 'Chrome';
  var img = function (fe, fc, alt) { return '<img src="' + DGI_SITE + 'img/' + (E ? fe : fc) + '" alt="' + alt + '" loading="lazy">'; };
  var l = [];
  if (dgiNavActuel() !== nav) l.push({ t: 'Ouvrez Team Garantie dans ' + N,
    h: '<p>Vous êtes dans un autre navigateur. Le bouton DGI s\'installe dans le navigateur utilisé pour <b>ElsaPro</b> : ouvrez <b>' + N + '</b> et allez sur :</p>'
      + '<p><code>' + esc(location.href.split('#')[0]) + '</code></p>'
      + '<button type="button" class="dgi-i-gros" onclick="navigator.clipboard&&navigator.clipboard.writeText(\'' + location.href.split('#')[0] + '\');this.textContent=\'Adresse copiée ✓\'">Copier l\'adresse</button>' });
  l.push(
    { t: 'Installez Tampermonkey',
      h: '<p>Tampermonkey est une extension gratuite qui fait fonctionner le bouton DGI.</p>'
        + '<p>1. Cliquez : <a class="dgi-i-gros" href="' + DGI_STORE[nav] + '" target="_blank" rel="noopener">Ouvrir la page Tampermonkey</a></p>'
        + '<p>2. Cliquez sur le bouton bleu <b>' + (E ? '« Obtenir »' : '« Ajouter à Google Chrome »') + '</b>, puis confirmez <b>' + (E ? '« Ajouter une extension »' : '« Ajouter l\'extension »') + '</b>.</p>'
        + img('edge-1-store.png', 'chrome-1-store.png', 'Bouton du store')
        + '<div class="dgi-i-astuce">Un onglet Tampermonkey s\'ouvre ensuite ? Fermez-le et revenez ici.</div>' },
    { t: 'Épinglez l\'icône Tampermonkey',
      h: '<p>En haut à droite, cliquez sur la pièce de puzzle 🧩 puis sur l\'<b>épingle</b> 📌 à droite de Tampermonkey.</p>'
        + img('edge-4-epingler.png', 'chrome-4-epingler.png', 'Épingler Tampermonkey') },
    { t: 'Autorisez Tampermonkey',
      h: '<p>1. <b>Clic droit</b> sur l\'icône Tampermonkey → <b>« Gérer l\'extension »</b>.</p>'
        + img('edge-5-gerer.png', 'chrome-5-gerer.png', 'Gérer l\'extension')
        + '<p>2. Activez <b>« Autoriser les scripts utilisateur »</b> ' + (E ? '(l\'interrupteur devient <b>vert</b>)' : '(le rond passe <b>à droite</b>)') + '.</p>'
        + img('edge-6-autoriser.png', 'chrome-6-autoriser.png', 'Autoriser les scripts utilisateur')
        + (E ? '<div class="dgi-i-astuce">Pas de ligne « Autoriser les scripts utilisateur » ? Dans <code>edge://extensions</code>, activez <b>« Mode développeur »</b> (en bas à gauche).</div>' : '')
        + '<div class="dgi-i-astuce">Ne touchez à rien d\'autre, puis revenez sur cet onglet.</div>' },
    { t: 'Installez le bouton DGI',
      h: '<p>1. Cliquez : <a class="dgi-i-gros" href="#" onclick="return dgiOuvrirScript()">⬇ Installer DGI</a></p>'
        + '<p>2. Un onglet Tampermonkey s\'ouvre : cliquez sur <b>« Installer »</b> (ou <b>« Mettre à jour »</b>), puis fermez cet onglet.</p>'
        + '<img src="' + DGI_SITE + 'img/edge-7-script.png" alt="Installer le script" loading="lazy">'
        + '<div class="dgi-i-astuce">Une page pleine de texte s\'affiche à la place ? Tampermonkey n\'est pas autorisé : revenez à l\'étape précédente.</div>' },
    { t: 'Rechargez cette page',
      h: '<p>Votre demande en cours est gardée en brouillon.</p>'
        + '<p><button type="button" class="dgi-i-gros" onclick="dgiRecharger()">🔄 Recharger Team Garantie</button></p>'
        + '<p>Ensuite, l\'encadré DG IDEAL affiche <b>« ✔ Script DGI actif »</b> et <b>② Chercher la DG IDEAL</b> montre les fiches directement sur la page.</p>'
        + '<div class="dgi-i-astuce">La première recherche, Tampermonkey peut demander l\'accès à <b>gbs-garantie.fr</b> : choisissez <b>« Toujours autoriser »</b>.<br>'
        + 'Les mises à jour du bouton DGI sont ensuite automatiques.</div>' }
  );
  return l;
}

function dgiOuvrirScript() {
  window.open(DGI_SITE + 'gbs-fiches-auto.user.js?v=' + Date.now(), '_blank');
  return false;
}
function dgiRecharger() {
  if (typeof saveDraft === 'function') { try { saveDraft(); } catch (e) { /* ignoré */ } }
  location.reload();
}

// Ouvre l'assistant. suite = action « Chercher sans le script » (depuis ② Chercher)
function dgiInstaller(suite) {
  if (!suite) { try { localStorage.removeItem('gea_dgi_sans'); } catch (e) { /* ignoré */ } }
  _dgiInst.suite = typeof suite === 'function' ? suite : null;
  _dgiInst.nav = _dgiInst.nav || dgiNavActuel();
  _dgiInst.i = 0;
  var m = ge('dgi-inst-modal');
  if (!m) {
    m = document.createElement('div'); m.id = 'dgi-inst-modal';
    m.innerHTML = '<div class="dgi-i-box"><button type="button" class="dgi-i-x" onclick="dgiInstFermer()" title="Fermer">✕</button><div id="dgi-i-corps"></div></div>';
    m.addEventListener('click', function (e) { if (e.target === m) dgiInstFermer(); });
    document.body.appendChild(m);
  }
  dgiInstAfficher();
  m.classList.add('open');
}
function dgiInstFermer() { var m = ge('dgi-inst-modal'); if (m) m.classList.remove('open'); }
function dgiInstNav(n) { _dgiInst.nav = n; _dgiInst.i = 0; dgiInstAfficher(); }
function dgiInstAller(d) { _dgiInst.i += d; dgiInstAfficher(); }
function dgiInstSansScript() {
  var cb = ge('dgi-i-plus');
  if (cb && cb.checked) { try { localStorage.setItem('gea_dgi_sans', '1'); } catch (e) { /* ignoré */ } }
  var f = _dgiInst.suite; dgiInstFermer(); if (f) f();
}

function dgiInstAfficher() {
  var c = ge('dgi-i-corps'); if (!c) return;
  var v = dgiVersion(), nav = _dgiInst.nav;
  var tete = '<div class="dgi-i-titre">🔧 Installer le bouton DGI</div>';
  if (v) {
    c.innerHTML = tete + '<p class="dgi-i-ok">✔ Le script DGI <b>v' + esc(v) + '</b> est déjà actif sur ce poste.</p>'
      + '<p>Cliquez sur <b>② Chercher la DG IDEAL</b> : les fiches s\'affichent sur cette page.</p>'
      + '<div class="dgi-i-nav"><span></span><button type="button" class="dgi-i-suiv" onclick="dgiInstFermer()">Fermer</button></div>';
    return;
  }
  var intro = _dgiInst.suite
    ? '<div class="dgi-i-alerte">Le <b>script DGI</b> n\'est pas installé sur ce poste (ou c\'est une ancienne version). Avec lui, les <b>fiches pédagogiques GBS</b> du véhicule s\'affichent <b>ici</b>, et un clic sur la fiche remplit <b>Oui + n°</b>. Installation unique, environ 3 minutes.</div>'
    : '<p>Avec le bouton DGI, <b>② Chercher la DG IDEAL</b> affiche les fiches pédagogiques GBS du véhicule <b>sur cette page</b>, et un clic sur la fiche remplit <b>Oui + n°</b>. Il ajoute aussi le bouton rouge <b>DGI</b> dans ElsaPro.</p>';
  var sans = _dgiInst.suite ? '<span class="dgi-i-sansw"><button type="button" class="dgi-i-sans" onclick="dgiInstSansScript()">Chercher sans le script (GBS dans une fenêtre à côté)</button>'
    + '<label><input type="checkbox" id="dgi-i-plus"> ne plus proposer l\'installation sur ce poste</label></span>' : '';
  if (!nav) {
    c.innerHTML = tete + intro + '<p><b>Quel navigateur utilisez-vous pour ElsaPro ?</b></p>'
      + '<div class="dgi-i-choix"><button type="button" onclick="dgiInstNav(\'edge\')">Microsoft Edge</button><button type="button" onclick="dgiInstNav(\'chrome\')">Google Chrome</button></div>'
      + '<div class="dgi-i-nav"><span></span>' + sans + '</div>';
    return;
  }
  var l = dgiEtapes(nav);
  _dgiInst.i = Math.max(0, Math.min(_dgiInst.i, l.length - 1));
  var e = l[_dgiInst.i], fin = _dgiInst.i === l.length - 1;
  var pct = Math.round((_dgiInst.i + 1) / l.length * 100);
  c.innerHTML = tete + (_dgiInst.i === 0 ? intro : '')
    + '<div class="dgi-i-prog"><div style="width:' + pct + '%"></div></div>'
    + '<div class="dgi-i-cpt">Étape ' + (_dgiInst.i + 1) + ' sur ' + l.length + ' · ' + (nav === 'edge' ? 'Microsoft Edge' : 'Google Chrome')
    + ' · <a href="#" onclick="dgiInstNav(\'' + (nav === 'edge' ? 'chrome' : 'edge') + '\');return false">changer de navigateur</a>'
    + (_dgiInst.i < l.length - 2 ? ' · <a href="#" onclick="_dgiInst.i=' + (l.length - 2) + ';dgiInstAfficher();return false">Tampermonkey déjà installé ?</a>' : '') + '</div>'
    + '<h3 class="dgi-i-h">' + e.t + '</h3><div class="dgi-i-et">' + e.h + '</div>'
    + '<div class="dgi-i-nav">'
    + (_dgiInst.i > 0 ? '<button type="button" class="dgi-i-prec" onclick="dgiInstAller(-1)">← Retour</button>' : '<span></span>')
    + sans
    + (fin ? '' : '<button type="button" class="dgi-i-suiv" onclick="dgiInstAller(1)">C\'est fait, suivant →</button>')
    + '</div>';
  var b = c.closest('.dgi-i-box'); if (b) b.scrollTop = 0;
}
document.addEventListener('keydown', function (e) {
  var m = ge('dgi-inst-modal');
  if (e.key === 'Escape' && m && m.classList.contains('open')) dgiInstFermer();
});
