"""Mots de passe (bcrypt), jetons JWT et contrôle des droits."""
import re
from datetime import datetime, timedelta, timezone
from functools import wraps

import bcrypt
import jwt
from flask import g, jsonify, request

from config import Config
from database import un

ROLES_ECOLE = ("admin", "directeur_etudes", "enseignant", "comptable")


def hacher(mdp: str) -> str:
    return bcrypt.hashpw(mdp.encode(), bcrypt.gensalt(rounds=10)).decode()


def verifier_mdp(mdp: str, empreinte: str) -> bool:
    try:
        return bcrypt.checkpw(mdp.encode(), empreinte.encode())
    except ValueError:
        return False


def mdp_valide(mdp: str):
    """Retourne un message d'erreur, ou None si le mot de passe est assez fort."""
    if not mdp or len(mdp) < 8:
        return "Le mot de passe doit contenir au moins 8 caractères."
    if not re.search(r"[A-Za-z]", mdp) or not re.search(r"\d", mdp):
        return "Le mot de passe doit contenir des lettres et des chiffres."
    return None


def normaliser_telephone(tel: str):
    """'0810000001' ou '+243 81 000 0001' -> '+243810000001'."""
    if not tel:
        return None
    chiffres = re.sub(r"[^\d+]", "", tel)
    if chiffres.startswith("00"):
        chiffres = "+" + chiffres[2:]
    if chiffres.startswith("0") and len(chiffres) == 10:
        chiffres = "+243" + chiffres[1:]
    if chiffres.startswith("243"):
        chiffres = "+" + chiffres
    return chiffres if re.fullmatch(r"\+\d{9,15}", chiffres) else None


def est_email(texte: str) -> bool:
    return bool(re.fullmatch(r"[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}", texte or ""))


def creer_jeton(utilisateur):
    charge = {
        "sub": str(utilisateur["id"]),
        "role": utilisateur["role"],
        "ecole": utilisateur.get("ecole_id"),
        "exp": datetime.now(timezone.utc) + timedelta(hours=Config.JWT_DUREE_HEURES),
    }
    return jwt.encode(charge, Config.CLE_SECRETE, algorithm="HS256")


def erreur(message, code=400):
    return jsonify({"ok": False, "erreur": message}), code


def connecte(*roles):
    """Décorateur : exige un jeton valide et (optionnellement) un des rôles donnés."""
    def deco(fn):
        @wraps(fn)
        def enveloppe(*args, **kwargs):
            entete = request.headers.get("Authorization", "")
            jeton = entete[7:] if entete.startswith("Bearer ") else request.args.get("jeton")
            if not jeton:
                return erreur("Connexion requise.", 401)
            try:
                charge = jwt.decode(jeton, Config.CLE_SECRETE, algorithms=["HS256"])
            except jwt.ExpiredSignatureError:
                return erreur("Session expirée, reconnectez-vous.", 401)
            except jwt.InvalidTokenError:
                return erreur("Jeton invalide.", 401)
            u = un("SELECT id, ecole_id, nom, prenom, email, telephone, role, fonction, photo, actif "
                   "FROM utilisateur WHERE id=%s", (int(charge["sub"]),))
            if not u or not u["actif"]:
                return erreur("Compte introuvable ou désactivé.", 401)
            if roles and u["role"] not in roles:
                return erreur("Accès refusé pour votre rôle.", 403)
            g.utilisateur = u
            return fn(*args, **kwargs)
        return enveloppe
    return deco
