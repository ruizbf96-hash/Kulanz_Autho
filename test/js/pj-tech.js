'use strict';
/* ═══════════════════════════════════════════════════════════════
   PIÈCES JOINTES DU COMMENTAIRE TECHNICIEN
   (vidéos filmées avec l'application atelier, fiche DG IDEAL)

   Même principe que les documents CCR :
   • le fichier est chiffré AVANT l'envoi (clé publique TeamGarantie),
     son nom aussi : Firebase ne voit qu'un contenu illisible ;
   • il transite par Firebase, découpé en morceaux :
       pjm_tech(_test)/<clé dossier>/<fid>  → description (petite)
       pjd_tech(_test)/<fid>/<i>            → morceaux chiffrés
   • la TeamGarantie déverrouille la clé, archive le fichier dans
     le dossier Vidéos-Photos (<KVPS>-VIDEO-PHOTO <site>\<n° OR>), puis les
     morceaux sont effacés de Firebase.

   Ce fichier est chargé par le site ET par l'application atelier.
   ═══════════════════════════════════════════════════════════════ */

var PJ_BLOC = 512 * 1024;            // caractères par morceau (texte base64)
var PJ_MAX_DGI = 10 * 1024 * 1024;   // fiche DG IDEAL : 10 Mo au plus
// test (/test/, /test2/ ou ?test=1) et production : dossiers d'archivage séparés
var PJ_TEST = /\/test2?\//.test(location.pathname) || /[?&]test=1\b/.test(location.search);
var PJ_DOSSIER_LABEL = PJ_TEST ? 'V:\\GARANTIE\\Vidéos-Photos\\test2' : 'V:\\GARANTIE\\Vidéos-Photos';
var PJ_IDB_CLE = PJ_TEST ? 'racine' : 'racine_prod';   // dossier mémorisé sur ce poste

// nom affiché et nom du fichier, selon la pièce jointe
var PJ_TYPES = {
  defaut: { nom: 'Vidéo plainte client', court: 'plainte client', ico: '🎬', champ: 'videoDefaut' },
  piece:  { nom: 'Vidéo pièce',          court: 'pièce',          ico: '🎬', champ: 'videoPiece' },
  cad:    { nom: 'Vidéo CàD',            court: 'CàD',            ico: '🎬', champ: 'videoCad' },
  dgi:    { nom: 'DG IDEAL',             court: 'fiche DG IDEAL', ico: '📄', champ: 'dgIdeal' }
};

