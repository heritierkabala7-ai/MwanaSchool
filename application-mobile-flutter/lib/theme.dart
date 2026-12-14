import 'package:flutter/material.dart';

/// Couleurs et thème de MwanaSchool (identiques au site web).
class Couleurs {
  static const Color bleu = Color(0xFF1E4FD8);
  static const Color bleuClair = Color(0xFF3B82F6);
  static const Color bleuPale = Color(0xFFEAF0FF);
  static const Color marine = Color(0xFF0B1F4B);
  static const Color vert = Color(0xFF16A34A);
  static const Color vertPale = Color(0xFFE8F8EE);
  static const Color rouge = Color(0xFFDC2626);
  static const Color rougePale = Color(0xFFFDECEC);
  static const Color orange = Color(0xFFF59E0B);
  static const Color orangePale = Color(0xFFFEF4E2);
  static const Color violet = Color(0xFF7C3AED);
  static const Color texte = Color(0xFF0F172A);
  static const Color texte2 = Color(0xFF475569);
  static const Color texte3 = Color(0xFF94A3B8);
  static const Color bordure = Color(0xFFE2E8F0);
  static const Color fond = Color(0xFFF4F6FB);

  static const LinearGradient degradeEntete = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF1E4FD8), Color(0xFF1640B8), Color(0xFF0B1F4B)],
  );

  static const List<Color> avatars = [
    Color(0xFF7C3AED),
    Color(0xFF0EA5E9),
    Color(0xFFEA580C),
    Color(0xFF16A34A),
    Color(0xFFDB2777),
    Color(0xFF1E4FD8),
    Color(0xFF0D9488),
  ];

  static Color avatar(dynamic id) {
    final n = id is int ? id : int.tryParse('$id') ?? 0;
    return avatars[n.abs() % avatars.length];
  }
}

ThemeData themeMwanaSchool() {
  // Thème volontairement simple (compatible avec toutes les versions récentes de Flutter) :
  // les styles des champs et boutons sont dans lib/widgets/communs.dart
  return ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(seedColor: Couleurs.bleu, primary: Couleurs.bleu),
    scaffoldBackgroundColor: Couleurs.fond,
  );
}
