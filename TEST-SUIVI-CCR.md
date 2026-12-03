# 🧪 Tester le suivi CCR (option A) avant la mise en ligne

## Ce qui change

| Problème | Nouveauté |
|---|---|
| Les documents arrivent par mail, sans lien avec la demande | Chaque demande CCR a une **référence** (ex. `CCR-261203-K7Q`) dans l'objet de **tous** les mails. Dans le panneau de la demande, la TeamGarantie **glisse les pièces jointes** du mail : elles sont enregistrées dans `V:\<dossier CCR>\<année>\<réf>_<site>_OR<n>_<châssis>\`. |
| Le statut reste « Demande envoyée » après réception des docs | Déposer des documents passe **automatiquement** la demande en « Documentation reçue » et attribue le responsable (si vide). |
| La réponse part d'Outlook, le statut n'est pas mis à jour | **Alertes** : bandeau « X demandes CCR sans mise à jour depuis plus de 3 jours », badge ⏰ par ligne (orange ≥ 3 j, rouge ≥ 7 j), filtres « ⏰ En retard » et « 👤 Mes demandes ». La référence est rappelée dans le mail de réponse. |
| Pas de traçabilité | **Historique** daté dans chaque demande : qui a fait quoi, quand. |

Aucun document n'est envoyé sur Internet : Firebase ne reçoit que le **nom** des fichiers et le chemin.
Les seuils (3 et 7 jours) se règlent en haut de `js/ccr-suivi.js`.

## Mode test

Ajoutez **`?test=1`** à l'adresse du site (ou servez-le depuis un dossier `/test/`) :
- bandeau jaune « MODE TEST » ;
- les demandes sont enregistrées dans **`demandes_test`**, jamais dans les vraies demandes ;
- les objets de mail commencent par **`[TEST]`** ;
- aucune notification Web3Forms n'est envoyée.

⚠ Si vos règles Firebase sont verrouillées (voir `SECURITE-FIREBASE.md`), ajoutez dans les règles
un bloc **`demandes_test`** identique au bloc `demandes`, sinon le mode test affichera « hors ligne ».
Si vos règles listent les champs autorisés, ajoutez aussi : `ref`, `maj_le`, `historique`, `docs`, `dossier_docs`.

## Navigateur

Le dépôt sur V:\ fonctionne avec **Edge** ou **Chrome** (pas Firefox).
La première fois : bouton **« Choisir le dossier CCR sur V:\ »** → sélectionner par ex. `V:\CCR`.
Ensuite, à chaque nouvelle session, un clic sur **« Autoriser l'accès »** (sécurité du navigateur).

## Liste de tests

1. [ ] Usager : créer une demande CCR → l'objet du mail commence par `[TEST] [CCR-…]`.
2. [ ] Usager : bandeau « Documentation à envoyer » → l'objet du mail contient la référence.
3. [ ] TeamGarantie : onglet Demandes → CCR : la référence apparaît sous la date, badge ⏰.
4. [ ] Ouvrir la demande → « Choisir le dossier CCR sur V:\ » → choisir un dossier de test sur V:.
5. [ ] Glisser une pièce jointe **directement depuis Outlook** dans la zone → fichier présent dans l'Explorateur, statut « Documentation reçue », ligne dans l'historique.
6. [ ] Cliquer sur un document de la liste → il s'ouvre dans un onglet.
7. [ ] Déposer deux fois le même nom → le second devient `nom (2).pdf` (rien n'est écrasé).
8. [ ] 📋 Copier le chemin → coller dans l'Explorateur Windows → le dossier s'ouvre.
9. [ ] Passer en « Complément requis » → le mail de réponse contient la référence ; l'historique est mis à jour.
10. [ ] Fermer / rouvrir le navigateur → « Autoriser l'accès » puis dépôt OK sans rechoisir le dossier.
11. [ ] Un collègue TeamGarantie sur un autre poste voit les documents déposés et peut les ouvrir.
12. [ ] Bandeau d'alerte : modifier les seuils dans `js/ccr-suivi.js` (ex. 0 jour) pour le voir apparaître.
