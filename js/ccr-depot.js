'use strict';
// ═══════════════════════════════════════════════════════════════════
// DÉPÔT CHIFFRÉ DES DOCUMENTS CCR — Option B
//
// Usager    : joint ses documents dans le formulaire CCR (ou plus tard
//             depuis le bandeau « Documents à envoyer »). Ils sont
//             chiffrés dans son navigateur puis stockés TEMPORAIREMENT
//             dans Firebase (nœud « pieces »). Le statut passe à
//             « Documentation reçue ».
// TeamGarantie : déverrouille la clé privée (fichier sur V:\ + phrase
//             secrète), consulte les documents, puis les ARCHIVE sur V:\ :
//             ils sont alors effacés de Firebase.
//
// Dépend de : ccr-crypto.js, ccr-cle.js, ccr-suivi.js (dossier V:\).
// ═══════════════════════════════════════════════════════════════════

var CCR_MAX_FICHIER_MO = 10;   // taille max d'un fichier (après compression des photos)
var CCR_MAX_ENVOI_MO   = 40;   // taille max d'un envoi
var CCR_PHOTO_MAX_PX   = 2000; // les photos plus grandes sont réduites
var CCR_ARCHIVE_ALERTE_JOURS = 2; // alerte si des documents restent dans le cloud depuis 2 jours
var CCR_NOM_FICHIER_CLE = 'cle-privee-ccr.json';
var CCR_BLOC = 512 * 1024;     // taille des morceaux enregistrés dans Firebase (caractères)

function depotActif() {
  return !!(typeof CCR_CLE_PUBLIQUE !== 'undefined' && CCR_CLE_PUBLIQUE && CCR_CRYPTO.dispo());
}
function nomNoeudPieces() { return G.test ? 'pieces_test' : 'pieces'; }
function piecesRef(d) { return db ? db.ref(nomNoeudPieces()).child(cleDemande(d)) : null; }
function Mo(o) { return o / 1048576; }

// Documents chiffrés (option B) d'une demande
function docsChiffres(d) {
  var out = [], docs = (d && d.docs) || {};
  Object.keys(docs).sort().forEach(function (k) { if (docs[k] && docs[k].wk) out.push({ k: k, f: docs[k] }); });
  return out;
}
function docsDansLeCloud(d) { return docsChiffres(d).filter(function (x) { return x.f.etat === 'cloud'; }); }

// ── Réduction des photos (les photos de téléphone font souvent 4–8 Mo) ──
function compresserImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1024 * 1024 || !window.createImageBitmap) return Promise.resolve(file);
  return createImageBitmap(file).then(function (img) {
    var r = Math.min(1, CCR_PHOTO_MAX_PX / Math.max(img.width, img.height));
    var c = document.createElement('canvas');
    c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.85); });
  }).then(function (blob) {
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg', { type: 'image/jpeg' });
  }).catch(function () { return file; });
}

// Vérifie les tailles ; renvoie un message d'erreur ou ''
function verifierFichiers(files) {
  var total = 0;
  for (var i = 0; i < files.length; i++) {
    if (Mo(files[i].size) > CCR_MAX_FICHIER_MO) return '« ' + files[i].name + ' » dépasse ' + CCR_MAX_FICHIER_MO + ' Mo.';
    total += files[i].size;
  }
  if (Mo(total) > CCR_MAX_ENVOI_MO) return 'L\'ensemble dépasse ' + CCR_MAX_ENVOI_MO + ' Mo.';
  return '';
}

// ═══════════════════════════════════════════════════════════════════
// ENVOI (usager ou TeamGarantie)
// ═══════════════════════════════════════════════════════════════════
var _envoiEnCours = 0;
window.addEventListener('beforeunload', function (e) {
  if (_envoiEnCours > 0) { e.preventDefault(); e.returnValue = 'Envoi des documents en cours'; return e.returnValue; }
});

// files : tableau de File. onProgress(texte, ratio)
function envoyerPieces(d, files, onProgress) {
  onProgress = onProgress || function () {};
  if (!depotActif()) return Promise.reject(new Error('Dépôt chiffré non configuré'));
  if (!db) return Promise.reject(new Error('Base indisponible'));
  // éléments : { cat, file } (ou File seul → « autre »), renommés automatiquement
  var items = renommerTous(d, [].slice.call(files || []).map(function (x) { return x && x.file ? x : { cat: 'autre', file: x }; }));
  if (!items.length) return Promise.resolve(0);
  _envoiEnCours++;
  var meta = {}, faits = 0, prets = [], cats = [];

  return items.reduce(function (p, it) { // 1) compression des photos
    return p.then(function () { return compresserImage(it.file).then(function (x) { prets.push(x); cats.push(it.cat); }); });
  }, Promise.resolve()).then(function () {
    var err = verifierFichiers(prets);
    if (err) throw new Error(err);
    // 2) chiffrement + envoi, fichier par fichier
    return prets.reduce(function (p, f, idx) {
      return p.then(function () {
        onProgress('Chiffrement de ' + f.name + '…', faits / prets.length);
        return CCR_CRYPTO.chiffrerFichier(f, CCR_CLE_PUBLIQUE).then(function (c) {
          var fid = 'p' + Date.now() + '_' + idx + Math.random().toString(36).slice(2, 5);
          var b64 = CCR_CRYPTO.versB64(c.data), blocs = [];
          for (var i = 0; i < b64.length; i += CCR_BLOC) blocs.push(b64.slice(i, i + CCR_BLOC));
          var ref = piecesRef(d).child(fid);
          return ref.child('m').set({ iv: c.iv, n: blocs.length, t: Date.now() }).then(function () {
            return blocs.reduce(function (q, bloc, j) {
              return q.then(function () {
                onProgress('Envoi de ' + f.name + ' (' + Math.round((j + 1) / blocs.length * 100) + ' %)', (faits + (j + 1) / blocs.length) / prets.length);
                return ref.child('c').child(String(j)).set(bloc);
              });
            }, Promise.resolve());
          }).then(function () {
            meta[fid] = { wk: c.wk, ivn: c.ivn, nc: c.nc, cat: cats[idx], taille: f.size, mime: f.type || '', t: Date.now(), par: emailConnecte() || G.site || '', etat: 'cloud' };
            faits++;
          });
        });
      });
    }, Promise.resolve());
  }).then(function () {
    // 3) inscription dans la demande (sans le nom des fichiers en clair)
    var update = {};
    Object.keys(meta).forEach(function (k) { update['docs/' + k] = meta[k]; });
    tracer(update, faits + ' document' + (faits > 1 ? 's' : '') + ' déposé' + (faits > 1 ? 's' : '') + ' (chiffré' + (faits > 1 ? 's' : '') + ')');
    return demandesRef.child(cleDemande(d)).update(update);
  }).then(function () {
    // 4) statut « Documentation reçue » (écriture séparée : si les règles
    //    de la base l'interdisent à l'usager, les documents restent bien enregistrés)
    if (CCR_AUTO_DOC_RECUE.indexOf(d.statut) === -1) return;
    var up = tracer({ statut: 'Documentation reçue' }, 'Statut automatique après dépôt des documents', 'Documentation reçue');
    return demandesRef.child(cleDemande(d)).update(up).catch(function (e) { console.warn('Statut auto:', e); });
  }).then(function () {
    onProgress('✔ ' + faits + ' document(s) transmis', 1);
    notifierTeamDocs(d, faits);
    return faits;
  }).finally(function () { _envoiEnCours--; });
}

