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
  if (typeof pjArchivageAuto === 'function' && !_pjAutoEnCours) setTimeout(pjArchivageAuto, 0);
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
/* Choix du dossier V:\GARANTIE\Vidéos-Photos : chemin copié (à coller dans la fenêtre
   Windows), puis dossier CONTRÔLÉ. V:\ ou GARANTIE → on descend tout seul jusqu'à
   « Vidéos-Photos » ; un autre dossier est refusé (site de test : accepté après confirmation). */
var PJ_NOM_DOSSIER = 'Vidéos-Photos';
function pjNomOk(n) { return /^vid[ée]os?[- ]photos?$/i.test(String(n || '').normalize ? String(n || '').normalize('NFC') : String(n || '')); }
function pjDossierValide(h) {
  if (!h) return Promise.resolve(false);
  if (pjNomOk(h.name)) return Promise.resolve(true);
  if (!h.values) return Promise.resolve(false);
  var it = h.values(), n = 0;
  function suivant() {
    return it.next().then(function (r) {
      if (r.done || n > 400) return false;
      n++;
      if (r.value.kind === 'directory' && /^\d{5}-VIDEO-PHOTO/i.test(r.value.name)) return true;
      return suivant();
    });
  }
  return suivant().catch(function () { return false; });
}
function pjDescendre(h) {
  function enfant(dir) {
    if (!dir.values) return Promise.resolve(null);
    var it = dir.values();
    function suivant() {
      return it.next().then(function (r) {
        if (r.done) return null;
        if (r.value.kind === 'directory' && pjNomOk(r.value.name)) return r.value;
        return suivant();
      });
    }
    return suivant().catch(function () { return null; });
  }
  if (pjNomOk(h.name)) return Promise.resolve(h);
  return enfant(h).then(function (c) {
    if (c) return c;
    return h.getDirectoryHandle('GARANTIE').then(enfant, function () { return null; });
  }).then(function (c) { return c || h; });
}
function pjChoisirDossier() {
  if (typeof window.showDirectoryPicker !== 'function') { toast('⚠ Utilisez Chrome ou Edge pour archiver.'); return Promise.reject(new Error('fs')); }
  return new Promise(function (resolve, reject) {
    var old = document.getElementById('v-choix'); if (old) old.remove();
    var w = document.createElement('div');
    w.id = 'v-choix'; w.className = 'v-choix';
    w.innerHTML = '<div class="v-choix-in"><h3>📁 Dossier des vidéos et photos</h3>'
      + '<p>Le dossier à choisir est toujours :</p>'
      + '<div class="v-choix-ch"><code>' + esc(PJ_DOSSIER_LABEL) + '</code></div>'
      + '<ol><li>Cliquez sur <b>Ouvrir la fenêtre</b> : le chemin est copié automatiquement.</li>'
      + '<li>Dans la fenêtre Windows, cliquez dans la <b>barre d\'adresse</b> (en haut), faites <b>Ctrl + V</b> puis <b>Entrée</b>.</li>'
      + '<li>Cliquez sur <b>Sélectionner le dossier</b>, puis autorisez les modifications.</li></ol>'
      + '<p class="v-choix-n">Le site vérifie le dossier choisi : un autre dossier est refusé.</p>'
      + '<div class="v-choix-b"><button type="button" class="v-ok">Ouvrir la fenêtre</button>'
      + '<button type="button" class="v-non">Annuler</button></div></div>';
    function annuler() { w.remove(); var e = new Error('annulé'); e.name = 'AbortError'; reject(e); }
    w.querySelector('.v-non').onclick = annuler;
    w.onclick = function (e) { if (e.target === w) annuler(); };
    w.querySelector('.v-ok').onclick = function () {
      try { if (navigator.clipboard) navigator.clipboard.writeText(PJ_DOSSIER_LABEL).catch(function () {}); } catch (e) {}
      w.remove();
      window.showDirectoryPicker({ id: PJ_TEST ? 'gea-videos' : 'gea-videos-prod', mode: 'readwrite' }).then(function (h0) {
        return pjDescendre(h0).then(function (h) {
          return pjDossierValide(h).then(function (ok) {
            if (!ok) {
              var msg = 'Le dossier choisi « ' + h0.name + ' » n\'est pas ' + PJ_DOSSIER_LABEL + '.';
              if (!PJ_TEST || !confirm(msg + '\n\n(Site de test) Utiliser quand même ce dossier ?')) {
                if (!PJ_TEST) alert('⚠ ' + msg + '\n\nRecommencez et collez le chemin (Ctrl + V) dans la barre d\'adresse de la fenêtre.');
                var e = new Error('mauvais dossier'); e.name = 'AbortError'; throw e;
              }
            }
            _pjRoot = h;
            return pjIdb('put', h).then(function () { pjRafraichir(); setTimeout(pjArchivageAuto, 300); return h; });
          });
        });
      }).then(resolve, reject);
    };
    document.body.appendChild(w);
  });
}
// dossier mémorisé mais ce n'est pas Vidéos-Photos (ancien choix) : on le fait rechoisir
function pjDossierMauvais() { return !!(_pjRoot && !PJ_TEST && !pjNomOk(_pjRoot.name)); }
// à appeler depuis un clic
function pjDossierAutorise() {
  return pjChargerDossier().then(function (h) {
    if (!h || pjDossierMauvais()) return pjChoisirDossier();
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
var _pjEnCours = {};   // verrou par fichier : jamais archivé deux fois en même temps (auto + clic)
function pjArchiver(liste, racineAuto) {
  liste = (liste || []).filter(function (m) { return m && m.etat !== 'archive' && !_pjEnCours[m._fid]; });
  if (!liste.length) { if (!racineAuto) toast('Rien à archiver.'); return Promise.resolve(0); }
  if (!pjCleDispo()) { if (typeof ouvrirModalCle === 'function') ouvrirModalCle(); toast('Déverrouillez la clé, puis recommencez.'); return Promise.resolve(0); }
  var N = pjN(), ok = 0, ko = 0, qui = (typeof currentUser !== 'undefined' && currentUser && currentUser.email) || '';
  return (racineAuto ? Promise.resolve(racineAuto) : pjDossierAutorise()).then(function (racine) {
    var i = 0;
    function suivant() {
      if (i >= liste.length) return;
      var m = liste[i++];
      if (_pjEnCours[m._fid] || m.etat === 'archive') return suivant();
      _pjEnCours[m._fid] = 1;
      if (!racineAuto) toast('Archivage ' + i + '/' + liste.length + '…', 2500);
      return pjLire(m).then(function (f) { return pjEcrire(racine, m, f); }).then(function (r) {
        m._arch = r;
        return pjDb().ref(N.m + '/' + m._cle + '/' + m._fid).update({
          etat: 'archive', archiveLe: new Date().toISOString(), archivePar: qui, archiveNom: r.nom, archiveDossier: r.dossier
        }).then(function () { return pjDb().ref(N.d + '/' + m._fid).remove(); });
      }).then(function () {
        ok++;
        if (racineAuto) {
          pjJournalAjouter({ t: Date.now(), k: m.k, or: String(m.or || ''), n: +m.plainteN || 1, site: m.site || '', nom: m._arch.nom,
                             ch: PJ_DOSSIER_LABEL + '\\' + String(m._arch.dossier || '').replace(/\//g, '\\'), cle: m._cle });
          toast('🗄 ' + ((PJ_TYPES[m.k] || {}).nom || 'Pièce jointe') + ' enregistrée automatiquement — OR ' + (m.or || '—') + ' · ' + (m.site || ''), 6000);
        }
      }, function (e) { ko++; if (racineAuto) _pjAutoEchec[m._fid] = Date.now(); console.warn('Archivage', m._fid, e); })
        .then(function () { delete _pjEnCours[m._fid]; }).then(suivant);
    }
    return suivant();
  }).then(function () {
    if (!racineAuto || ko)
      toast(ok ? '✔ ' + ok + ' fichier(s) archivé(s) dans ' + PJ_DOSSIER_LABEL + (ko ? ' — ⚠ ' + ko + ' en échec' : '')
               : '⚠ Archivage impossible (' + ko + ' en échec)', 5000);
    return ok;
  }, function (e) {
    if (e && e.name === 'AbortError') return 0;
    toast('⚠ Dossier d\'archivage inaccessible : ' + (e.message || e), 5000); return 0;
  });
}
/* ---------- ARCHIVAGE AUTOMATIQUE (TeamGarantie) ----------
   Clé déverrouillée + accès au dossier Vidéos-Photos autorisé : chaque vidéo ou
   fiche DG IDEAL reçue est enregistrée toute seule dans <KVPS>-VIDEO-PHOTO <site>\<OR>.
   Bandeau vert « Enregistrées automatiquement aujourd'hui » dans l'onglet Atelier-Tech. */
var _pjAutoEnCours = false, _pjAutoRelance = false, _pjAutoEchec = {};
function pjJournalCle() { return 'gea_archauto_pj_' + (PJ_TEST ? 'test' : 'prod'); }
function pjJournalLire() { try { return JSON.parse(localStorage.getItem(pjJournalCle()) || '[]'); } catch (e) { return []; } }
function pjJournalAjouter(x) {
  var l = pjJournalLire(), lim = Date.now() - 7 * 864e5;
  l.unshift(x); l = l.filter(function (y) { return y.t >= lim; }).slice(0, 80);
  try { localStorage.setItem(pjJournalCle(), JSON.stringify(l)); localStorage.removeItem(pjJournalCle() + '_vu'); } catch (e) {}
}
function pjJournalVu() {
  var l = pjJournalLire();
  try { localStorage.setItem(pjJournalCle() + '_vu', String(l.length ? l[0].t : Date.now())); } catch (e) {}
  pjRafraichir();
}
function pjJournalHTML() {
  if (typeof G === 'undefined' || G.role !== 'team') return '';
  var debut = new Date(); debut.setHours(0, 0, 0, 0);
  var l = pjJournalLire().filter(function (x) { return x.t >= debut.getTime(); });
  var vu = 0; try { vu = +localStorage.getItem(pjJournalCle() + '_vu') || 0; } catch (e) {}
  if (!l.length || vu >= l[0].t) return '';
  var hh = function (t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
  return '<div class="ct-pj-ok">✔ <b>Vidéos et fiches enregistrées automatiquement aujourd\'hui : ' + l.length + '</b>'
    + ' <button type="button" class="archauto-x" onclick="pjJournalVu()" title="Masquer (réapparaît au prochain enregistrement)">✕</button>'
    + '<div class="arch-liste">' + l.slice(0, 6).map(function (x) {
      return '<div class="arch-ligne">' + hh(x.t) + ' — ' + esc((PJ_TYPES[x.k] || {}).nom || 'Pièce jointe') + ' — ' + esc(x.site)
        + ' — OR <b>' + esc(x.or || '—') + '</b>' + (x.n > 1 ? ' (plainte ' + pjLettre(x.n) + ')' : '')
        + ' → <span class="archauto-ch">' + esc(x.ch) + '</span></div>';
    }).join('') + (l.length > 6 ? '<div class="arch-ligne">… et ' + (l.length - 6) + ' autre(s)</div>' : '') + '</div></div>';
}
function pjArchivageAuto() {
  if (typeof G === 'undefined' || G.role !== 'team' || !pjCleDispo() || !pjDb()) return;
  if (typeof window.showDirectoryPicker !== 'function') return;
  if (_pjAutoEnCours) { _pjAutoRelance = true; return; }
  var liste = pjAArchiver().filter(function (m) { return !(Date.now() - (_pjAutoEchec[m._fid] || 0) < 10 * 60000); });
  if (!liste.length) return;
  _pjAutoEnCours = true;
  var fait = false;   // sans archivage, on ne redessine pas (sinon boucle sans fin et boutons inutilisables)
  function fin() {
    _pjAutoEnCours = false; if (fait) pjRafraichir();
    if (_pjAutoRelance) { _pjAutoRelance = false; setTimeout(pjArchivageAuto, 1500); }
  }
  pjChargerDossier().then(function (h) {
    if (!h || pjDossierMauvais()) return;
    return h.queryPermission({ mode: 'readwrite' }).then(function (p) {
      if (p !== 'granted') return;
      fait = true;
      return pjArchiver(liste, h);
    });
  }).then(fin, fin);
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
    ? '<span class="pj-st pj-arch">✔ Enregistré sur V:' + (m.archiveLe ? ' le ' + esc(pjDateCourte(new Date(m.archiveLe))) + ' ' + esc(String(new Date(m.archiveLe).toTimeString()).slice(0, 5)) : '')
        + (m.archiveNom ? ' : ' + esc(m.archiveNom) : '') + '</span>'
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
