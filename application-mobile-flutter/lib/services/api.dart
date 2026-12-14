import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config.dart';

/// Erreur renvoyée par l'API (message en français, prêt à afficher).
class ApiException implements Exception {
  final String message;
  ApiException(this.message);

  @override
  String toString() => message;
}

/// Client de l'API MwanaSchool (même API que le site web).
class Api {
  Api._();
  static final Api instance = Api._();

  String baseUrl = Config.urlParDefaut;
  String? jeton;
  Map<String, dynamic>? utilisateur;

  /// Appelé quand la session a expiré (le jeton n'est plus valable).
  void Function()? surSessionExpiree;

  bool get estConnecte => jeton != null;

  Future<void> charger() async {
    final p = await SharedPreferences.getInstance();
    baseUrl = p.getString('url_serveur') ?? Config.urlParDefaut;
    jeton = p.getString('jeton');
    final u = p.getString('utilisateur');
    if (u != null) {
      utilisateur = Map<String, dynamic>.from(jsonDecode(u) as Map);
    }
  }

  Future<void> definirServeur(String url) async {
    var propre = url.trim();
    while (propre.endsWith('/')) {
      propre = propre.substring(0, propre.length - 1);
    }
    if (!propre.startsWith('http')) {
      propre = 'http://$propre';
    }
    baseUrl = propre;
    final p = await SharedPreferences.getInstance();
    await p.setString('url_serveur', propre);
  }

  Future<void> enregistrerSession(Map<String, dynamic> reponse) async {
    jeton = reponse['jeton'] as String?;
    utilisateur = Map<String, dynamic>.from(reponse['utilisateur'] as Map);
    final p = await SharedPreferences.getInstance();
    await p.setString('jeton', jeton ?? '');
    await p.setString('utilisateur', jsonEncode(utilisateur));
  }

  Future<void> majUtilisateur(Map<String, dynamic> u) async {
    utilisateur = u;
    final p = await SharedPreferences.getInstance();
    await p.setString('utilisateur', jsonEncode(u));
  }

  Future<void> deconnecter() async {
    jeton = null;
    utilisateur = null;
    final p = await SharedPreferences.getInstance();
    await p.remove('jeton');
    await p.remove('utilisateur');
    await p.remove('enfant_choisi');
  }

  Map<String, String> get _entetes => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (jeton != null) 'Authorization': 'Bearer $jeton',
      };

  Future<Map<String, dynamic>> get(String chemin) => _envoyer('GET', chemin);

  Future<Map<String, dynamic>> post(String chemin, [Map<String, dynamic>? corps]) => _envoyer('POST', chemin, corps);

  Future<Map<String, dynamic>> put(String chemin, [Map<String, dynamic>? corps]) => _envoyer('PUT', chemin, corps);

  Future<Map<String, dynamic>> _envoyer(String methode, String chemin, [Map<String, dynamic>? corps]) async {
    final uri = Uri.parse('$baseUrl$chemin');
    const delai = Duration(seconds: 25);
    http.Response r;
    try {
      if (methode == 'GET') {
        r = await http.get(uri, headers: _entetes).timeout(delai);
      } else if (methode == 'POST') {
        r = await http.post(uri, headers: _entetes, body: jsonEncode(corps ?? <String, dynamic>{})).timeout(delai);
      } else {
        r = await http.put(uri, headers: _entetes, body: jsonEncode(corps ?? <String, dynamic>{})).timeout(delai);
      }
    } on TimeoutException {
      throw ApiException('Le serveur ne répond pas. Vérifiez votre connexion internet.');
    } catch (_) {
      throw ApiException('Impossible de joindre le serveur ($baseUrl).\nVérifiez l\'adresse du serveur et votre connexion.');
    }

    Map<String, dynamic> donnees = <String, dynamic>{};
    try {
      final d = jsonDecode(utf8.decode(r.bodyBytes));
      if (d is Map) donnees = Map<String, dynamic>.from(d);
    } catch (_) {
      donnees = <String, dynamic>{};
    }

    if (r.statusCode == 401 && !chemin.startsWith('/api/auth/connexion')) {
      await deconnecter();
      surSessionExpiree?.call();
    }
    if (r.statusCode >= 400 || donnees['ok'] == false) {
      throw ApiException((donnees['erreur'] ?? 'Erreur ${r.statusCode}').toString());
    }
    return donnees;
  }

  /// Adresse d'un fichier protégé (PDF du bulletin, reçu, pièce jointe) ouvrable dans le navigateur.
  String urlProtegee(String chemin) {
    final sep = chemin.contains('?') ? '&' : '?';
    return '$baseUrl$chemin${sep}jeton=${Uri.encodeComponent(jeton ?? '')}';
  }
}