// Notification à la TeamGarantie (sans donnée client : référence, site, OR, nombre de documents)
function notifierTeamDocs(d, n) {
  if (!n || typeof WEB3_KEY === 'undefined') return;
  try {
    fetch('https://api.web3forms.com/submit', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_key: WEB3_KEY,
        subject: (G.test ? '[TEST] ' : '') + '[CCR] ' + refDemande(d) + ' – ' + (d.site || '') + ' – ' + n + ' document(s) à traiter',
        from_name: 'Team Garantie GEA',
        // Champs nommés en français : ce sont les intitulés affichés dans le mail
        'Information': 'De nouveaux documents ont été déposés sur le site Team Garantie GEA.',
        'Référence': refDemande(d),
        'Site': d.site || '',
        'N° OR': String(d.or || ''),
        'Documents déposés (chiffrés)': String(n),
        'À faire': 'Ouvrez le site Team Garantie pour les consulter et les archiver sur V:\\.'
      })
    }).catch(function (e) { console.warn('Notif docs:', e); });
  } catch (e) { console.warn('Notif docs:', e); }
}

// ═══════════════════════════════════════════════════════════════════
// TYPES DE DOCUMENTS + NOMMAGE AUTOMATIQUE
// Nom du fichier : <KVPS>-<type>-<châssis>.<ext>
//   ex. 02154-OR123456-WVWZZZ1KZAW000123.pdf / 02154-Devis-WVWZZZ1KZAW000123.pdf
// Plusieurs fichiers du même type : …-Devis-<châssis>-2.pdf, -3…
// ═══════════════════════════════════════════════════════════════════
var CCR_TYPES_DOCS = [
  { cat: 'or',          titre: 'OR',                aide: 'Ordre de réparation',                            nom: function (d) { return 'OR' + (d.or || ''); }, ajouter: 'Ajouter' },
  { cat: 'devis',       titre: 'Devis',             aide: 'Sans forfait, sans diagnostic',                  nom: function () { return 'Devis'; }, ajouter: 'Ajouter' },
  // Entretien : un fichier par entretien, numérotés Entretien1, Entretien2… sans limite
  { cat: 'entretien',   titre: 'Entretien',         aide: 'Plan ELSA ou factures d\'entretien — un fichier par entretien, autant que nécessaire', nom: function () { return 'Entretien'; }, numerote: true, ajouter: 'Ajouter un entretien' },
  { cat: 'commentaire', titre: 'Commentaire tech',  aide: 'Feuille commentaire technicien avec diagnostic', nom: function () { return 'CommentaireTech'; }, ajouter: 'Ajouter' },
  // Zone libre : l'usager donne un nom court à chaque document (ex. « Photo turbo », « IQ »)
  { cat: 'autre',       titre: 'Autres documents (zone libre)', aide: 'Photos, IQ, tout autre justificatif — donnez un nom court à chaque document', nom: function () { return 'Autre'; }, libre: true, facultatif: true, ajouter: 'Ajouter un document' }
];
var CCR_TYPE_DEMANDE = { cat: 'demande', titre: 'Demande CCR', nom: function () { return 'DemandeCCR'; } };
function typeDoc(cat) {
  for (var i = 0; i < CCR_TYPES_DOCS.length; i++) if (CCR_TYPES_DOCS[i].cat === cat) return CCR_TYPES_DOCS[i];
  return cat === 'demande' ? CCR_TYPE_DEMANDE : CCR_TYPES_DOCS[CCR_TYPES_DOCS.length - 1];
}
function extension(nom) { var m = /\.([a-z0-9]{1,5})$/i.exec(nom || ''); return m ? '.' + m[1].toLowerCase() : ''; }

// Libellés de la zone libre (fichier → texte saisi)
var _libelles = new WeakMap();
function libelleDe(f) {
  var l = _libelles.get(f);
  if (l) return l;
  return /^image\//.test(f.type || '') ? 'Photo' : 'Autre';
}
// « photo du turbo » → « PhotoDuTurbo » (sans accents ni caractères interdits)
function motCle(txt) {
  return String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .split(/[^A-Za-z0-9]+/).filter(Boolean)
    .map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join('').slice(0, 30) || 'Autre';
}

