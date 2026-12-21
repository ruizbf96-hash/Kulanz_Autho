'use strict';
// ═══════════════════════════════════════════════════════════════════
// SUIVI CCR — Option A
//  1. Référence unique par demande (ex. CCR-261203-K7Q), reprise dans
//     l'objet de tous les e-mails.
//  2. Dépôt des documents depuis le site vers le dossier partagé V:\
//     (Chrome / Edge) → statut « Documentation reçue » automatique.
//  3. Historique daté de chaque intervention (qui / quoi / quand).
//  4. Alertes : demandes CCR sans mise à jour depuis X jours.
// Aucun document n'est envoyé sur Internet : seuls le nom des fichiers
// et le chemin sont enregistrés dans Firebase.
// ═══════════════════════════════════════════════════════════════════

// ── Réglages ─────────────────────────────────────────────────────────
var ALERTE_ORANGE_JOURS = 3;   // sans mise à jour depuis 3 jours → orange
var ALERTE_ROUGE_JOURS  = 7;   // sans mise à jour depuis 7 jours → rouge
var V_ROOT_LABEL        = 'V:\\GARANTIE\\Demandes CCR\\'; // dossier commun : un dossier par site (« 02153-Demandes CCR VW Illkirch »), puis un par châssis
// Statuts qui passent automatiquement à « Documentation reçue » quand on dépose des docs
var CCR_AUTO_DOC_RECUE  = ['Demande envoyée', 'Complément requis'];
// Prénom affiché dans « Responsable » pour chaque compte TeamGarantie
var RESP_PAR_EMAIL = {
  'omar.ruiz@geauto.fr': 'Omar',
  'tahir.arifi@geauto.fr': 'Tahir',
  'nicolas.pfeiffer@geauto.fr': 'Nico',
  'celine.romburg@geauto.fr': 'Céline',
  'marion.binaux@geauto.fr': 'Marion'
};

// ── Mode test ────────────────────────────────────────────────────────
// Actif si l'adresse contient ?test=1 ou si le site est servi depuis /test/ ou /test2/.
// Les données vont dans « demandes_test » (jamais dans les vraies demandes),
// les objets de mail commencent par [TEST] et aucune notification Web3Forms n'est envoyée.
G.test = /[?&]test=1\b/.test(location.search) || /\/test2?\//.test(location.pathname);
function nomNoeudDemandes() { return G.test ? 'demandes_test' : 'demandes'; }

function afficherBandeauTest() {
  var b = ge('test-banner');
  if (b) b.style.display = G.test ? 'block' : 'none';
}
document.addEventListener('DOMContentLoaded', afficherBandeauTest);

// ── Utilitaires ──────────────────────────────────────────────────────
function cleDemande(d) { return 'd' + String(d.id).replace(/[^a-zA-Z0-9]/g, ''); }

function emailConnecte() {
  try { var u = firebase.auth().currentUser; return u ? (u.email || '') : ''; } catch (e) { return ''; }
}
function monPrenom() { return RESP_PAR_EMAIL[(emailConnecte() || '').toLowerCase()] || ''; }

// Horodatage de création (l'id commence par Date.now())
function tsCreation(d) { var n = parseInt(String(d.id), 10); return isNaN(n) ? 0 : n; }

// Référence lisible et stable — calculée depuis l'id si elle n'a pas été enregistrée
function refDemande(d) {
  if (!d) return '';
  if (d.ref) return d.ref;
  if (d.type !== 'CCR') return '';
  var ts = tsCreation(d);
  if (!ts) return '';
  var dt = new Date(ts);
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var suf = (String(d.id).split('_')[1] || '').toUpperCase() || String(ts).slice(-3);
  return 'CCR-' + String(dt.getFullYear()).slice(2) + p2(dt.getMonth() + 1) + p2(dt.getDate()) + '-' + suf;
}

// Dernière intervention connue (changement de statut, dépôt de docs…)
function derniereMaj(d) { return d.maj_le || tsCreation(d); }
function joursDepuis(ts) { return ts ? Math.floor((Date.now() - ts) / 86400000) : 0; }

function ccrEnRetard(d) {
  return d.type === 'CCR' && !statutEstTraite(d.statut) && joursDepuis(derniereMaj(d)) >= ALERTE_ORANGE_JOURS;
}

// Badge « ⏰ 5 j » pour le tableau
function badgeAge(d) {
  if (d.type !== 'CCR' || statutEstTraite(d.statut)) return '';
  var j = joursDepuis(derniereMaj(d));
  var bg = '#EEF2F3', fg = '#5B6B70', bd = '#D5DEE0';
  if (j >= ALERTE_ROUGE_JOURS) { bg = '#FDECEA'; fg = '#C0392B'; bd = '#EEB9B2'; }
  else if (j >= ALERTE_ORANGE_JOURS) { bg = '#FDF3E4'; fg = '#B26A00'; bd = '#F0D5A8'; }
  var txt = j === 0 ? "aujourd'hui" : (j + ' j');
  return '<span title="Dernière mise à jour il y a ' + j + ' jour(s)" style="display:inline-block;margin-top:4px;padding:2px 7px;border-radius:6px;font-size:10.5px;font-weight:700;background:' + bg + ';color:' + fg + ';border:1px solid ' + bd + '">⏰ ' + txt + '</span>';
}

