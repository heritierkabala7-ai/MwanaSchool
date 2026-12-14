"""API de l'espace École (tableau de bord web) : administration, direction des études, enseignants, comptabilité."""
import csv
import io
import random
from datetime import date

from flask import Blueprint, Response, g, jsonify, request

from database import executer, lister, un
from securite import connecte, erreur, est_email, hacher, mdp_valide, normaliser_telephone
from services.bulletin import APPRECIATIONS, LIBELLES, PERIODES, bulletin_eleve, calcul_classe, maxima, mention
from services.notifications import generer_rappels, notifier, parents_de
from services.pdf import bulletin_pdf, recu_pdf
from routes.commun import enregistrer_fichier

bp = Blueprint("admin", __name__, url_prefix="/api/admin")

TOUS = ("admin", "directeur_etudes", "enseignant", "comptable")
DIRECTION = ("admin", "directeur_etudes")
FINANCES = ("admin", "comptable")
PEDAGOGIE = ("admin", "directeur_etudes", "enseignant")
MOYENS = {"banque": "Banque", "especes": "Espèces"}
ROLES = {"admin": "Administration", "directeur_etudes": "Directeur des études", "enseignant": "Enseignant", "comptable": "Comptable"}


def ecole_id():
    return g.utilisateur["ecole_id"]


def audit(action, cible, avant=None, apres=None):
    executer("INSERT INTO journal_audit (ecole_id, utilisateur_id, action, cible, ancienne_valeur, nouvelle_valeur) "
             "VALUES (%s,%s,%s,%s,%s,%s)", (ecole_id(), g.utilisateur["id"], action, cible,
                                          None if avant is None else str(avant), None if apres is None else str(apres)))


def classe_de_lecole(cid):
    return un("SELECT * FROM classe WHERE id=%s AND ecole_id=%s", (cid, ecole_id()))


def eleve_de_lecole(eid):
    return un("SELECT * FROM eleve WHERE id=%s AND ecole_id=%s", (eid, ecole_id()))


def classes_enseignant():
    """Classes visibles par un enseignant : celles dont il est titulaire ou où il donne un cours."""
    return {r["id"] for r in lister("""SELECT DISTINCT c.id FROM classe c LEFT JOIN cours co ON co.classe_id=c.id
                                       WHERE c.ecole_id=%s AND (c.titulaire_id=%s OR co.enseignant_id=%s)""",
                                    (ecole_id(), g.utilisateur["id"], g.utilisateur["id"]))}


def peut_voir_classe(cid):
    if not classe_de_lecole(cid):
        return False
    return g.utilisateur["role"] != "enseignant" or cid in classes_enseignant()


def nb(v):
    return int(v or 0)


# ====================================================================== TABLEAU DE BORD
@bp.get("/tableau-de-bord")
@connecte(*TOUS)
def tableau_de_bord():
    eco = ecole_id()
    ecole = un("SELECT nom, annee_scolaire, devise FROM ecole WHERE id=%s", (eco,))
    classes = lister("SELECT id, nom FROM classe WHERE ecole_id=%s ORDER BY niveau DESC, nom", (eco,))
    tous_pct, par_classe = [], []
    en_difficulte = 0
    for c in classes:
        res = calcul_classe(c["id"], seulement_publie=False)
        pcts = [r["pourcentage"] for r in res.values() if r["pourcentage"] is not None]
        tous_pct += pcts
        en_difficulte += sum(1 for p in pcts if p < 50)
        par_classe.append({"classe": c["nom"], "id": c["id"],
                           "taux_reussite": round(100 * sum(p >= 50 for p in pcts) / len(pcts), 1) if pcts else 0,
                           "moyenne": round(sum(pcts) / len(pcts), 1) if pcts else None})
    evol = []
    for p in PERIODES:
        r = un("""SELECT SUM(n.valeur) AS o, SUM(CASE WHEN n.periode LIKE 'EX%%' THEN co.maxima_examen ELSE co.maxima_periode END) AS m
                  FROM note n JOIN cours co ON co.id=n.cours_id JOIN classe c ON c.id=co.classe_id
                  WHERE c.ecole_id=%s AND n.periode=%s""", (eco, p))
        if r and r["m"]:
            evol.append({"periode": LIBELLES[p], "moyenne": round(100 * r["o"] / r["m"], 1)})
    rec = lister("""SELECT v.type, SUM(v.montant) AS attendu, SUM(LEAST(v.paye, v.montant)) AS paye,
                           SUM(CASE WHEN v.echeance < CURDATE() THEN v.montant - LEAST(v.paye, v.montant) ELSE 0 END) AS en_retard
                    FROM v_paiements_par_frais v JOIN eleve e ON e.id=v.eleve_id
                    WHERE e.ecole_id=%s AND e.statut='actif' GROUP BY v.type""", (eco,))
    recouvrement = {r["type"]: {"attendu": r["attendu"], "paye": r["paye"], "en_retard": r["en_retard"],
                                "taux": round(100 * r["paye"] / r["attendu"], 1) if r["attendu"] else 0} for r in rec}
    debiteurs = un("""SELECT COUNT(DISTINCT v.eleve_id) AS n FROM v_paiements_par_frais v JOIN eleve e ON e.id=v.eleve_id
                      WHERE e.ecole_id=%s AND e.statut='actif' AND v.type='scolaire' AND v.paye < v.montant AND v.echeance < CURDATE()""", (eco,))["n"]
    derniers = lister("""SELECT p.id, p.montant, p.moyen, p.banque, p.date, p.reference, f.libelle, CONCAT(e.prenom,' ',e.nom) AS eleve, c.nom AS classe
                         FROM paiement p JOIN eleve e ON e.id=p.eleve_id JOIN frais f ON f.id=p.frais_id LEFT JOIN classe c ON c.id=e.classe_id
                         WHERE e.ecole_id=%s AND p.statut='confirme' ORDER BY p.date DESC LIMIT 6""", (eco,))
    for d in derniers:
        d["moyen_libelle"] = d["banque"] or MOYENS[d["moyen"]]
    rattach = un("""SELECT COUNT(*) AS n FROM parent_eleve pe JOIN eleve e ON e.id=pe.eleve_id
                    WHERE e.ecole_id=%s AND pe.statut='en_attente'""", (eco,))["n"]
    non_lus = un("""SELECT COUNT(*) AS n FROM message m JOIN conversation c ON c.id=m.conversation_id
                    WHERE c.ecole_id=%s AND m.lu=0 AND m.auteur_id=c.parent_id""", (eco,))["n"]
    absents = un("""SELECT COUNT(*) AS n FROM presence p JOIN eleve e ON e.id=p.eleve_id
                    WHERE e.ecole_id=%s AND p.date=(SELECT MAX(date) FROM presence) AND p.statut='absent'""", (eco,))["n"]
    return jsonify({"ok": True, "ecole": ecole,
                    "indicateurs": {
                        "eleves": un("SELECT COUNT(*) AS n FROM eleve WHERE ecole_id=%s AND statut='actif'", (eco,))["n"],
                        "classes": len(classes),
                        "personnel": un("SELECT COUNT(*) AS n FROM utilisateur WHERE ecole_id=%s AND actif=1", (eco,))["n"],
                        "enseignants": un("SELECT COUNT(*) AS n FROM utilisateur WHERE ecole_id=%s AND role='enseignant' AND actif=1", (eco,))["n"],
                        "parents": un("""SELECT COUNT(DISTINCT pe.parent_id) AS n FROM parent_eleve pe JOIN eleve e ON e.id=pe.eleve_id
                                         WHERE e.ecole_id=%s AND pe.statut='valide'""", (eco,))["n"],
                        "moyenne": round(sum(tous_pct) / len(tous_pct), 1) if tous_pct else None,
                        "taux_reussite": round(100 * sum(p >= 50 for p in tous_pct) / len(tous_pct), 1) if tous_pct else None,
                        "taux_echec": round(100 * sum(p < 50 for p in tous_pct) / len(tous_pct), 1) if tous_pct else None,
                    },
                    "par_classe": par_classe, "evolution": evol, "recouvrement": recouvrement, "derniers_paiements": derniers,
                    "a_traiter": {"en_difficulte": en_difficulte, "debiteurs": debiteurs, "rattachements": rattach,
                                  "messages_non_lus": non_lus, "absents_dernier_jour": absents}})


# ====================================================================== ÉLÈVES
def _matricule():
    eco = un("SELECT code, annee_scolaire FROM ecole WHERE id=%s", (ecole_id(),))
    annee = eco["annee_scolaire"][:4]
    prefixe = f"{eco['code']}-{annee}-"
    dernier = un("SELECT matricule FROM eleve WHERE matricule LIKE %s ORDER BY matricule DESC LIMIT 1", (prefixe + "%",))
    n = int(dernier["matricule"].rsplit("-", 1)[1]) + 1 if dernier else 1
    return f"{prefixe}{n:04d}"


def _code_parent():
    return "-".join(f"{random.SystemRandom().randint(10, 99)}" for _ in range(3))


