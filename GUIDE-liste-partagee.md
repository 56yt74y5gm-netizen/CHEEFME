# Liste de courses partagée : mise en place (une seule fois, ~5 min)

CHEEFME synchronise **uniquement la liste de courses** entre deux téléphones, grâce à une petite base
**Firebase Realtime Database** gratuite (offre « Spark », sans carte bancaire). Le stock, les réglages et le
suivi restent sur chaque téléphone. Aucune clé n'est mise dans le code publié : l'adresse de la base et le
code du foyer passent d'un téléphone à l'autre par un QR code.

## 1. Créer la base (sur ordinateur, c'est plus confortable)
1. Va sur https://console.firebase.google.com et connecte-toi avec un compte Google.
2. **Créer un projet** › nom : `cheefme` › tu peux désactiver Google Analytics › **Créer**.
3. Menu de gauche **Créer › Realtime Database** (ou « Build › Realtime Database ») › **Créer une base de données**.
4. Emplacement : **Belgique (europe-west1)** › **Démarrer en mode verrouillé** › **Activer**.
5. Onglet **Règles** : remplace tout le texte par celui-ci, puis **Publier** :

```json
{
  "rules": {
    "foyers": {
      "$foyer": {
        ".read": "$foyer.length >= 20",
        ".write": "$foyer.length >= 20",
        "courses": { "$article": { ".validate": "newData.hasChild('maj')" } },
        "$autre": { ".validate": false }
      }
    }
  }
}
```

   Ces règles ferment toute la base, sauf un « foyer » dont on connaît le code (24 caractères tirés au hasard
   par l'appli, impossible à deviner). Personne ne peut lister les foyers.
6. Onglet **Données** : copie l'adresse affichée en haut, du type
   `https://cheefme-xxxx-default-rtdb.europe-west1.firebasedatabase.app`.

## 2. Dans CHEEFME, sur ton iPhone
⚙️ Réglages › **Liste de courses partagée** › **Créer la liste partagée** › colle l'adresse › **Créer et inviter**.
Un QR code s'affiche.

## 3. Sur l'iPhone de l'autre personne
CHEEFME › ⚙️ Réglages › **Rejoindre une liste** › **Scanner le QR code** (ou coller le code reçu par message).
Les deux listes sont fusionnées, puis tout ce que l'un ajoute, coche ou range apparaît chez l'autre en quelques secondes.

## Bon à savoir
- Hors ligne (au fond du magasin), la liste marche normalement ; les changements partent dès que le réseau revient.
- Si deux personnes modifient le même article en même temps, la modification la plus récente gagne.
- « Arrêter le partage » garde la liste sur le téléphone mais ne la synchronise plus. « Tout effacer » arrête aussi le partage sans vider la liste de l'autre.
- Garde le code d'invitation pour le foyer : qui l'a peut lire et modifier la liste de courses.
