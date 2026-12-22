/* =============================================================
   Version du site — affichée dans l'en-tête et sur l'accueil.
   js/version.json donne la version publiée : si elle diffère de
   celle chargée dans le navigateur (mise à jour OU retour à une
   version précédente), un bandeau propose « Mettre à jour ».
   ============================================================= */
var GEA_VERSION = '2.9.5', GEA_VERSION_DATE = '22/12/2026';

function versionLire() {
  return fetch('js/version.json?x=' + Date.now(), { cache: 'no-store' }).then(function(r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  });
}
function versionAfficher() {
  [].forEach.call(document.querySelectorAll('.lp-version'), function(e) { e.textContent = 'TeamGarantieGEA v' + GEA_VERSION + ' — ' + GEA_VERSION_DATE; });
  var b = document.getElementById('h-ver'); if (b) b.textContent = 'v' + GEA_VERSION;
}
function versionMettreAJour() {
  // recharge la page en contournant le cache du navigateur
  var q = location.search.replace(/[?&]maj=\d+/, '').replace(/^&/, '?');
  location.replace(location.pathname + (q ? q + '&' : '?') + 'maj=' + Date.now() + location.hash);
}
function versionBandeau(j) {
  if (document.getElementById('ver-bandeau')) return;
  var d = document.createElement('div');
  d.id = 'ver-bandeau'; d.className = 'ver-bandeau';
  d.innerHTML = '🆕 Version publiée : <b>v' + esc(j.site) + '</b> — vous avez la v' + GEA_VERSION
    + '<button type="button" onclick="versionMettreAJour()">Mettre à jour</button>'
    + '<button type="button" class="ver-x" onclick="this.parentNode.remove()" title="Plus tard">✕</button>';
  document.body.appendChild(d);
}
/* ---------- mise à jour automatique ------------------------------
   Une nouvelle version publiée est chargée toute seule :
   - à l'écran d'accueil (personne connecté) ou pour un technicien sans feuille en cours ;
   - sinon, dès le retour à l'accueil (déconnexion), et en attendant le bandeau reste affiché.
   Jamais pendant une saisie, un envoi, ou dans la minute qui suit une frappe.
   Vérification : à l'ouverture, toutes les 10 min et au retour sur l'onglet. */
var _majDispo = null, _majDerniereVerif = 0, _majActivite = 0;
['keydown', 'input', 'pointerdown'].forEach(function(t) {
  document.addEventListener(t, function() { _majActivite = Date.now(); }, true);
});
function versionOccupe() {
  try {
    if (Date.now() - _majActivite < 60000) return true;
    if (typeof _envoiEnCours !== 'undefined' && _envoiEnCours > 0) return true;
    if (typeof G !== 'undefined' && G._dirty && typeof gv === 'function' && (gv('chassis') || gv('or_number') || gv('plainte_client'))) return true;
    if (typeof TQ !== 'undefined' && typeof G !== 'undefined' && (G.role === 'tech' || TQ.edition)
        && typeof techFormEntame === 'function' && techFormEntame()) return true;
  } catch (e) { return true; }
  return false;
}
function versionAutoPossible() {
  if (versionOccupe()) return false;
  var role = (typeof G !== 'undefined') ? G.role : '';
  return !role || role === 'tech';   // CCS / TeamGarantie connectés : au retour à l'accueil
}
// anti-boucle : un seul rechargement automatique par version cible toutes les 5 min
function versionAutoDejaTente(v) {
  try {
    var s = JSON.parse(sessionStorage.getItem('gea_maj_auto') || 'null');
    return !!(s && s.v === v && Date.now() - s.t < 300000);
  } catch (e) { return false; }
}
function versionAuto(j) {
  if (versionAutoDejaTente(j.site)) return false;
  try { sessionStorage.setItem('gea_maj_auto', JSON.stringify({ v: j.site, t: Date.now() })); } catch (e) {}
  versionMettreAJour();
  return true;
}
function versionVerifier(manuel) {
  _majDerniereVerif = Date.now();
  return versionLire().then(function(j) {
    if (j.site && j.site !== GEA_VERSION) {
      _majDispo = j;
      if (!manuel && versionAutoPossible() && versionAuto(j)) return j;
      versionBandeau(j); return j;
    }
    if (manuel) toast('✓ Vous avez la dernière version (v' + GEA_VERSION + ')');
    return j;
  }).catch(function() { if (manuel) toast('⚠ Vérification impossible pour le moment (réseau)'); });
}
function versionInfo() {
  var m = document.getElementById('ver-modal');
  if (m) { m.remove(); return; }
  m = document.createElement('div'); m.id = 'ver-modal'; m.className = 'ver-modal';
  m.innerHTML = '<div class="ver-in"><b>TeamGarantieGEA v' + GEA_VERSION + '</b> <span>du ' + GEA_VERSION_DATE + '</span>'
    + '<div id="ver-notes" class="ver-notes">…</div>'
    + '<div class="ver-btns"><button type="button" onclick="versionVerifier(true)">↻ Vérifier les mises à jour</button>'
    + '<button type="button" onclick="document.getElementById(\'ver-modal\').remove()">Fermer</button></div></div>';
  m.onclick = function(e) { if (e.target === m) m.remove(); };
  document.body.appendChild(m);
  versionLire().then(function(j) {
    var h = (j.historique || []).slice(0, 4);
    document.getElementById('ver-notes').innerHTML = h.map(function(x) {
      return '<div class="ver-v"><b>v' + esc(x.v) + '</b> — ' + esc(x.date) + (x.v === GEA_VERSION ? ' <i>(installée)</i>' : '')
        + '<ul>' + (x.notes || []).map(function(n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>';
    }).join('') || '—';
    if (j.site && j.site !== GEA_VERSION) versionBandeau(j);
  }).catch(function() { var n = document.getElementById('ver-notes'); if (n) n.textContent = 'Historique indisponible (réseau).'; });
}
document.addEventListener('DOMContentLoaded', function() {
  versionAfficher();
  setTimeout(function() { versionVerifier(false); }, 800);
  setInterval(function() { versionVerifier(false); }, 10 * 60000);
  // retour sur l'onglet (ordinateur laissé ouvert, mise en veille…)
  document.addEventListener('visibilitychange', function() {
    if (document.visibilityState === 'visible' && Date.now() - _majDerniereVerif > 2 * 60000) versionVerifier(false);
  });
  // retour à l'accueil / déconnexion : on charge la nouvelle version à ce moment-là
  if (typeof deconnecter === 'function') {
    var dec0 = deconnecter;
    window.deconnecter = deconnecter = function() {
      var r = dec0.apply(this, arguments);
      if (_majDispo && !versionAutoDejaTente(_majDispo.site)) setTimeout(function() { versionAuto(_majDispo); }, 300);
      return r;
    };
  }
});
