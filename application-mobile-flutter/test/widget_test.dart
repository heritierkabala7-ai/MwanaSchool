import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mwanaschool_parents/main.dart';

void main() {
  testWidgets("L'écran de connexion s'affiche", (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MwanaSchoolApp());
    expect(find.text('Bon retour !'), findsOneWidget);
    expect(find.text('Se connecter'), findsOneWidget);
  });
}
