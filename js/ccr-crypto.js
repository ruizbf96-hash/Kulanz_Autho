'use strict';
// ═══════════════════════════════════════════════════════════════════
// CHIFFREMENT DES DOCUMENTS CCR (option B) — Web Crypto, dans le navigateur
//
//  • Chaque fichier est chiffré avec une clé AES-256-GCM tirée au hasard.
//  • Cette clé est elle-même chiffrée avec la CLÉ PUBLIQUE TeamGarantie
//    (RSA-OAEP 3072 / SHA-256). La clé publique n'est pas un secret.
//  • Seule la CLÉ PRIVÉE TeamGarantie permet de relire les fichiers.
//    Elle est stockée dans un fichier (cle-privee-ccr.json) protégé par
//    une phrase secrète (PBKDF2-SHA256 600 000 itérations + AES-GCM),
//    à ranger sur V:\ — jamais sur Internet, jamais dans ce dépôt.
// ═══════════════════════════════════════════════════════════════════

var CCR_CRYPTO = (function () {
  var subtle = (window.crypto && window.crypto.subtle) || null;
  var RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
  var PBKDF2_ITER = 600000;
  var enc = new TextEncoder(), dec = new TextDecoder();

  function dispo() { return !!subtle; }

  // ── Base64 (par blocs, pour les gros fichiers) ──
  function versB64(buf) {
    var u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    var s = '', B = 0x8000;
    for (var i = 0; i < u.length; i += B) s += String.fromCharCode.apply(null, u.subarray(i, i + B));
    return btoa(s);
  }
  function depuisB64(b64) {
    var s = atob(b64), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function alea(n) { return crypto.getRandomValues(new Uint8Array(n)); }

  // ── Clé publique (texte JSON / JWK) ──
  var _pubCache = null, _pubTxt = null;
  function clePublique(jwk) {
    var txt = typeof jwk === 'string' ? jwk : JSON.stringify(jwk);
    if (_pubCache && _pubTxt === txt) return Promise.resolve(_pubCache);
    var obj = typeof jwk === 'string' ? JSON.parse(jwk) : jwk;
    return subtle.importKey('jwk', obj, RSA, false, ['encrypt']).then(function (k) { _pubCache = k; _pubTxt = txt; return k; });
  }
  function empreinte(jwk) { // 8 caractères pour vérifier visuellement qu'on a la bonne clé
    var obj = typeof jwk === 'string' ? JSON.parse(jwk) : jwk;
    return subtle.digest('SHA-256', enc.encode(obj.n || '')).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h).slice(0, 4), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').toUpperCase();
    });
  }

  // ── Chiffrement d'un fichier ──
  // Retourne { wk, ivn, nc, iv, data:Uint8Array }  (wk = clé AES chiffrée RSA)
  function chiffrerFichier(file, jwkPublique) {
    var cleAES, pub;
    return clePublique(jwkPublique).then(function (p) {
      pub = p;
      return subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    }).then(function (k) {
      cleAES = k;
      return Promise.all([subtle.exportKey('raw', k), file.arrayBuffer()]);
    }).then(function (r) {
      var iv = alea(12), ivn = alea(12);
      return Promise.all([
        subtle.encrypt(RSA, pub, r[0]),
        subtle.encrypt({ name: 'AES-GCM', iv: ivn }, cleAES, enc.encode(file.name || 'document')),
        subtle.encrypt({ name: 'AES-GCM', iv: iv }, cleAES, r[1])
      ]).then(function (c) {
        return { wk: versB64(c[0]), ivn: versB64(ivn), nc: versB64(c[1]), iv: versB64(iv), data: new Uint8Array(c[2]) };
      });
    });
  }

  // ── Déchiffrement ──
  function cleFichier(clePrivee, wk) {
    return subtle.decrypt(RSA, clePrivee, depuisB64(wk)).then(function (raw) {
      return subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
    });
  }
  function dechiffrerTexte(cle, ivB64, cB64) {
    return subtle.decrypt({ name: 'AES-GCM', iv: depuisB64(ivB64) }, cle, depuisB64(cB64)).then(function (b) { return dec.decode(b); });
  }
  function chiffrerTexte(cle, txt) {
    var iv = alea(12);
    return subtle.encrypt({ name: 'AES-GCM', iv: iv }, cle, enc.encode(txt)).then(function (c) { return { iv: versB64(iv), c: versB64(c) }; });
  }
  function dechiffrerDonnees(cle, ivB64, data) {
    return subtle.decrypt({ name: 'AES-GCM', iv: depuisB64(ivB64) }, cle, data);
  }

  // ── Paire de clés TeamGarantie ──
  function deriver(phrase, sel) {
    return subtle.importKey('raw', enc.encode(phrase), 'PBKDF2', false, ['deriveKey']).then(function (m) {
      return subtle.deriveKey({ name: 'PBKDF2', salt: sel, iterations: PBKDF2_ITER, hash: 'SHA-256' }, m,
        { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }

  // → { fichier: objet JSON à enregistrer, publique: JWK }
  function genererPaire(phrase) {
    var paire, jwkPub;
    return subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt'])
      .then(function (p) {
        paire = p;
        return Promise.all([subtle.exportKey('jwk', p.publicKey), subtle.exportKey('pkcs8', p.privateKey)]);
      }).then(function (r) {
        jwkPub = { kty: r[0].kty, n: r[0].n, e: r[0].e, alg: r[0].alg };
        var sel = alea(16), iv = alea(12);
        return deriver(phrase, sel).then(function (k) {
          return subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, r[1]);
        }).then(function (c) {
          return {
            fichier: {
              type: 'gea-ccr-cle-privee', v: 1, cree_le: new Date().toISOString(),
              kdf: 'PBKDF2-SHA256', iter: PBKDF2_ITER, sel: versB64(sel), iv: versB64(iv), cle: versB64(c), publique: jwkPub
            },
            publique: jwkPub
          };
        });
      });
  }

  // fichier (objet ou texte JSON) + phrase → CryptoKey privée NON exportable
  function ouvrirClePrivee(fichier, phrase) {
    var f = typeof fichier === 'string' ? JSON.parse(fichier) : fichier;
    if (!f || f.type !== 'gea-ccr-cle-privee') return Promise.reject(new Error('format'));
    return deriver(phrase, depuisB64(f.sel)).then(function (k) {
      return subtle.decrypt({ name: 'AES-GCM', iv: depuisB64(f.iv) }, k, depuisB64(f.cle));
    }).then(function (pkcs8) {
      return subtle.importKey('pkcs8', pkcs8, RSA, false, ['decrypt']);
    }, function () { throw new Error('phrase'); });
  }

  return {
    dispo: dispo, versB64: versB64, depuisB64: depuisB64, empreinte: empreinte,
    chiffrerFichier: chiffrerFichier, cleFichier: cleFichier, dechiffrerTexte: dechiffrerTexte,
    chiffrerTexte: chiffrerTexte, dechiffrerDonnees: dechiffrerDonnees,
    genererPaire: genererPaire, ouvrirClePrivee: ouvrirClePrivee
  };
})();