// d : { kvps, site, or, chassis } ; n : rang dans le type (1, 2, 3…) ; libelle : zone libre
function nomAutomatique(d, cat, nomOriginal, n, libelle) {
  var t = typeDoc(cat);
  var kvps = d.kvps || KVPS_MAP[d.site] || 'KVPS';
  var type = t.libre ? motCle(libelle) : t.nom(d);
  if (t.numerote) type += n;                 // Entretien1, Entretien2…
  var base = kvps + '-' + type + '-' + (d.chassis || 'CHASSIS') + (!t.numerote && n > 1 ? '-' + n : '');
  return base.replace(/[\\/:*?"<>|\s]+/g, '') + extension(nomOriginal);
}
// Combien de documents de ce type la demande a déjà (pour continuer la numérotation lors d'un ajout)
function dejaRecus(d, cat) {
  var n = 0; Object.keys((d && d.docs) || {}).forEach(function (k) { if (d.docs[k].cat === cat) n++; }); return n;
}
// Liste [{cat,file,libelle}] → fichiers renommés (numérotation par type / par libellé)
function renommerTous(d, items) {
  var compte = {};
  return items.map(function (it) {
    var t = typeDoc(it.cat);
    var cle = t.libre ? 'autre:' + motCle(it.libelle) : it.cat;
    if (compte[cle] === undefined) compte[cle] = t.numerote ? dejaRecus(d, it.cat) : 0;
    var n = ++compte[cle];
    var nom = nomAutomatique(d, it.cat, it.file.name, n, it.libelle);
    return { cat: it.cat, file: new File([it.file], nom, { type: it.file.type }) };
  });
}

// ═══════════════════════════════════════════════════════════════════
// ZONES DE DÉPÔT PAR TYPE (formulaire CCR + fenêtre « Ajouter des documents »)
// état : { or:[File], devis:[File], … }
// ═══════════════════════════════════════════════════════════════════
function etatVide() { var e = {}; CCR_TYPES_DOCS.forEach(function (t) { e[t.cat] = []; }); return e; }
function itemsDe(etat) {
  var out = [];
  CCR_TYPES_DOCS.forEach(function (t) {
    (etat[t.cat] || []).forEach(function (f) { out.push({ cat: t.cat, file: f, libelle: t.libre ? libelleDe(f) : '' }); });
  });
  return out;
}

// Rendu des zones dans un conteneur. cle = 'form' | 'ajout' ; infos = { kvps, site, or, chassis } pour l'aperçu des noms
function renderZones(conteneurId, cle, etat, infos) {
  var box = ge(conteneurId); if (!box) return;
  var total = 0;
  box.innerHTML = CCR_TYPES_DOCS.map(function (t, i) {
    var fichiers = etat[t.cat] || [];
    // aperçu des noms tels qu'ils seront envoyés (même numérotation que renommerTous)
    var depart = t.numerote ? dejaRecus(infos, t.cat) : 0;
    var apercu = renommerTous(infos, fichiers.map(function (f) { return { cat: t.cat, file: f, libelle: t.libre ? libelleDe(f) : '' }; }));
    var lignes = fichiers.map(function (f, j) {
      total += f.size;
      var etiquette = t.numerote ? '<span class="dz-rang">' + esc(t.titre) + ' ' + (depart + j + 1) + '</span>' : '';
      var champ = t.libre
        ? '<input type="text" class="dz-lib" maxlength="40" placeholder="Nom du document (ex. Photo turbo, IQ)" value="' + esc(_libelles.get(f) || '') + '"'
          + ' oninput="libelleZone(\'' + cle + '\',' + j + ',this.value)" onchange="rafraichirZones(\'' + cle + '\')">'
        : '';
      return '<div class="dz-file"><span>' + etiquette + champ + '📄 <strong>' + esc(apercu[j].file.name) + '</strong>'
        + ' <span class="sp-histo-par">(' + esc(f.name) + ' · ' + esc(tailleLisible(f.size)) + ')</span></span>'
        + '<button type="button" title="Retirer" onclick="retirerFichierZone(\'' + cle + '\',\'' + t.cat + '\',' + j + ')">✕</button></div>';
    }).join('');
    var ok = fichiers.length > 0;
    return '<div class="dz' + (ok ? ' ok' : '') + '" ondragover="event.preventDefault();this.classList.add(\'over\')" ondragleave="this.classList.remove(\'over\')"'
      + ' ondrop="event.preventDefault();this.classList.remove(\'over\');ajouterFichiersZone(\'' + cle + '\',\'' + t.cat + '\',event.dataTransfer.files)">'
      + '<div class="dz-head"><span class="dz-num">' + (ok ? '✔' : (i + 1)) + '</span>'
      + '<span class="dz-titre"><strong>' + esc(t.titre) + '</strong>' + (t.facultatif ? ' <span class="opt">(facultatif)</span>' : '') + '<br><span class="dz-aide">' + esc(t.aide) + '</span></span>'
      + '<label class="dz-btn">' + (ok ? '＋ ' + esc(t.ajouter || 'Ajouter') : 'Choisir / glisser') + '<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx,.txt" style="display:none" onchange="ajouterFichiersZone(\'' + cle + '\',\'' + t.cat + '\',this.files);this.value=\'\'"></label></div>'
      + lignes + '</div>';
  }).join('');
  var tot = ge(conteneurId + '-total');
  var nb = itemsDe(etat).length;
  if (tot) tot.textContent = nb ? (nb + ' fichier(s) — ' + tailleLisible(total)) : '';
}

function etatZone(cle) { return cle === 'ajout' ? G.ajoutFichiers : G.ccrFichiers; }
function ajouterFichiersZone(cle, cat, files) {
  var etat = etatZone(cle); if (!etat) return;
  [].forEach.call(files || [], function (f) {
    var deja = etat[cat].some(function (x) { return x.name === f.name && x.size === f.size; });
    if (!deja) etat[cat].push(f);
  });
  rafraichirZones(cle);
}
// Saisie du nom dans la zone libre : on met à jour l'aperçu sans redessiner (garde le curseur)
function libelleZone(cle, j, val) {
  var etat = etatZone(cle); if (!etat) return;
  var f = etat.autre[j]; if (!f) return;
  _libelles.set(f, val.trim());
  var ligne = document.activeElement && document.activeElement.closest('.dz-file');
  var infos = cle === 'ajout' ? getDemandeById(G.ajoutId) : infosForm();
  if (ligne && infos) {
    var noms = renommerTous(infos, itemsDe(etat).filter(function (it) { return it.cat === 'autre'; }));
    var st = ligne.querySelector('strong'); if (st && noms[j]) st.textContent = noms[j].file.name;
  }
}
function retirerFichierZone(cle, cat, j) { var etat = etatZone(cle); if (etat) { etat[cat].splice(j, 1); rafraichirZones(cle); } }
function rafraichirZones(cle) { if (cle === 'ajout') renderZonesAjout(); else renderFichiersForm(); }

// ── Formulaire CCR (usager) ──
G.ccrFichiers = etatVide();
function viderFichiersForm() { G.ccrFichiers = etatVide(); renderFichiersForm(); }
function infosForm() {
  return { kvps: (ge('kvps') && ge('kvps').value) || KVPS_MAP[(ge('f-site') || {}).value] || '', site: (ge('f-site') || {}).value || G.site,
           or: (document.querySelector('[name="or_number"]') || {}).value || '', chassis: ((document.querySelector('[name="chassis"]') || {}).value || '').toUpperCase() };
}
function renderFichiersForm() {
  var actif = depotActif();
  var on = ge('ccr-depot-on'), off = ge('ccr-depot-off');
  if (on) on.style.display = actif ? 'block' : 'none';
  if (off) off.style.display = actif ? 'none' : 'block';
  // Section 4 : avec le dépôt de documents, seules les cases « pièces à fournir » deviennent inutiles ; le N° IQ reste
  [].forEach.call(document.querySelectorAll('.ccr-p4-old'), function (el) { el.style.display = actif ? 'none' : ''; });
  var t4 = ge('ccr-p4-titre'); if (t4) t4.textContent = actif ? 'N° IQ' : 'Pièces à fournir';
  if (actif) renderZones('ccr-zones', 'form', G.ccrFichiers, infosForm());
}
document.addEventListener('DOMContentLoaded', function () {
  renderFichiersForm();
  // l'aperçu des noms suit la saisie du châssis / OR / site
  document.addEventListener('input', function (e) {
    var n = e.target && e.target.name;
    if (n === 'chassis' || n === 'or_number' || n === 'kvps') renderFichiersForm();
  });
});

// Appelé après l'enregistrement d'une nouvelle demande CCR
function lancerEnvoiPiecesForm(d) {
  var items = itemsDe(G.ccrFichiers);
  if (G._dernierPDF) items.unshift({ cat: 'demande', file: G._dernierPDF }); // PDF « Demande CCR » joint automatiquement
  G._dernierPDF = null;
  var zone = ge('ccr-envoi-progress');
  var afficher = function (txt, r) {
    if (!zone) return;
    zone.innerHTML = '<div style="font-size:12.5px;margin-bottom:6px">' + esc(txt) + '</div>'
      + '<div style="height:8px;background:#E1E6E8;border-radius:5px;overflow:hidden"><div style="height:100%;width:' + Math.round((r || 0) * 100) + '%;background:var(--accent,#0E8F9E);transition:width .2s"></div></div>';
  };
  if (!items.length) { afficher('Aucun document joint — vous pourrez les ajouter depuis l\'onglet Historique.', 0); return Promise.resolve(0); }
  afficher('Préparation de ' + items.length + ' document(s)…', 0);
  return envoyerPieces(d, items, afficher).then(function (n) {
    viderFichiersForm();
    var manquants = typesManquants(d, items);
    if (zone) zone.innerHTML = '<div style="color:var(--green,#0B7A6E);font-weight:700">✅ ' + n + ' document(s) transmis de façon chiffrée à la TeamGarantie.</div>'
      + (manquants.length ? '<div style="color:#B26A00;font-size:12.5px;margin-top:6px">⚠ Manquant : ' + esc(manquants.join(', ')) + ' — vous pourrez l\'ajouter depuis l\'onglet Historique.</div>' : '');
    return n;
  }).catch(function (e) {
    console.warn('Envoi pièces:', e);
    if (zone) zone.innerHTML = '<div style="color:#C0392B;font-weight:700">❌ Les documents n\'ont pas pu être envoyés (' + esc(e.message || 'erreur') + ').</div>'
      + '<div style="font-size:12px;margin-top:4px">La demande est bien enregistrée. Réessayez depuis l\'onglet Historique : bandeau « Documents à envoyer ».</div>';
  });
}

// Types obligatoires encore absents (documents déjà déposés + items en cours)
function typesManquants(d, items) {
  var presents = {};
  Object.keys((d && d.docs) || {}).forEach(function (k) { if (d.docs[k].cat) presents[d.docs[k].cat] = true; });
  (items || []).forEach(function (it) { presents[it.cat] = true; });
  return CCR_TYPES_DOCS.filter(function (t) { return !t.facultatif && !presents[t.cat]; }).map(function (t) { return t.titre; });
}

// Résumé par type pour le panneau TeamGarantie : « OR ✔ · Devis ✔ · Entretien ✖ … »
function resumeTypesDocs(d) {
  var cpt = {};
  Object.keys((d && d.docs) || {}).forEach(function (k) { var c = d.docs[k].cat; if (c) cpt[c] = (cpt[c] || 0) + 1; });
  return CCR_TYPES_DOCS.filter(function (t) { return !t.facultatif || cpt[t.cat]; }).map(function (t) {
    var n = cpt[t.cat] || 0;
    return '<span class="sp-type ' + (n ? 'ok' : 'ko') + '">' + (n ? '✔' : '✖') + ' ' + esc(t.titre) + (n > 1 ? ' ×' + n : '') + '</span>';
  }).join(' ');
}

// ── Fenêtre « Ajouter des documents » (demande existante : bandeau usager / panneau Team) ──
G.ajoutFichiers = null; G.ajoutId = null;
function choisirEtEnvoyerPieces(id) {
  var d = getDemandeById(id);
  if (!d) { toast('Demande introuvable.'); return; }
  G.ajoutId = id; G.ajoutFichiers = etatVide();
  var t = ge('ajout-titre'); if (t) t.textContent = refDemande(d) + ' — OR ' + (d.or || '') + ' — ' + (d.chassis || '');
  var c = ge('ajout-cmt');
  if (c) {
    var m = typesManquants(d, []);
    c.innerHTML = (d.statut === 'Complément requis' && d.commentaire_team ? '🔄 <strong>Complément demandé :</strong> « ' + esc(d.commentaire_team) + ' »<br>' : '')
      + (m.length ? '⚠ Pas encore reçu : <strong>' + esc(m.join(', ')) + '</strong>' : '✔ Tous les documents obligatoires ont déjà été reçus.');
  }
  var p = ge('ajout-progress'); if (p) p.innerHTML = '';
  var b = ge('ajout-ok'); if (b) { b.disabled = false; b.textContent = '🔒 Chiffrer et envoyer'; }
  renderZonesAjout();
  var mo = ge('ajout-modal'); if (mo) mo.classList.add('open');
}
function renderZonesAjout() {
  var d = getDemandeById(G.ajoutId); if (!d || !G.ajoutFichiers) return;
  renderZones('ajout-zones', 'ajout', G.ajoutFichiers, d);
}
function fermerAjout() {
  if (_envoiEnCours > 0) { toast('⏳ Envoi en cours, patientez…'); return; }
  var mo = ge('ajout-modal'); if (mo) mo.classList.remove('open');
  G.ajoutFichiers = null;
}
function validerAjout() {
  var d = getDemandeById(G.ajoutId); if (!d) return;
  var items = itemsDe(G.ajoutFichiers || {});
  if (!items.length) { toast('Ajoutez au moins un document.'); return; }
  var b = ge('ajout-ok'); if (b) { b.disabled = true; b.textContent = 'Envoi…'; }
  var p = ge('ajout-progress');
  envoyerPieces(d, items, function (txt, r) {
    if (p) p.innerHTML = '<div style="font-size:12.5px;margin-bottom:4px">' + esc(txt) + '</div><div style="height:7px;background:#E1E6E8;border-radius:5px;overflow:hidden"><div style="height:100%;width:' + Math.round((r || 0) * 100) + '%;background:var(--accent,#0E8F9E)"></div></div>';
  }).then(function (n) {
    toast('✅ ' + n + ' document(s) transmis (chiffrés).');
    fermerAjout();
    if (typeof checkDocRequise === 'function') checkDocRequise();
  }).catch(function (e) {
    console.warn(e);
    if (p) p.innerHTML = '<div style="color:#C0392B;font-weight:600">❌ Envoi impossible : ' + esc(e.message || 'erreur') + '</div>';
    if (b) { b.disabled = false; b.textContent = '🔒 Chiffrer et envoyer'; }
  });
}

// ═══════════════════════════════════════════════════════════════════
// TEAMGARANTIE : clé privée, consultation, archivage sur V:\
// ═══════════════════════════════════════════════════════════════════
var _clePrivee = null;      // CryptoKey non exportable, en mémoire seulement
var _nomsDocs = {};         // fid → nom déchiffré (en mémoire seulement)
var _nomsArchives = {};     // fid → nom du fichier écrit sur V:\
function cleDeverrouillee() { return !!_clePrivee; }

function ouvrirModalCle() {
  var m = ge('cle-modal'); if (!m) return;
  var err = ge('cle-err'); if (err) err.style.display = 'none';
  var pw = ge('cle-phrase'); if (pw) pw.value = '';
  var inp = ge('cle-fichier'); if (inp) inp.value = '';
  var info = ge('cle-source');
  G._fichierCle = null;
  if (info) info.textContent = 'Recherche de ' + CCR_NOM_FICHIER_CLE + ' sur ' + V_ROOT_LABEL + '…';
  // On cherche d'abord le fichier de clé dans le dossier V:\ déjà autorisé
  etatAccesV().then(function (etat) {
    if (etat !== 'granted') throw new Error('pas d\'accès');
    return _vRoot.getFileHandle(CCR_NOM_FICHIER_CLE).then(function (h) { return h.getFile(); }).then(function (f) { return f.text(); });
  }).then(function (txt) {
    G._fichierCle = txt;
    if (info) info.innerHTML = '✔ Clé trouvée dans le dossier <strong>« ' + esc(_vRoot.name || '') + ' »</strong>';
    verifierFichierCle(txt);
  }).catch(function () {
    if (info) info.textContent = 'Sélectionnez le fichier ' + CCR_NOM_FICHIER_CLE + ' (rangé sur ' + V_ROOT_LABEL + ').';
  });
  m.classList.add('open');
  setTimeout(function () { if (pw) pw.focus(); }, 100);
}
function fermerModalCle() { var m = ge('cle-modal'); if (m) m.classList.remove('open'); }

function lireFichierCle(input) {
  var f = input.files && input.files[0]; if (!f) return;
  f.text().then(function (t) {
    G._fichierCle = t;
    var info = ge('cle-source'); if (info) info.textContent = '✔ Fichier choisi : ' + f.name;
    verifierFichierCle(t);
  });
}

// Compare le fichier de clé à la clé du site AVANT la phrase secrète (empreintes visibles)
function clePubliqueSite() { return typeof CCR_CLE_PUBLIQUE === 'string' ? JSON.parse(CCR_CLE_PUBLIQUE) : CCR_CLE_PUBLIQUE; }
function verifierFichierCle(txt) {
  var info = ge('cle-source'), f;
  try { f = JSON.parse(txt); } catch (e) { f = null; }
  var pub = clePubliqueSite();
  if (!f || f.type !== 'gea-ccr-cle-privee' || !f.publique) {
    if (info) info.innerHTML += '<div class="cle-emp ko">⚠ Ce fichier n\'est pas une clé CCR.</div>';
    return;
  }
  Promise.all([CCR_CRYPTO.empreinte(f.publique), pub ? CCR_CRYPTO.empreinte(pub) : Promise.resolve('')]).then(function (e) {
    if (!info) return;
    var ok = !pub || f.publique.n === pub.n;
    info.innerHTML += ok
      ? '<div class="cle-emp ok">Empreinte du fichier : <strong>' + e[0] + '</strong> ✔ correspond au site</div>'
      : '<div class="cle-emp ko">⚠ Empreinte du fichier : <strong>' + e[0] + '</strong> — le site attend <strong>' + e[1] + '</strong>.<br>'
        + 'Ce n\'est pas le bon fichier de clé (ancienne clé ou copie d\'un autre essai). Choisissez le bon fichier ci-dessous.</div>';
  });
}

function validerCle() {
  var err = ge('cle-err');
  var montrer = function (m) { if (err) { err.textContent = m; err.style.display = 'block'; } };
  var phrase = (ge('cle-phrase') || {}).value || '';
  if (!G._fichierCle) { montrer('Choisissez le fichier de clé.'); return; }
  if (!phrase) { montrer('Saisissez la phrase secrète.'); return; }
  var btn = ge('cle-ok'); if (btn) { btn.disabled = true; btn.textContent = 'Vérification…'; }
  var f;
  try { f = JSON.parse(G._fichierCle); } catch (e) { f = null; }
  var pubSite = clePubliqueSite();
  // Mauvais fichier → inutile de tester la phrase (sinon on croit à tort que la phrase est fausse)
  var verif = (f && f.publique && pubSite && f.publique.n !== pubSite.n) ? Promise.reject(new Error('autre')) : Promise.resolve();
  verif.then(function () { return CCR_CRYPTO.ouvrirClePrivee(f, phrase); }).then(function (k) {
    // la clé doit correspondre à la clé publique du site
    var pub = typeof CCR_CLE_PUBLIQUE === 'string' ? JSON.parse(CCR_CLE_PUBLIQUE) : CCR_CLE_PUBLIQUE;
    if (pub && f.publique && f.publique.n !== pub.n) throw new Error('autre');
    _clePrivee = k; _nomsDocs = {}; G._fichierCle = null;
    fermerModalCle();
    toast('🔓 Documents déverrouillés pour cette session.');
    rafraichirSuiviSiOuvert();
    setTimeout(archivageAuto, 300);
    if (typeof pjArchivageAuto === 'function') setTimeout(pjArchivageAuto, 600);
  }).catch(function (e) {
    var m = e && e.message;
    montrer(m === 'phrase' ? 'Phrase secrète incorrecte. Elle doit être tapée exactement comme à la création : majuscules (touche Verr. Maj), accents, espaces et chiffres compris.' : m === 'autre' ? 'Ce fichier de clé ne correspond pas à celle du site (voir les empreintes ci-dessus) : choisissez le bon fichier.' : m === 'format' ? 'Ce fichier n\'est pas une clé CCR.' : 'Clé illisible.');
  }).then(function () { if (btn) { btn.disabled = false; btn.textContent = '🔓 Déverrouiller'; } });
}

// Déchiffre les noms des documents d'une demande (pour l'affichage)
function chargerNomsDocs(d) {
  if (!_clePrivee) return Promise.resolve();
  var aFaire = docsChiffres(d).filter(function (x) { return !_nomsDocs[x.k]; });
  return Promise.all(aFaire.map(function (x) {
    return CCR_CRYPTO.cleFichier(_clePrivee, x.f.wk).then(function (cle) {
      return CCR_CRYPTO.dechiffrerTexte(cle, x.f.ivn, x.f.nc).then(function (nom) {
        _nomsDocs[x.k] = nom;
        if (x.f.ncv) return CCR_CRYPTO.dechiffrerTexte(cle, x.f.ivv, x.f.ncv).then(function (n2) { _nomsArchives[x.k] = n2; });
      });
    }).catch(function (e) { console.warn('Nom doc:', e); _nomsDocs[x.k] = '⚠ illisible'; });
  }));
}

// Télécharge depuis Firebase et déchiffre → File
function lireDocChiffre(d, fid) {
  var f = (d.docs || {})[fid];
  if (!f) return Promise.reject(new Error('introuvable'));
  return piecesRef(d).child(fid).once('value').then(function (snap) {
    var v = snap.val();
    if (!v || !v.m || !v.c) throw new Error('absent du cloud');
    var b64 = '';
    for (var i = 0; i < v.m.n; i++) b64 += (v.c[i] || v.c[String(i)] || '');
    return CCR_CRYPTO.cleFichier(_clePrivee, f.wk).then(function (cle) {
      return Promise.all([
        CCR_CRYPTO.dechiffrerDonnees(cle, v.m.iv, CCR_CRYPTO.depuisB64(b64)),
        _nomsDocs[fid] ? _nomsDocs[fid] : CCR_CRYPTO.dechiffrerTexte(cle, f.ivn, f.nc),
        Promise.resolve(cle)
      ]);
    });
  }).then(function (r) {
    return { file: new File([r[0]], r[1], { type: f.mime || 'application/octet-stream' }), cle: r[2] };
  });
}

function ouvrirDocChiffre(fid) {
  var d = getDemandeById(G.activeId); if (!d) return;
  if (!_clePrivee) { ouvrirModalCle(); return; }
  var f = (d.docs || {})[fid] || {};
  if (f.etat === 'archive') { // déjà sur V:\
    if (_nomsArchives[fid]) ouvrirDocument(_nomsArchives[fid]);
    else toast('⚠ Nom du fichier archivé inconnu.');
    return;
  }
  var w = window.open('', '_blank');
  toast('Déchiffrement…');
  lireDocChiffre(d, fid).then(function (r) {
    var url = URL.createObjectURL(r.file);
    if (w) w.location.href = url; else window.open(url, '_blank');
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }).catch(function (e) {
    if (w) w.close();
    console.warn('Ouverture doc chiffré:', e);
    toast('❌ Impossible d\'ouvrir le document (' + (e.message || 'erreur') + ').');
  });
}

// Archive les documents « cloud » d'une demande sur V:\ puis les efface de Firebase
var _archEnCours = {};   // verrou par demande : jamais archivée deux fois en même temps (auto + clic)
function archiverDemande(d, silencieux, auto) {
  var aArchiver = docsDansLeCloud(d);
  if (!aArchiver.length || _archEnCours[d.id]) return Promise.resolve(0);
  if (!_clePrivee) { ouvrirModalCle(); return Promise.reject(new Error('clé verrouillée')); }
  var n = 0;
  _archEnCours[d.id] = 1;
  var libre = function (x) { delete _archEnCours[d.id]; return x; };
  return etatAccesV().then(function (etat) {
    if (etat !== 'granted') throw new Error('accès V: non autorisé');
    return ouvrirSousDossier(d, true);
  }).then(function (dir) {
    return aArchiver.reduce(function (p, x) {
      return p.then(function () {
        return lireDocChiffre(d, x.k).then(function (r) {
          return ecrireFichier(dir, r.file).then(function (nomEcrit) {
            _nomsArchives[x.k] = nomEcrit;
            return CCR_CRYPTO.chiffrerTexte(r.cle, nomEcrit);
          });
        }).then(function (cv) {
          var up = {};
          up['docs/' + x.k + '/etat'] = 'archive';
          up['docs/' + x.k + '/archive_le'] = Date.now();
          up['docs/' + x.k + '/ncv'] = cv.c;
          up['docs/' + x.k + '/ivv'] = cv.iv;
          return demandesRef.child(cleDemande(d)).update(up);
        }).then(function () {
          n++;
          return piecesRef(d).child(x.k).remove();
        });
      });
    }, Promise.resolve());
  }).then(function () {
    var up = { dossier_docs: sousDossier(d) };
    var change = CCR_AUTO_DOC_RECUE.indexOf(d.statut) !== -1;
    if (change) up.statut = 'Documentation reçue';
    majResponsable(d, up);
    tracer(up, n + ' document(s) ' + (auto ? 'enregistré(s) automatiquement' : 'archivé(s)') + ' dans ' + cheminAffiche(d) + ' et retiré(s) du cloud', change ? 'Documentation reçue' : null);
    return demandesRef.child(cleDemande(d)).update(up);
  }).then(function () {
    if (!silencieux) toast('🗄 ' + n + ' document(s) archivé(s) dans ' + cheminAffiche(d));
    if (typeof gbsAuto === 'function') gbsAuto(d); // fichier GBS rempli dans le même dossier
    if (typeof dgiDossier === 'function') dgiDossier(d);   // raccourci vers la fiche DG IDEAL
    return n;
  }).then(libre, function (e) { libre(); throw e; });
}

function archiverDemandeActive() {
  var d = getDemandeById(G.activeId); if (!d) return;
  if (!_clePrivee) { ouvrirModalCle(); return; }
  var b = ge('sp-archiver'); if (b) { b.disabled = true; b.textContent = 'Archivage…'; }
  // Clic : on (re)demande l'accès au dossier V:\ si le navigateur l'a oublié
  chargerDossierV().then(function (h) {
    if (!h) { choisirDossierV(); var e0 = new Error('choisissez d\'abord le dossier ' + V_ROOT_LABEL); e0.name = 'Choix'; throw e0; }
    return h.queryPermission({ mode: 'readwrite' }).then(function (p) {
      return p === 'granted' ? p : h.requestPermission({ mode: 'readwrite' });
    });
  }).then(function (etat) {
    if (etat !== 'granted') throw new Error('accès au dossier ' + V_ROOT_LABEL + ' refusé');
    return archiverDemande(d);
  }).catch(function (e) {
    if (e && e.name === 'Choix') return;
    console.warn('Archivage:', e);
    toast('❌ Archivage impossible : ' + (e.message || 'erreur'));
  }).then(function () { setTimeout(rafraichirSuiviSiOuvert, 300); });
}

function archiverTout() {
  if (!_clePrivee) { ouvrirModalCle(); toast('Déverrouillez d\'abord les documents.'); return; }
  var liste = (G.demandes || []).filter(function (d) { return docsDansLeCloud(d).length; });
  if (!liste.length) { toast('Rien à archiver.'); return; }
  if (!fsSupporte()) { toast('⚠ Utilisez Chrome ou Edge pour archiver.'); return; }
  // Appelé depuis le clic : on peut (re)demander l'accès au dossier V:\ ici même
  chargerDossierV().then(function (h) {
    if (!h) { choisirDossierV(); return 'choix'; }
    return h.queryPermission({ mode: 'readwrite' }).then(function (p) {
      return p === 'granted' ? p : h.requestPermission({ mode: 'readwrite' });
    });
  }).then(function (etat) {
    if (etat === 'choix') return;
    if (etat !== 'granted') { toast('⚠ Accès au dossier ' + V_ROOT_LABEL + ' refusé : cliquez sur « Autoriser » quand le navigateur le demande.', 7000); return; }
    var total = 0, i = 0, erreurs = [];
    return liste.reduce(function (p, d) {
      return p.then(function () {
        i++; toast('Archivage ' + i + ' / ' + liste.length + '…');
        return archiverDemande(d, true).then(function (n) { total += n; }).catch(function (e) {
          console.warn('Archivage', refDemande(d), e);
          erreurs.push(refDemande(d) + ' : ' + ((e && (e.message || e.name)) || 'erreur'));
        });
      });
    }, Promise.resolve()).then(function () {
      if (erreurs.length) {
        toast('⚠ ' + total + ' document(s) archivé(s), ' + erreurs.length + ' demande(s) en échec', 8000);
        alert('Archivage incomplet (' + total + ' document(s) archivé(s)).\n\n' + erreurs.slice(0, 8).join('\n'));
      } else toast('🗄 ' + total + ' document(s) archivé(s) sur ' + V_ROOT_LABEL);
      renderAlerteArchives();
    });
  }).catch(function (e) {
    console.warn('Tout archiver:', e);
    if (e && e.name === 'NotFoundError') { _vRoot = null; choisirDossierV(); return; }
    toast('❌ Archivage impossible : ' + ((e && e.message) || 'erreur'), 7000);
  });
}

// Bandeau : documents encore dans le cloud
function renderAlerteArchives() {
  setTimeout(archivageAuto, 0);
  renderJournalArchives();
  var b = ge('ccr-archive-banner'); if (!b) return;
  if (G.role !== 'team' || !depotActif() || (typeof espaceCommentaireTech === 'function' && espaceCommentaireTech())) { b.style.display = 'none'; return; }
  var dem = (G.demandes || []).filter(function (d) { return docsDansLeCloud(d).length; });
  if (!dem.length) { b.style.display = 'none'; return; }
  var nDocs = 0, vieux = 0, taille = 0;
  dem.forEach(function (d) {
    docsDansLeCloud(d).forEach(function (x) {
      nDocs++; taille += x.f.taille || 0;
      if (joursDepuis(x.f.t) >= CCR_ARCHIVE_ALERTE_JOURS) vieux++;
    });
  });
  var html = '📎 <strong>' + nDocs + ' document' + (nDocs > 1 ? 's' : '') + '</strong> reçu' + (nDocs > 1 ? 's' : '') + ' (' + dem.length + ' demande' + (dem.length > 1 ? 's' : '') + ', ' + tailleLisible(taille) + ') à archiver sur ' + esc(V_ROOT_LABEL)
    + (vieux ? ' — <strong>' + vieux + '</strong> depuis plus de ' + CCR_ARCHIVE_ALERTE_JOURS + ' jours' : '')
    + ' <button type="button" onclick="archiverTout()" style="margin-left:8px;background:#fff;color:#2C5AA0;border:none;border-radius:6px;padding:4px 10px;font-weight:700;cursor:pointer">' + (_clePrivee ? '🗄 Tout archiver' : '🔑 Déverrouiller') + '</button>'
    + (_clePrivee ? '' : '<div style="font-size:11.5px;margin-top:3px">Une fois la clé déverrouillée (et le dossier V:\\ autorisé), les documents s\'enregistrent <b>automatiquement</b> dans le dossier du site.</div>');
  // Détail : quelle demande (référence, site, OR, châssis) — les plus anciennes d'abord
  dem.sort(function (a, b2) { return tsCreation(a) - tsCreation(b2); });
  var MAX = 6;
  html += '<div class="arch-liste">' + dem.slice(0, MAX).map(function (d) {
    var n = docsDansLeCloud(d).length;
    return '<div class="arch-ligne"><code>' + esc(refDemande(d)) + '</code> ' + esc(d.site || '')
      + ' — OR <strong>' + esc(d.or || '—') + '</strong> — châssis <strong>' + esc(d.chassis || '—') + '</strong>'
      + ' — ' + n + ' doc' + (n > 1 ? 's' : '')
      + ' <button type="button" onclick="ouvrirDemandeArchive(\'' + esc(String(d.id)) + '\')">Ouvrir</button></div>';
  }).join('')
    + (dem.length > MAX ? '<div class="arch-ligne">… et ' + (dem.length - MAX) + ' autre(s) : onglet Demandes → CCR (badge 📎 ☁)</div>' : '')
    + '</div>';
  if (b._html !== html) { b.innerHTML = html; b._html = html; }
  b.style.display = 'block';
}

// ═══════════════════════════════════════════════════════════════════
// ARCHIVAGE AUTOMATIQUE
// TeamGarantie connecté + clé déverrouillée + accès au dossier V:\ autorisé :
// chaque document reçu est enregistré tout seul dans le dossier du site
// (<KVPS>-Demandes CCR <site>\<châssis>) puis retiré du cloud.
// Un bandeau vert « Documents enregistrés » liste ce qui a été fait.
// ═══════════════════════════════════════════════════════════════════
var _autoArchEnCours = false, _autoArchRelance = false, _autoArchEchec = {};
function journalCle() { return 'gea_archauto_' + (G.test ? 'test' : 'prod'); }
function journalLire() {
  try { return JSON.parse(localStorage.getItem(journalCle()) || '[]'); } catch (e) { return []; }
}
function journalAjouter(x) {
  var l = journalLire(), lim = Date.now() - 7 * 864e5;
  l.unshift(x);
  l = l.filter(function (y) { return y.t >= lim; }).slice(0, 60);
  try { localStorage.setItem(journalCle(), JSON.stringify(l)); } catch (e) {}
  try { localStorage.removeItem(journalCle() + '_vu'); } catch (e) {}
}
function archivageAuto() {
  if (G.role !== 'team' || !_clePrivee || typeof depotActif !== 'function' || !depotActif() || !fsSupporte()) return;
  if (_autoArchEnCours) { _autoArchRelance = true; return; }
  var liste = (G.demandes || []).filter(function (d) {
    return docsDansLeCloud(d).length && !(Date.now() - (_autoArchEchec[d.id] || 0) < 10 * 60000);
  });
  if (!liste.length) return;
  _autoArchEnCours = true;
  var change = false;
  function fin() {
    _autoArchEnCours = false;
    if (change) renderAlerteArchives();   // bandeau bleu à jour + bandeau vert (seulement si quelque chose a changé)
    if (_autoArchRelance) { _autoArchRelance = false; setTimeout(archivageAuto, 1500); }
  }
  etatAccesV().then(function (etat) {
    if (etat !== 'granted') return;
    return liste.reduce(function (p, d) {
      return p.then(function () {
        return archiverDemande(d, true, true).then(function (n) {
          if (!n) return;
          change = true;
          journalAjouter({ t: Date.now(), n: n, ref: refDemande(d), site: d.site || '', or: String(d.or || ''), ch: cheminAffiche(d), id: String(d.id) });
          toast('🗄 ' + n + ' document' + (n > 1 ? 's' : '') + ' enregistré' + (n > 1 ? 's' : '') + ' automatiquement — '
            + refDemande(d) + ' · ' + (d.site || '') + ' · OR ' + (d.or || '—'), 6000);
        }).catch(function (e) { change = true; _autoArchEchec[d.id] = Date.now(); console.warn('Archivage auto', refDemande(d), e); });
      });
    }, Promise.resolve());
  }).then(fin, fin);
}
// Bandeau vert : documents enregistrés automatiquement aujourd'hui
function renderJournalArchives() {
  var ref = ge('ccr-archive-banner'); if (!ref) return;
  var b = ge('ccr-archauto');
  if (!b) { b = document.createElement('div'); b.id = 'ccr-archauto'; b.className = 'archauto'; ref.parentNode.insertBefore(b, ref.nextSibling); }
  var debut = new Date(); debut.setHours(0, 0, 0, 0);
  var l = journalLire().filter(function (x) { return x.t >= debut.getTime(); });
  var vu = 0; try { vu = +localStorage.getItem(journalCle() + '_vu') || 0; } catch (e) {}
  if (G.role !== 'team' || !l.length || (typeof espaceCommentaireTech === 'function' && espaceCommentaireTech()) || vu >= l[0].t) {
    b.style.display = 'none'; return;
  }
  var total = l.reduce(function (s, x) { return s + x.n; }, 0);
  var hh = function (t) { var d = new Date(t); return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); };
  b.innerHTML = '✔ <strong>Documents enregistrés automatiquement aujourd\'hui : ' + total + '</strong> (' + l.length + ' demande' + (l.length > 1 ? 's' : '') + ')'
    + ' <button type="button" class="archauto-x" onclick="journalVu()" title="Masquer (réapparaît au prochain enregistrement)">✕</button>'
    + '<div class="arch-liste">' + l.slice(0, 6).map(function (x) {
      return '<div class="arch-ligne">' + hh(x.t) + ' — <code>' + esc(x.ref) + '</code> ' + esc(x.site)
        + ' — OR <strong>' + esc(x.or || '—') + '</strong> — ' + x.n + ' doc' + (x.n > 1 ? 's' : '')
        + ' → <span class="archauto-ch">' + esc(x.ch) + '</span>'
        + ' <button type="button" onclick="ouvrirDemandeArchive(\'' + esc(x.id) + '\')">Ouvrir</button></div>';
    }).join('') + (l.length > 6 ? '<div class="arch-ligne">… et ' + (l.length - 6) + ' autre(s)</div>' : '') + '</div>';
  b.style.display = 'block';
}
function journalVu() {
  var l = journalLire();
  try { localStorage.setItem(journalCle() + '_vu', String(l.length ? l[0].t : Date.now())); } catch (e) {}
  renderJournalArchives();
}

// Bouton « Ouvrir » du bandeau : affiche la demande dans le panneau de validation
function ouvrirDemandeArchive(id) {
  if (typeof setHistoType === 'function' && G.histoType !== 'CCR') setHistoType('CCR');
  openSP(id);
}

// Badge du tableau : 📎 nombre de documents, ☁ = encore à archiver
function badgeDocs(d) {
  if (d.type !== 'CCR' || !d.docs) return '';
  var n = Object.keys(d.docs).length; if (!n) return '';
  var cloud = docsDansLeCloud(d).length;
  return ' <span title="' + n + ' document(s)' + (cloud ? ', dont ' + cloud + ' à archiver' : '') + '" style="display:inline-block;margin-top:4px;padding:2px 7px;border-radius:6px;font-size:10.5px;font-weight:700;'
    + (cloud ? 'background:#EAF1FB;color:#2C5AA0;border:1px solid #B8CCE8' : 'background:#EEF2F3;color:#5B6B70;border:1px solid #D5DEE0') + '">📎 ' + n + (cloud ? ' ☁' : '') + '</span>';
}

// Suppression d'une demande : effacer aussi ses documents du cloud
function supprimerPiecesDemande(d) {
  var r = piecesRef(d);
  return r ? r.remove().catch(function (e) { console.warn('Suppression pièces:', e); }) : Promise.resolve();
}

// Fermer la fenêtre « Demande envoyée » (✕, clic à côté, Échap) — pas pendant l'envoi des documents
function fermerSucces() {
  if (_envoiEnCours > 0) { toast('⏳ Envoi des documents en cours, patientez…'); return; }
  nouvelleDemande();
}
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  var o = ge('success-overlay');
  if (o && o.classList.contains('open')) fermerSucces();
});
console.info('[CCR] Dépôt chiffré ' + (depotActif() ? 'ACTIF' : 'INACTIF') + (G.test ? ' (mode test)' : '')
  + (typeof CCR_CLE_PUBLIQUE !== 'undefined' && CCR_CLE_PUBLIQUE ? '' : ' — aucune clé publique') + (CCR_CRYPTO.dispo() ? '' : ' — chiffrement indisponible'));