@bp.get("/eleves")
@connecte(*TOUS)
def eleves():
    filtres, params = ["e.ecole_id=%s"], [ecole_id()]
    if request.args.get("classe_id"):
        filtres.append("e.classe_id=%s")
        params.append(request.args["classe_id"])
    if request.args.get("q"):
        filtres.append("(e.nom LIKE %s OR e.prenom LIKE %s OR e.post_nom LIKE %s OR e.matricule LIKE %s)")
        params += ["%" + request.args["q"] + "%"] * 4
    if request.args.get("statut"):
        filtres.append("e.statut=%s")
        params.append(request.args["statut"])
    if g.utilisateur["role"] == "enseignant":
        ids = classes_enseignant() or {0}
        filtres.append(f"e.classe_id IN ({','.join(str(i) for i in ids)})")
    lignes = lister(f"""SELECT e.id, e.matricule, e.nom, e.post_nom, e.prenom, e.sexe, e.date_naissance, e.statut, e.photo,
                               e.code_parent, e.classe_id, c.nom AS classe,
                               (SELECT COUNT(*) FROM parent_eleve pe WHERE pe.eleve_id=e.id AND pe.statut='valide') AS parents
                        FROM eleve e LEFT JOIN classe c ON c.id=e.classe_id WHERE {' AND '.join(filtres)}
                        ORDER BY c.nom, e.nom, e.prenom""", params)
    cache = {}
    for e in lignes:
        if e["classe_id"] not in cache:
            cache[e["classe_id"]] = calcul_classe(e["classe_id"], False) if e["classe_id"] else {}
        e["pourcentage"] = cache[e["classe_id"]].get(e["id"], {}).get("pourcentage")
        if g.utilisateur["role"] not in DIRECTION:
            e.pop("code_parent")
    return jsonify({"ok": True, "eleves": lignes})


def _donnees_eleve(d):
    champs = {k: (d.get(k) or None) for k in ("nom", "post_nom", "prenom", "sexe", "date_naissance", "lieu_naissance",
                                               "adresse", "urgence_nom", "urgence_telephone", "classe_id")}
    for k in ("nom", "post_nom", "prenom"):
        if champs[k]:
            champs[k] = champs[k].strip()
    if not champs["nom"] or not champs["prenom"]:
        raise ValueError("Le nom et le prénom sont obligatoires.")
    if champs["sexe"] not in ("M", "F"):
        raise ValueError("Sexe invalide (M ou F).")
    if champs["classe_id"] and not classe_de_lecole(champs["classe_id"]):
        raise ValueError("Classe invalide.")
    if champs["urgence_telephone"]:
        champs["urgence_telephone"] = normaliser_telephone(champs["urgence_telephone"]) or champs["urgence_telephone"]
    return champs


@bp.post("/eleves")
@connecte(*DIRECTION)
def creer_eleve():
    try:
        c = _donnees_eleve(request.get_json(silent=True) or {})
    except ValueError as exc:
        return erreur(str(exc))
    mat, code = _matricule(), _code_parent()
    eid = executer("""INSERT INTO eleve (ecole_id, classe_id, matricule, code_parent, nom, post_nom, prenom, sexe, date_naissance,
                      lieu_naissance, adresse, urgence_nom, urgence_telephone) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                   (ecole_id(), c["classe_id"], mat, code, c["nom"], c["post_nom"], c["prenom"], c["sexe"], c["date_naissance"],
                    c["lieu_naissance"], c["adresse"], c["urgence_nom"], c["urgence_telephone"]))
    audit("inscription_eleve", f"{c['prenom']} {c['nom']}", None, mat)
    return jsonify({"ok": True, "id": eid, "matricule": mat, "code_parent": code}), 201


@bp.get("/eleves/<int:eid>")
@connecte(*TOUS)
def eleve(eid):
    e = eleve_de_lecole(eid)
    if not e or (e["classe_id"] and not peut_voir_classe(e["classe_id"])):
        return erreur("Élève introuvable.", 404)
    e["parents"] = lister("""SELECT u.id, u.prenom, u.nom, u.telephone, u.email, pe.lien, pe.statut FROM parent_eleve pe
                             JOIN utilisateur u ON u.id=pe.parent_id WHERE pe.eleve_id=%s""", (eid,))
    e["bulletin"] = bulletin_eleve(eid, seulement_publie=False)
    e["paiements"] = lister("SELECT * FROM v_paiements_par_frais WHERE eleve_id=%s ORDER BY type DESC, echeance", (eid,))
    if g.utilisateur["role"] not in DIRECTION:
        e.pop("code_parent")
    return jsonify({"ok": True, "eleve": e})


@bp.put("/eleves/<int:eid>")
@connecte(*DIRECTION)
def modifier_eleve(eid):
    e = eleve_de_lecole(eid)
    if not e:
        return erreur("Élève introuvable.", 404)
    d = request.get_json(silent=True) or {}
    try:
        c = _donnees_eleve(d)
    except ValueError as exc:
        return erreur(str(exc))
    statut = d.get("statut") if d.get("statut") in ("actif", "transfere", "abandon") else e["statut"]
    executer("""UPDATE eleve SET nom=%s, post_nom=%s, prenom=%s, sexe=%s, date_naissance=%s, lieu_naissance=%s, adresse=%s,
                urgence_nom=%s, urgence_telephone=%s, classe_id=%s, statut=%s WHERE id=%s""",
             (c["nom"], c["post_nom"], c["prenom"], c["sexe"], c["date_naissance"], c["lieu_naissance"], c["adresse"],
              c["urgence_nom"], c["urgence_telephone"], c["classe_id"], statut, eid))
    if str(e["classe_id"]) != str(c["classe_id"]):
        audit("changement_classe", f"{e['prenom']} {e['nom']}", e["classe_id"], c["classe_id"])
    if e["statut"] != statut:
        audit("changement_statut", f"{e['prenom']} {e['nom']}", e["statut"], statut)
    return jsonify({"ok": True})


@bp.post("/eleves/<int:eid>/nouveau-code")
@connecte(*DIRECTION)
def nouveau_code(eid):
    e = eleve_de_lecole(eid)
    if not e:
        return erreur("Élève introuvable.", 404)
    code = _code_parent()
    executer("UPDATE eleve SET code_parent=%s WHERE id=%s", (code, eid))
    audit("nouveau_code_parent", f"{e['prenom']} {e['nom']}")
    return jsonify({"ok": True, "code_parent": code})


@bp.post("/eleves/<int:eid>/photo")
@connecte(*DIRECTION)
def photo_eleve(eid):
    if not eleve_de_lecole(eid):
        return erreur("Élève introuvable.", 404)
    if "fichier" not in request.files:
        return erreur("Aucune photo envoyée.")
    try:
        nom = enregistrer_fichier(request.files["fichier"])
    except ValueError as exc:
        return erreur(str(exc))
    executer("UPDATE eleve SET photo=%s WHERE id=%s", (nom, eid))
    return jsonify({"ok": True, "photo": nom})


@bp.post("/eleves/import")
@connecte(*DIRECTION)
def importer_eleves():
    """Import d'une liste d'élèves : fichier .csv (séparateur ;) ou .xlsx.
    Colonnes : nom ; post_nom ; prenom ; sexe ; date_naissance (AAAA-MM-JJ) ; lieu_naissance ; classe (nom exact)"""
    f = request.files.get("fichier")
    if not f:
        return erreur("Choisissez un fichier CSV ou Excel.")
    nom = (f.filename or "").lower()
    lignes = []
    if nom.endswith(".xlsx"):
        from openpyxl import load_workbook
        ws = load_workbook(io.BytesIO(f.read()), read_only=True).active
        rangs = list(ws.iter_rows(values_only=True))
        entetes = [str(x or "").strip().lower() for x in rangs[0]]
        lignes = [dict(zip(entetes, r)) for r in rangs[1:] if any(r)]
    elif nom.endswith(".csv"):
        texte = f.read().decode("utf-8-sig", errors="replace")
        sep = ";" if texte.count(";") >= texte.count(",") else ","
        lignes = [{(k or "").strip().lower(): v for k, v in r.items()} for r in csv.DictReader(io.StringIO(texte), delimiter=sep)]
    else:
        return erreur("Format non pris en charge : utilisez .csv ou .xlsx.")
    classes = {c["nom"].lower(): c["id"] for c in lister("SELECT id, nom FROM classe WHERE ecole_id=%s", (ecole_id(),))}
    crees, erreurs = 0, []
    for i, l in enumerate(lignes, start=2):
        try:
            cl = str(l.get("classe") or "").strip().lower()
            d = {"nom": str(l.get("nom") or ""), "post_nom": str(l.get("post_nom") or ""), "prenom": str(l.get("prenom") or ""),
                 "sexe": str(l.get("sexe") or "").strip().upper()[:1], "date_naissance": str(l.get("date_naissance") or "")[:10] or None,
                 "lieu_naissance": str(l.get("lieu_naissance") or "") or None, "classe_id": classes.get(cl)}
            if cl and not d["classe_id"]:
                raise ValueError(f"classe « {l.get('classe')} » inconnue")
            c = _donnees_eleve(d)
            executer("""INSERT INTO eleve (ecole_id, classe_id, matricule, code_parent, nom, post_nom, prenom, sexe, date_naissance, lieu_naissance)
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                     (ecole_id(), c["classe_id"], _matricule(), _code_parent(), c["nom"], c["post_nom"], c["prenom"], c["sexe"],
                      c["date_naissance"], c["lieu_naissance"]))
            crees += 1
        except Exception as exc:
            erreurs.append(f"Ligne {i} : {exc}")
    audit("import_eleves", f"{crees} élève(s) importé(s)")
    return jsonify({"ok": True, "crees": crees, "erreurs": erreurs[:30]})


