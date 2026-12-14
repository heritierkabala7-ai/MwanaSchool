"""Routes partagées : notifications, fichiers joints, messagerie (outils), vérification publique."""
import os
import uuid
from datetime import date

from flask import Blueprint, Response, g, jsonify, request, send_from_directory
from werkzeug.utils import secure_filename

from config import DOSSIER_UPLOADS, Config
from database import executer, lister, un
from securite import connecte, erreur
from services.bulletin import code_verification

bp = Blueprint("commun", __name__)


# ------------------------------------------------------------------ notifications (tous les rôles)
@bp.get("/api/notifications")
@connecte()
def notifications():
    lignes = lister("""SELECT n.id, n.type, n.titre, n.contenu, n.eleve_id, n.lu, n.date, e.prenom AS eleve
                       FROM notification n LEFT JOIN eleve e ON e.id=n.eleve_id
                       WHERE n.utilisateur_id=%s ORDER BY n.date DESC LIMIT 100""", (g.utilisateur["id"],))
    non_lues = sum(1 for n in lignes if not n["lu"])
    return jsonify({"ok": True, "notifications": lignes, "non_lues": non_lues})


@bp.post("/api/notifications/<int:nid>/lu")
@connecte()
def notification_lue(nid):
    executer("UPDATE notification SET lu=1 WHERE id=%s AND utilisateur_id=%s", (nid, g.utilisateur["id"]))
    return jsonify({"ok": True})


@bp.post("/api/notifications/lire-tout")
@connecte()
def tout_lire():
    executer("UPDATE notification SET lu=1 WHERE utilisateur_id=%s", (g.utilisateur["id"],))
    return jsonify({"ok": True})


# ------------------------------------------------------------------ fichiers joints
def enregistrer_fichier(fichier):
    """Enregistre un fichier envoyé (photo/PDF) et retourne son nom, ou lève ValueError."""
    nom = secure_filename(fichier.filename or "")
    ext = nom.rsplit(".", 1)[-1].lower() if "." in nom else ""
    if ext not in Config.EXTENSIONS_AUTORISEES:
        raise ValueError("Type de fichier non autorisé (photo ou PDF uniquement).")
    nom_final = f"{uuid.uuid4().hex[:10]}_{nom}"
    fichier.save(os.path.join(DOSSIER_UPLOADS, nom_final))
    return nom_final


@bp.get("/api/fichiers/<path:nom>")
@connecte()
def fichier(nom):
    # Un parent ne peut ouvrir que les fichiers de ses conversations ; le personnel, ceux de son école
    u = g.utilisateur
    m = un("""SELECT c.parent_id, c.ecole_id FROM message m JOIN conversation c ON c.id=m.conversation_id
              WHERE m.piece_jointe=%s LIMIT 1""", (nom,))
    if m and not ((u["role"] == "parent" and m["parent_id"] == u["id"]) or (u["role"] != "parent" and m["ecole_id"] == u["ecole_id"])):
        return erreur("Accès refusé.", 403)
    if not m:  # photo d'élève : parent rattaché ou personnel de l'école
        e = un("SELECT id, ecole_id FROM eleve WHERE photo=%s LIMIT 1", (nom,))
        autorise = e and ((u["role"] == "parent" and un(
            "SELECT id FROM parent_eleve WHERE parent_id=%s AND eleve_id=%s AND statut='valide'", (u["id"], e["id"])))
            or (u["role"] != "parent" and e["ecole_id"] == u["ecole_id"]))
        if not autorise:
            return erreur("Fichier introuvable.", 404)
    if not os.path.exists(os.path.join(DOSSIER_UPLOADS, nom)):
        return erreur("Fichier introuvable (fichier de démonstration).", 404)
    return send_from_directory(DOSSIER_UPLOADS, nom)


# ------------------------------------------------------------------ vérification publique d'un bulletin (QR code)
@bp.get("/verifier/<matricule>/<code>")
def verifier(matricule, code):
    e = un("""SELECT e.id, e.nom, e.post_nom, e.prenom, c.nom AS classe, ec.nom AS ecole, ec.annee_scolaire
              FROM eleve e LEFT JOIN classe c ON c.id=e.classe_id JOIN ecole ec ON ec.id=e.ecole_id
              WHERE e.matricule=%s""", (matricule,))
    authentique = bool(e) and code.upper() == code_verification(e["id"], e["annee_scolaire"])
    couleur, titre = ("#16A34A", "Bulletin authentique") if authentique else ("#DC2626", "Bulletin NON reconnu")
    detail = (f"<p><b>{e['nom']} {e['post_nom'] or ''} {e['prenom']}</b><br>{e['classe']} · {e['ecole']}<br>"
              f"Année scolaire {e['annee_scolaire']}<br>Matricule {matricule}</p>") if authentique else \
             "<p>Ce code ne correspond à aucun bulletin émis par MwanaSchool. Contactez l'école.</p>"
    html = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vérification — MwanaSchool</title><style>body{{font-family:system-ui,sans-serif;background:#F1F5F9;display:grid;place-items:center;min-height:100vh;margin:0}}
.c{{background:#fff;border-radius:20px;padding:32px;max-width:380px;text-align:center;box-shadow:0 10px 30px rgba(15,23,42,.1)}}
.b{{width:64px;height:64px;border-radius:50%;background:{couleur};color:#fff;font-size:34px;display:grid;place-items:center;margin:0 auto 12px}}
h1{{color:{couleur};font-size:20px}}p{{color:#334155;line-height:1.6}}small{{color:#94A3B8}}</style></head>
<body><div class="c"><div class="b">{'✓' if authentique else '✕'}</div><h1>{titre}</h1>{detail}<small>Vérifié le {date.today():%d/%m/%Y} · MwanaSchool</small></div></body></html>"""
    return Response(html, mimetype="text/html")


@bp.get("/api/sante")
def sante():
    try:
        un("SELECT 1 AS ok")
        return jsonify({"ok": True, "base": "connectée"})
    except Exception as exc:
        return jsonify({"ok": False, "base": str(exc)}), 500
