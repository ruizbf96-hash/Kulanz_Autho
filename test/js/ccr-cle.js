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
// Clé de TEST (empreinte 2DCCC488) — clé privée sur V:\GARANTIE\CCR_TEST
var CCR_CLE_PUBLIQUE = "{\"kty\":\"RSA\",\"n\":\"uMLg4ARXkLsCzycHDHIHdpWFKAtDaVu6ZnSF7ZvmE40jodev90Pc_QcOsWrfKSPvzAvFDaAOtfI7I2QoQUW3RkrFknOdJFssoBu4tNhG0jvS44BI2PNXLspHjqCIskAyxKGA_ZHM9AT8nDXXtO5qA5C6nM93u-TVglwyVAbBY0AqANBmxWz3vhaHA7zNMO9uIC7oq9jn5C_Do4FB2kBjAIZH1RDHnteCpfzJXyvYLFkeNrNbBlPSBfSYHIybC2iOAQ3IQwFZhsuN09uzAB3cZ9WYxk7jkVgXJDJ9DXWEGCrjkbeBBZLDGyu0qwDpFv11amXn5ERevt2Yg6c43aQrMDEHPCfylOKK6cj9DqRWeCG8jeVRkXgLUZIF8EoQNobDm0KuRNbS5oA6kpQTlgdavdTPyUXZhYtwPR7ptcZK8sK6NKGluy6DunBEh7SeAIk4wDpInRrkZ3KE0rZVLPc-k-dicCpKh6-qOYGnz9dTHt1J2Y1PD2TWbs1mLwJW2wEn\",\"e\":\"AQAB\",\"alg\":\"RSA-OAEP-256\"}";