# ====================================================================== RATTACHEMENTS PARENT-ÉLÈVE
@bp.get("/rattachements")
@connecte(*DIRECTION)
def rattachements():
    lignes = lister("""SELECT pe.id, pe.lien, pe.statut, pe.demande_le, pe.traite_le, e.id AS eleve_id, e.matricule,
                              CONCAT(e.prenom,' ',e.nom) AS eleve, c.nom AS classe, CONCAT(u.prenom,' ',u.nom) AS parent,
                              u.telephone, u.email
                       FROM parent_eleve pe JOIN eleve e ON e.id=pe.eleve_id JOIN utilisateur u ON u.id=pe.parent_id
                       LEFT JOIN classe c ON c.id=e.classe_id WHERE e.ecole_id=%s
                       ORDER BY pe.statut='en_attente' DESC, pe.demande_le DESC LIMIT 200""", (ecole_id(),))
    return jsonify({"ok": True, "rattachements": lignes})


@bp.post("/rattachements/<int:rid>")
@connecte(*DIRECTION)
def decider_rattachement(rid):
    decision = (request.get_json(silent=True) or {}).get("decision")
    if decision not in ("valide", "refuse"):
        return erreur("Décision invalide.")
    r = un("""SELECT pe.*, e.prenom, e.nom FROM parent_eleve pe JOIN eleve e ON e.id=pe.eleve_id
              WHERE pe.id=%s AND e.ecole_id=%s""", (rid, ecole_id()))
    if not r:
        return erreur("Demande introuvable.", 404)
    executer("UPDATE parent_eleve SET statut=%s, traite_le=NOW() WHERE id=%s", (decision, rid))
    notifier([r["parent_id"]], "rattachement",
             "Enfant ajouté à votre compte" if decision == "valide" else "Demande de rattachement refusée",
             f"{r['prenom']} {r['nom']} " + ("est maintenant visible dans votre espace." if decision == "valide"
                                              else ": contactez l'école pour plus d'informations."), r["eleve_id"], sms=True)
    audit("rattachement_" + decision, f"{r['prenom']} {r['nom']} · parent {r['parent_id']}")
    return jsonify({"ok": True})


# ====================================================================== PERSONNEL
@bp.get("/personnel")
@connecte(*TOUS)
def personnel_liste():
    lignes = lister("""SELECT u.id, u.nom, u.prenom, u.email, u.telephone, u.role, u.fonction, u.actif, u.derniere_connexion,
                              (SELECT GROUP_CONCAT(DISTINCT c.nom SEPARATOR ', ') FROM classe c LEFT JOIN cours co ON co.classe_id=c.id
                               WHERE c.titulaire_id=u.id OR co.enseignant_id=u.id) AS classes
                       FROM utilisateur u WHERE u.ecole_id=%s ORDER BY FIELD(u.role,'admin','directeur_etudes','comptable','enseignant'), u.nom""",
                    (ecole_id(),))
    for u in lignes:
        u["role_libelle"] = ROLES.get(u["role"], u["role"])
    return jsonify({"ok": True, "personnel": lignes})


@bp.post("/personnel")
@connecte("admin")
def creer_personnel():
    d = request.get_json(silent=True) or {}
    email = (d.get("email") or "").strip().lower() or None
    tel = normaliser_telephone(d.get("telephone") or "")
    if not d.get("nom") or not d.get("prenom"):
        return erreur("Nom et prénom obligatoires.")
    if d.get("role") not in ROLES:
        return erreur("Rôle invalide.")
    if not email or not est_email(email):
        return erreur("Un e-mail valide est obligatoire pour le personnel.")
    if un("SELECT id FROM utilisateur WHERE email=%s", (email,)) or (tel and un("SELECT id FROM utilisateur WHERE telephone=%s", (tel,))):
        return erreur("E-mail ou téléphone déjà utilisé.", 409)
    mdp = d.get("mot_de_passe") or "Mwana@" + str(random.randint(1000, 9999))
    if (msg := mdp_valide(mdp)):
        return erreur(msg)
    uid = executer("""INSERT INTO utilisateur (ecole_id, nom, prenom, email, telephone, mot_de_passe, role, fonction, email_verifie)
                      VALUES (%s,%s,%s,%s,%s,%s,%s,%s,1)""",
                   (ecole_id(), d["nom"].strip(), d["prenom"].strip(), email, tel, hacher(mdp), d["role"], d.get("fonction")))
    audit("creation_compte", f"{d['prenom']} {d['nom']} ({ROLES[d['role']]})")
    return jsonify({"ok": True, "id": uid, "mot_de_passe_provisoire": mdp}), 201


@bp.put("/personnel/<int:uid>")
@connecte("admin")
def modifier_personnel(uid):
    u = un("SELECT * FROM utilisateur WHERE id=%s AND ecole_id=%s", (uid, ecole_id()))
    if not u:
        return erreur("Membre introuvable.", 404)
    d = request.get_json(silent=True) or {}
    role = d.get("role") if d.get("role") in ROLES else u["role"]
    actif = 1 if d.get("actif", u["actif"]) else 0
    if uid == g.utilisateur["id"] and (not actif or role != "admin"):
        return erreur("Vous ne pouvez pas désactiver ou rétrograder votre propre compte.")
    tel = normaliser_telephone(d.get("telephone") or "") if d.get("telephone") else u["telephone"]
    executer("UPDATE utilisateur SET nom=%s, prenom=%s, telephone=%s, role=%s, fonction=%s, actif=%s WHERE id=%s",
             (d.get("nom") or u["nom"], d.get("prenom") or u["prenom"], tel, role, d.get("fonction", u["fonction"]), actif, uid))
    if role != u["role"] or actif != u["actif"]:
        audit("modification_droits", f"{u['prenom']} {u['nom']}", f"{u['role']}/{u['actif']}", f"{role}/{actif}")
    return jsonify({"ok": True})


@bp.post("/personnel/<int:uid>/reinitialiser")
@connecte("admin")
def reinit_personnel(uid):
    u = un("SELECT * FROM utilisateur WHERE id=%s AND ecole_id=%s", (uid, ecole_id()))
    if not u:
        return erreur("Membre introuvable.", 404)
    mdp = "Mwana@" + str(random.randint(1000, 9999))
    executer("UPDATE utilisateur SET mot_de_passe=%s WHERE id=%s", (hacher(mdp), uid))
    audit("reinitialisation_mdp", f"{u['prenom']} {u['nom']}")
    return jsonify({"ok": True, "mot_de_passe_provisoire": mdp})


# ====================================================================== CLASSES ET COURS
@bp.get("/classes")
@connecte(*TOUS)
def classes():
    lignes = lister("""SELECT c.id, c.nom, c.niveau, c.section, c.titulaire_id, CONCAT(u.prenom,' ',u.nom) AS titulaire,
                              (SELECT COUNT(*) FROM eleve e WHERE e.classe_id=c.id AND e.statut='actif') AS effectif,
                              (SELECT COUNT(*) FROM cours co WHERE co.classe_id=c.id) AS nb_cours
                       FROM classe c LEFT JOIN utilisateur u ON u.id=c.titulaire_id WHERE c.ecole_id=%s
                       ORDER BY c.niveau DESC, c.nom""", (ecole_id(),))
    if g.utilisateur["role"] == "enseignant":
        mes = classes_enseignant()
        lignes = [c for c in lignes if c["id"] in mes]
    for c in lignes:
        c["publiees"] = [r["periode"] for r in lister("SELECT periode FROM publication_bulletin WHERE classe_id=%s", (c["id"],))]
    return jsonify({"ok": True, "classes": lignes})


@bp.post("/classes")
@connecte(*DIRECTION)
def creer_classe():
    d = request.get_json(silent=True) or {}
    if not d.get("nom") or not d.get("niveau"):
        return erreur("Nom et niveau obligatoires.")
    tit = d.get("titulaire_id") or None
    if tit and not un("SELECT id FROM utilisateur WHERE id=%s AND ecole_id=%s", (tit, ecole_id())):
        return erreur("Titulaire invalide.")
    cid = executer("INSERT INTO classe (ecole_id, nom, niveau, section, titulaire_id) VALUES (%s,%s,%s,%s,%s)",
                   (ecole_id(), d["nom"].strip(), d["niveau"], d.get("section") or None, tit))
    # cours par défaut si demandé
    if d.get("cours_par_defaut"):
        for i, (n, mp, me) in enumerate([("Mathématiques", 20, 40), ("Français", 20, 40), ("Sciences", 10, 20), ("Histoire", 10, 20),
                                         ("Géographie", 10, 20), ("Anglais", 10, 20), ("Éduc. civique", 10, 20), ("Religion", 10, 20)]):
            executer("INSERT INTO cours (classe_id, nom, maxima_periode, maxima_examen, enseignant_id, ordre) VALUES (%s,%s,%s,%s,%s,%s)",
                     (cid, n, mp, me, tit, i + 1))
    audit("creation_classe", d["nom"])
    return jsonify({"ok": True, "id": cid}), 201


@bp.put("/classes/<int:cid>")
@connecte(*DIRECTION)
def modifier_classe(cid):
    c = classe_de_lecole(cid)
    if not c:
        return erreur("Classe introuvable.", 404)
    d = request.get_json(silent=True) or {}
    executer("UPDATE classe SET nom=%s, niveau=%s, section=%s, titulaire_id=%s WHERE id=%s",
             (d.get("nom") or c["nom"], d.get("niveau") or c["niveau"], d.get("section") or None, d.get("titulaire_id") or None, cid))
    return jsonify({"ok": True})


