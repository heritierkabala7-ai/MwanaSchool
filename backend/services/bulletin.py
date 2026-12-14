"""Calcul des bulletins : totaux S1, S2, TG, pourcentages, places et mentions.

Règles (système congolais) :
  S1 = P1 + P2 + EX1      maxima S1 = 2 x maxima_periode + maxima_examen
  S2 = P3 + P4 + EX2      maxima S2 = idem
  TG = S1 + S2
  Mention : >= 50 % Réussite · 40 à 49,9 % Ajourné · < 40 % Échec
"""
import hashlib
import hmac

from config import Config
from database import lister, un

PERIODES = ["P1", "P2", "EX1", "P3", "P4", "EX2"]
LIBELLES = {"P1": "1re P", "P2": "2e P", "EX1": "Ex. 1", "P3": "3e P", "P4": "4e P", "EX2": "Ex. 2"}
APPRECIATIONS = {"elite": "Élite", "tres_bien": "Très bien", "bien": "Bien",
                 "assez_bien": "Assez bien", "mauvais": "Mauvais"}


def maxima(cours, periode):
    return cours["maxima_examen"] if periode.startswith("EX") else cours["maxima_periode"]


def mention(pct):
    if pct is None:
        return None
    if pct >= 50:
        return "Réussite"
    if pct >= 40:
        return "Ajourné"
    return "Échec"


def periodes_publiees(classe_id):
    return [r["periode"] for r in lister("SELECT periode FROM publication_bulletin WHERE classe_id=%s", (classe_id,))]


def calcul_classe(classe_id, seulement_publie=True):
    """Retourne {eleve_id: {"pourcentage", "obtenu", "max", "place"}} pour toute la classe."""
    cours = {c["id"]: c for c in lister("SELECT id, maxima_periode, maxima_examen FROM cours WHERE classe_id=%s", (classe_id,))}
    pers = periodes_publiees(classe_id) if seulement_publie else PERIODES
    if not cours or not pers:
        return {}
    marques = ",".join(["%s"] * len(pers))
    notes = lister(
        f"SELECT n.eleve_id, n.cours_id, n.periode, n.valeur FROM note n JOIN eleve e ON e.id=n.eleve_id "
        f"WHERE e.classe_id=%s AND e.statut='actif' AND n.periode IN ({marques})", (classe_id, *pers))
    res = {}
    for n in notes:
        c = cours.get(n["cours_id"])
        if not c:
            continue
        r = res.setdefault(n["eleve_id"], {"obtenu": 0.0, "max": 0.0})
        r["obtenu"] += n["valeur"]
        r["max"] += maxima(c, n["periode"])
    for r in res.values():
        r["pourcentage"] = round(100 * r["obtenu"] / r["max"], 1) if r["max"] else None
    classement = sorted(res.items(), key=lambda kv: -(kv[1]["pourcentage"] or 0))
    for i, (eid, r) in enumerate(classement, start=1):
        r["place"] = i
    return res


