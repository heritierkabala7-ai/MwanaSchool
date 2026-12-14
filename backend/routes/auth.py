"""Inscription, connexion (e-mail OU téléphone), mot de passe oublié, profil."""
import random
from datetime import datetime, timedelta

from flask import Blueprint, g, jsonify, request

from config import Config
from database import executer, un
from securite import (ROLES_ECOLE, connecte, creer_jeton, erreur, est_email, hacher, mdp_valide,
                      normaliser_telephone, verifier_mdp)
from services.notifications import envoyer_email, envoyer_sms

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _public(u):
    return {k: u.get(k) for k in ("id", "nom", "prenom", "email", "telephone", "role", "fonction", "photo", "ecole_id")}


def _trouver(identifiant):
    """Cherche un utilisateur par e-mail ou par numéro de téléphone."""
    identifiant = (identifiant or "").strip()
    if est_email(identifiant):
        return un("SELECT * FROM utilisateur WHERE email=%s", (identifiant.lower(),))
    tel = normaliser_telephone(identifiant)
    return un("SELECT * FROM utilisateur WHERE telephone=%s", (tel,)) if tel else None


@bp.post("/inscription")
def inscription():
    d = request.get_json(silent=True) or {}
    nom, prenom = (d.get("nom") or "").strip(), (d.get("prenom") or "").strip()
    email = (d.get("email") or "").strip().lower() or None
    tel = normaliser_telephone(d.get("telephone") or "")
    mdp = d.get("mot_de_passe") or ""
    if not nom or not prenom:
        return erreur("Le nom et le prénom sont obligatoires.")
    if not email and not tel:
        return erreur("Indiquez au moins un e-mail ou un numéro de téléphone.")
    if email and not est_email(email):
        return erreur("Adresse e-mail invalide.")
    if d.get("telephone") and not tel:
        return erreur("Numéro de téléphone invalide (ex. 0810000000 ou +243810000000).")
    if (msg := mdp_valide(mdp)):
        return erreur(msg)
    if email and un("SELECT id FROM utilisateur WHERE email=%s", (email,)):
        return erreur("Un compte existe déjà avec cet e-mail.", 409)
    if tel and un("SELECT id FROM utilisateur WHERE telephone=%s", (tel,)):
        return erreur("Un compte existe déjà avec ce numéro.", 409)
    uid = executer("INSERT INTO utilisateur (nom, prenom, email, telephone, mot_de_passe, role) VALUES (%s,%s,%s,%s,%s,'parent')",
                   (nom, prenom, email, tel, hacher(mdp)))
    u = un("SELECT * FROM utilisateur WHERE id=%s", (uid,))
    executer("INSERT INTO notification (utilisateur_id, type, titre, contenu) VALUES (%s,'annonce',%s,%s)",
             (uid, "Bienvenue sur MwanaSchool", "Ajoutez votre premier enfant avec son matricule et le code remis par l'école."))
    return jsonify({"ok": True, "jeton": creer_jeton(u), "utilisateur": _public(u)}), 201


@bp.post("/connexion")
def connexion():
    d = request.get_json(silent=True) or {}
    identifiant = (d.get("identifiant") or "").strip()
    espace = d.get("espace", "parent")  # 'parent' ou 'ecole'
    u = _trouver(identifiant)
    ok = bool(u) and verifier_mdp(d.get("mot_de_passe") or "", u["mot_de_passe"])
    executer("INSERT INTO journal_connexion (utilisateur_id, identifiant, ip, appareil, succes) VALUES (%s,%s,%s,%s,%s)",
             (u["id"] if u else None, identifiant[:120], request.remote_addr, (request.user_agent.string or "")[:250], ok))
    if not ok:
        return erreur("Identifiant ou mot de passe incorrect.", 401)
    if not u["actif"]:
        return erreur("Ce compte est désactivé. Contactez l'école.", 403)
    if espace == "parent" and u["role"] != "parent":
        return erreur("Ce compte appartient au personnel de l'école : utilisez l'espace École.", 403)
    if espace == "ecole" and u["role"] not in ROLES_ECOLE + ("super_admin",):
        return erreur("Ce compte est un compte parent : utilisez l'application Parents.", 403)
    executer("UPDATE utilisateur SET derniere_connexion=NOW() WHERE id=%s", (u["id"],))
    return jsonify({"ok": True, "jeton": creer_jeton(u), "utilisateur": _public(u)})