@bp.get("/classes/<int:cid>/cours")
@connecte(*TOUS)
def cours_classe(cid):
    if not peut_voir_classe(cid):
        return erreur("Classe introuvable.", 404)
    lignes = lister("""SELECT co.*, CONCAT(u.prenom,' ',u.nom) AS enseignant FROM cours co
                       LEFT JOIN utilisateur u ON u.id=co.enseignant_id WHERE co.classe_id=%s ORDER BY co.ordre, co.nom""", (cid,))
    return jsonify({"ok": True, "cours": lignes})


@bp.post("/classes/<int:cid>/cours")
@connecte(*DIRECTION)
def creer_cours(cid):
    if not classe_de_lecole(cid):
        return erreur("Classe introuvable.", 404)
    d = request.get_json(silent=True) or {}
    try:
        mp, me = float(d.get("maxima_periode") or 10), float(d.get("maxima_examen") or 20)
    except ValueError:
        return erreur("Maxima invalides.")
    if not d.get("nom") or mp <= 0 or me <= 0:
        return erreur("Nom et maxima (> 0) obligatoires.")
    ordre = (un("SELECT MAX(ordre) AS m FROM cours WHERE classe_id=%s", (cid,))["m"] or 0) + 1
    coid = executer("INSERT INTO cours (classe_id, nom, maxima_periode, maxima_examen, enseignant_id, ordre) VALUES (%s,%s,%s,%s,%s,%s)",
                    (cid, d["nom"].strip(), mp, me, d.get("enseignant_id") or None, ordre))
    return jsonify({"ok": True, "id": coid}), 201


@bp.put("/cours/<int:coid>")
@connecte(*DIRECTION)
def modifier_cours(coid):
    co = un("SELECT co.* FROM cours co JOIN classe c ON c.id=co.classe_id WHERE co.id=%s AND c.ecole_id=%s", (coid, ecole_id()))
    if not co:
        return erreur("Cours introuvable.", 404)
    d = request.get_json(silent=True) or {}
    executer("UPDATE cours SET nom=%s, maxima_periode=%s, maxima_examen=%s, enseignant_id=%s WHERE id=%s",
             (d.get("nom") or co["nom"], d.get("maxima_periode") or co["maxima_periode"], d.get("maxima_examen") or co["maxima_examen"],
              d.get("enseignant_id") or None, coid))
    return jsonify({"ok": True})


@bp.delete("/cours/<int:coid>")
@connecte(*DIRECTION)
def supprimer_cours(coid):
    co = un("SELECT co.* FROM cours co JOIN classe c ON c.id=co.classe_id WHERE co.id=%s AND c.ecole_id=%s", (coid, ecole_id()))
    if not co:
        return erreur("Cours introuvable.", 404)
    if un("SELECT id FROM note WHERE cours_id=%s LIMIT 1", (coid,)):
        return erreur("Impossible : des notes existent déjà pour ce cours.")
    executer("DELETE FROM cours WHERE id=%s", (coid,))
    audit("suppression_cours", co["nom"])
    return jsonify({"ok": True})


# ====================================================================== NOTES ET BULLETINS
def _peut_saisir(cours):
    u = g.utilisateur
    if u["role"] in DIRECTION:
        return True
    tit = un("SELECT titulaire_id FROM classe WHERE id=%s", (cours["classe_id"],))
    return u["role"] == "enseignant" and (cours["enseignant_id"] == u["id"] or tit["titulaire_id"] == u["id"])


@bp.get("/notes")
@connecte(*PEDAGOGIE)
def grille_notes():
    cid, coid = request.args.get("classe_id", type=int), request.args.get("cours_id", type=int)
    if not cid or not peut_voir_classe(cid):
        return erreur("Choisissez une classe.")
    cours = un("SELECT * FROM cours WHERE id=%s AND classe_id=%s", (coid, cid)) if coid else None
    if not cours:
        cours = un("SELECT * FROM cours WHERE classe_id=%s ORDER BY ordre LIMIT 1", (cid,))
    if not cours:
        return erreur("Aucun cours dans cette classe.")
    eleves = lister("SELECT id, matricule, nom, post_nom, prenom FROM eleve WHERE classe_id=%s AND statut='actif' ORDER BY nom, prenom", (cid,))
    notes = {(n["eleve_id"], n["periode"]): n["valeur"] for n in lister("SELECT eleve_id, periode, valeur FROM note WHERE cours_id=%s", (cours["id"],))}
    for e in eleves:
        e["notes"] = {p: notes.get((e["id"], p)) for p in PERIODES}
        s1 = [e["notes"][p] for p in ("P1", "P2", "EX1") if e["notes"][p] is not None]
        e["S1"] = sum(s1) if s1 else None
        s2 = [e["notes"][p] for p in ("P3", "P4", "EX2") if e["notes"][p] is not None]
        e["S2"] = sum(s2) if s2 else None
        tot = [v for p in PERIODES if (v := e["notes"][p]) is not None]
        mx = sum(maxima(cours, p) for p in PERIODES if e["notes"][p] is not None)
        e["pourcentage"] = round(100 * sum(tot) / mx, 1) if mx else None
    pcts = [e["pourcentage"] for e in eleves if e["pourcentage"] is not None]
    return jsonify({"ok": True, "cours": cours, "eleves": eleves, "peut_saisir": _peut_saisir(cours),
                    "publiees": [r["periode"] for r in lister("SELECT periode FROM publication_bulletin WHERE classe_id=%s", (cid,))],
                    "stats": {"moyenne": round(sum(pcts) / len(pcts), 1) if pcts else None,
                              "reussites": sum(p >= 50 for p in pcts), "echecs": sum(p < 50 for p in pcts), "effectif": len(eleves),
                              "saisies": sum(1 for e in eleves if any(v is not None for v in e["notes"].values()))}})


@bp.put("/notes")
@connecte(*PEDAGOGIE)
def enregistrer_notes():
    d = request.get_json(silent=True) or {}
    cours = un("SELECT co.*, c.nom AS classe FROM cours co JOIN classe c ON c.id=co.classe_id WHERE co.id=%s AND c.ecole_id=%s",
               (d.get("cours_id"), ecole_id()))
    if not cours:
        return erreur("Cours introuvable.", 404)
    if not _peut_saisir(cours):
        return erreur("Vous n'êtes pas autorisé à saisir les notes de ce cours.", 403)
    modifiees = 0
    for n in d.get("notes", []):
        p = n.get("periode")
        if p not in PERIODES:
            return erreur(f"Période invalide : {p}")
        e = un("SELECT id, prenom, nom FROM eleve WHERE id=%s AND classe_id=%s", (n.get("eleve_id"), cours["classe_id"]))
        if not e:
            return erreur("Élève hors de cette classe.")
        ancienne = un("SELECT valeur FROM note WHERE eleve_id=%s AND cours_id=%s AND periode=%s", (e["id"], cours["id"], p))
        v = n.get("valeur")
        if v in (None, ""):
            if ancienne:
                executer("DELETE FROM note WHERE eleve_id=%s AND cours_id=%s AND periode=%s", (e["id"], cours["id"], p))
                audit("suppression_note", f"{e['prenom']} {e['nom']} · {cours['nom']} · {p}", ancienne["valeur"], None)
                modifiees += 1
            continue
        try:
            v = round(float(str(v).replace(",", ".")), 2)
        except ValueError:
            return erreur(f"Note invalide pour {e['prenom']} ({p}).")
        mx = maxima(cours, p)
        if v < 0 or v > mx:
            return erreur(f"La note de {e['prenom']} ({LIBELLES[p]}) doit être entre 0 et {mx:g}.")
        if ancienne and float(ancienne["valeur"]) == v:
            continue
        executer("""INSERT INTO note (eleve_id, cours_id, periode, valeur, saisi_par) VALUES (%s,%s,%s,%s,%s)
                    ON DUPLICATE KEY UPDATE valeur=VALUES(valeur), saisi_par=VALUES(saisi_par)""",
                 (e["id"], cours["id"], p, v, g.utilisateur["id"]))
        if ancienne:  # toute modification d'une note existante est tracée
            audit("modification_note", f"{e['prenom']} {e['nom']} · {cours['nom']} · {p}", f"{ancienne['valeur']:g}", f"{v:g}")
        modifiees += 1
    return jsonify({"ok": True, "modifiees": modifiees})


@bp.get("/bulletins/classe/<int:cid>")
@connecte(*PEDAGOGIE)
def bulletins_classe(cid):
    if not peut_voir_classe(cid):
        return erreur("Classe introuvable.", 404)
    res = calcul_classe(cid, seulement_publie=False)
    eleves = lister("SELECT id, matricule, nom, post_nom, prenom FROM eleve WHERE classe_id=%s AND statut='actif'", (cid,))
    for e in eleves:
        r = res.get(e["id"], {})
        e["pourcentage"], e["place"] = r.get("pourcentage"), r.get("place")
        e["mention"] = mention(r.get("pourcentage"))
    eleves.sort(key=lambda e: e["place"] or 999)
    pubs = lister("""SELECT p.periode, p.publie_le, CONCAT(u.prenom,' ',u.nom) AS par FROM publication_bulletin p
                     LEFT JOIN utilisateur u ON u.id=p.publie_par WHERE p.classe_id=%s""", (cid,))
    saisies = {r["periode"]: r["n"] for r in lister("""SELECT n.periode, COUNT(*) AS n FROM note n JOIN eleve e ON e.id=n.eleve_id
                                                     WHERE e.classe_id=%s GROUP BY n.periode""", (cid,))}
    attendu = len(eleves) * (un("SELECT COUNT(*) AS n FROM cours WHERE classe_id=%s", (cid,))["n"] or 0)
    periodes = [{"code": p, "libelle": LIBELLES[p], "publiee": any(x["periode"] == p for x in pubs),
                 "saisie": round(100 * saisies.get(p, 0) / attendu) if attendu else 0} for p in PERIODES]
    return jsonify({"ok": True, "eleves": eleves, "periodes": periodes, "publications": pubs})