// Ajoute « maj_le » + une ligne d'historique à un objet de mise à jour Firebase.
// (les clés « historique/xxx » sont des chemins : une seule écriture suffit)
function tracer(update, action, statut) {
  var t = Date.now();
  update.maj_le = t;
  var cle = 'h' + t + Math.random().toString(36).slice(2, 5);
  var ligne = { t: t, action: action || '', par: emailConnecte() || G.site || '' };
  if (statut) ligne.statut = statut;
  update['historique/' + cle] = ligne;
  return update;
}

// ── Filtres du tableau ───────────────────────────────────────────────
G.filtreRetard = false;
G.filtreMoi = false;

function filtreSuiviOK(d) {
  if (G.filtreRetard && !ccrEnRetard(d)) return false;
  if (G.filtreMoi) {
    var moi = monPrenom();
    if (!moi || d.responsable !== moi) return false;
  }
  return true;
}

function majFiltresSuivi() {
  var r = ge('f-retard'); G.filtreRetard = !!(r && r.checked);
  var m = ge('f-moi');    G.filtreMoi    = !!(m && m.checked);
  if (typeof filtreListe === 'function') filtreListe(); else renderHisto();
}

// Options du filtre « statut » selon l'onglet (Kulanz / CCR)
function majFiltreStatuts(type) {
  var s = ge('f-stat-sel'); if (!s) return;
  var list = (type === 'CCR') ? STATUTS_ORDRE_CCR : STATUTS_ORDRE;
  var cur = s.value;
  s.innerHTML = '<option value="">Tous statuts</option>' + list.map(function (st) {
    return '<option value="' + esc(st) + '">' + esc(typeof libStatut === 'function' ? libStatut(st) : st) + '</option>';
  }).join('');
  s.value = list.indexOf(cur) !== -1 ? cur : '';
  var box = ge('f-suivi-box');
  if (box) box.style.display = (type === 'CCR' && G.role === 'team') ? 'flex' : 'none';
  if (type !== 'CCR') { G.filtreRetard = false; G.filtreMoi = false; var r = ge('f-retard'); if (r) r.checked = false; var m = ge('f-moi'); if (m) m.checked = false; }
}

// ── Bandeau d'alerte TeamGarantie ────────────────────────────────────
// Les bandeaux Kulanz/CCR ne concernent pas l'espace Commentaire technicien
function espaceCommentaireTech() {
  if (G.role === 'tech') return true;
  var t = ge('page-tech'), c = ge('page-commentaires');
  return !!((t && t.classList.contains('active')) || (c && c.classList.contains('active')));
}
function renderAlertesCCR() {
  if (typeof renderAlerteArchives === 'function') renderAlerteArchives();
  var b = ge('ccr-alert-banner'); if (!b) return;
  if (G.role !== 'team' || espaceCommentaireTech()) { b.style.display = 'none'; return; }
  var retard = (G.demandes || []).filter(ccrEnRetard);
  if (!retard.length) { b.style.display = 'none'; return; }
  var rouges = retard.filter(function (d) { return joursDepuis(derniereMaj(d)) >= ALERTE_ROUGE_JOURS; }).length;
  var moi = monPrenom();
  var miens = moi ? retard.filter(function (d) { return d.responsable === moi; }).length : 0;
  b.innerHTML = '⚠️ <strong>' + retard.length + ' demande' + (retard.length > 1 ? 's' : '') + ' CCR</strong> sans mise à jour depuis plus de '
    + ALERTE_ORANGE_JOURS + ' jours'
    + (rouges ? ' (dont <strong>' + rouges + '</strong> depuis plus de ' + ALERTE_ROUGE_JOURS + ' jours)' : '')
    + (miens ? ' — <strong>' + miens + '</strong> vous concerne' + (miens > 1 ? 'nt' : '') : '')
    + ' <button type="button" onclick="voirRetardsCCR()" style="margin-left:8px;background:#fff;color:#B26A00;border:none;border-radius:6px;padding:4px 10px;font-weight:700;cursor:pointer">Voir</button>';
  b.style.display = 'block';
}

function voirRetardsCCR() {
  [].forEach.call(document.querySelectorAll('.page'), function (p) { p.classList.remove('active'); });
  [].forEach.call(document.querySelectorAll('.nav-tab'), function (t) { t.classList.remove('active'); });
  G.histoMode = 'pending';
  ge('page-histo').classList.add('active');
  if (ge('tab-demandes')) ge('tab-demandes').classList.add('active');
  if (ge('type-bar')) ge('type-bar').style.display = 'none';
  setHistoType('CCR');
  var r = ge('f-retard'); if (r) r.checked = true;
  G.filtreRetard = true;
  G.histoSort = { key: 'date', dir: 'asc' }; // les plus anciennes d'abord
  renderHisto();
}

// ═══════════════════════════════════════════════════════════════════
// DOSSIER PARTAGÉ V:\  (File System Access API — Chrome / Edge)
// Le « handle » du dossier choisi est mémorisé dans IndexedDB : on ne
// le choisit qu'une fois par poste (un pour le test, un pour la production).
// ═══════════════════════════════════════════════════════════════════
var _vRoot = null;

