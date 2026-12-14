#!/bin/sh
# MwanaSchool - prépare le dossier Android (Linux / macOS). À lancer une seule fois.
cd "$(dirname "$0")"
flutter create . --platforms=android --org cd.mwanaschool --project-name mwanaschool_parents
cp android_config/AndroidManifest.xml android/app/src/main/AndroidManifest.xml
flutter pub get
echo "Terminé. Lancez : flutter run"