@bp.post("/bulletins/publier")
@connecte(*DIRECTION)
def publier():
    d = request.get_json(silent=True) or {}
    c, p = classe_de_lecole(d.get("classe_id")), d.get("periode")
    if not c or p not in PERIODES:
        return erreur("Classe ou période invalide.")
    if un("SELECT id FROM publication_bulletin WHERE classe_id=%s AND periode=%s", (c["id"], p)):
        return erreur("Cette période est déjà publiée.")
    if not un("SELECT n.id FROM note n JOIN eleve e ON e.id=n.eleve_id WHERE e.classe_id=%s AND n.periode=%s LIMIT 1", (c["id"], p)):
        return erreur("Aucune note saisie pour cette période.")
    executer("INSERT INTO publication_bulletin (classe_id, periode, publie_par) VALUES (%s,%s,%s)", (c["id"], p, g.utilisateur["id"]))
    n = 0
    for e in lister("SELECT id, prenom FROM eleve WHERE classe_id=%s AND statut='actif'", (c["id"],)):
        parents = parents_de(e["id"])
        notifier(parents, "bulletin", "Nouveau bulletin publié", f"Bulletin ({LIBELLES[p]}) de {e['prenom']} disponible.", e["id"])
        n += len(parents)
    audit("publication_bulletin", f"{c['nom']} · {LIBELLES[p]}", None, "publié")
    return jsonify({"ok": True, "parents_notifies": n})


