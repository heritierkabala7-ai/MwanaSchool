"""
MwanaSchool — serveur principal (API + pages web).

Lancement :  python app.py      puis ouvrez http://localhost:5000
  • http://localhost:5000/parents/   → espace Parents (web)
  • http://localhost:5000/ecole/     → tableau de bord de l'école
  • http://localhost:5000/api/...    → API utilisée par le web et l'application Android
"""
import os
from datetime import date

from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from config import DOSSIER_UPLOADS, DOSSIER_WEB, Config
from database import fermer

ETAT = {"rappels": None}


def creer_app():
    app = Flask(__name__, static_folder=None)
    app.config["SECRET_KEY"] = Config.CLE_SECRETE
    app.config["MAX_CONTENT_LENGTH"] = Config.TAILLE_MAX_FICHIER
    app.json.ensure_ascii = False
    CORS(app, resources={r"/api/*": {"origins": "*"}})  # l'app Android et Live Server appellent l'API
    os.makedirs(DOSSIER_UPLOADS, exist_ok=True)

    from routes.admin import bp as admin_bp
    from routes.auth import bp as auth_bp
    from routes.commun import bp as commun_bp
    from routes.parent import bp as parent_bp
    for bp in (auth_bp, parent_bp, admin_bp, commun_bp):
        app.register_blueprint(bp)

    app.teardown_appcontext(fermer)

    @app.before_request
    def rappels_du_jour():
        """Une fois par jour, crée les rappels d'échéance (J-7, J-3, jour J, retard)."""
        if ETAT["rappels"] != date.today():
            ETAT["rappels"] = date.today()
            try:
                from services.notifications import generer_rappels
                generer_rappels()
            except Exception as exc:  # la base peut ne pas être prête au premier démarrage
                ETAT["rappels"] = None
                print("[Rappels] non générés :", exc)

    # ---------- pages web (HTML / CSS / JS) servies par le même serveur
    @app.get("/")
    def accueil():
        return send_from_directory(DOSSIER_WEB, "index.html")

    @app.get("/<path:chemin>")
    def fichiers_web(chemin):
        complet = os.path.join(DOSSIER_WEB, chemin)
        if os.path.isdir(complet):
            return send_from_directory(complet, "index.html")
        return send_from_directory(DOSSIER_WEB, chemin)

    @app.errorhandler(404)
    def introuvable(_e):
        return jsonify({"ok": False, "erreur": "Ressource introuvable."}), 404

    @app.errorhandler(413)
    def trop_gros(_e):
        return jsonify({"ok": False, "erreur": "Fichier trop volumineux (5 Mo maximum)."}), 413

    @app.errorhandler(500)
    def interne(_e):
        return jsonify({"ok": False, "erreur": "Erreur interne du serveur. Consultez la console."}), 500

    return app


app = creer_app()

if __name__ == "__main__":
    print("=" * 60)
    print(" MwanaSchool démarre sur http://localhost:%d" % Config.PORT)
    print("   Parents : http://localhost:%d/parents/" % Config.PORT)
    print("   École   : http://localhost:%d/ecole/" % Config.PORT)
    print("=" * 60)
    app.run(host="0.0.0.0", port=Config.PORT, debug=Config.MODE_DEV)
