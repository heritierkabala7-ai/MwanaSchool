import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'ecrans/accueil.dart';
import 'ecrans/auth/connexion.dart';
import 'services/api.dart';
import 'theme.dart';

/// Point d'entrée de l'application MwanaSchool Parents.
final GlobalKey<NavigatorState> cleNavigation = GlobalKey<NavigatorState>();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(statusBarColor: Colors.transparent));
  await Api.instance.charger();
  Api.instance.surSessionExpiree = () {
    cleNavigation.currentState?.pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const EcranConnexion(message: 'Votre session a expiré. Reconnectez-vous.')),
      (route) => false,
    );
  };
  runApp(const MwanaSchoolApp());
}

class MwanaSchoolApp extends StatelessWidget {
  const MwanaSchoolApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'MwanaSchool',
      debugShowCheckedModeBanner: false,
      navigatorKey: cleNavigation,
      theme: themeMwanaSchool(),
      home: Api.instance.estConnecte ? const EcranAccueil() : const EcranConnexion(),
    );
  }
}
