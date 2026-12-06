# Partage du foyer : mise en place (une seule fois, ~5 min)

CHEEFME synchronise **toutes les données du foyer** entre vos téléphones (stock, courses, menu de la semaine,
recettes perso, favoris et notes, profils, objectifs, consos, poids, réglages), grâce à une petite base
**Firebase Realtime Database** gratuite (offre « Spark », sans carte bancaire). Seuls les rappels de calendrier
restent propres à chaque téléphone. Aucune clé n'est mise dans le code publié : l'adresse de la base et le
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
        "donnees": { "$doc": { ".validate": "newData.hasChild('maj')" } },
        "sauvegardes": { "$jour": { ".validate": "newData.hasChild('maj') && newData.hasChild('d')" } },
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
⚙️ Réglages › **Partager avec le foyer** › **Créer le partage** › colle l'adresse › **Créer et inviter**.
Un QR code s'affiche.

## 3. Sur l'iPhone de l'autre personne
CHEEFME › ⚙️ Réglages › **Rejoindre un foyer** › **Scanner le QR code** (ou coller le code reçu par message).
Les données du foyer s'installent sur ce téléphone ; ce qu'il avait en plus (produits, articles, consos…) y est
ajouté sans doublons (même produit, même personne). Ensuite, tout ce que l'un fait apparaît chez l'autre en quelques secondes.

## Bon à savoir
- Hors ligne (au fond du magasin), la liste marche normalement ; les changements partent dès que le réseau revient.
- Si deux personnes modifient la même chose (le même produit, le même réglage) en même temps, la modification la plus récente gagne. Modifier deux choses différentes ne pose aucun problème.
- « Arrêter le partage » garde les données sur le téléphone mais ne les synchronise plus. « Tout effacer » arrête aussi le partage sans rien effacer chez l'autre.
- Garde le code d'invitation pour le foyer : qui l'a peut lire et modifier vos données CHEEFME.
- Tu avais collé les règles avant la v2.12 ? Recolle celles ci-dessus (nouvelle ligne `sauvegardes`) puis **Publier** :
  sans elle, le partage marche mais les copies quotidiennes sont refusées (l'appli te le signale dans Réglages › Mes données).
- Tu avais déjà collé les règles de la version « courses seules » ? Recolle celles ci-dessus (la ligne `courses` devient `donnees`) puis **Publier**.

## Sauvegarde automatique et réinstallation
- Avec le partage, tout est copié en ligne à chaque changement. En plus, l'appli garde une **copie complète par jour**
  (les 7 derniers jours) : Réglages › Mes données › **Revenir à une sauvegarde** si tu as tout effacé par erreur.
- Sur iPhone, supprimer le raccourci de l'écran d'accueil (ou le réinstaller pour changer d'icône) efface les données
  de ce téléphone. Pour tout récupérer : Réglages › **Rejoindre un foyer** avec ton **code de secours**
  (Réglages › Mes données › Garder mon code de secours, à mettre dans Notes), ou fais-toi réinviter par l'autre téléphone.
- Même seul, tu peux créer un partage : il sert alors de sauvegarde en ligne.
