# 🧪 Tester le suivi CCR (option A) avant la mise en ligne

## Ce qui change

| Problème | Nouveauté |
|---|---|
| Les documents arrivent par mail, sans lien avec la demande | Chaque demande CCR a une **référence** (ex. `CCR-261203-K7Q`) dans l'objet de **tous** les mails. Dans le panneau de la demande, la TeamGarantie **glisse les pièces jointes** du mail : elles sont enregistrées dans `V:\GARANTIE\CCR\<site>\<année>\<réf>_OR<n>_<châssis>\` (un dossier par site : `Audi Hoenheim`, `VW Bischheim`… créé automatiquement ; correspondance dans `CCR_DOSSIER_SITE`, en haut de `js/ccr-suivi.js`). |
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

---

# 🔒 Option B — dépôt chiffré des documents par l'usager

## Principe

- L'usager **joint ses documents directement dans la demande CCR** (section « 📎 Documents justificatifs »),
  ou plus tard depuis le bandeau « Documentation à envoyer » (y compris après un « Complément requis »).
  Le PDF de la demande est ajouté automatiquement. **Plus aucun e-mail n'est nécessaire.**
- Les fichiers **et leurs noms** sont **chiffrés dans le navigateur de l'usager** avant l'envoi
  (AES-256 + clé publique RSA de la TeamGarantie). Firebase ne stocke que des données illisibles.
- Le statut passe **automatiquement** à « Documentation reçue » ; la TeamGarantie reçoit une
  notification (référence, site, OR, nombre de documents — aucune donnée client).
- La TeamGarantie **déverrouille** les documents (fichier de clé sur V:\ + phrase secrète),
  les consulte, puis clique **« Archiver sur V:\ »** : les fichiers sont écrits en clair sur V:\
  et **effacés de Firebase**. Un bandeau rappelle les documents encore à archiver (« Tout archiver »).
- Les photos de plus de 1 Mo sont réduites (2000 px max). Limites : 10 Mo par fichier, 40 Mo par envoi.
- **Une zone par document** : 1 OR · 2 Devis · 3 Entretien · 4 Commentaire tech · 5 Autres documents (zone libre, facultatif).
  Chaque fichier est **renommé automatiquement** `KVPS-type-châssis` :
  `02154-OR123456-WVW….pdf`, `02154-Devis-WVW….pdf`, `02154-CommentaireTech-WVW….pdf`.
  **Entretien** : un fichier par entretien, sans limite (« ＋ Ajouter un entretien ») → `02154-Entretien1-…`,
  `02154-Entretien2-…` ; lors d'un ajout plus tard, la numérotation continue (Entretien4, Entretien5…).
  **Zone libre** : l'usager donne un nom court à chaque document → « photo du turbo » devient `02154-PhotoDuTurbo-WVW….jpg`
  (sans nom : `Photo` pour une image, `Autre` sinon).
  Le PDF de la demande devient `02154-DemandeCCR-WVW….pdf`. Les règles de nommage sont en haut de `js/ccr-depot.js`.
- La TeamGarantie voit dans chaque demande ce qui est reçu ou manquant (✔ OR ✔ Devis ✖ Entretien…) ;
  l'usager voit aussi ce qui manque à l'envoi et dans la fenêtre « Ajouter des documents ».

Tant que la clé publique n'est pas renseignée dans `js/ccr-cle.js`, le site garde l'ancien
fonctionnement (documents par e-mail). Rien ne change pour les usagers.

## Mise en place (une seule fois)

1. Ouvrir **`cle-ccr.html`** (même adresse que le site, ex. `…/test/cle-ccr.html`) avec Edge ou Chrome.
2. Choisir une **phrase secrète** (≥ 14 caractères) → le fichier **`cle-privee-ccr.json`** est téléchargé.
3. Déplacer ce fichier **à la racine du dossier CCR sur V:\** (celui choisi dans le site) — le site le
   trouve alors tout seul — et en garder une **copie de secours** hors de V:\.
