# Versions publiées (test, puis production depuis la 2.8)

Depuis la 2.8.1, le site de test est à l'adresse `/test/` (l'ancien `/test2/` a été renommé).

Chaque mise en ligne sur test2 reçoit un numéro (affiché dans l'en-tête du site
et en bas de l'écran d'accueil de l'app). Le tableau garde, pour chaque version,
le commit exact de `main` (état publié de test2) et celui de `ccr-suivi-option-b`
(sources du site).

| Version | Date       | Commit `main` | Commit sources | Contenu principal |
|---------|------------|---------------|----------------|-------------------|
| 2.9.5   | 22/12/2026 | `6bc326b` | — | Demandes / Historique : bandeau « X affichées sur Y — masquées par … » + bouton Tout afficher ; recherche non pré-remplie par le navigateur |
| 2.9.6   | 30/12/2026 | `fe76c3c` | — | Archivage V:\ : « Tout archiver » / « Archiver » redemandent l'accès au dossier oublié par le navigateur, échecs affichés par demande ; compteur N° OR à jour en modification ; reprise feuille vierge 29/12 |
| 2.9.7   | 30/12/2026 | `3e5ff1a` | — | Bandeaux d'archivage (CCR et vidéos/photos) redessinés en boucle quand l'accès V:\ est à redemander : boutons Tout archiver / Ouvrir inutilisables — corrigé |
| 2.9.8   | 30/12/2026 | `accff6d` | — | Mails de notification (nouvelle demande, documents déposés) : intitulés et texte en français (en-tête Web3Forms inchangé) |
| 2.9.4   | 22/12/2026 | `bbac524` | — | DCS Net : N° OR et conseiller en bleu clair de nouveau lus, site reconnu d'après le code DCS (KVPS rempli, alerte pour un usager si autre site) |
| 2.9.3   | 22/12/2026 | `4648511` | — | DG IDEAL : recherche par n° TPI, référence pièce ou fonction assistée (publiée depuis une autre session) |
| 2.9.2   | 21/12/2026 | `7977834` | `ef3aa03` | Onglet Atelier-Tech ; dossiers V:\GARANTIE\Demandes CCR et Vidéos-Photos guidés et contrôlés ; archivage automatique CCR + vidéos avec bandeaux verts ; verrou anti-doublon (2.9.1 incluse) |
| 2.9.0   | 21/12/2026 | `a4227ac` | `d93307e` | Mise à jour automatique du site (accueil / retour à l'accueil, jamais pendant une saisie), vérification toutes les 10 min et au retour sur l'onglet |
| app 3.0 | 21/12/2026 | `1df7e15` | — | App atelier renommée ComTech : design bleu pétrole, logo check-list + voiture, accueil en tuiles ; boutons vidéo jamais cachés par les messages ou le bandeau de mise à jour |
| app 2.9.2 | 19/12/2026 | `b71adf3` | — | App atelier : reprise de dossier en une requête, connexion Firebase réutilisée (plus de blocage « aucun dossier ») |
| 2.8.9   | 18/12/2026 | `0ceac29` | `2971832` | TPI : choix « Les deux » (mise à jour + réparation) — site, app 2.9.1, fiche, feuille A4 |
| 2.8.8   | 18/12/2026 | `0748286` | `13a1407` | Liste Commentaires tech : châssis + technicien à droite, châssis en majuscules ; saisie châssis en majuscules (site + app) ; app atelier 2.9 : vidéos revues 14 jours sur le téléphone |
| 2.8.7   | 18/12/2026 | `31eefe7` | `e2938d8` | Brouillon Commentaire tech enregistré automatiquement ; fenêtre clé au-dessus de la fiche ; archives vidéos par n° d'OR ; couleurs Kulanz / CCR vs Commentaires tech (2.8.6 incluse) |
| 2.8.5   | 18/12/2026 | `d39db82` | `4039281` | « Remplir depuis DCS Net » indiqué comme facultatif (bouton, fenêtre, guide, fiche CCS) |
| 2.8.4   | 18/12/2026 | `50f5fc2` | `e10ca38` | « outil GBS 1971 » renommé « outil d'aide à la décision » (formulaire CCS, guide, fiche CCS) |
| 2.8.3   | 18/12/2026 | `50aee4a` | `e318af4` | Lecture DCS Net : plainte client = libellé de l'intervention (icônes OR / FAC), complété par le texte du tableau |
| 2.8.2   | 18/12/2026 | `1d39827` | `e75111a` | Lecture DCS Net : texte bleu conservé (N° OR, conseiller, plainte), lecture conseiller / plainte plus tolérante ; aide « Un seul écran ? » ; fiches nouveautés PDF mises à jour |
| 2.8.1   | 18/12/2026 | `339701d` | `0488748` | Documents CCR : `V:\GARANTIE\Demandes CCR\<KVPS>-Demandes CCR <site>\<châssis>` ; vidéos / DG IDEAL : `V:\GARANTIE\Vidéos-Photos\<KVPS>-VIDEO-PHOTO <site>\<châssis>` ; ancien /test/ supprimé, /test2/ renommé /test/ |
| 2.8     | 18/12/2026 | `20244ca` | `0418687` | **Mise en production** (racine + app `/atelier/`) ; DG IDEAL obligatoire en Commentaire tech, facultatif en Kulanz/CCR ; nouvelles couleurs ; export GBS partout ; dossiers V:\ séparés test/production |
| 2.7     | 17/12/2026 | `21b9699` | `0fbd50b` | Code fabricant en partie Réparation ; nom des fichiers « OR - châssis - Plainte A - type - date » ; vidéo reçue visible dans la fiche ; tableau Commentaires tech par site |
| 2.6     | 17/12/2026 | `71c19f6` | `a302484` | Vidéos par code QR (app) + fiche DG IDEAL jointes, chiffrées, nommées automatiquement, archivées dans Vidéos-Photos |
| 2.5     | 17/12/2026 | `9f5bebb` | `815c6dd` | Numéro de version + mise à jour en un clic ; plaintes A/B/C ; note ServiceCam ; essai vidéo 30 s (sans envoi) ; code fabricant 3 caractères |
| avant 2.5 | 17/12/2026 | `2d5a1ff` | — | test2 juste avant l'ajout des numéros de version |

## Revenir à une version précédente

1. Republier sur test2 le contenu du commit voulu (`git checkout <commit main> -- test2`),
   en gardant la clé TEST et `js/version.json` à jour.
2. Mettre dans `js/version.json` le numéro de la version remise en ligne.
3. Les postes et les téléphones voient alors « Version publiée : vX.Y » et
   proposent « Mettre à jour » (cela fonctionne aussi pour un retour en arrière).