@bp.get("/eleves/<int:eid>/bulletin.pdf")
@connecte(*PEDAGOGIE)
def bulletin_pdf_admin(eid):
    e = eleve_de_lecole(eid)
    if not e or not peut_voir_classe(e["classe_id"]):
        return erreur("Élève introuvable.", 404)
    b = bulletin_eleve(eid, seulement_publie=False)
    return Response(bulletin_pdf(b), mimetype="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="Bulletin_{e["matricule"]}.pdf"'})


# ====================================================================== PRÉSENCES ET CONDUITE
@bp.get("/presences")
@connecte(*PEDAGOGIE)
def presences():
    cid = request.args.get("classe_id", type=int)
    jour = request.args.get("date") or date.today().isoformat()
    if not cid or not peut_voir_classe(cid):
        return erreur("Choisissez une classe.")
    lignes = lister("""SELECT e.id, e.nom, e.prenom, e.matricule, p.statut, p.motif FROM eleve e
                       LEFT JOIN presence p ON p.eleve_id=e.id AND p.date=%s WHERE e.classe_id=%s AND e.statut='actif'
                       ORDER BY e.nom, e.prenom""", (jour, cid))
    return jsonify({"ok": True, "date": jour, "eleves": lignes})


@bp.post("/presences")
@connecte(*PEDAGOGIE)
def enregistrer_presences():
    d = request.get_json(silent=True) or {}
    cid, jour = d.get("classe_id"), d.get("date") or date.today().isoformat()
    if not cid or not peut_voir_classe(cid):
        return erreur("Classe invalide.")
    alertes = 0
    for p in d.get("presences", []):
        if p.get("statut") not in ("present", "absent", "retard"):
            continue
        e = un("SELECT id, prenom FROM eleve WHERE id=%s AND classe_id=%s", (p.get("eleve_id"), cid))
        if not e:
            continue
        avant = un("SELECT statut FROM presence WHERE eleve_id=%s AND date=%s", (e["id"], jour))
        executer("""INSERT INTO presence (eleve_id, date, statut, motif, saisi_par) VALUES (%s,%s,%s,%s,%s)
                    ON DUPLICATE KEY UPDATE statut=VALUES(statut), motif=VALUES(motif), saisi_par=VALUES(saisi_par)""",
                 (e["id"], jour, p["statut"], p.get("motif") or None, g.utilisateur["id"]))
        if p["statut"] != "present" and (not avant or avant["statut"] != p["statut"]):
            titre = "Absence signalée" if p["statut"] == "absent" else "Retard signalé"
            notifier(parents_de(e["id"]), "presence", titre,
                     f"{e['prenom']} : {'absent(e)' if p['statut'] == 'absent' else 'en retard'} le {jour}."
                     + (f" Motif : {p['motif']}" if p.get("motif") else ""), e["id"], sms=p["statut"] == "absent")
            alertes += 1
    return jsonify({"ok": True, "parents_alertes": alertes})


@bp.get("/conduite")
@connecte(*PEDAGOGIE)
def conduite_classe():
    cid, per = request.args.get("classe_id", type=int), request.args.get("periode", "P1")
    if not cid or not peut_voir_classe(cid):
        return erreur("Choisissez une classe.")
    lignes = lister("""SELECT e.id, e.nom, e.prenom, e.matricule, c.appreciation FROM eleve e
                       LEFT JOIN conduite c ON c.eleve_id=e.id AND c.periode=%s WHERE e.classe_id=%s AND e.statut='actif'
                       ORDER BY e.nom, e.prenom""", (per, cid))
    remarques = lister("""SELECT r.id, r.type, r.texte, r.date, CONCAT(e.prenom,' ',e.nom) AS eleve, CONCAT(u.prenom,' ',u.nom) AS auteur
                          FROM remarque_conduite r JOIN eleve e ON e.id=r.eleve_id LEFT JOIN utilisateur u ON u.id=r.auteur_id
                          WHERE e.classe_id=%s ORDER BY r.date DESC LIMIT 30""", (cid,))
    return jsonify({"ok": True, "eleves": lignes, "remarques": remarques, "appreciations": APPRECIATIONS})


@bp.post("/conduite")
@connecte(*PEDAGOGIE)
def enregistrer_conduite():
    d = request.get_json(silent=True) or {}
    cid, per = d.get("classe_id"), d.get("periode")
    if not cid or not peut_voir_classe(cid) or per not in ("P1", "P2", "P3", "P4"):
        return erreur("Classe ou période invalide.")
    for a in d.get("appreciations", []):
        if a.get("appreciation") not in APPRECIATIONS:
            continue
        e = un("SELECT id, prenom FROM eleve WHERE id=%s AND classe_id=%s", (a.get("eleve_id"), cid))
        if not e:
            continue
        avant = un("SELECT appreciation FROM conduite WHERE eleve_id=%s AND periode=%s", (e["id"], per))
        executer("""INSERT INTO conduite (eleve_id, periode, appreciation, auteur_id) VALUES (%s,%s,%s,%s)
                    ON DUPLICATE KEY UPDATE appreciation=VALUES(appreciation), auteur_id=VALUES(auteur_id), date=NOW()""",
                 (e["id"], per, a["appreciation"], g.utilisateur["id"]))
        if not avant or avant["appreciation"] != a["appreciation"]:
            notifier(parents_de(e["id"]), "conduite", "Nouvelle note de conduite",
                     f"{e['prenom']} · {LIBELLES[per]} : {APPRECIATIONS[a['appreciation']]}.", e["id"])
    return jsonify({"ok": True})


@bp.post("/remarques")
@connecte(*PEDAGOGIE)
def ajouter_remarque():
    d = request.get_json(silent=True) or {}
    e = eleve_de_lecole(d.get("eleve_id"))
    if not e or not peut_voir_classe(e["classe_id"]):
        return erreur("Élève introuvable.")
    if d.get("type") not in ("felicitation", "remarque", "sanction") or not (d.get("texte") or "").strip():
        return erreur("Type et texte obligatoires.")
    executer("INSERT INTO remarque_conduite (eleve_id, type, texte, auteur_id) VALUES (%s,%s,%s,%s)",
             (e["id"], d["type"], d["texte"].strip(), g.utilisateur["id"]))
    titres = {"felicitation": "Félicitations", "remarque": "Nouvelle remarque", "sanction": "Sanction"}
    notifier(parents_de(e["id"]), "conduite", titres[d["type"]], f"{e['prenom']} : {d['texte'].strip()[:120]}", e["id"])
    return jsonify({"ok": True}), 201


# ====================================================================== FRAIS ET PAIEMENTS
@bp.get("/frais")
@connecte(*TOUS)
def frais():
    lignes = lister("""SELECT f.*, c.nom AS classe FROM frais f LEFT JOIN classe c ON c.id=f.classe_id
                       WHERE f.ecole_id=%s ORDER BY f.type DESC, f.tranche""", (ecole_id(),))
    return jsonify({"ok": True, "frais": lignes, "devise": un("SELECT devise FROM ecole WHERE id=%s", (ecole_id(),))["devise"]})


@bp.post("/frais")
@connecte(*FINANCES)
def creer_frais():
    d = request.get_json(silent=True) or {}
    if d.get("type") not in ("scolaire", "application") or not d.get("libelle") or not d.get("echeance"):
        return erreur("Type, libellé et échéance obligatoires.")
    try:
        montant = float(d.get("montant"))
    except (TypeError, ValueError):
        return erreur("Montant invalide.")
    if montant <= 0:
        return erreur("Le montant doit être positif.")
    if d.get("classe_id") and not classe_de_lecole(d["classe_id"]):
        return erreur("Classe invalide.")
    fid = executer("INSERT INTO frais (ecole_id, classe_id, type, libelle, tranche, montant, echeance) VALUES (%s,%s,%s,%s,%s,%s,%s)",
                   (ecole_id(), d.get("classe_id") or None, d["type"], d["libelle"], d.get("tranche") or 1, montant, d["echeance"]))
    audit("creation_frais", d["libelle"], None, montant)
    return jsonify({"ok": True, "id": fid}), 201


@bp.put("/frais/<int:fid>")
@connecte(*FINANCES)
def modifier_frais(fid):
    f = un("SELECT * FROM frais WHERE id=%s AND ecole_id=%s", (fid, ecole_id()))
    if not f:
        return erreur("Frais introuvable.", 404)
    d = request.get_json(silent=True) or {}
    executer("UPDATE frais SET libelle=%s, montant=%s, echeance=%s WHERE id=%s",
             (d.get("libelle") or f["libelle"], d.get("montant") or f["montant"], d.get("echeance") or f["echeance"], fid))
    audit("modification_frais", f["libelle"], f"{f['montant']}/{f['echeance']}", f"{d.get('montant')}/{d.get('echeance')}")
    return jsonify({"ok": True})


@bp.get("/paiements")
@connecte(*FINANCES)
def paiements():
    filtres, params = ["e.ecole_id=%s"], [ecole_id()]
    if request.args.get("classe_id"):
        filtres.append("e.classe_id=%s")
        params.append(request.args["classe_id"])
    if request.args.get("banque"):
        filtres.append("p.banque=%s")
        params.append(request.args["banque"])
    if request.args.get("q"):
        filtres.append("(e.nom LIKE %s OR e.prenom LIKE %s OR p.reference LIKE %s)")
        params += ["%" + request.args["q"] + "%"] * 3
    lignes = lister(f"""SELECT p.id, p.reference, p.montant, p.moyen, p.banque, p.date_versement, p.statut, p.date, f.libelle, f.type,
                               e.id AS eleve_id, CONCAT(e.prenom,' ',e.nom) AS eleve, e.matricule, c.nom AS classe,
                               CONCAT(u.prenom,' ',u.nom) AS enregistre_par
                        FROM paiement p JOIN eleve e ON e.id=p.eleve_id JOIN frais f ON f.id=p.frais_id
                        LEFT JOIN classe c ON c.id=e.classe_id LEFT JOIN utilisateur u ON u.id=p.enregistre_par
                        WHERE {' AND '.join(filtres)} ORDER BY p.date DESC LIMIT 500""", params)
    for l in lignes:
        l["moyen_libelle"] = l["banque"] or MOYENS[l["moyen"]]
    total = sum(l["montant"] for l in lignes if l["statut"] == "confirme")
    return jsonify({"ok": True, "paiements": lignes, "total": total})


@bp.post("/paiements")
@connecte(*FINANCES)
def enregistrer_paiement():
    d = request.get_json(silent=True) or {}
    e = eleve_de_lecole(d.get("eleve_id"))
    if not e:
        return erreur("Élève introuvable.")
    f = un("SELECT * FROM v_paiements_par_frais WHERE eleve_id=%s AND frais_id=%s", (e["id"], d.get("frais_id")))
    if not f:
        return erreur("Frais invalide pour cet élève.")
    # Paiement à la banque : l'élève (ou le parent) présente le bordereau, la comptabilité l'enregistre ici.
    try:
        montant = round(float(d.get("montant")), 2)
    except (TypeError, ValueError):
        return erreur("Montant invalide.")
    reste = f["montant"] - f["paye"]
    if montant <= 0 or montant > reste:
        return erreur(f"Le montant doit être entre 1 et {reste:g} (reste à payer).")
    ref = (d.get("reference") or "").strip().upper()
    if not ref:
        return erreur("Saisissez le numéro du bordereau bancaire.")
    if un("SELECT id FROM paiement WHERE reference=%s", (ref,)):
        return erreur("Ce bordereau a déjà été enregistré.")
    banque = (d.get("banque") or "").strip() or un("SELECT banque_nom FROM ecole WHERE id=%s", (ecole_id(),))["banque_nom"]
    if not banque:
        return erreur("Indiquez la banque.")
    versement = d.get("date_versement") or date.today().isoformat()
    if versement > date.today().isoformat():
        return erreur("La date du versement ne peut pas être dans le futur.")
    pid = executer("""INSERT INTO paiement (eleve_id, frais_id, montant, moyen, banque, date_versement, reference, statut, enregistre_par)
                      VALUES (%s,%s,%s,'banque',%s,%s,%s,'confirme',%s)""",
                   (e["id"], f["frais_id"], montant, banque, versement, ref, g.utilisateur["id"]))
    devise = un("SELECT devise FROM ecole WHERE id=%s", (ecole_id(),))["devise"]
    notifier(parents_de(e["id"]), "paiement", "Paiement enregistré",
             f"{f['libelle']} de {e['prenom']} : {montant:g} {'$' if devise == 'USD' else 'FC'} versés à {banque} "
             f"(bordereau {ref}). Reçu disponible.", e["id"])
    audit("paiement_enregistre", f"{e['prenom']} {e['nom']} · {f['libelle']} · {banque} {ref}", None, montant)
    return jsonify({"ok": True, "id": pid, "reference": ref}), 201


@bp.get("/paiements/<int:pid>/recu.pdf")
@connecte(*FINANCES)
def recu_admin(pid):
    p = un("""SELECT p.*, f.libelle, e.prenom, e.nom, e.matricule, c.nom AS classe, ec.nom AS ecole, ec.devise, ec.annee_scolaire
              FROM paiement p JOIN frais f ON f.id=p.frais_id JOIN eleve e ON e.id=p.eleve_id
              LEFT JOIN classe c ON c.id=e.classe_id JOIN ecole ec ON ec.id=e.ecole_id WHERE p.id=%s AND e.ecole_id=%s""", (pid, ecole_id()))
    if not p:
        return erreur("Reçu introuvable.", 404)
    return Response(recu_pdf(p), mimetype="application/pdf", headers={"Content-Disposition": f'inline; filename="Recu_{p["reference"]}.pdf"'})


def _debiteurs():
    return lister("""SELECT e.id AS eleve_id, CONCAT(e.prenom,' ',e.nom) AS eleve, e.matricule, c.nom AS classe,
                            SUM(v.montant - v.paye) AS du, MIN(v.echeance) AS plus_ancienne,
                            GROUP_CONCAT(v.libelle ORDER BY v.echeance SEPARATOR ', ') AS tranches,
                            (SELECT GROUP_CONCAT(u.telephone SEPARATOR ', ') FROM parent_eleve pe JOIN utilisateur u ON u.id=pe.parent_id
                             WHERE pe.eleve_id=e.id AND pe.statut='valide') AS telephones
                     FROM v_paiements_par_frais v JOIN eleve e ON e.id=v.eleve_id LEFT JOIN classe c ON c.id=e.classe_id
                     WHERE e.ecole_id=%s AND e.statut='actif' AND v.paye < v.montant AND v.echeance < CURDATE()
                     GROUP BY e.id, e.prenom, e.nom, e.matricule, c.nom ORDER BY du DESC""", (ecole_id(),))


@bp.get("/debiteurs")
@connecte(*FINANCES)
def debiteurs():
    return jsonify({"ok": True, "debiteurs": _debiteurs()})


@bp.post("/relances")
@connecte(*FINANCES)
def relancer():
    """Relance immédiate de tous les parents en retard (notification + SMS de secours) et rappels J-7/J-3/J."""
    n = 0
    for d in _debiteurs():
        parents = parents_de(d["eleve_id"])
        notifier(parents, "echeance", "Paiement en retard",
                 f"{d['tranches']} de {d['eleve'].split(' ')[0]} : {d['du']:g} à régulariser.", d["eleve_id"], sms=True)
        n += len(parents)
    n += generer_rappels(ecole_id())
    audit("relance_paiements", f"{n} parent(s) relancé(s)")
    return jsonify({"ok": True, "parents_relances": n})


# ====================================================================== DISCUSSION ET ANNONCES
def _filtre_conversations():
    u = g.utilisateur
    if u["role"] == "enseignant":
        return "c.destinataire='titulaire' AND cl.titulaire_id=%s", (u["id"],)
    if u["role"] == "comptable":
        return "c.destinataire='comptabilite'", ()
    return "1=1", ()


@bp.get("/conversations")
@connecte(*TOUS)
def conversations_ecole():
    filtre, params = _filtre_conversations()
    lignes = lister(f"""SELECT c.id, c.destinataire, c.maj_le, CONCAT(p.prenom,' ',p.nom) AS parent, p.telephone,
                               CONCAT(e.prenom,' ',e.nom) AS eleve, cl.nom AS classe,
                               (SELECT texte FROM message m WHERE m.conversation_id=c.id ORDER BY m.date DESC, m.id DESC LIMIT 1) AS dernier,
                               (SELECT COUNT(*) FROM message m WHERE m.conversation_id=c.id AND m.lu=0 AND m.auteur_id=c.parent_id) AS non_lus
                        FROM conversation c JOIN utilisateur p ON p.id=c.parent_id LEFT JOIN eleve e ON e.id=c.eleve_id
                        LEFT JOIN classe cl ON cl.id=e.classe_id WHERE c.ecole_id=%s AND {filtre} ORDER BY c.maj_le DESC""",
                    (ecole_id(), *params))
    return jsonify({"ok": True, "conversations": lignes})


def _conv_autorisee(cid):
    filtre, params = _filtre_conversations()
    return un(f"""SELECT c.*, CONCAT(p.prenom,' ',p.nom) AS parent, CONCAT(e.prenom,' ',e.nom) AS eleve FROM conversation c
                  JOIN utilisateur p ON p.id=c.parent_id LEFT JOIN eleve e ON e.id=c.eleve_id LEFT JOIN classe cl ON cl.id=e.classe_id
                  WHERE c.id=%s AND c.ecole_id=%s AND {filtre}""", (cid, ecole_id(), *params))


@bp.get("/conversations/<int:cid>/messages")
@connecte(*TOUS)
def messages_ecole(cid):
    conv = _conv_autorisee(cid)
    if not conv:
        return erreur("Conversation introuvable.", 404)
    executer("UPDATE message SET lu=1 WHERE conversation_id=%s AND auteur_id=%s", (cid, conv["parent_id"]))
    msgs = lister("""SELECT m.id, m.texte, m.piece_jointe, m.lu, m.date, m.auteur_id, CONCAT(u.prenom,' ',u.nom) AS auteur
                     FROM message m JOIN utilisateur u ON u.id=m.auteur_id WHERE m.conversation_id=%s ORDER BY m.date, m.id""", (cid,))
    for m in msgs:
        m["moi"] = m["auteur_id"] != conv["parent_id"]
    return jsonify({"ok": True, "messages": msgs, "parent": conv["parent"], "eleve": conv["eleve"], "destinataire": conv["destinataire"]})


@bp.post("/conversations/<int:cid>/messages")
@connecte(*TOUS)
def repondre(cid):
    conv = _conv_autorisee(cid)
    if not conv:
        return erreur("Conversation introuvable.", 404)
    texte = ((request.form.get("texte") if request.form else None) or (request.get_json(silent=True) or {}).get("texte") or "").strip() or None
    piece = None
    if "fichier" in request.files and request.files["fichier"].filename:
        try:
            piece = enregistrer_fichier(request.files["fichier"])
        except ValueError as exc:
            return erreur(str(exc))
    if not texte and not piece:
        return erreur("Message vide.")
    executer("INSERT INTO message (conversation_id, auteur_id, texte, piece_jointe) VALUES (%s,%s,%s,%s)",
             (cid, g.utilisateur["id"], texte, piece))
    executer("UPDATE conversation SET maj_le=NOW() WHERE id=%s", (cid,))
    u = g.utilisateur
    notifier([conv["parent_id"]], "message", "Nouveau message", f"{u['prenom']} {u['nom']} : {(texte or 'pièce jointe')[:80]}", conv["eleve_id"])
    return jsonify({"ok": True}), 201


@bp.get("/annonces")
@connecte(*TOUS)
def annonces():
    lignes = lister("""SELECT a.*, c.nom AS classe, CONCAT(u.prenom,' ',u.nom) AS auteur FROM annonce a
                       LEFT JOIN classe c ON c.id=a.classe_id LEFT JOIN utilisateur u ON u.id=a.auteur_id
                       WHERE a.ecole_id=%s ORDER BY a.date DESC LIMIT 100""", (ecole_id(),))
    return jsonify({"ok": True, "annonces": lignes})


@bp.post("/annonces")
@connecte(*PEDAGOGIE)
def publier_annonce():
    d = request.get_json(silent=True) or {}
    cible = d.get("cible")
    if cible not in ("ecole", "classe", "retard_paiement") or not (d.get("titre") or "").strip() or not (d.get("contenu") or "").strip():
        return erreur("Cible, titre et contenu obligatoires.")
    if g.utilisateur["role"] == "enseignant" and cible != "classe":
        return erreur("Un enseignant ne peut écrire qu'à sa classe.")
    if cible == "classe" and (not d.get("classe_id") or not peut_voir_classe(int(d["classe_id"]))):
        return erreur("Choisissez une classe.")
    executer("INSERT INTO annonce (ecole_id, cible, classe_id, titre, contenu, auteur_id) VALUES (%s,%s,%s,%s,%s,%s)",
             (ecole_id(), cible, d.get("classe_id") if cible == "classe" else None, d["titre"].strip(), d["contenu"].strip(), g.utilisateur["id"]))
    if cible == "ecole":
        eleves = lister("SELECT id FROM eleve WHERE ecole_id=%s AND statut='actif'", (ecole_id(),))
    elif cible == "classe":
        eleves = lister("SELECT id FROM eleve WHERE classe_id=%s AND statut='actif'", (d["classe_id"],))
    else:
        eleves = [{"id": x["eleve_id"]} for x in _debiteurs()]
    parents = {p for e in eleves for p in parents_de(e["id"])}
    notifier(parents, "annonce", d["titre"].strip(), d["contenu"].strip()[:200], sms=bool(d.get("sms")))
    return jsonify({"ok": True, "parents_notifies": len(parents)}), 201


# ====================================================================== CALENDRIER, DEVOIRS, HORAIRES
@bp.get("/evenements")
@connecte(*TOUS)
def evenements():
    return jsonify({"ok": True, "evenements": lister("SELECT * FROM evenement WHERE ecole_id=%s ORDER BY date_debut", (ecole_id(),))})


@bp.post("/evenements")
@connecte(*DIRECTION)
def creer_evenement():
    d = request.get_json(silent=True) or {}
    if not d.get("titre") or not d.get("date_debut"):
        return erreur("Titre et date obligatoires.")
    executer("INSERT INTO evenement (ecole_id, titre, type, date_debut, date_fin) VALUES (%s,%s,%s,%s,%s)",
             (ecole_id(), d["titre"], d.get("type") or "autre", d["date_debut"], d.get("date_fin") or None))
    return jsonify({"ok": True}), 201


@bp.delete("/evenements/<int:vid>")
@connecte(*DIRECTION)
def supprimer_evenement(vid):
    executer("DELETE FROM evenement WHERE id=%s AND ecole_id=%s", (vid, ecole_id()))
    return jsonify({"ok": True})


@bp.get("/devoirs")
@connecte(*PEDAGOGIE)
def devoirs():
    cid = request.args.get("classe_id", type=int)
    if not cid or not peut_voir_classe(cid):
        return erreur("Choisissez une classe.")
    return jsonify({"ok": True, "devoirs": lister("""SELECT d.*, c.nom AS cours FROM devoir d LEFT JOIN cours c ON c.id=d.cours_id
                                                     WHERE d.classe_id=%s ORDER BY d.date_remise DESC""", (cid,))})


@bp.post("/devoirs")
@connecte(*PEDAGOGIE)
def creer_devoir():
    d = request.get_json(silent=True) or {}
    cid = d.get("classe_id")
    if not cid or not peut_voir_classe(int(cid)) or not d.get("titre") or not d.get("date_remise"):
        return erreur("Classe, titre et date de remise obligatoires.")
    executer("INSERT INTO devoir (classe_id, cours_id, titre, description, date_remise, cree_par) VALUES (%s,%s,%s,%s,%s,%s)",
             (cid, d.get("cours_id") or None, d["titre"], d.get("description"), d["date_remise"], g.utilisateur["id"]))
    for e in lister("SELECT id, prenom FROM eleve WHERE classe_id=%s AND statut='actif'", (cid,)):
        notifier(parents_de(e["id"]), "annonce", "Nouveau devoir", f"{e['prenom']} : {d['titre']} (pour le {d['date_remise']}).", e["id"])
    return jsonify({"ok": True}), 201


@bp.get("/horaires")
@connecte(*TOUS)
def horaires():
    cid = request.args.get("classe_id", type=int)
    if not cid or not peut_voir_classe(cid):
        return erreur("Choisissez une classe.")
    return jsonify({"ok": True, "horaires": lister("""SELECT h.id, h.jour, h.heure_debut, h.heure_fin, h.cours_id, c.nom AS cours
                                                       FROM horaire h JOIN cours c ON c.id=h.cours_id WHERE h.classe_id=%s
                                                       ORDER BY h.jour, h.heure_debut""", (cid,))})


@bp.post("/horaires")
@connecte(*DIRECTION)
def ajouter_horaire():
    d = request.get_json(silent=True) or {}
    cid = d.get("classe_id")
    if not cid or not classe_de_lecole(cid) or not un("SELECT id FROM cours WHERE id=%s AND classe_id=%s", (d.get("cours_id"), cid)):
        return erreur("Classe ou cours invalide.")
    if int(d.get("jour") or 0) not in range(1, 7) or not d.get("heure_debut") or not d.get("heure_fin"):
        return erreur("Jour et heures obligatoires.")
    executer("INSERT INTO horaire (classe_id, jour, heure_debut, heure_fin, cours_id) VALUES (%s,%s,%s,%s,%s)",
             (cid, d["jour"], d["heure_debut"], d["heure_fin"], d["cours_id"]))
    return jsonify({"ok": True}), 201


@bp.delete("/horaires/<int:hid>")
@connecte(*DIRECTION)
def supprimer_horaire(hid):
    executer("DELETE h FROM horaire h JOIN classe c ON c.id=h.classe_id WHERE h.id=%s AND c.ecole_id=%s", (hid, ecole_id()))
    return jsonify({"ok": True})


# ====================================================================== RAPPORTS
@bp.get("/rapports/palmares")
@connecte("admin", "directeur_etudes", "enseignant")
def palmares():
    cid = request.args.get("classe_id", type=int)
    if not cid or not peut_voir_classe(cid):
        return erreur("Choisissez une classe.")
    res = calcul_classe(cid, seulement_publie=False)
    eleves = lister("SELECT id, matricule, nom, post_nom, prenom, sexe FROM eleve WHERE classe_id=%s AND statut='actif'", (cid,))
    for e in eleves:
        r = res.get(e["id"], {})
        e["pourcentage"], e["place"], e["mention"] = r.get("pourcentage"), r.get("place"), mention(r.get("pourcentage"))
    eleves.sort(key=lambda e: e["place"] or 999)
    stats_cours = lister("""SELECT co.nom AS cours,
                                   ROUND(100 * SUM(n.valeur) / SUM(CASE WHEN n.periode LIKE 'EX%%' THEN co.maxima_examen ELSE co.maxima_periode END), 1) AS moyenne,
                                   ROUND(100 * SUM(n.valeur >= (CASE WHEN n.periode LIKE 'EX%%' THEN co.maxima_examen ELSE co.maxima_periode END) / 2) / COUNT(*), 1) AS taux_reussite
                            FROM note n JOIN cours co ON co.id=n.cours_id WHERE co.classe_id=%s GROUP BY co.id, co.nom ORDER BY co.ordre""", (cid,))
    return jsonify({"ok": True, "eleves": eleves, "stats_cours": stats_cours})


@bp.get("/rapports/export")
@connecte("admin", "directeur_etudes", "comptable")
def exporter():
    """Export CSV (s'ouvre directement dans Excel) : palmares, debiteurs, paiements, eleves."""
    type_ = request.args.get("type")
    sortie = io.StringIO()
    w = csv.writer(sortie, delimiter=";")
    if type_ == "palmares":
        cid = request.args.get("classe_id", type=int)
        c = classe_de_lecole(cid)
        if not c:
            return erreur("Classe invalide.")
        res = calcul_classe(cid, seulement_publie=False)
        w.writerow(["Place", "Matricule", "Nom", "Post-nom", "Prénom", "Pourcentage", "Mention"])
        lignes = lister("SELECT id, matricule, nom, post_nom, prenom FROM eleve WHERE classe_id=%s AND statut='actif'", (cid,))
        lignes.sort(key=lambda e: res.get(e["id"], {}).get("place") or 999)
        for e in lignes:
            r = res.get(e["id"], {})
            w.writerow([r.get("place"), e["matricule"], e["nom"], e["post_nom"], e["prenom"],
                        str(r.get("pourcentage") or "").replace(".", ","), mention(r.get("pourcentage"))])
        nom = f"Palmares_{c['nom']}.csv"
    elif type_ == "debiteurs":
        w.writerow(["Élève", "Matricule", "Classe", "Montant dû", "Tranches", "Échéance la plus ancienne", "Téléphones parents"])
        for d in _debiteurs():
            w.writerow([d["eleve"], d["matricule"], d["classe"], str(d["du"]).replace(".", ","), d["tranches"], d["plus_ancienne"], d["telephones"]])
        nom = "Liste_debiteurs.csv"
    elif type_ == "paiements":
        w.writerow(["Enregistré le", "Date du versement", "Banque", "N° bordereau", "Élève", "Matricule", "Classe", "Objet", "Montant", "Statut"])
        for p in lister("""SELECT p.date, p.date_versement, p.banque, p.reference, CONCAT(e.prenom,' ',e.nom) AS eleve, e.matricule,
                                  c.nom AS classe, f.libelle, p.montant, p.statut FROM paiement p JOIN eleve e ON e.id=p.eleve_id
                           JOIN frais f ON f.id=p.frais_id LEFT JOIN classe c ON c.id=e.classe_id
                           WHERE e.ecole_id=%s ORDER BY p.date DESC""", (ecole_id(),)):
            w.writerow([p["date"], p["date_versement"], p["banque"], p["reference"], p["eleve"], p["matricule"], p["classe"],
                        p["libelle"], str(p["montant"]).replace(".", ","), p["statut"]])
        nom = "Etat_des_paiements.csv"
    elif type_ == "eleves":
        w.writerow(["Matricule", "Code parent", "Nom", "Post-nom", "Prénom", "Sexe", "Date de naissance", "Classe", "Statut"])
        for e in lister("""SELECT e.*, c.nom AS classe FROM eleve e LEFT JOIN classe c ON c.id=e.classe_id
                           WHERE e.ecole_id=%s ORDER BY c.nom, e.nom""", (ecole_id(),)):
            w.writerow([e["matricule"], e["code_parent"], e["nom"], e["post_nom"], e["prenom"], e["sexe"], e["date_naissance"], e["classe"], e["statut"]])
        nom = "Liste_eleves.csv"
    else:
        return erreur("Type d'export inconnu.")
    return Response("﻿" + sortie.getvalue(), mimetype="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{nom}"'})


# ====================================================================== PARAMÈTRES ET JOURNAUX
@bp.get("/ecole")
@connecte(*TOUS)
def ecole():
    return jsonify({"ok": True, "ecole": un("SELECT * FROM ecole WHERE id=%s", (ecole_id(),))})


@bp.put("/ecole")
@connecte("admin")
def modifier_ecole():
    d = request.get_json(silent=True) or {}
    e = un("SELECT * FROM ecole WHERE id=%s", (ecole_id(),))
    executer("""UPDATE ecole SET nom=%s, adresse=%s, ville=%s, telephone=%s, email=%s, annee_scolaire=%s, devise=%s,
                banque_nom=%s, banque_compte=%s, banque_intitule=%s WHERE id=%s""",
             (d.get("nom") or e["nom"], d.get("adresse"), d.get("ville"), d.get("telephone"), d.get("email"),
              d.get("annee_scolaire") or e["annee_scolaire"], d.get("devise") or e["devise"],
              d.get("banque_nom", e["banque_nom"]), d.get("banque_compte", e["banque_compte"]),
              d.get("banque_intitule", e["banque_intitule"]), ecole_id()))
    audit("modification_parametres", "Profil de l'école")
    return jsonify({"ok": True})


@bp.get("/journal-audit")
@connecte("admin", "directeur_etudes")
def journal_audit():
    return jsonify({"ok": True, "journal": lister("""SELECT j.*, CONCAT(u.prenom,' ',u.nom) AS utilisateur FROM journal_audit j
                                                     LEFT JOIN utilisateur u ON u.id=j.utilisateur_id WHERE j.ecole_id=%s
                                                     ORDER BY j.date DESC LIMIT 300""", (ecole_id(),))})


@bp.get("/journal-connexions")
@connecte(*TOUS)
def journal_connexions():
    """Un administrateur voit les connexions de tout le personnel ; les autres, les leurs."""
    if g.utilisateur["role"] == "admin":
        lignes = lister("""SELECT j.*, CONCAT(u.prenom,' ',u.nom) AS utilisateur FROM journal_connexion j
                           JOIN utilisateur u ON u.id=j.utilisateur_id WHERE u.ecole_id=%s ORDER BY j.date DESC LIMIT 200""", (ecole_id(),))
    else:
        lignes = lister("SELECT j.*, '' AS utilisateur FROM journal_connexion j WHERE j.utilisateur_id=%s ORDER BY j.date DESC LIMIT 50",
                        (g.utilisateur["id"],))
    return jsonify({"ok": True, "journal": lignes})


# ====================================================================== SUPER-ADMIN (éditeur MwanaSchool)
@bp.get("/super/ecoles")
@connecte("super_admin")
def super_ecoles():
    return jsonify({"ok": True, "ecoles": lister("""SELECT ec.*, (SELECT COUNT(*) FROM eleve e WHERE e.ecole_id=ec.id) AS eleves,
                                                    (SELECT COUNT(*) FROM utilisateur u WHERE u.ecole_id=ec.id) AS personnel
                                                    FROM ecole ec ORDER BY ec.nom""")})


@bp.post("/super/ecoles")
@connecte("super_admin")
def super_creer_ecole():
    d = request.get_json(silent=True) or {}
    code = (d.get("code") or "").strip().upper()
    if not d.get("nom") or not code or not d.get("annee_scolaire"):
        return erreur("Nom, code et année scolaire obligatoires.")
    if un("SELECT id FROM ecole WHERE code=%s", (code,)):
        return erreur("Ce code d'école existe déjà.")
    if not d.get("admin_email") or not est_email(d["admin_email"]):
        return erreur("E-mail de l'administrateur obligatoire.")
    if un("SELECT id FROM utilisateur WHERE email=%s", (d["admin_email"].lower(),)):
        return erreur("Cet e-mail est déjà utilisé.")
    eid = executer("INSERT INTO ecole (code, nom, adresse, annee_scolaire, abonnement) VALUES (%s,%s,%s,%s,%s)",
                   (code, d["nom"], d.get("adresse"), d["annee_scolaire"], d.get("abonnement") or "pilote"))
    mdp = "Mwana@" + str(random.randint(1000, 9999))
    executer("""INSERT INTO utilisateur (ecole_id, nom, prenom, email, mot_de_passe, role, fonction, email_verifie)
                VALUES (%s,%s,%s,%s,%s,'admin','Chef d''établissement',1)""",
             (eid, d.get("admin_nom") or "Administrateur", d.get("admin_prenom") or "École", d["admin_email"].lower(), hacher(mdp)))
    return jsonify({"ok": True, "id": eid, "mot_de_passe_provisoire": mdp}), 201