4. Copier la **clé publique** affichée (ce n'est pas un secret) et l'envoyer à la personne qui gère le site,
   qui la colle dans `js/ccr-cle.js`.
5. Ne jamais mettre le fichier de clé dans GitHub, dans un mail ou sur Internet.
   La phrase secrète se transmet de vive voix.

⚠ Fichier de clé **ou** phrase secrète perdu = documents pas encore archivés illisibles.
Les documents déjà archivés sur V:\ restent lisibles.

## Règles Firebase à ajouter (si vos règles sont verrouillées)

À adapter à vos règles actuelles (Console Firebase → Realtime Database → Règles), pour `pieces`
**et** `pieces_test` :

```json
"pieces": {
  "$demande": {
    ".read":  "root.child('admins').child(auth.uid).exists()",
    ".write": "root.child('admins').child(auth.uid).exists()",
    "$fichier": {
      "m": { ".write": "auth != null && !data.exists()" },
      "c": { "$i": { ".write": "auth != null && !data.exists() && newData.isString() && newData.val().length <= 524288" } }
    }
  }
}
```

Les usagers peuvent seulement **ajouter** des morceaux chiffrés ; seuls les admins TeamGarantie
peuvent lire ou effacer. Dans `demandes`, l'usager doit pouvoir écrire `docs`, `historique` et `maj_le`
sur ses propres demandes. Si vos règles lui interdisent de changer le `statut`, les documents sont
quand même enregistrés : le statut sera mis à jour lors de l'archivage par la TeamGarantie.

Quota gratuit Firebase : 1 Go stocké, 10 Go téléchargés par mois → archivez régulièrement.

## Liste de tests (option B)

1. [ ] `cle-ccr.html` : créer la clé, vérifier la clé (mauvaise phrase refusée, bonne acceptée).
2. [ ] Usager : nouvelle demande CCR, un fichier dans chaque zone (dont une photo de téléphone) → noms affichés `KVPS-type-châssis` → écran
       « ✅ N document(s) transmis », aucun mail ouvert.
3. [ ] TeamGarantie : notification reçue ; bandeau bleu « documents à archiver » ; badge 📎 ☁ dans le tableau.
4. [ ] Ouvrir la demande → « 🔑 Déverrouiller » → la clé est trouvée sur V:\ → phrase secrète → les noms apparaissent.
5. [ ] Cliquer sur un document → il s'ouvre (PDF, photo).
6. [ ] « Archiver sur V:\ » → fichiers présents dans l'Explorateur ; badge 📎 sans ☁ ; bandeau disparu.
7. [ ] Passer en « Complément requis » → l'usager voit le bandeau avec le commentaire → « 📎 Ajouter les documents ».
8. [ ] Recharger la page TeamGarantie → la clé est redemandée (elle n'est jamais enregistrée).
9. [ ] Effacer une demande de test → ses documents disparaissent aussi du cloud.
10. [ ] Archiver une demande VW Bischheim et une Audi Hœnheim → fichiers dans `…\VW Bischheim\…` et `…\Audi Hoenheim\…`.
11. [ ] Bouton « ✅ Validée CCR » → saisir le N° d'accord et les % → « ✔ Confirmer » → statut, historique et mail contiennent l'accord.

---

# 📸 Remplir depuis DCS Net (lecture de capture, gratuite)

Bouton **« 📸 Remplir depuis DCS Net »** dans la section 1 du formulaire (Kulanz et CCR).
- Capture de la fenêtre DCS Net (bouton), ou **Windows + Maj + S** puis **Ctrl+V**, ou glisser une image.
- Lecture **dans le navigateur** (Tesseract.js, téléchargé une fois depuis cdn.jsdelivr.net) : rien n'est envoyé, pas de clé API.
- Champs remplis : châssis, N° OR, kilométrage, conseiller (CCS), plainte client, référence pièce, N° IQ.
  Le nom, l'adresse et le téléphone du client ne sont jamais repris. Fenêtre de vérification avant de remplir.
- Règles de lecture : `js/dcs-ocr.js` (fonction `dcsAnalyser`).

1. [ ] Ouvrir un OR dans DCS Net → « 📸 Remplir depuis DCS Net » → « Capturer la fenêtre » → choisir l'onglet DCS Net.
2. [ ] Vérifier chaque champ lu (surtout le châssis) → « ✔ Remplir le formulaire ».
3. [ ] OR long : ajouter une 2e capture → les lignes de pièces s'ajoutent.
