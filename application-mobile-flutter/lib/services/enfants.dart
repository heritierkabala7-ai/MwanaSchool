import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

/// Liste des enfants du parent et enfant actuellement affiché.
/// L'interface est la même pour chaque enfant : seul l'enfant choisi change.
class EnfantsEtat extends ChangeNotifier {
  EnfantsEtat._();
  static final EnfantsEtat instance = EnfantsEtat._();

  List<Map<String, dynamic>> enfants = [];
  int? idChoisi;
  bool chargement = false;
  String? erreur;

  List<Map<String, dynamic>> get valides => enfants.where((e) => e['statut_lien'] == 'valide').toList();

  Map<String, dynamic>? get actuel {
    for (final e in enfants) {
      if (e['id'] == idChoisi) return e;
    }
    return null;
  }

  Future<void> recharger() async {
    chargement = true;
    erreur = null;
    notifyListeners();
    try {
      final r = await Api.instance.get('/api/parent/enfants');
      enfants = (r['enfants'] as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      final p = await SharedPreferences.getInstance();
      final memo = p.getInt('enfant_choisi');
      final v = valides;
      if (v.any((e) => e['id'] == memo)) {
        idChoisi = memo;
      } else if (!v.any((e) => e['id'] == idChoisi)) {
        idChoisi = v.isNotEmpty ? v.first['id'] as int : null;
      }
    } catch (e) {
      erreur = e.toString();
    }
    chargement = false;
    notifyListeners();
  }

  Future<bool> choisir(int id) async {
    final e = enfants.firstWhere((x) => x['id'] == id, orElse: () => <String, dynamic>{});
    if (e.isEmpty || e['statut_lien'] != 'valide') return false;
    idChoisi = id;
    notifyListeners();
    final p = await SharedPreferences.getInstance();
    await p.setInt('enfant_choisi', id);
    return true;
  }

  void vider() {
    enfants = [];
    idChoisi = null;
    notifyListeners();
  }
}
