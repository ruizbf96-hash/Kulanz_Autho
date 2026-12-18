/* =============================================================
   Version du site — affichée dans l'en-tête et sur l'accueil.
   js/version.json donne la version publiée : si elle diffère de
   celle chargée dans le navigateur (mise à jour OU retour à une
   version précédente), un bandeau propose « Mettre à jour ».
   ============================================================= */
var GEA_VERSION = '2.8.2', GEA_VERSION_DATE = '18/12/2026';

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
function versionVerifier(manuel) {
  return versionLire().then(function(j) {
    if (j.site && j.site !== GEA_VERSION) { versionBandeau(j); return j; }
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
  setTimeout(function() { versionVerifier(false); }, 4000);
});