function fsSupporte() { return typeof window.showDirectoryPicker === 'function'; }

function idb(op, val) {
  return new Promise(function (resolve, reject) {
    var req = indexedDB.open('gea-ccr', 1);
    req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
    req.onerror = function () { reject(req.error); };
    req.onsuccess = function () {
      var tx = req.result.transaction('kv', op === 'get' ? 'readonly' : 'readwrite');
      var st = tx.objectStore('kv');
      var r = (op === 'get') ? st.get(G.test ? 'vroot' : 'vroot_prod') : st.put(val, G.test ? 'vroot' : 'vroot_prod');
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    };
  });
}

function chargerDossierV() {
  if (_vRoot) return Promise.resolve(_vRoot);
  if (!fsSupporte() || !window.indexedDB) return Promise.resolve(null);
  return idb('get').then(function (h) { _vRoot = h || null; return _vRoot; }).catch(function () { return null; });
}

// 'granted' | 'prompt' | 'denied' | 'none'
function etatAccesV() {
  return chargerDossierV().then(function (h) {
    if (!h) return 'none';
    return h.queryPermission({ mode: 'readwrite' });
  }).catch(function () { return 'none'; });
}

/* Choix du dossier V:\GARANTIE\Demandes CCR.
   Le navigateur ne permet pas d'imposer un chemin : on copie le chemin dans le
   presse-papiers (à coller dans la barre d'adresse de la fenêtre Windows), puis
   on CONTRÔLE le dossier choisi. Si l'utilisateur choisit V:\ ou GARANTIE, on
   descend tout seul jusqu'à « Demandes CCR ». Un autre dossier est refusé. */
var V_NOM_DOSSIER = 'Demandes CCR';
function dossierVValide(h) {
  if (!h) return Promise.resolve(false);
  if (String(h.name || '').toUpperCase() === V_NOM_DOSSIER.toUpperCase()) return Promise.resolve(true);
  // sinon : un dossier qui contient déjà des dossiers de site « 02153-Demandes CCR … »
  if (!h.values) return Promise.resolve(false);
  var it = h.values(), n = 0;
  function suivant() {
    return it.next().then(function (r) {
      if (r.done || n > 400) return false;
      n++;
      if (r.value.kind === 'directory' && /^\d{5}-Demandes CCR/i.test(r.value.name)) return true;
      return suivant();
    });
  }
  return suivant().catch(function () { return false; });
}
// V:\ → GARANTIE → Demandes CCR : on descend si l'utilisateur s'est arrêté trop haut
function descendreVersCCR(h) {
  function enfant(dir, nom) {
    return dir.getDirectoryHandle(nom).catch(function () { return null; });
  }
  if (String(h.name || '').toUpperCase() === V_NOM_DOSSIER.toUpperCase()) return Promise.resolve(h);
  return enfant(h, V_NOM_DOSSIER).then(function (c) {
    if (c) return c;
    return enfant(h, 'GARANTIE').then(function (g) { return g ? enfant(g, V_NOM_DOSSIER) : null; });
  }).then(function (c) { return c || h; });
}
function choisirDossierV() {
  if (!fsSupporte()) { toast('⚠ Utilisez Chrome ou Edge pour déposer des documents.'); return; }
  var chemin = V_ROOT_LABEL.replace(/\\$/, '');
  var old = ge('v-choix'); if (old) old.remove();
  var w = document.createElement('div');
  w.id = 'v-choix'; w.className = 'v-choix';
  w.innerHTML = '<div class="v-choix-in"><h3>📁 Dossier des demandes CCR</h3>'
    + '<p>Le dossier à choisir est toujours :</p>'
    + '<div class="v-choix-ch"><code>' + esc(chemin) + '</code></div>'
    + '<ol><li>Cliquez sur <b>Ouvrir la fenêtre</b> : le chemin est copié automatiquement.</li>'
    + '<li>Dans la fenêtre Windows, cliquez dans la <b>barre d\'adresse</b> (en haut), faites <b>Ctrl + V</b> puis <b>Entrée</b>.</li>'
    + '<li>Cliquez sur <b>Sélectionner le dossier</b>, puis autorisez les modifications.</li></ol>'
    + '<p class="v-choix-n">Le site vérifie le dossier choisi : un autre dossier est refusé.</p>'
    + '<div class="v-choix-b"><button type="button" class="v-ok">Ouvrir la fenêtre</button>'
    + '<button type="button" class="v-non">Annuler</button></div></div>';
  w.querySelector('.v-non').onclick = function () { w.remove(); };
  w.onclick = function (e) { if (e.target === w) w.remove(); };
  w.querySelector('.v-ok').onclick = function () {
    try { if (navigator.clipboard) navigator.clipboard.writeText(chemin).catch(function () {}); } catch (e) {}
    w.remove();
    choisirDossierVFenetre();
  };
  document.body.appendChild(w);
}
function choisirDossierVFenetre() {
  window.showDirectoryPicker({ id: G.test ? 'gea-ccr' : 'gea-ccr-prod', mode: 'readwrite' }).then(function (h0) {
    return descendreVersCCR(h0).then(function (h) {
      return dossierVValide(h).then(function (ok) {
        if (!ok) {
          var msg = 'Le dossier choisi « ' + h0.name + ' » n\'est pas ' + V_ROOT_LABEL.replace(/\\$/, '') + '.';
          if (!G.test || !confirm(msg + '\n\n(Site de test) Utiliser quand même ce dossier ?')) {
            if (!G.test) alert('⚠ ' + msg + '\n\nRecommencez et collez le chemin (Ctrl + V) dans la barre d\'adresse de la fenêtre.');
            var e = new Error('mauvais dossier'); e.name = 'AbortError'; throw e;
          }
        }
        _vRoot = h;
        return idb('put', h);
      });
    });
  }).then(function () {
    toast('✔ Dossier « ' + _vRoot.name + ' » enregistré.');
    creerDossiersSites();
    rafraichirDocsSP();
    if (typeof archivageAuto === 'function') setTimeout(archivageAuto, 300);
  }).catch(function (e) {
    if (e && e.name === 'AbortError') return;
    console.warn('Choix dossier:', e);
    toast('❌ Impossible d\'utiliser ce dossier.');
  });
}

