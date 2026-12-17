# Versions publiées (test2)

Chaque mise en ligne sur test2 reçoit un numéro (affiché dans l'en-tête du site
et en bas de l'écran d'accueil de l'app) et deux étiquettes git :

- `test2-vX.Y` sur la branche `main` : l'état exact de test2 publié ;
- `site-vX.Y` sur la branche `ccr-suivi-option-b` : les sources du site.

| Version | Date       | Contenu principal |
|---------|------------|-------------------|
| 2.5     | 17/12/2026 | Numéro de version + mise à jour en un clic ; plaintes A/B/C ; note ServiceCam ; essai vidéo 30 s (sans envoi) ; code fabricant 3 caractères |
| (avant) | 17/12/2026 | Étiquette `test2-avant-v2.5` : test2 juste avant l'ajout des numéros de version |

## Revenir à une version précédente

1. Republier sur test2 le contenu de l'étiquette voulue (`git checkout test2-vX.Y -- test2`),
   en gardant la clé TEST et `js/version.json` à jour.
2. Mettre dans `js/version.json` le numéro de la version remise en ligne.
3. Les postes et les téléphones voient alors « Version publiée : vX.Y » et
   proposent « Mettre à jour » (cela fonctionne aussi pour un retour en arrière).
