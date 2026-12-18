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
// Clé TeamGarantie (empreinte 0F3BC8AE), utilisée en test et en production.
// La clé privée et sa phrase secrète restent chez la TeamGarantie (jamais en ligne).
var CCR_CLE_PUBLIQUE = "{\"kty\":\"RSA\",\"n\":\"zieTcbkOEwLWBQn4IHKYBBUGGPosvkN0lsQIUucc_US0tXiuJGv5mM8jXpV8nWyr6Cs8JEwL9XCfRSO6rL2qDplkDDjTBnZITMJc9PCHW4ItvLJw9oTINc1ItuEgcO4Yc39XnIYm5__NmAePPPNLOgvpxpWdLefOw_y2F9f7KqmLNv_puPFHiu_QTPrYFXxP3qSbVy9IhF9sev1qD9lbbvj3flS7on_KHKyDrO4EgTjEsA9cs40-zF8SGx2Flj39FARxhhp5cjE2XU1Yc9krKcK-ZVNtvxDxpY_XrVtGz9RWDKQIqmMtcaSdlXuHPt0-U0dd4OvIp-2b2Vghp6nRfz8xz3znkGqcmj1YSRmpv1JQPviYN-KK_HJEHRNGcbQq4go8eJH7BXWUbxrzNS6IuQQrsg-uTQKf8RCi8LPfvRm2yxobsydUzl-fX0zKPTx-rLjzDKwBGlLUio6iRLONF9h6i6WtnVbVoGyx3yDJvK4WTvGLlr9uY6nwDvDcwXjj\",\"e\":\"AQAB\",\"alg\":\"RSA-OAEP-256\"}";
