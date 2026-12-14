@echo off
chcp 65001 >nul
REM ================================================================
REM  MwanaSchool - prépare le dossier Android de l'application Flutter
REM  À lancer UNE SEULE FOIS, depuis ce dossier, après avoir installé Flutter.
REM ================================================================
cd /d "%~dp0"
echo [1/3] Création des fichiers Android (flutter create)...
call flutter create . --platforms=android --org cd.mwanaschool --project-name mwanaschool_parents
echo [2/3] Copie du manifeste (permission internet, ouverture des PDF)...
copy /Y android_config\AndroidManifest.xml android\app\src\main\AndroidManifest.xml
echo [3/3] Téléchargement des paquets...
call flutter pub get
echo.
echo Terminé. Branchez un téléphone (ou lancez un émulateur) puis tapez :  flutter run
pause
