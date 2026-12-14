# MwanaSchool — application Android (Flutter)

Application des **parents** : connexion par e-mail ou téléphone, mot de passe oublié,
plusieurs enfants (boutons en haut pour passer de l'un à l'autre), bulletin, moyenne,
frais payés à la banque (enregistrés par l'école), reçus, présences, conduite, horaires, devoirs, messages,
annonces, calendrier, notifications.

## Démarrage
1. Installer Flutter (3.24 ou plus récent) et Android Studio.
2. Double-cliquer `preparer_android.bat` (une seule fois).
3. Lancer le serveur Python (`lancer.bat` à la racine du projet).
4. `flutter run` (émulateur : le serveur est joint par http://10.0.2.2:5000).
   Sur un vrai téléphone : roue dentée de l'écran de connexion → http://IP-DU-PC:5000
5. APK : `flutter build apk --release` → build/app/outputs/flutter-apk/app-release.apk

## Organisation
```
lib/
  main.dart              démarrage
  config.dart            adresse du serveur par défaut
  theme.dart             couleurs
  services/              api.dart (appels HTTP), enfants.dart (enfant choisi), format.dart
  widgets/               composants réutilisables, graphique
  ecrans/auth/           connexion, inscription, mot de passe oublié
  ecrans/accueil.dart    espace de l'enfant (tuiles, alertes, menu, barre du bas)
  ecrans/pages/          bulletin, évolution, paiements, vie scolaire, messages…
```