@bp.post("/mot-de-passe-oublie")
def mot_de_passe_oublie():
    d = request.get_json(silent=True) or {}
    u = _trouver(d.get("identifiant"))
    reponse = {"ok": True, "message": "Si un compte existe, un code à 6 chiffres vient d'être envoyé."}
    if u:
        code = f"{random.SystemRandom().randint(0, 999999):06d}"
        executer("UPDATE code_verification SET utilise=1 WHERE utilisateur_id=%s AND type='reinitialisation'", (u["id"],))
        executer("INSERT INTO code_verification (utilisateur_id, code, type, expire_le) VALUES (%s,%s,'reinitialisation',%s)",
                 (u["id"], code, datetime.now() + timedelta(minutes=15)))
        texte = f"Votre code MwanaSchool : {code}. Il expire dans 15 minutes."
        if u["email"]:
            envoyer_email(u["email"], "Réinitialisation de votre mot de passe", texte)
        if u["telephone"]:
            envoyer_sms(u["telephone"], texte)
        if Config.MODE_DEV:
            print(f"[MODE_DEV] Code de réinitialisation pour {d.get('identifiant')} : {code}")
            reponse["code_dev"] = code  # affiché à l'écran uniquement en développement
    return jsonify(reponse)


@bp.post("/reinitialiser")
def reinitialiser():
    d = request.get_json(silent=True) or {}
    u = _trouver(d.get("identifiant"))
    if not u:
        return erreur("Code invalide ou expiré.")
    c = un("SELECT * FROM code_verification WHERE utilisateur_id=%s AND type='reinitialisation' AND utilise=0 "
           "AND expire_le > NOW() ORDER BY id DESC LIMIT 1", (u["id"],))
    if not c or c["tentatives"] >= 5:
        return erreur("Code invalide ou expiré. Demandez un nouveau code.")
    if c["code"] != (d.get("code") or "").strip():
        executer("UPDATE code_verification SET tentatives=tentatives+1 WHERE id=%s", (c["id"],))
        return erreur("Code incorrect.")
    if (msg := mdp_valide(d.get("nouveau_mot_de_passe") or "")):
        return erreur(msg)
    executer("UPDATE utilisateur SET mot_de_passe=%s WHERE id=%s", (hacher(d["nouveau_mot_de_passe"]), u["id"]))
    executer("UPDATE code_verification SET utilise=1 WHERE id=%s", (c["id"],))
    return jsonify({"ok": True, "message": "Mot de passe modifié. Vous pouvez vous connecter."})


@bp.get("/moi")
@connecte()
def moi():
    u = dict(g.utilisateur)
    if u.get("ecole_id"):
        u["ecole"] = un("SELECT id, nom, code, annee_scolaire, devise, logo FROM ecole WHERE id=%s", (u["ecole_id"],))
    return jsonify({"ok": True, "utilisateur": u})


@bp.put("/profil")
@connecte()
def profil():
    d = request.get_json(silent=True) or {}
    nom, prenom = (d.get("nom") or "").strip(), (d.get("prenom") or "").strip()
    email = (d.get("email") or "").strip().lower() or None
    tel = normaliser_telephone(d.get("telephone") or "") if d.get("telephone") else None
    if not nom or not prenom:
        return erreur("Le nom et le prénom sont obligatoires.")
    if email and not est_email(email):
        return erreur("Adresse e-mail invalide.")
    if not email and not tel:
        return erreur("Gardez au moins un e-mail ou un téléphone.")
    uid = g.utilisateur["id"]
    if email and un("SELECT id FROM utilisateur WHERE email=%s AND id<>%s", (email, uid)):
        return erreur("Cet e-mail est déjà utilisé.", 409)
    if tel and un("SELECT id FROM utilisateur WHERE telephone=%s AND id<>%s", (tel, uid)):
        return erreur("Ce numéro est déjà utilisé.", 409)
    executer("UPDATE utilisateur SET nom=%s, prenom=%s, email=%s, telephone=%s WHERE id=%s", (nom, prenom, email, tel, uid))
    return jsonify({"ok": True, "utilisateur": _public(un("SELECT * FROM utilisateur WHERE id=%s", (uid,)))})


@bp.put("/mot-de-passe")
@connecte()
def changer_mdp():
    d = request.get_json(silent=True) or {}
    u = un("SELECT mot_de_passe FROM utilisateur WHERE id=%s", (g.utilisateur["id"],))
    if not verifier_mdp(d.get("ancien") or "", u["mot_de_passe"]):
        return erreur("Ancien mot de passe incorrect.")
    if (msg := mdp_valide(d.get("nouveau") or "")):
        return erreur(msg)
    executer("UPDATE utilisateur SET mot_de_passe=%s WHERE id=%s", (hacher(d["nouveau"]), g.utilisateur["id"]))
    return jsonify({"ok": True, "message": "Mot de passe modifié."})