// Doit être appelé depuis un clic (le navigateur l'exige)
function autoriserDossierV() {
  chargerDossierV().then(function (h) {
    if (!h) { choisirDossierV(); return; }
    return h.requestPermission({ mode: 'readwrite' }).then(function (p) {
      if (p === 'granted') { toast('✔ Accès au dossier autorisé.'); creerDossiersSites(); if (typeof archivageAuto === 'function') setTimeout(archivageAuto, 300); }
      else toast('⚠ Accès refusé.');
      rafraichirDocsSP();
    });
  }).catch(function (e) { console.warn('Permission:', e); choisirDossierV(); });
}

// Les dossiers des sites existent déjà sous V:\GARANTIE\Demandes CCR : rien à créer d'avance
var _dossiersSitesFaits = true;
function creerDossiersSites() { return Promise.resolve(); }

function nomPropre(s) {
  return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function annee(d) { var ts = tsCreation(d); return String(ts ? new Date(ts).getFullYear() : new Date().getFullYear()); }

// Dossier de la demande, sous le dossier commun V:\GARANTIE\Demandes CCR :
//   <KVPS>-Demandes CCR <site>\<châssis>
//   ex. 02153-Demandes CCR VW Illkirch\WVWZZZ1KZPW000123
// Le dossier du site existe déjà : on le retrouve par son n° KVPS (début du nom) ;
// seul le dossier du châssis est créé. S'il manque, le dossier du site est créé
// avec le nom ci-dessous.
var CCR_SOUS_DOSSIER_ANNEE = false; // gardé pour compatibilité (non utilisé)
var _siteDossierReel = {};          // KVPS + marque → nom réel trouvé sur V:\
function kvpsSite(site) { return (typeof KVPS_MAP !== 'undefined' && KVPS_MAP[site]) || ''; }
function siteSansLigature(site) { return String(site || 'Autre site').replace(/œ/g, 'oe').replace(/Œ/g, 'OE'); }
function cleSiteDossier(site) { return kvpsSite(site) + '|' + siteSansLigature(site).split(' ')[0].toUpperCase(); }
function dossierSite(site) {
  var reel = _siteDossierReel[cleSiteDossier(site)];
  if (reel) return reel;
  var k = kvpsSite(site);
  return nomPropre((k ? k + '-' : '') + 'Demandes CCR ' + siteSansLigature(site));
}
// Cherche sur V:\ le dossier du site : nom commençant par son KVPS (de préférence
// avec la marque, ex. SEAT Illkirch et VW Illkirch ont le même KVPS 02153)
function trouverDossierSite(root, site) {
  var k = kvpsSite(site), cle = cleSiteDossier(site);
  if (!k || _siteDossierReel[cle] || !root.values) return Promise.resolve();
  var marque = cle.split('|')[1], noms = [];
  var it = root.values();
  function suivant() {
    return it.next().then(function (r) {
      if (r.done) return;
      if (r.value.kind === 'directory' && r.value.name.indexOf(k + '-') === 0) noms.push(r.value.name);
      return suivant();
    });
  }
  return suivant().then(function () {
    var bon = noms.filter(function (n) { return n.toUpperCase().indexOf(marque) !== -1; })[0] || noms[0];
    if (bon) _siteDossierReel[cle] = bon;
  }).catch(function (e) { console.warn('Dossier du site:', e); });
}
// Référence utilisée pour le NOM DU DOSSIER : celle de la CCR ; pour une Kulanz, la
// référence CCR qu'elle aura si elle devient une CCR (même format CCR-aammjj-XXX).
// Tous les dossiers ont ainsi le même nom : <réf>_OR<n>_<châssis>.
function refDossier(d) {
  var r = refDemande(d);
  if (r) return r;
  var ts = tsCreation(d);
  var pre = 'CCR-';   // Kulanz aussi : si elle devient une CCR, c'est la même demande, le même dossier
  if (!ts) return pre + String(d.id || '').replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase();
  var dt = new Date(ts);
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var suf = (String(d.id).split('_')[1] || '').toUpperCase() || String(ts).slice(-3);
  return pre + String(dt.getFullYear()).slice(2) + p2(dt.getMonth() + 1) + p2(dt.getDate()) + '-' + suf;
}
// Demande Kulanz dont une nouvelle CCR est la suite : même châssis (et même OR de
// préférence), pas déjà reprise par une autre CCR, créée dans les 12 derniers mois.
function kulanzSourceCCR(chassis, or) {
  chassis = String(chassis || '').toUpperCase().trim();
  if (!chassis || !G.demandes) return null;
  var prises = {};
  G.demandes.forEach(function (x) { if (x.type === 'CCR' && x.kulanz_id) prises[x.kulanz_id] = 1; });
  var limite = Date.now() - 365 * 864e5;
  var cands = G.demandes.filter(function (x) {
    return x.type === 'Kulanz' && String(x.chassis || '').toUpperCase().trim() === chassis
      && !prises[String(x.id)] && (tsCreation(x) || Date.now()) >= limite;
  });
  cands.sort(function (a, b) {
    var oa = String(a.or || '') === String(or || '') ? 1 : 0, ob = String(b.or || '') === String(or || '') ? 1 : 0;
    return (ob - oa) || (tsCreation(b) - tsCreation(a));
  });
  return cands[0] || null;
}

// Ancien nom sans référence (« _OR716109_… ») : on ne le réutilise pas
function dossierSansRef(ch) { return /(^|\/)_OR/.test(String(ch || '')); }
// Ancienne organisation (« VW ILLKIRCH/CCR-…_OR…_châssis ») : remplacée par <KVPS>-Demandes CCR <site>/<châssis>
function dossierNouveauFormat(ch) { return /^\d{5}-/.test(String(ch || '')); }
function sousDossier(d) {
  if (d.dossier_docs && dossierNouveauFormat(d.dossier_docs) && !dossierSansRef(d.dossier_docs)) return d.dossier_docs;
  var ch = String(d.chassis || '').toUpperCase().trim();
  return dossierSite(d.site) + '/' + nomPropre(ch || ('OR' + (d.or || '') + ' sans chassis'));
}
function cheminAffiche(d) {
  var nom = _vRoot ? String(_vRoot.name || '') : '…';
  var base = V_ROOT_LABEL.replace(/\\$/, '');                       // V:\GARANTIE\Demandes CCR
  // Le navigateur ne donne que le NOM du dossier choisi : on ne complète le chemin
  // que pour les dossiers attendus (GARANTIE, CCR…), sinon on affiche « …\<nom> ».
  var racine = !nom ? base
    : /:/.test(nom) ? nom.replace(/\\$/, '')
    : nom.toUpperCase() === base.split('\\').pop().toUpperCase() ? base
    : /^(CCR|test)/i.test(nom) ? base.replace(/[^\\]*$/, '') + nom
    : '…\\' + nom;
  return racine + '\\' + sousDossier(d).replace(/\//g, '\\');
}

function ouvrirSousDossier(d, creer) {
  return chargerDossierV().then(function (root) {
    if (!root) throw new Error('Aucun dossier V: choisi');
    // chemin déjà enregistré : gardé seulement si le dossier du site existe bien sur V:\
    var deja = d.dossier_docs && dossierNouveauFormat(d.dossier_docs) ? d.dossier_docs.split('/')[0] : '';
    return (deja ? root.getDirectoryHandle(deja).then(function () { return true; }, function () { return false; }) : Promise.resolve(false))
      .then(function (ok) {
        if (ok) return root;
        if (deja) d.dossier_docs = '';   // l'appelant enregistrera le bon chemin juste après
        return trouverDossierSite(root, d.site).then(function () { return root; });
      });
  }).then(function (root) {
    var parts = sousDossier(d).split('/');
    var p = Promise.resolve(root);
    parts.forEach(function (n) {
      p = p.then(function (dir) { return dir.getDirectoryHandle(n, { create: !!creer }); });
    });
    return p;
  });
}

// Trouve un nom libre : « devis.pdf » → « devis (2).pdf »
function nomLibre(dir, nom, n) {
  n = n || 1;
  var essai = nom;
  if (n > 1) {
    var i = nom.lastIndexOf('.');
    essai = (i > 0) ? nom.slice(0, i) + ' (' + n + ')' + nom.slice(i) : nom + ' (' + n + ')';
  }
  return dir.getFileHandle(essai).then(function () {
    return nomLibre(dir, nom, n + 1);
  }, function () { return essai; });
}

function ecrireFichier(dir, file) {
  var nom;
  return nomLibre(dir, nomPropre(file.name) || 'document').then(function (n) {
    nom = n;
    return dir.getFileHandle(nom, { create: true });
  }).then(function (fh) {
    return fh.createWritable();
  }).then(function (w) {
    return w.write(file).then(function () { return w.close(); });
  }).then(function () { return nom; });
}

// Dépose une liste de fichiers dans le dossier de la demande active
function deposerDocuments(files) {
  if (G.role !== 'team') return;
  var d = getDemandeById(G.activeId);
  if (!d || !files || !files.length) return;
  files = [].slice.call(files);
  if (!fsSupporte()) { toast('⚠ Utilisez Chrome ou Edge pour déposer des documents.'); return; }

  etatAccesV().then(function (etat) {
    if (etat !== 'granted') {
      toast('⚠ Cliquez d\'abord sur « Autoriser l\'accès au dossier ».');
      rafraichirDocsSP();
      return;
    }
    var zone = ge('sp-docs-drop'); if (zone) zone.classList.add('busy');
    var dir, noms = [];
    return ouvrirSousDossier(d, true).then(function (h) {
      dir = h;
      // écriture une par une (évite les conflits de noms)
      return files.reduce(function (p, f) {
        return p.then(function () { return ecrireFichier(dir, f).then(function (n) { noms.push({ nom: n, taille: f.size }); }); });
      }, Promise.resolve());
    }).then(function () {
      var update = { dossier_docs: sousDossier(d) };
      var t = Date.now();
      noms.forEach(function (x, i) {
        update['docs/f' + t + '_' + i] = { nom: x.nom, taille: x.taille, t: t, par: emailConnecte() };
      });
      var changeStatut = CCR_AUTO_DOC_RECUE.indexOf(d.statut) !== -1;
      var action = noms.length + ' document' + (noms.length > 1 ? 's' : '') + ' déposé' + (noms.length > 1 ? 's' : '') + ' : ' + noms.map(function (x) { return x.nom; }).join(', ');
      if (changeStatut) update.statut = 'Documentation reçue';
      majResponsable(d, update);
      tracer(update, action.slice(0, 300), changeStatut ? 'Documentation reçue' : null);
      return (demandesRef ? demandesRef.child(cleDemande(d)).update(update) : Promise.resolve()).then(function () {
        toast('✔ ' + noms.length + ' document(s) enregistré(s) sur ' + V_ROOT_LABEL
          + (changeStatut ? ' — statut : Documentation reçue' : ''));
        if (changeStatut) {
          var s = ge('sp-statut'); if (s) { s.value = 'Documentation reçue'; onStatutChange(); }
        }
        if (update.responsable) { var r = ge('sp-responsable'); if (r && !r.value) r.value = update.responsable; }
        if (typeof gbsAuto === 'function') gbsAuto(d); // fichier GBS rempli dans le même dossier
        if (typeof dgiDossier === 'function') dgiDossier(d);   // raccourci vers la fiche DG IDEAL
      });
    });
  }).catch(function (e) {
    console.warn('Dépôt documents:', e);
    toast('❌ Échec de l\'enregistrement sur le dossier partagé.');
  }).then(function () {
    var zone = ge('sp-docs-drop'); if (zone) zone.classList.remove('busy');
    var inp = ge('sp-docs-input'); if (inp) inp.value = '';
    setTimeout(rafraichirDocsSP, 300);
  });
}

// Ouvre un document dans un nouvel onglet (lecture depuis V:\)
function ouvrirDocument(nom) {
  var d = getDemandeById(G.activeId); if (!d) return;
  var w = window.open('', '_blank'); // ouvert pendant le clic pour éviter le bloqueur de pop-up
  ouvrirSousDossier(d, false).then(function (dir) {
    return dir.getFileHandle(nom);
  }).then(function (fh) { return fh.getFile(); }).then(function (f) {
    var url = URL.createObjectURL(f);
    if (w) w.location.href = url; else window.open(url, '_blank');
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }).catch(function (e) {
    if (w) w.close();
    console.warn('Ouverture document:', e);
    toast('⚠ Fichier introuvable sur ' + V_ROOT_LABEL + ' (déplacé ou renommé ?)');
  });
}

function copierChemin() {
  var d = getDemandeById(G.activeId); if (!d) return;
  var txt = cheminAffiche(d);
  var ok = function () { toast('✔ Chemin copié — collez-le dans l\'Explorateur Windows.'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { alert(txt); });
  else alert(txt);
}

// ── Section « Documents & suivi » du panneau latéral ─────────────────
function tailleLisible(o) {
  if (!o && o !== 0) return '';
  if (o < 1024) return o + ' o';
  if (o < 1048576) return Math.round(o / 1024) + ' Ko';
  return (o / 1048576).toFixed(1) + ' Mo';
}
function dateHeure(t) {
  if (!t) return '';
  var d = new Date(t);
  return d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

// ── Boutons de décision rapides (CCR) : choisir le statut, compléter, puis ✔ Confirmer ──
function choisirStatutRapide(st) {
  var s = ge('sp-statut'); if (!s) return;
  s.value = st; onStatutChange();
  [].forEach.call(document.querySelectorAll('#sp-actions-ccr button'), function (b) { b.classList.toggle('actif', b.getAttribute('data-st') === st); });
  var aide = ge('sp-actions-aide');
  var cible;
  if (st === 'Validée CCR') {
    if (aide) aide.innerHTML = '✅ Saisissez l\'<strong>accord</strong> (N° d\'accord et prises en charge %), puis cliquez sur <strong>✔ Confirmer</strong>.';
    cible = ge('c-accord') || ge('c-mo');
  } else if (st === 'Complément requis') {
    if (aide) aide.innerHTML = '🔄 Indiquez dans le <strong>commentaire</strong> ce qui manque, puis <strong>✔ Confirmer</strong> (l\'usager verra le commentaire).';
    cible = ge('sp-comment');
  } else {
    if (aide) aide.innerHTML = 'Ajoutez un commentaire si besoin, puis cliquez sur <strong>✔ Confirmer</strong>.';
    cible = ge('sp-comment');
  }
  if (aide) aide.style.display = 'block';
  if (cible) { cible.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(function () { cible.focus(); }, 300); }
  var ok = ge('sp-ok-btn'); if (ok) { ok.classList.remove('pulse'); void ok.offsetWidth; ok.classList.add('pulse'); }
}
function majActionsCCR(d) {
  var box = ge('sp-actions-ccr'); if (!box) return;
  var estCCR = d && d.type === 'CCR' && G.role === 'team';
  box.style.display = estCCR ? 'block' : 'none';
  var aide = ge('sp-actions-aide'); if (aide) aide.style.display = 'none';
  [].forEach.call(box.querySelectorAll('button'), function (b) { b.classList.toggle('actif', !!d && b.getAttribute('data-st') === d.statut); });
  var acc = ge('c-accord-wrap'); if (acc) acc.style.display = (d && d.type === 'CCR') ? 'block' : 'none';
}

function renderSuiviSP(d) {
  majActionsCCR(d);
  var sec = ge('sp-suivi-sec');
  if (!sec) return;
  if (!d || d.type !== 'CCR') { sec.style.display = 'none'; return; }
  sec.style.display = 'block';
  var r = ge('sp-ref'); if (r) r.textContent = refDemande(d);
  // Historique
  var h = ge('sp-histo-list');
  if (h) {
    var lignes = [];
    lignes.push({ t: tsCreation(d), action: 'Demande créée', statut: 'Demande envoyée', par: d.email_usager || '' });
    var hh = d.historique || {};
    Object.keys(hh).forEach(function (k) { lignes.push(hh[k]); });
    lignes.sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
    h.innerHTML = lignes.map(function (l) {
      return '<div class="sp-histo-row"><span class="sp-histo-t">' + esc(dateHeure(l.t)) + '</span>'
        + '<span>' + (l.statut ? '<strong>' + esc(statutInfo(l.statut).icon + ' ' + (typeof libStatut === 'function' ? libStatut(l.statut) : l.statut)) + '</strong>' + (l.action ? ' — ' : '') : '')
        + esc(l.action || '') + (l.par ? ' <span class="sp-histo-par">(' + esc(String(l.par).split('@')[0]) + ')</span>' : '') + '</span></div>';
    }).join('');
  }
  rafraichirDocsSP();
  if (typeof chargerNomsDocs === 'function' && cleDeverrouillee()) {
    var avant = Object.keys(_nomsDocs).length;
    chargerNomsDocs(d).then(function () { if (Object.keys(_nomsDocs).length !== avant) rafraichirDocsSP(); });
  }
}

function rafraichirDocsSP() {
  var d = getDemandeById(G.activeId);
  var box = ge('sp-docs-box');
  if (!box || !d || d.type !== 'CCR') return;
  var docs = d.docs || {};
  var cles = Object.keys(docs).sort();
  var nbChiffres = 0, nbCloud = 0;
  var liste = cles.length
    ? cles.map(function (k) {
        var f = docs[k];
        var info = '<span class="sp-histo-par">' + esc(tailleLisible(f.taille)) + ' · ' + esc(dateHeure(f.t)) + '</span>';
        if (f.wk) { // document chiffré déposé par l'usager (option B)
          nbChiffres++; if (f.etat === 'cloud') nbCloud++;
          var nom = (typeof _nomsDocs !== 'undefined' && _nomsDocs[k]) ? _nomsDocs[k] : '🔒 Document chiffré';
          var etat = f.etat === 'cloud' ? ' <span class="sp-doc-etat cloud" title="Stocké chiffré dans le cloud, à archiver">☁ à archiver</span>'
                                        : ' <span class="sp-doc-etat ok" title="Enregistré dans ' + esc(typeof cheminAffiche === 'function' ? cheminAffiche(d) : 'V:') + '">✔ enregistré sur V:'
                                          + (f.archive_le ? ' le ' + esc(dateHeure(f.archive_le)) : '') + '</span>';
          return '<div class="sp-doc-row"><a href="#" onclick="event.preventDefault();ouvrirDocChiffre(\'' + esc(k) + '\')">📄 ' + esc(nom) + '</a><span style="white-space:nowrap">' + etat + ' ' + info + '</span></div>';
        }
        return '<div class="sp-doc-row"><a href="#" onclick="event.preventDefault();ouvrirDocument(this.getAttribute(\'data-nom\'))" data-nom="' + esc(f.nom) + '">📄 ' + esc(f.nom) + '</a>' + info + '</div>';
      }).join('')
    : '<div style="color:#999;font-size:12px">Aucun document déposé pour l\'instant.</div>';

  // Actions sur les documents chiffrés (option B)
  var actionsB = '';
  if (G.role === 'team' && nbChiffres) {
    if (!cleDeverrouillee()) {
      actionsB = '<button type="button" class="sp-docs-btn" style="background:#2C5AA0;margin-bottom:8px" onclick="ouvrirModalCle()">🔑 Déverrouiller les documents chiffrés</button>';
    } else if (nbCloud) {
      actionsB = '<button type="button" id="sp-archiver" class="sp-docs-btn" style="background:#2C5AA0;margin-bottom:8px" onclick="archiverDemandeActive()">🗄 Archiver ' + nbCloud + ' document(s) et les retirer du cloud<span class="sp-arch-chemin">' + esc(cheminAffiche(d)) + '</span></button>';
    }
  }
  if (G.role === 'team' && depotActif()) {
    actionsB = '<div class="sp-types">' + resumeTypesDocs(d) + '</div>' + actionsB
      + '<div style="text-align:right;margin:-2px 0 8px"><a href="#" style="font-size:11.5px" onclick="event.preventDefault();choisirEtEnvoyerPieces(G.activeId)">＋ Ajouter un document chiffré (sans V:)</a></div>';
  }

  if (G.role !== 'team') { box.innerHTML = liste; return; }

  if (!fsSupporte()) {
    box.innerHTML = actionsB + liste + '<div class="sp-docs-warn">⚠ Le dépôt vers ' + esc(V_ROOT_LABEL) + ' nécessite <strong>Chrome</strong> ou <strong>Edge</strong>.</div>';
    return;
  }
  etatAccesV().then(function (etat) {
    var actions;
    if (etat === 'none') {
      actions = '<button type="button" class="sp-docs-btn" onclick="choisirDossierV()">📁 Choisir le dossier ' + esc(V_ROOT_LABEL.replace(/\\$/, '')) + (G.test ? ' (ou un dossier de test)' : '') + ' — une seule fois</button>';
    } else if (etat !== 'granted') {
      var mauvais = _vRoot && !G.test && String(_vRoot.name || '').toUpperCase() !== V_NOM_DOSSIER.toUpperCase();
      actions = mauvais
        ? '<button type="button" class="sp-docs-btn" onclick="choisirDossierV()">📁 Choisir le dossier ' + esc(V_ROOT_LABEL.replace(/\\$/, '')) + '</button>'
          + '<div class="sp-docs-warn">⚠ Cet ordinateur avait enregistré un autre dossier (« ' + esc(_vRoot.name) + ' »).</div>'
        : '<button type="button" class="sp-docs-btn" onclick="autoriserDossierV()">🔓 Autoriser l\'accès au dossier « ' + esc(_vRoot ? _vRoot.name : '') + ' »</button>'
        + '<div style="font-size:11px;color:#888;margin-top:4px">Le navigateur redemande l\'autorisation à chaque session. <a href="#" onclick="event.preventDefault();choisirDossierV()">Changer de dossier</a></div>';
    } else {
      actions = '<label id="sp-docs-drop" class="sp-docs-drop" ondragover="event.preventDefault();this.classList.add(\'over\')" ondragleave="this.classList.remove(\'over\')" ondrop="event.preventDefault();this.classList.remove(\'over\');deposerDocuments(event.dataTransfer.files)">'
        + '<input type="file" id="sp-docs-input" multiple style="display:none" onchange="deposerDocuments(this.files)">'
        + '<strong>Glissez ici les pièces jointes du mail</strong><br><span>ou cliquez pour choisir les fichiers</span></label>'
        + '<div class="sp-docs-path"><code title="' + esc(cheminAffiche(d)) + '">' + esc(cheminAffiche(d)) + '</code>'
        + '<button type="button" onclick="copierChemin()" title="Copier le chemin">📋</button>'
        + '<button type="button" onclick="choisirDossierV()" title="Changer de dossier CCR">📁</button></div>'
        + '<div style="font-size:11px;color:#888;margin-top:4px">Dossier CCR choisi : <strong>« ' + esc(_vRoot ? _vRoot.name : '') + ' »</strong> · '
        + '<a href="#" onclick="event.preventDefault();choisirDossierV()">Changer de dossier</a></div>';
      if (_vRoot && !G.test && String(_vRoot.name || '').toUpperCase() !== V_NOM_DOSSIER.toUpperCase())
        actions += '<div class="sp-docs-warn">⚠ Le dossier enregistré sur cet ordinateur est « ' + esc(_vRoot.name) + ' » et non <strong>' + esc(V_ROOT_LABEL.replace(/\\$/, '')) + '</strong>. '
          + '<a href="#" onclick="event.preventDefault();choisirDossierV()">Choisir le bon dossier</a></div>';
      if (!_dossiersSitesFaits) creerDossiersSites();
    }
    box.innerHTML = actionsB + actions + '<div style="margin-top:10px">' + liste + '</div>';
  });
}

// Garder le panneau à jour quand Firebase renvoie de nouvelles données
function rafraichirSuiviSiOuvert() {
  if (!G.activeId) return;
  var sp = ge('side-panel');
  if (sp && sp.classList.contains('open')) renderSuiviSP(getDemandeById(G.activeId));
}
