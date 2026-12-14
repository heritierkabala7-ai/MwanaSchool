"""Notifications dans l'application, e-mails, SMS de secours et rappels d'échéance."""
import json
import smtplib
import urllib.request
from datetime import date
from email.message import EmailMessage

from config import Config
from database import executer, lister, un


def parents_de(eleve_id):
    return [r["parent_id"] for r in lister(
        "SELECT parent_id FROM parent_eleve WHERE eleve_id=%s AND statut='valide'", (eleve_id,))]


def personnel(ecole_id, roles=("admin",)):
    marques = ",".join(["%s"] * len(roles))
    return [r["id"] for r in lister(
        f"SELECT id FROM utilisateur WHERE ecole_id=%s AND actif=1 AND role IN ({marques})", (ecole_id, *roles))]


def notifier(utilisateurs, type_, titre, contenu=None, eleve_id=None, sms=False):
    for uid in set(utilisateurs):
        executer("INSERT INTO notification (utilisateur_id, type, titre, contenu, eleve_id) VALUES (%s,%s,%s,%s,%s)",
                 (uid, type_, titre, contenu, eleve_id))
        if sms:
            u = un("SELECT telephone FROM utilisateur WHERE id=%s", (uid,))
            if u and u["telephone"]:
                envoyer_sms(u["telephone"], f"MwanaSchool : {titre}. {contenu or ''}")


def envoyer_email(destinataire, sujet, texte):
    if not Config.SMTP_HOTE:
        print(f"[E-MAIL non configuré] À {destinataire} | {sujet} | {texte}")
        return False
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = Config.SMTP_EXPEDITEUR, destinataire, sujet
    msg.set_content(texte)
    try:
        with smtplib.SMTP(Config.SMTP_HOTE, Config.SMTP_PORT, timeout=15) as s:
            s.starttls()
            if Config.SMTP_UTILISATEUR:
                s.login(Config.SMTP_UTILISATEUR, Config.SMTP_MOT_DE_PASSE)
            s.send_message(msg)
        return True
    except Exception as exc:  # l'envoi ne doit jamais bloquer l'application
        print("[E-MAIL] échec :", exc)
        return False


def envoyer_sms(telephone, texte):
    """SMS de secours. Branchez ici votre fournisseur (Africa's Talking, Twilio, agrégateur local…)."""
    if not Config.SMS_API_URL:
        print(f"[SMS non configuré] {telephone} : {texte}")
        return False
    try:
        corps = json.dumps({"to": telephone, "message": texte}).encode()
        req = urllib.request.Request(Config.SMS_API_URL, data=corps, method="POST",
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {Config.SMS_API_CLE}"})
        urllib.request.urlopen(req, timeout=10)
        return True
    except Exception as exc:
        print("[SMS] échec :", exc)
        return False


def generer_rappels(ecole_id=None):
    """Crée les rappels J-7, J-3, jour J et retard pour chaque frais non soldé. Sans doublon dans la journée."""
    aujourd_hui = date.today()
    filtre = "AND f.ecole_id=%s" if ecole_id else ""
    params = (ecole_id,) if ecole_id else ()
    soldes = lister(f"""
        SELECT v.eleve_id, v.frais_id, v.type, v.libelle, v.montant, v.echeance, v.paye, e.prenom, ec.devise
        FROM v_paiements_par_frais v JOIN eleve e ON e.id=v.eleve_id JOIN frais f ON f.id=v.frais_id
        JOIN ecole ec ON ec.id=e.ecole_id
        WHERE e.statut='actif' AND v.paye < v.montant {filtre}""", params)
    crees = 0
    for s in soldes:
        jours = (date.fromisoformat(s["echeance"]) - aujourd_hui).days
        if jours in (7, 3):
            titre = f"Échéance dans {jours} jours"
        elif jours == 0:
            titre = "Échéance aujourd'hui"
        elif jours < 0 and (-jours) % 7 == 1:  # relance hebdomadaire en cas de retard
            titre = "Paiement en retard"
        else:
            continue
        reste = s["montant"] - s["paye"]
        symbole = "$" if s["devise"] == "USD" else "FC"
        echeance = date.fromisoformat(s["echeance"]).strftime("%d/%m/%Y")
        contenu = f"{s['libelle']} de {s['prenom']} : {reste:g} {symbole} avant le {echeance}."
        for pid in parents_de(s["eleve_id"]):
            deja = un("SELECT id FROM notification WHERE utilisateur_id=%s AND eleve_id=%s AND titre=%s "
                      "AND DATE(date)=CURDATE()", (pid, s["eleve_id"], titre))
            if not deja:
                notifier([pid], "echeance", titre, contenu, s["eleve_id"], sms=(jours <= 0))
                crees += 1
    return crees
