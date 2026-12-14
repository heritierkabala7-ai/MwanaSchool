"""API de l'espace Parents (application mobile Flutter et site web parents)."""
from datetime import date, timedelta

from flask import Blueprint, Response, g, jsonify, request

from database import executer, lister, un
from securite import connecte, erreur, normaliser_telephone
from services.bulletin import APPRECIATIONS, bulletin_eleve, calcul_classe, evolution
from services.notifications import notifier, personnel
from services.pdf import bulletin_pdf, recu_pdf
from routes.commun import enregistrer_fichier

bp = Blueprint("parent", __name__, url_prefix="/api/parent")
parent_requis = connecte("parent")
DESTINATAIRES = {"titulaire": "Titulaire", "direction": "Direction", "comptabilite": "Comptabilité"}


def lien_valide(eleve_id):
    return un("SELECT id FROM parent_eleve WHERE parent_id=%s AND eleve_id=%s AND statut='valide'",
              (g.utilisateur["id"], eleve_id)) is not None


def garde(eleve_id):
    """Retourne une réponse d'erreur si l'élève n'est pas rattaché (et validé) à ce parent."""
    if not lien_valide(eleve_id):
        return erreur("Cet enfant n'est pas (encore) rattaché à votre compte.", 403)
    return None


def etat_frais(eleve_id):
    """Résumé des frais scolaires et de l'application pour un élève."""
    lignes = lister("SELECT * FROM v_paiements_par_frais WHERE eleve_id=%s ORDER BY type DESC, echeance", (eleve_id,))
    aujourd_hui = date.today().isoformat()
    sco = [l for l in lignes if l["type"] == "scolaire"]
    app = [l for l in lignes if l["type"] == "application"]
    total, paye = sum(l["montant"] for l in sco), sum(l["paye"] for l in sco)
    retard = any(l["paye"] < l["montant"] and l["echeance"] < aujourd_hui for l in sco)
    prochaine = next((l for l in sco if l["paye"] < l["montant"]), None)
    return {
        "scolaire": {"statut": "payes" if total and paye >= total else ("en_retard" if retard else "a_jour"),
                     "total": total, "paye": paye, "reste": total - paye,
                     "prochaine": {"libelle": prochaine["libelle"], "echeance": prochaine["echeance"],
                                   "reste": prochaine["montant"] - prochaine["paye"]} if prochaine else None},
        "application": {"statut": "paye" if app and all(l["paye"] >= l["montant"] for l in app) else "a_payer",
                        "reste": sum(l["montant"] - l["paye"] for l in app)},
    }


# ------------------------------------------------------------------ enfants
@bp.get("/enfants")
@parent_requis
def enfants():
    lignes = lister("""SELECT e.id, e.prenom, e.nom, e.post_nom, e.sexe, e.matricule, e.photo, pe.lien, pe.statut AS statut_lien,
                              c.id AS classe_id, c.nom AS classe, ec.nom AS ecole, ec.id AS ecole_id, ec.devise, ec.annee_scolaire,
                              CONCAT(t.prenom,' ',t.nom) AS titulaire
                       FROM parent_eleve pe JOIN eleve e ON e.id=pe.eleve_id JOIN ecole ec ON ec.id=e.ecole_id
                       LEFT JOIN classe c ON c.id=e.classe_id LEFT JOIN utilisateur t ON t.id=c.titulaire_id
                       WHERE pe.parent_id=%s AND pe.statut<>'refuse' ORDER BY e.date_naissance""", (g.utilisateur["id"],))
    for e in lignes:
        if e["statut_lien"] == "valide":
            classe = calcul_classe(e["classe_id"])
            res = classe.get(e["id"], {})
            e["pourcentage"], e["place"], e["effectif"] = res.get("pourcentage"), res.get("place"), len(classe)
            e["frais"] = etat_frais(e["id"])
            e["non_lues"] = un("SELECT COUNT(*) AS n FROM notification WHERE utilisateur_id=%s AND eleve_id=%s AND lu=0",
                               (g.utilisateur["id"], e["id"]))["n"]
    return jsonify({"ok": True, "enfants": lignes})


