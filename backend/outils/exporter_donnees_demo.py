"""
Crée web/commun/js/donnees-demo.js à partir de la vraie API (base de démo chargée).
Ce fichier permet d'ouvrir le design avec Live Server SANS lancer le serveur Python.

Usage (dans le dossier backend, base de démo fraîchement chargée) :
    python outils/exporter_donnees_demo.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app import app  # noqa: E402

SORTIE = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", "..", "web", "commun", "js", "donnees-demo.js"))
c = app.test_client()
D = {}


def get(chemin, jeton):
    r = c.get(chemin, headers={"Authorization": "Bearer " + jeton})
    if r.status_code == 200:
        D[chemin] = r.get_json()
    return D.get(chemin)


def connexion(identifiant, espace):
    r = c.post("/api/auth/connexion", json={"identifiant": identifiant, "mot_de_passe": "Parent@2026" if espace == "parent" else "Admin@2026", "espace": espace})
    return r.get_json()


# ---------- Parent ----------
p = connexion("josee.mbuyi@gmail.com", "parent")
D["UTILISATEUR parent"] = p["utilisateur"]
jp = p["jeton"]
get("/api/auth/moi", jp)
enfants = get("/api/parent/enfants", jp)["enfants"]
for e in enfants:
    for v in ("fiche", "bulletin", "evolution", "conduite", "paiements", "horaire", "devoirs", "calendrier"):
        get(f"/api/parent/enfants/{e['id']}/{v}", jp)
get("/api/parent/annonces", jp)
convs = get("/api/parent/conversations", jp)["conversations"]
for cv in convs:
    get(f"/api/parent/conversations/{cv['id']}/messages", jp)
get("/api/notifications", jp)
get("/api/parent/verifier-matricule/CSB-2026-0104", jp)

# ---------- École (administrateur) ----------
a = connexion("admin@lesbatisseurs.cd", "ecole")
D["UTILISATEUR ecole"] = a["utilisateur"]
ja = a["jeton"]
D_notifs_parent = D["/api/notifications"]
for chemin in ("/api/admin/tableau-de-bord", "/api/admin/ecole", "/api/admin/eleves?statut=actif", "/api/admin/eleves?", "/api/admin/rattachements",
               "/api/admin/personnel", "/api/admin/frais", "/api/admin/paiements?", "/api/admin/debiteurs", "/api/admin/conversations",
               "/api/admin/annonces", "/api/admin/evenements", "/api/admin/journal-audit", "/api/admin/journal-connexions"):
    get(chemin, ja)
D["/api/admin/eleves"] = D["/api/admin/eleves?"]
classes = get("/api/admin/classes", ja)["classes"]
for cl in classes:
    cid = cl["id"]
    cours = get(f"/api/admin/classes/{cid}/cours", ja)["cours"]
    for co in cours:
        get(f"/api/admin/notes?classe_id={cid}&cours_id={co['id']}", ja)
    get(f"/api/admin/eleves?classe_id={cid}", ja)
    get(f"/api/admin/bulletins/classe/{cid}", ja)
    get(f"/api/admin/presences?classe_id={cid}&date=2026-12-11", ja)
    for per in ("P1", "P2", "P3", "P4"):
        get(f"/api/admin/conduite?classe_id={cid}&periode={per}", ja)
    get(f"/api/admin/devoirs?classe_id={cid}", ja)
    get(f"/api/admin/horaires?classe_id={cid}", ja)
    get(f"/api/admin/rapports/palmares?classe_id={cid}", ja)
for e in D["/api/admin/eleves?"]["eleves"]:
    get(f"/api/admin/eleves/{e['id']}", ja)
for cv in D["/api/admin/conversations"]["conversations"]:
    get(f"/api/admin/conversations/{cv['id']}/messages", ja)
# Les notifications de l'école et du parent partagent le même chemin : on garde celles du parent
# (l'espace école les recharge automatiquement quand le serveur tourne).
D["/api/notifications"] = D_notifs_parent

with open(SORTIE, "w", encoding="utf-8") as f:
    f.write("/* Données de démonstration générées par backend/outils/exporter_donnees_demo.py.\n"
            "   Utilisées UNIQUEMENT quand le serveur Python n'est pas lancé (ex. Live Server). */\n")
    f.write("window.DONNEES_DEMO = ")
    json.dump(D, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")
print("Écrit :", SORTIE, f"({len(D)} réponses, {os.path.getsize(SORTIE) // 1024} Ko)")
