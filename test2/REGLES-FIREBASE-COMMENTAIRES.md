# Règles Firebase — commentaires techniciens

> **Mise à jour : utilisez le fichier complet `regles-firebase-completes.json`** (dans ce dossier).
> Il contient le bloc ci-dessous **et** resserre `demandes` / `demandes_test` aux comptes `@geauto.fr` :
> sans cela, activer la connexion anonyme ouvrirait la lecture et l'écriture des demandes à n'importe qui.
> Console Firebase → Realtime Database → Règles : remplacez tout par le contenu du fichier, puis **Publier**.
> La suppression d'un commentaire est réservée aux comptes TeamGarantie (liste d'e-mails, comme pour `pieces`).


## Ce qu'il faut faire, dans l'ordre

### 1. Activer la connexion anonyme

Console Firebase → **Authentication** → **Sign-in method** →
**Anonyme** → Activer.

Le technicien n'a pas de compte et n'en aura pas. Mais l'application
ouvre une session anonyme : Firebase lui délivre un jeton. La base
peut ainsi refuser toute écriture qui ne vient pas de l'application,
sans imposer de mot de passe à l'atelier.

Sans cette étape, l'envoi échoue et les dossiers restent en file
d'attente sur le téléphone.

Un compte anonyme n'a pas d'adresse e-mail. Il ne peut donc jamais
être pris pour un compte TeamGarantie : le code vérifie l'adresse.

### 2. Ajouter le nœud dans les règles

Realtime Database → **Règles**.

**N'effacez pas ce qui s'y trouve déjà.** Ajoutez seulement le bloc
`commentaires_tech_test` à l'intérieur de `"rules"`, à côté de
`demandes` et `demandes_test` :

```json
"commentaires_tech_test": {
  ".read": "auth != null",
  "$or": {
    ".write": "auth != null && (newData.exists() || root.child('admins').child(auth.uid).val() === true)",
    ".validate": "newData.hasChildren(['or','vin','technicien','envoyeLe'])",
    "or":          { ".validate": "newData.isString() && newData.val().length <= 20" },
    "vin":         { ".validate": "newData.isString() && newData.val().length <= 20" },
    "technicien":  { ".validate": "newData.isString() && newData.val().length <= 60" },
    "site":        { ".validate": "newData.isString() && newData.val().length <= 60" },
    "plainte":     { ".validate": "newData.isString() && newData.val().length <= 2000" },
    "tests":       { ".validate": "newData.isString() && newData.val().length <= 6000" },
    "travaux":     { ".validate": "newData.isString() && newData.val().length <= 6000" },
    "cause":       { ".validate": "newData.isString() && newData.val().length <= 2000" },
    "valeurs":     { ".validate": "newData.isString() && newData.val().length <= 2000" },
    "causes":      { ".validate": "newData.isString() && newData.val().length <= 2000" },
    "deposes":     { ".validate": "newData.isString() && newData.val().length <= 2000" },
    "codeFab":     { ".validate": "newData.isString() && newData.val().length <= 40" },
    "$autre":      { ".validate": true }
  }
}
```

### Ce que ces règles font

- **Lecture** : seulement pour un compte connecté. Un visiteur de
  passage ne lit rien.
- **Écriture** : seulement pour un compte connecté, et uniquement
  pour **créer ou remplacer** une fiche. `newData.exists()` interdit
  la suppression.
- **Suppression** : réservée aux **admins**, ceux que vous avez
  déclarés sous `/admins` avec leur UID, comme dans
  `SECURITE-FIREBASE.md`.
- **Longueurs bornées** : personne ne peut remplir la base avec un
  champ de plusieurs méga-octets.
- **Champs obligatoires** : une fiche sans OR, châssis, technicien
  ou date est refusée.

### 3. Pour la production, plus tard

Dupliquer le bloc sous le nom `commentaires_tech`, et dans l'app
atelier (`test2/atelier/index.html`) remplacer dans le bloc `FB` :

```
noeud: 'commentaires_tech_test'   →   noeud: 'commentaires_tech'
```

Côté site, rien à changer : la bascule entre les deux nœuds est
automatique hors du dossier test2.

### Limite connue, à traiter avant la production

La connexion anonyme autorise l'écriture à qui sait manier la clé
API, qui est publique. C'est acceptable sur un nœud de test ; ça ne
l'est pas pour des données clients en production.

Les deux sorties possibles :

1. **Compte atelier partagé** — un seul compte `atelier@geauto.fr`,
   enregistré une fois sur chaque téléphone. La règle devient
   `auth.token.email.endsWith('@geauto.fr')`. Simple, et le
   technicien ne saisit rien au quotidien.
2. **Un compte par technicien** — plus traçable, mais il faut créer
   et maintenir les comptes.

La première suffit largement pour l'usage visé.