@bp.post("/enfants")
@parent_requis
def ajouter_enfant():
    d = request.get_json(silent=True) or {}
    matricule = (d.get("matricule") or "").strip().upper()
    code = (d.get("code") or "").strip().replace(" ", "-")
    lien = d.get("lien") if d.get("lien") in ("pere", "mere", "tuteur") else "tuteur"
    e = un("SELECT id, prenom, nom, ecole_id, code_parent FROM eleve WHERE matricule=%s AND statut='actif'", (matricule,))
    if not e or e["code_parent"].replace(" ", "-") != code:
        return erreur("Matricule ou code de vérification incorrect. Vérifiez le papier remis par l'école.")
    existe = un("SELECT statut FROM parent_eleve WHERE parent_id=%s AND eleve_id=%s", (g.utilisateur["id"], e["id"]))
    if existe and existe["statut"] != "refuse":
        return erreur("Cet enfant est déjà rattaché à votre compte." if existe["statut"] == "valide"
                      else "Demande déjà envoyée : l'école doit encore la valider.", 409)
    if existe:
        executer("UPDATE parent_eleve SET statut='en_attente', lien=%s, demande_le=NOW(), traite_le=NULL "
                 "WHERE parent_id=%s AND eleve_id=%s", (lien, g.utilisateur["id"], e["id"]))
    else:
        executer("INSERT INTO parent_eleve (parent_id, eleve_id, lien) VALUES (%s,%s,%s)", (g.utilisateur["id"], e["id"], lien))
    u = g.utilisateur
    notifier(personnel(e["ecole_id"], ("admin", "directeur_etudes")), "rattachement", "Rattachement à valider",
             f"{u['prenom']} {u['nom']} demande à suivre {e['prenom']} {e['nom']}.", e["id"])
    return jsonify({"ok": True, "message": f"Demande envoyée pour {e['prenom']} {e['nom']}. L'école va la valider."}), 201


@bp.get("/verifier-matricule/<matricule>")
@parent_requis
def apercu_matricule(matricule):
    """Aperçu (prénom + école) pour rassurer le parent avant l'envoi de la demande."""
    e = un("""SELECT e.prenom, e.nom, c.nom AS classe, ec.nom AS ecole FROM eleve e LEFT JOIN classe c ON c.id=e.classe_id
              JOIN ecole ec ON ec.id=e.ecole_id WHERE e.matricule=%s AND e.statut='actif'""", (matricule.strip().upper(),))
    if not e:
        return erreur("Aucun élève avec ce matricule.", 404)
    return jsonify({"ok": True, "eleve": e})


@bp.get("/enfants/<int:eid>/fiche")
@parent_requis
def fiche(eid):
    if (r := garde(eid)):
        return r
    e = un("""SELECT e.*, c.nom AS classe, c.section, c.niveau, ec.nom AS ecole, ec.annee_scolaire, ec.telephone AS tel_ecole,
                     CONCAT(t.prenom,' ',t.nom) AS titulaire, t.telephone AS tel_titulaire
              FROM eleve e LEFT JOIN classe c ON c.id=e.classe_id JOIN ecole ec ON ec.id=e.ecole_id
              LEFT JOIN utilisateur t ON t.id=c.titulaire_id WHERE e.id=%s""", (eid,))
    e.pop("code_parent", None)
    e["parents"] = lister("""SELECT u.prenom, u.nom, u.telephone, u.email, pe.lien FROM parent_eleve pe
                             JOIN utilisateur u ON u.id=pe.parent_id WHERE pe.eleve_id=%s AND pe.statut='valide'""", (eid,))
    e["frais"] = etat_frais(eid)
    res = calcul_classe(e["classe_id"]).get(eid, {})
    e["pourcentage"], e["place"] = res.get("pourcentage"), res.get("place")
    return jsonify({"ok": True, "eleve": e})


# ------------------------------------------------------------------ bulletin
@bp.get("/enfants/<int:eid>/bulletin")
@parent_requis
def bulletin(eid):
    if (r := garde(eid)):
        return r
    return jsonify({"ok": True, "bulletin": bulletin_eleve(eid)})