def bulletin_eleve(eleve_id, seulement_publie=True):
    e = un("""SELECT e.*, c.nom AS classe, c.section, c.niveau, ec.nom AS ecole, ec.annee_scolaire, ec.code AS code_ecole,
                     ec.adresse AS adresse_ecole, CONCAT(t.prenom,' ',t.nom) AS titulaire
              FROM eleve e LEFT JOIN classe c ON c.id=e.classe_id JOIN ecole ec ON ec.id=e.ecole_id
              LEFT JOIN utilisateur t ON t.id=c.titulaire_id WHERE e.id=%s""", (eleve_id,))
    if not e:
        return None
    pers = periodes_publiees(e["classe_id"]) if seulement_publie else PERIODES
    cours = lister("SELECT id, nom, maxima_periode, maxima_examen FROM cours WHERE classe_id=%s ORDER BY ordre, nom",
                   (e["classe_id"],))
    notes = {(n["cours_id"], n["periode"]): n["valeur"]
             for n in lister("SELECT cours_id, periode, valeur FROM note WHERE eleve_id=%s", (eleve_id,))}

    lignes = []
    tot = {p: 0.0 for p in PERIODES}
    totmax = {p: 0.0 for p in PERIODES}
    for c in cours:
        ligne = {"cours": c["nom"], "maxima_periode": c["maxima_periode"], "maxima_examen": c["maxima_examen"], "notes": {}}
        for p in PERIODES:
            v = notes.get((c["id"], p)) if p in pers else None
            ligne["notes"][p] = v
            if v is not None:
                tot[p] += v
                totmax[p] += maxima(c, p)
            ligne["notes"][p + "_echec"] = v is not None and v < maxima(c, p) / 2
        s1 = [ligne["notes"][p] for p in ("P1", "P2", "EX1") if ligne["notes"][p] is not None]
        s2 = [ligne["notes"][p] for p in ("P3", "P4", "EX2") if ligne["notes"][p] is not None]
        ligne["S1"] = sum(s1) if s1 else None
        ligne["S2"] = sum(s2) if s2 else None
        ligne["TG"] = (ligne["S1"] or 0) + (ligne["S2"] or 0) if (s1 or s2) else None
        ligne["max_S"] = 2 * c["maxima_periode"] + c["maxima_examen"]
        ligne["max_TG"] = 2 * ligne["max_S"]
        lignes.append(ligne)

    pct = {p: (round(100 * tot[p] / totmax[p], 1) if totmax[p] else None) for p in PERIODES}
    s1o, s1m = sum(tot[p] for p in ("P1", "P2", "EX1")), sum(totmax[p] for p in ("P1", "P2", "EX1"))
    s2o, s2m = sum(tot[p] for p in ("P3", "P4", "EX2")), sum(totmax[p] for p in ("P3", "P4", "EX2"))
    classe = calcul_classe(e["classe_id"], seulement_publie)
    moi = classe.get(eleve_id, {})
    return {
        "eleve": {k: e[k] for k in ("id", "matricule", "nom", "post_nom", "prenom", "sexe", "classe", "section", "ecole",
                                    "annee_scolaire", "titulaire", "code_ecole", "adresse_ecole", "date_naissance", "lieu_naissance")},
        "periodes": [{"code": p, "libelle": LIBELLES[p], "publiee": p in pers} for p in PERIODES],
        "lignes": lignes,
        "totaux": {p: (tot[p] if totmax[p] else None) for p in PERIODES} | {
            "S1": s1o if s1m else None, "S2": s2o if s2m else None, "TG": (s1o + s2o) if (s1m or s2m) else None},
        "maxima": {p: totmax[p] for p in PERIODES} | {"S1": s1m, "S2": s2m, "TG": s1m + s2m},
        "pourcentages": pct | {"S1": round(100 * s1o / s1m, 1) if s1m else None,
                               "S2": round(100 * s2o / s2m, 1) if s2m else None},
        "pourcentage": moi.get("pourcentage"),
        "place": moi.get("place"),
        "effectif": len(classe),
        "mention": mention(moi.get("pourcentage")),
        "code_verification": code_verification(eleve_id, e["annee_scolaire"]),
    }


def evolution(eleve_id, seulement_publie=True):
    """Pourcentage de l'élève et moyenne de la classe pour chaque période publiée."""
    b = bulletin_eleve(eleve_id, seulement_publie)
    if not b:
        return None
    e = un("SELECT classe_id FROM eleve WHERE id=%s", (eleve_id,))
    pers = [p["code"] for p in b["periodes"] if p["publiee"]]
    points = []
    for p in pers:
        moy = un("""SELECT SUM(n.valeur) AS o, SUM(CASE WHEN n.periode LIKE 'EX%%' THEN c.maxima_examen ELSE c.maxima_periode END) AS m
                    FROM note n JOIN cours c ON c.id=n.cours_id JOIN eleve e ON e.id=n.eleve_id
                    WHERE e.classe_id=%s AND n.periode=%s""", (e["classe_id"], p))
        points.append({"periode": p, "libelle": LIBELLES[p], "eleve": b["pourcentages"][p],
                       "classe": round(100 * moy["o"] / moy["m"], 1) if moy and moy["m"] else None})
    alerte = None
    vals = [x for x in points if x["eleve"] is not None]
    if len(vals) >= 2 and vals[-2]["eleve"] - vals[-1]["eleve"] > 10:
        alerte = f"La moyenne a baissé de {round(vals[-2]['eleve'] - vals[-1]['eleve'], 1)} points entre {vals[-2]['libelle']} et {vals[-1]['libelle']}."
    # points forts / faibles par cours
    par_cours = []
    for l in b["lignes"]:
        o = sum(l["notes"][p] for p in pers if l["notes"][p] is not None)
        m = sum((l["maxima_examen"] if p.startswith("EX") else l["maxima_periode"]) for p in pers if l["notes"][p] is not None)
        if m:
            par_cours.append({"cours": l["cours"], "pourcentage": round(100 * o / m, 1)})
    par_cours.sort(key=lambda x: -x["pourcentage"])
    return {"points": points, "alerte": alerte, "par_cours": par_cours, "pourcentage": b["pourcentage"],
            "place": b["place"], "effectif": b["effectif"]}


def code_verification(eleve_id, annee):
    msg = f"{eleve_id}:{annee}".encode()
    return hmac.new(Config.CLE_SECRETE.encode(), msg, hashlib.sha256).hexdigest()[:12].upper()
