/// Réglages de l'application MwanaSchool Parents.
class Config {
  /// Adresse du serveur Python (backend).
  ///  • Émulateur Android  : http://10.0.2.2:5000  (10.0.2.2 = le PC qui fait tourner l'émulateur)
  ///  • Vrai téléphone      : http://ADRESSE-IP-DU-PC:5000  (ex. http://192.168.1.20:5000)
  ///  • Serveur en ligne    : https://api.votre-domaine.cd
  /// L'adresse peut aussi être changée dans l'application (roue dentée sur l'écran de connexion).
  static const String urlParDefaut = 'http://10.0.2.2:5000';

  static const String nomApplication = 'MwanaSchool';
  static const String version = '1.0.0';
}
