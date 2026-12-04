'use strict';
// ═══════════════════════════════════════════════════════════════════
// CLÉ PUBLIQUE TEAMGARANTIE — dépôt chiffré des documents CCR
//
// Cette clé n'est PAS un secret : elle sert seulement à chiffrer.
// Elle est créée avec la page « cle-ccr.html » (TeamGarantie), qui
// enregistre aussi la CLÉ PRIVÉE dans un fichier à ranger sur V:\.
//
// Tant que la valeur est null, le dépôt chiffré est désactivé et
// l'ancien fonctionnement (documents par e-mail) reste en place.
// Pour l'activer : remplacez null par le texte affiché par cle-ccr.html.
// ═══════════════════════════════════════════════════════════════════
var CCR_CLE_PUBLIQUE = null;