function pjNoeuds(test) {
  return test ? { m: 'pjm_tech_test', d: 'pjd_tech_test' } : { m: 'pjm_tech', d: 'pjd_tech' };
}
function pjLettre(n) { n = +n || 1; return n >= 1 && n <= 26 ? String.fromCharCode(64 + n) : String(n); }
function pjCleOR(or) { return String(or || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-'); }
function pjCle(or, n) { var k = pjCleOR(or); return k && +n > 1 ? k + '_P' + (+n) : k; }
function pjExt(mime) {
  mime = String(mime || '');
  if (/pdf/.test(mime)) return '.pdf';
  if (/mp4/.test(mime)) return '.mp4';
  if (/quicktime/.test(mime)) return '.mov';
  if (/webm/.test(mime)) return '.webm';
  if (/jpe?g/.test(mime)) return '.jpg';
  if (/png/.test(mime)) return '.png';
  return '';
}
function pjDateCourte(d) {
  d = d || new Date();
  return ('0' + d.getDate()).slice(-2) + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + d.getFullYear();
}
// « OR 654321 - WVWZZZ1KZPW000123 - Plainte A - Vidéo plainte client - 17-12-2026.mp4 »
// « OR 654321 - WVWZZZ1KZPW000123 - Plainte A - DG IDEAL SKODA-2114-NS-DXDB.pdf »
function pjNomFichier(k, or, n, mime, extra, date, vin) {
  var T = PJ_TYPES[k] || { nom: 'Pièce jointe' };
  var v = String(vin || '').trim().toUpperCase();
  var base = 'OR ' + String(or || '').trim() + (v ? ' - ' + v : '') + ' - Plainte ' + pjLettre(n) + ' - ' + T.nom;
  if (k === 'dgi') base += extra ? ' ' + String(extra).trim() : '';
  else base += ' - ' + pjDateCourte(date);
  return base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 140) + pjExt(mime);
}
function pjFid(k) { return k + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function pjTaille(o) { return o < 102400 ? Math.max(1, Math.round(o / 1024)) + ' Ko' : (o / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo'; }
function pjClePub() {
  if (typeof CCR_CLE_PUBLIQUE === 'undefined' || !CCR_CLE_PUBLIQUE) return null;
  return typeof CCR_CLE_PUBLIQUE === 'string' ? JSON.parse(CCR_CLE_PUBLIQUE) : CCR_CLE_PUBLIQUE;
}
function pjChiffrementPret() { return typeof CCR_CRYPTO !== 'undefined' && CCR_CRYPTO.dispo() && !!pjClePub(); }

/* Chiffre un fichier → { fid, meta, morceaux[] } prêt à être écrit.
   info = { k, or, n (n° de plainte), par, site, extra } */
function pjPreparer(blob, info) {
  if (!pjChiffrementPret()) return Promise.reject(new Error('cle'));
  var nom = pjNomFichier(info.k, info.or, info.n, blob.type, info.extra, null, info.vin);
  var f = (typeof File === 'function') ? new File([blob], nom, { type: blob.type }) : blob;
  if (!f.name) f.name = nom;
  return CCR_CRYPTO.chiffrerFichier(f, pjClePub()).then(function (c) {
    var b64 = CCR_CRYPTO.versB64(c.data), morceaux = [];
    for (var i = 0; i < b64.length; i += PJ_BLOC) morceaux.push(b64.slice(i, i + PJ_BLOC));
    var fid = pjFid(info.k);
    return {
      fid: fid, nom: nom, morceaux: morceaux,
      meta: {
        k: info.k, type: info.k === 'dgi' ? 'dgi' : 'video',
        wk: c.wk, ivn: c.ivn, nc: c.nc, iv: c.iv, n: morceaux.length,
        taille: blob.size, mime: blob.type || '', t: new Date().toISOString(),
        par: String(info.par || '').slice(0, 60), site: String(info.site || '').slice(0, 60),
        or: String(info.or || '').trim(), vin: String(info.vin || '').trim().toUpperCase().slice(0, 20), plainteN: +info.n || 1, etat: 'cloud'
      }
    };
  });
}

/* ══════════════════════ SITE (Firebase compat) ══════════════════ */
var PJ = { liste: {}, ecoute: false, noms: {} };
function pjN() { return pjNoeuds(typeof G === 'undefined' || !!G.test); }
function pjDb() { return (typeof db !== 'undefined' && db) ? db : null; }

function startListenerPJ() {
  if (PJ.ecoute || !pjDb()) return;
  PJ.ecoute = true;
  pjDb().ref(pjN().m).on('value', function (snap) {
    PJ.liste = snap.val() || {};
    pjRafraichir();
  }, function (err) {
    // lecture refusée (connexion pas encore prête) : on réessaie un peu plus tard
    PJ.ecoute = false; PJ.essais = (PJ.essais || 0) + 1;
    console.warn('Pièces jointes : lecture refusée', err);
    if (PJ.essais <= 6) setTimeout(startListenerPJ, 4000 * PJ.essais);
  });
}
function pjRafraichir() {
  if (typeof techMajPJ === 'function') techMajPJ();
  if (typeof ctMajPJ === 'function') ctMajPJ();
}
// pièces jointes d'un dossier, triées (plus récente d'abord)
function pjDe(cle) {
  var o = PJ.liste[cle] || {};
  return Object.keys(o).map(function (fid) { var m = o[fid] || {}; m._fid = fid; m._cle = cle; return m; })
    .sort(function (a, b) { return String(b.t || '') > String(a.t || '') ? 1 : -1; });
}
function pjDernier(cle, k) { return pjDe(cle).filter(function (m) { return m.k === k; })[0] || null; }
function pjAArchiver() {
  var r = [];
  Object.keys(PJ.liste).forEach(function (cle) { pjDe(cle).forEach(function (m) { if (m.etat !== 'archive') r.push(m); }); });
  return r;
}

// Envoi depuis le site (fiche DG IDEAL choisie par le technicien)
function pjEnvoyerSite(blob, info, progres) {
  if (!pjDb()) return Promise.reject(new Error('reseau'));
  var N = pjN();
  return pjPreparer(blob, info).then(function (p) {
    var i = 0;
    function suivant() {
      if (i >= p.morceaux.length) return pjDb().ref(N.m + '/' + pjCle(info.or, info.n) + '/' + p.fid).set(p.meta);
      return pjDb().ref(N.d + '/' + p.fid + '/' + i).set(p.morceaux[i]).then(function () {
        i++; if (progres) progres(i, p.morceaux.length); return suivant();
      });
    }
    return suivant().then(function () { return p; });
  });
}

/* ----- lecture (TeamGarantie : clé déverrouillée) ----- */
function pjCleDispo() { return typeof _clePrivee !== 'undefined' && !!_clePrivee; }
function pjNom(m) {
  if (PJ.noms[m._fid]) return Promise.resolve(PJ.noms[m._fid]);
  return CCR_CRYPTO.cleFichier(_clePrivee, m.wk).then(function (cle) {
    return CCR_CRYPTO.dechiffrerTexte(cle, m.ivn, m.nc);
  }).then(function (n) { PJ.noms[m._fid] = n; return n; });
}
function pjLire(m) {
  return pjDb().ref(pjN().d + '/' + m._fid).once('value').then(function (snap) {
    var v = snap.val();
    if (!v) throw new Error('absent');
    var b64 = '';
    for (var i = 0; i < (m.n || 0); i++) b64 += (v[i] || v[String(i)] || '');
    return CCR_CRYPTO.cleFichier(_clePrivee, m.wk).then(function (cle) {
      return Promise.all([CCR_CRYPTO.dechiffrerDonnees(cle, m.iv, CCR_CRYPTO.depuisB64(b64)), pjNom(m)]);
    });
  }).then(function (r) { return new File([r[0]], r[1], { type: m.mime || 'application/octet-stream' }); });
}
function pjTrouver(cle, fid) { return pjDe(cle).filter(function (m) { return m._fid === fid; })[0] || null; }
function pjVoir(cle, fid) {
  var m = pjTrouver(cle, fid); if (!m) return;
  if (m.etat === 'archive') { pjVoirArchive(m); return; }
  if (!pjCleDispo()) { if (typeof ouvrirModalCle === 'function') ouvrirModalCle(); return; }
  var w = window.open('', '_blank');
  toast('Déchiffrement…');
  pjLire(m).then(function (f) {
    var u = URL.createObjectURL(f);
    if (w) w.location.href = u; else window.open(u, '_blank');
    setTimeout(function () { URL.revokeObjectURL(u); }, 10 * 60 * 1000);
  }).catch(function (e) { if (w) w.close(); toast('⚠ Lecture impossible : ' + (e.message || e)); });
}

/* ----- dossier d'archivage (Vidéos-Photos) ----- */
var _pjRoot = null;
function pjIdb(op, val) {
  return new Promise(function (resolve, reject) {
    var req = indexedDB.open('gea-videos', 1);
    req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
    req.onerror = function () { reject(req.error); };
    req.onsuccess = function () {
      var tx = req.result.transaction('kv', op === 'get' ? 'readonly' : 'readwrite');
      var st = tx.objectStore('kv');
      var r = (op === 'get') ? st.get(PJ_IDB_CLE) : st.put(val, PJ_IDB_CLE);
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    };
  });
}
function pjChargerDossier() {
  if (_pjRoot) return Promise.resolve(_pjRoot);
  if (typeof window.showDirectoryPicker !== 'function' || !window.indexedDB) return Promise.resolve(null);
  return pjIdb('get').then(function (h) { _pjRoot = h || null; return _pjRoot; }).catch(function () { return null; });
}
function pjChoisirDossier() {
  if (typeof window.showDirectoryPicker !== 'function') { toast('⚠ Utilisez Chrome ou Edge pour archiver.'); return Promise.reject(new Error('fs')); }
  toast('Choisissez le dossier ' + PJ_DOSSIER_LABEL, 4000);
  return window.showDirectoryPicker({ id: PJ_TEST ? 'gea-videos' : 'gea-videos-prod', mode: 'readwrite' }).then(function (h) {
    _pjRoot = h; return pjIdb('put', h).then(function () { pjRafraichir(); return h; });
  });
}
// à appeler depuis un clic
function pjDossierAutorise() {
  return pjChargerDossier().then(function (h) {
    if (!h) return pjChoisirDossier();
    return h.queryPermission({ mode: 'readwrite' }).then(function (p) {
      if (p === 'granted') return h;
      return h.requestPermission({ mode: 'readwrite' }).then(function (p2) {
        if (p2 === 'granted') return h;
        throw new Error('refus');
      });
    });
  });
}
function pjNomPropre(s) { return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120); }
function pjNomLibre(dir, nom, n) {
  n = n || 1;
  var essai = nom;
  if (n > 1) { var i = nom.lastIndexOf('.'); essai = i > 0 ? nom.slice(0, i) + ' (' + n + ')' + nom.slice(i) : nom + ' (' + n + ')'; }
  return dir.getFileHandle(essai).then(function () { return pjNomLibre(dir, nom, n + 1); }, function () { return essai; });
}
// Rangement : V:\GARANTIE\Vidéos-Photos\<KVPS>-VIDEO-PHOTO <site>\<n° OR>
//   ex. 02153-VIDEO-PHOTO VW Illkirch\653660
// Le dossier du site existe déjà : retrouvé par son n° KVPS (début du nom, de
// préférence avec la marque) ; seul le dossier de l'OR est créé.
var _pjSiteReel = {};
function pjSiteSansLig(site) { return String(site || 'Autre site').replace(/œ/g, 'oe').replace(/Œ/g, 'OE'); }
function pjDossierSite(racine, site) {
  var k = (typeof KVPS_MAP !== 'undefined' && KVPS_MAP[site]) || '';
  var marque = pjSiteSansLig(site).split(' ')[0].toUpperCase(), cle = k + '|' + marque;
  var defaut = pjNomPropre((k ? k + '-' : '') + 'VIDEO-PHOTO ' + pjSiteSansLig(site));
  if (_pjSiteReel[cle]) return Promise.resolve(_pjSiteReel[cle]);
  if (!k || !racine.values) return Promise.resolve(defaut);
  var it = racine.values(), noms = [];
  function suivant() {
    return it.next().then(function (r) {
      if (r.done) return;
      if (r.value.kind === 'directory' && r.value.name.indexOf(k + '-') === 0) noms.push(r.value.name);
      return suivant();
    });
  }
  return suivant().then(function () {
    var bon = noms.filter(function (n) { return n.toUpperCase().indexOf(marque) !== -1; })[0] || noms[0];
    if (bon) _pjSiteReel[cle] = bon;
    return bon || defaut;
  }, function () { return defaut; });
}
function pjChemin(racine, m) {
  // un dossier par n° d'OR (toutes les plaintes A, B… de l'OR ensemble)
  var ch = pjNomPropre(String(m.or || '').trim()) || pjNomPropre(String(m.vin || '').toUpperCase()) || 'SANS-OR';
  return pjDossierSite(racine, m.site).then(function (s) { return s + '/' + ch; });
}
function pjOuvrirChemin(racine, chemin, creer) {
  return chemin.split('/').reduce(function (p, n) {
    return p.then(function (dir) { return dir.getDirectoryHandle(n, { create: !!creer }); });
  }, Promise.resolve(racine));
}
// écrit le fichier ; rend { nom, dossier } (dossier = chemin sous Vidéos-Photos)
function pjEcrire(racine, m, f) {
  var nom, chemin;
  return pjChemin(racine, m).then(function (c) { chemin = c; return pjOuvrirChemin(racine, c, true); }).then(function (dir) {
    return pjNomLibre(dir, pjNomPropre(f.name) || 'piece-jointe').then(function (n) {
      nom = n; return dir.getFileHandle(n, { create: true });
    });
  }).then(function (fh) { return fh.createWritable(); })
    .then(function (w) { return w.write(f).then(function () { return w.close(); }); })
    .then(function () { return { nom: nom, dossier: chemin }; });
}
// chemin affiché du dossier d'archive (ancien rangement : un dossier par OR)
function pjCheminAffiche(m) {
  return PJ_DOSSIER_LABEL + '\\' + String(m.archiveDossier || m.or || '').replace(/\//g, '\\');
}
// archive une liste de pièces jointes (clic TeamGarantie)
function pjArchiver(liste) {
  liste = (liste || []).filter(function (m) { return m && m.etat !== 'archive'; });
  if (!liste.length) { toast('Rien à archiver.'); return Promise.resolve(0); }
  if (!pjCleDispo()) { if (typeof ouvrirModalCle === 'function') ouvrirModalCle(); toast('Déverrouillez la clé, puis recommencez.'); return Promise.resolve(0); }
  var N = pjN(), ok = 0, ko = 0, qui = (typeof currentUser !== 'undefined' && currentUser && currentUser.email) || '';
  return pjDossierAutorise().then(function (racine) {
    var i = 0;
    function suivant() {
      if (i >= liste.length) return;
      var m = liste[i++];
      toast('Archivage ' + i + '/' + liste.length + '…', 2500);
      return pjLire(m).then(function (f) { return pjEcrire(racine, m, f); }).then(function (r) {
        return pjDb().ref(N.m + '/' + m._cle + '/' + m._fid).update({
          etat: 'archive', archiveLe: new Date().toISOString(), archivePar: qui, archiveNom: r.nom, archiveDossier: r.dossier
        }).then(function () { return pjDb().ref(N.d + '/' + m._fid).remove(); });
      }).then(function () { ok++; }, function (e) { ko++; console.warn('Archivage', m._fid, e); }).then(suivant);
    }
    return suivant();
  }).then(function () {
    toast(ok ? '✔ ' + ok + ' fichier(s) archivé(s) dans ' + PJ_DOSSIER_LABEL + (ko ? ' — ⚠ ' + ko + ' en échec' : '')
             : '⚠ Archivage impossible (' + ko + ' en échec)', 5000);
    return ok;
  }, function (e) {
    if (e && e.name === 'AbortError') return 0;
    toast('⚠ Dossier d\'archivage inaccessible : ' + (e.message || e), 5000); return 0;
  });
}
function pjArchiverUn(cle, fid) { var m = pjTrouver(cle, fid); return pjArchiver(m ? [m] : []); }
function pjArchiverDossier(cle) { return pjArchiver(pjDe(cle)); }
function pjArchiverTout() { return pjArchiver(pjAArchiver()); }
// suppression d'un dossier : on efface aussi ses pièces jointes
function pjSupprimerDossier(cle) {
  if (!pjDb() || !cle) return Promise.resolve();
  var N = pjN();
  return Promise.all(pjDe(cle).map(function (m) { return pjDb().ref(N.d + '/' + m._fid).remove(); }))
    .then(function () { return pjDb().ref(N.m + '/' + cle).remove(); })
    .catch(function (e) { console.warn('PJ suppression', e); });
}

// ligne HTML d'une pièce jointe (fiche TeamGarantie)
function pjLigneHTML(m, team) {
  var T = PJ_TYPES[m.k] || { nom: m.k, ico: '📎' };
  var d = m.t ? new Date(m.t) : null;
  var quand = d ? pjDateCourte(d) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : '';
  var etat = m.etat === 'archive'
    ? '<span class="pj-st pj-arch">✔ Archivé' + (m.archiveNom ? ' : ' + esc(m.archiveNom) : '') + '</span>'
    : '<span class="pj-st pj-cloud">☁ En attente d\'archivage</span>';
  var btn = '';
  if (team) {
    btn = '<button type="button" class="pj-b" onclick="pjVoir(\'' + esc(m._cle) + '\',\'' + esc(m._fid) + '\')">▶ ' + (m.type === 'video' ? 'Voir la vidéo' : 'Ouvrir') + '</button>'
        + (m.etat !== 'archive' ? '<button type="button" class="pj-b pj-b-a" onclick="pjArchiverUn(\'' + esc(m._cle) + '\',\'' + esc(m._fid) + '\')">📥 Archiver</button>' : '');
  }
  return '<div class="pj-l"><span class="pj-ico">' + T.ico + '</span><span class="pj-t"><b>' + esc(T.nom) + '</b> · '
    + pjTaille(m.taille || 0) + ' · ' + esc(quand) + (m.par ? ' · ' + esc(m.par) : '') + '<br>' + etat + '</span>'
    + '<span class="pj-bs">' + btn + '</span></div>';
}

// fichier déjà archivé : on le relit dans le dossier Vidéos-Photos (V:\)
function pjVoirArchive(m) {
  if (!m.archiveNom) { toast('Archivé dans ' + pjCheminAffiche(m)); return; }
  if (typeof window.showDirectoryPicker !== 'function') { toast('Archivé : ' + pjCheminAffiche(m) + '\\' + m.archiveNom, 6000); return; }
  pjDossierAutorise().then(function (racine) {
    return m.archiveDossier ? pjOuvrirChemin(racine, m.archiveDossier, false)
      : racine.getDirectoryHandle(pjNomPropre(m.or || 'SANS-OR') || 'SANS-OR');   // ancien rangement
  }).then(function (dir) { return dir.getFileHandle(m.archiveNom); })
    .then(function (h) { return h.getFile(); })
    .then(function (f) {
      var u = URL.createObjectURL(f);
      window.open(u, '_blank');
      setTimeout(function () { URL.revokeObjectURL(u); }, 10 * 60 * 1000);
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      toast('⚠ Fichier introuvable dans ' + pjCheminAffiche(m) + ' : ' + m.archiveNom, 6000);
    });
}
