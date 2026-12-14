"""Configuration lue depuis le fichier .env (voir .env.example)."""
import os

from dotenv import load_dotenv

DOSSIER_BACKEND = os.path.dirname(os.path.abspath(__file__))
DOSSIER_PROJET = os.path.dirname(DOSSIER_BACKEND)
DOSSIER_WEB = os.path.join(DOSSIER_PROJET, "web")
DOSSIER_UPLOADS = os.path.join(DOSSIER_BACKEND, "uploads")

load_dotenv(os.path.join(DOSSIER_BACKEND, ".env"))


class Config:
    DB_HOTE = os.getenv("DB_HOTE", "localhost")
    DB_PORT = int(os.getenv("DB_PORT", "3306"))
    DB_UTILISATEUR = os.getenv("DB_UTILISATEUR", "root")
    DB_MOT_DE_PASSE = os.getenv("DB_MOT_DE_PASSE", "")
    DB_NOM = os.getenv("DB_NOM", "mwanaschool")

    CLE_SECRETE = os.getenv("CLE_SECRETE", "cle-de-developpement-a-changer")
    JWT_DUREE_HEURES = int(os.getenv("JWT_DUREE_HEURES", "24"))

    PORT = int(os.getenv("PORT", "5000"))
    MODE_DEV = os.getenv("MODE_DEV", "1") == "1"
    URL_PUBLIQUE = os.getenv("URL_PUBLIQUE", "http://localhost:5000").rstrip("/")

    SMTP_HOTE = os.getenv("SMTP_HOTE", "")
    SMTP_PORT = int(os.getenv("SMTP_PORT", "587") or 587)
    SMTP_UTILISATEUR = os.getenv("SMTP_UTILISATEUR", "")
    SMTP_MOT_DE_PASSE = os.getenv("SMTP_MOT_DE_PASSE", "")
    SMTP_EXPEDITEUR = os.getenv("SMTP_EXPEDITEUR", "MwanaSchool <no-reply@mwanaschool.cd>")

    SMS_API_URL = os.getenv("SMS_API_URL", "")
    SMS_API_CLE = os.getenv("SMS_API_CLE", "")

    TAILLE_MAX_FICHIER = 5 * 1024 * 1024  # 5 Mo
    EXTENSIONS_AUTORISEES = {"png", "jpg", "jpeg", "pdf", "webp"}