@bp.get("/enfants/<int:eid>/bulletin.pdf")
@parent_requis
def bulletin_en_pdf(eid):
    if (r := garde(eid)):
        return r
    b = bulletin_eleve(eid)
    nom = f"Bulletin_{b['eleve']['prenom']}_{b['eleve']['nom']}.pdf".replace(" ", "_")
    return Response(bulletin_pdf(b), mimetype="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="{nom}"'})


@bp.get("/enfants/<int:eid>/evolution")
@parent_requis
def courbe(eid):
    if (r := garde(eid)):
        return r
    return jsonify({"ok": True, "evolution": evolution(eid)})


# ------------------------------------------------------------------ conduite et présences
@bp.get("/enfants/<int:eid>/conduite")
@parent_requis
def conduite(eid):
    if (r := garde(eid)):
        return r
    apps = lister("SELECT periode, appreciation FROM conduite WHERE eleve_id=%s ORDER BY periode", (eid,))
    for a in apps:
        a["libelle"] = APPRECIATIONS.get(a["appreciation"], a["appreciation"])
    histo = lister("""SELECT r.type, r.texte, r.date, CONCAT(u.prenom,' ',u.nom) AS auteur FROM remarque_conduite r
                      LEFT JOIN utilisateur u ON u.id=r.auteur_id WHERE r.eleve_id=%s ORDER BY r.date DESC""", (eid,))
    depuis = date.today() - timedelta(days=90)
    stats = un("""SELECT SUM(statut='present') AS presents, SUM(statut='absent') AS absences, SUM(statut='retard') AS retards,
                         COUNT(*) AS total FROM presence WHERE eleve_id=%s AND date>=%s""", (eid, depuis))
    total = stats["total"] or 0
    taux = round(100 * ((stats["presents"] or 0) + (stats["retards"] or 0)) / total, 1) if total else None
    evenements = lister("""SELECT date, statut, motif FROM presence WHERE eleve_id=%s AND statut<>'present'
                           ORDER BY date DESC LIMIT 20""", (eid,))
    return jsonify({"ok": True, "appreciations": apps, "historique": histo,
                    "presences": {"taux": taux, "absences": int(stats["absences"] or 0), "retards": int(stats["retards"] or 0),
                                  "jours": total, "evenements": evenements}})


# ------------------------------------------------------------------ paiements
@bp.get("/enfants/<int:eid>/paiements")
@parent_requis
def paiements(eid):
    if (r := garde(eid)):
        return r
    aujourd_hui = date.today().isoformat()
    frais = lister("SELECT * FROM v_paiements_par_frais WHERE eleve_id=%s ORDER BY type DESC, echeance", (eid,))
    for f in frais:
        f["reste"] = f["montant"] - f["paye"]
        f["statut"] = ("paye" if f["reste"] <= 0 else "en_retard" if f["echeance"] < aujourd_hui
                       else "partiel" if f["paye"] > 0 else "a_payer")
    histo = lister("""SELECT p.id, p.reference, p.montant, p.moyen, p.banque, p.date_versement, p.statut, p.date, f.libelle, f.type
                      FROM paiement p JOIN frais f ON f.id=p.frais_id WHERE p.eleve_id=%s AND p.statut='confirme'
                      ORDER BY p.date DESC""", (eid,))
    ec = un("""SELECT ec.devise, ec.nom, ec.banque_nom, ec.banque_compte, ec.banque_intitule, ec.adresse, ec.telephone
               FROM eleve e JOIN ecole ec ON ec.id=e.ecole_id WHERE e.id=%s""", (eid,))
    # Paiement à la banque : le parent verse, puis présente le bordereau à l'école qui l'enregistre
    banque = {"nom": ec["banque_nom"], "compte": ec["banque_compte"], "intitule": ec["banque_intitule"] or ec["nom"],
              "ecole": ec["nom"], "adresse_ecole": ec["adresse"], "telephone_ecole": ec["telephone"]}
    return jsonify({"ok": True, "devise": ec["devise"], "frais": frais, "historique": histo, "resume": etat_frais(eid), "banque": banque})


@bp.get("/paiements/<int:pid>/recu.pdf")
@parent_requis
def recu(pid):
    p = un("""SELECT p.*, f.libelle, e.prenom, e.nom, e.matricule, c.nom AS classe, ec.nom AS ecole, ec.devise, ec.annee_scolaire
              FROM paiement p JOIN frais f ON f.id=p.frais_id JOIN eleve e ON e.id=p.eleve_id
              LEFT JOIN classe c ON c.id=e.classe_id JOIN ecole ec ON ec.id=e.ecole_id WHERE p.id=%s""", (pid,))
    if not p or not lien_valide(p["eleve_id"]):
        return erreur("Reçu introuvable.", 404)
    return Response(recu_pdf(p), mimetype="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="Recu_{p["reference"]}.pdf"'})


# ------------------------------------------------------------------ vie scolaire
@bp.get("/enfants/<int:eid>/horaire")
@parent_requis
def horaire(eid):
    if (r := garde(eid)):
        return r
    lignes = lister("""SELECT h.jour, h.heure_debut, h.heure_fin, c.nom AS cours FROM horaire h JOIN cours c ON c.id=h.cours_id
                       JOIN eleve e ON e.classe_id=h.classe_id WHERE e.id=%s ORDER BY h.jour, h.heure_debut""", (eid,))
    jours = {1: "Lundi", 2: "Mardi", 3: "Mercredi", 4: "Jeudi", 5: "Vendredi", 6: "Samedi"}
    semaine = [{"jour": jours[j], "numero": j, "cours": [l for l in lignes if l["jour"] == j]} for j in sorted({l["jour"] for l in lignes})]
    return jsonify({"ok": True, "semaine": semaine})


@bp.get("/enfants/<int:eid>/devoirs")
@parent_requis
def devoirs(eid):
    if (r := garde(eid)):
        return r
    lignes = lister("""SELECT d.titre, d.description, d.date_remise, c.nom AS cours FROM devoir d LEFT JOIN cours c ON c.id=d.cours_id
                       JOIN eleve e ON e.classe_id=d.classe_id WHERE e.id=%s AND d.date_remise >= CURDATE() - INTERVAL 7 DAY
                       ORDER BY d.date_remise""", (eid,))
    return jsonify({"ok": True, "devoirs": lignes})


@bp.get("/enfants/<int:eid>/calendrier")
@parent_requis
def calendrier(eid):
    if (r := garde(eid)):
        return r
    lignes = lister("""SELECT ev.titre, ev.type, ev.date_debut, ev.date_fin FROM evenement ev JOIN eleve e ON e.ecole_id=ev.ecole_id
                       WHERE e.id=%s ORDER BY ev.date_debut""", (eid,))
    return jsonify({"ok": True, "evenements": lignes})


@bp.get("/annonces")
@parent_requis
def annonces():
    lignes = lister("""SELECT DISTINCT a.id, a.titre, a.contenu, a.cible, a.date, ec.nom AS ecole, cl.nom AS classe,
                              CONCAT(u.prenom,' ',u.nom) AS auteur
                       FROM annonce a JOIN ecole ec ON ec.id=a.ecole_id LEFT JOIN classe cl ON cl.id=a.classe_id
                       LEFT JOIN utilisateur u ON u.id=a.auteur_id
                       JOIN eleve e ON e.ecole_id=a.ecole_id
                       JOIN parent_eleve pe ON pe.eleve_id=e.id AND pe.parent_id=%s AND pe.statut='valide'
                       WHERE a.cible='ecole' OR (a.cible='classe' AND a.classe_id=e.classe_id) OR a.cible='retard_paiement'
                       ORDER BY a.date DESC""", (g.utilisateur["id"],))
    # les annonces "retard de paiement" ne concernent que les parents en retard
    enfants_retard = {e["ecole_id"] for e in lister(
        """SELECT DISTINCT e.ecole_id FROM v_paiements_par_frais v JOIN eleve e ON e.id=v.eleve_id
           JOIN parent_eleve pe ON pe.eleve_id=e.id AND pe.parent_id=%s AND pe.statut='valide'
           WHERE v.type='scolaire' AND v.paye < v.montant AND v.echeance < CURDATE()""", (g.utilisateur["id"],))}
    ecoles_retard = {un("SELECT nom FROM ecole WHERE id=%s", (i,))["nom"] for i in enfants_retard}
    lignes = [a for a in lignes if a["cible"] != "retard_paiement" or a["ecole"] in ecoles_retard]
    return jsonify({"ok": True, "annonces": lignes})


# ------------------------------------------------------------------ discussion avec l'école
def _interlocuteur(conv):
    if conv["destinataire"] == "titulaire":
        t = un("""SELECT CONCAT(u.prenom,' ',u.nom) AS nom FROM eleve e JOIN classe c ON c.id=e.classe_id
                  JOIN utilisateur u ON u.id=c.titulaire_id WHERE e.id=%s""", (conv["eleve_id"],))
        return t["nom"] if t else "Titulaire"
    return DESTINATAIRES[conv["destinataire"]]


@bp.get("/conversations")
@parent_requis
def conversations():
    convs = lister("""SELECT c.id, c.destinataire, c.eleve_id, c.maj_le, e.prenom AS eleve, ec.nom AS ecole,
                             (SELECT texte FROM message m WHERE m.conversation_id=c.id ORDER BY m.date DESC, m.id DESC LIMIT 1) AS dernier,
                             (SELECT COUNT(*) FROM message m WHERE m.conversation_id=c.id AND m.lu=0 AND m.auteur_id<>%s) AS non_lus
                      FROM conversation c LEFT JOIN eleve e ON e.id=c.eleve_id JOIN ecole ec ON ec.id=c.ecole_id
                      WHERE c.parent_id=%s ORDER BY c.maj_le DESC""", (g.utilisateur["id"], g.utilisateur["id"]))
    for c in convs:
        c["interlocuteur"] = _interlocuteur(c)
        c["role"] = DESTINATAIRES[c["destinataire"]]
    return jsonify({"ok": True, "conversations": convs})


def _notifier_ecole(conv, texte):
    e = un("SELECT e.prenom, e.nom, c.titulaire_id FROM eleve e LEFT JOIN classe c ON c.id=e.classe_id WHERE e.id=%s", (conv["eleve_id"],))
    if conv["destinataire"] == "titulaire" and e and e["titulaire_id"]:
        cibles = [e["titulaire_id"]]
    elif conv["destinataire"] == "comptabilite":
        cibles = personnel(conv["ecole_id"], ("comptable",))
    else:
        cibles = personnel(conv["ecole_id"], ("admin", "directeur_etudes"))
    u = g.utilisateur
    notifier(cibles or personnel(conv["ecole_id"]), "message", "Nouveau message",
             f"{u['prenom']} {u['nom']} : {(texte or 'pièce jointe')[:80]}", conv["eleve_id"])


@bp.post("/conversations")
@parent_requis
def nouvelle_conversation():
    d = request.get_json(silent=True) or {}
    eid, dest, texte = d.get("eleve_id"), d.get("destinataire"), (d.get("texte") or "").strip()
    if dest not in DESTINATAIRES:
        return erreur("Destinataire invalide.")
    if not eid or not lien_valide(eid):
        return erreur("Choisissez un de vos enfants.")
    if not texte:
        return erreur("Écrivez votre message.")
    ecole_id = un("SELECT ecole_id FROM eleve WHERE id=%s", (eid,))["ecole_id"]
    conv = un("SELECT * FROM conversation WHERE parent_id=%s AND eleve_id=%s AND destinataire=%s",
              (g.utilisateur["id"], eid, dest))
    if not conv:
        cid = executer("INSERT INTO conversation (ecole_id, parent_id, eleve_id, destinataire) VALUES (%s,%s,%s,%s)",
                       (ecole_id, g.utilisateur["id"], eid, dest))
        conv = un("SELECT * FROM conversation WHERE id=%s", (cid,))
    executer("INSERT INTO message (conversation_id, auteur_id, texte) VALUES (%s,%s,%s)", (conv["id"], g.utilisateur["id"], texte))
    executer("UPDATE conversation SET maj_le=NOW() WHERE id=%s", (conv["id"],))
    _notifier_ecole(conv, texte)
    return jsonify({"ok": True, "conversation_id": conv["id"]}), 201


@bp.get("/conversations/<int:cid>/messages")
@parent_requis
def messages(cid):
    conv = un("SELECT * FROM conversation WHERE id=%s AND parent_id=%s", (cid, g.utilisateur["id"]))
    if not conv:
        return erreur("Conversation introuvable.", 404)
    executer("UPDATE message SET lu=1 WHERE conversation_id=%s AND auteur_id<>%s", (cid, g.utilisateur["id"]))
    msgs = lister("""SELECT m.id, m.texte, m.piece_jointe, m.lu, m.date, m.auteur_id, CONCAT(u.prenom,' ',u.nom) AS auteur
                     FROM message m JOIN utilisateur u ON u.id=m.auteur_id WHERE m.conversation_id=%s ORDER BY m.date, m.id""", (cid,))
    for m in msgs:
        m["moi"] = m["auteur_id"] == g.utilisateur["id"]
    e = un("SELECT prenom FROM eleve WHERE id=%s", (conv["eleve_id"],)) if conv["eleve_id"] else None
    return jsonify({"ok": True, "messages": msgs, "interlocuteur": _interlocuteur(conv),
                    "role": DESTINATAIRES[conv["destinataire"]], "eleve": e["prenom"] if e else None,
                    "horaires": "Réponses du lundi au vendredi, de 7 h 30 à 16 h"})


@bp.post("/conversations/<int:cid>/messages")
@parent_requis
def envoyer(cid):
    conv = un("SELECT * FROM conversation WHERE id=%s AND parent_id=%s", (cid, g.utilisateur["id"]))
    if not conv:
        return erreur("Conversation introuvable.", 404)
    texte = (request.form.get("texte") if request.form else None) or (request.get_json(silent=True) or {}).get("texte")
    texte = (texte or "").strip() or None
    piece = None
    if "fichier" in request.files and request.files["fichier"].filename:
        try:
            piece = enregistrer_fichier(request.files["fichier"])
        except ValueError as exc:
            return erreur(str(exc))
    if not texte and not piece:
        return erreur("Message vide.")
    mid = executer("INSERT INTO message (conversation_id, auteur_id, texte, piece_jointe) VALUES (%s,%s,%s,%s)",
                   (cid, g.utilisateur["id"], texte, piece))
    executer("UPDATE conversation SET maj_le=NOW() WHERE id=%s", (cid,))
    _notifier_ecole(conv, texte)
    return jsonify({"ok": True, "message_id": mid}), 201
