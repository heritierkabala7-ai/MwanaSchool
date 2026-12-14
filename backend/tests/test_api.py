"""
Test de bout en bout de l'API (nécessite MySQL avec les données de démo chargées).
Usage (dans le dossier backend) :  python tests/test_api.py
Attention : le test crée des données (paiements, messages, élève…). Rechargez
base-de-donnees/02_donnees_demo.sql pour revenir à l'état initial.
"""
import io
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app import app  # noqa: E402

c = app.test_client()
ECHECS = []


def verif(nom, rep, code=200):
    ok = rep.status_code == code
    print(("  OK  " if ok else " ECHEC") + f" {nom} [{rep.status_code}]" + ("" if ok else f" -> {rep.get_data(as_text=True)[:300]}"))
    if not ok:
        ECHECS.append(nom)
    return rep.get_json(silent=True) or {}


def h(j):
    return {"Authorization": "Bearer " + j}


print("== Authentification parents")
verif("santé", c.get("/api/sante"))
j = verif("connexion e-mail", c.post("/api/auth/connexion", json={"identifiant": "josee.mbuyi@gmail.com", "mot_de_passe": "Parent@2026"}))["jeton"]
verif("connexion téléphone (0810000001)", c.post("/api/auth/connexion", json={"identifiant": "0810000001", "mot_de_passe": "Parent@2026"}))
verif("mauvais mot de passe", c.post("/api/auth/connexion", json={"identifiant": "josee.mbuyi@gmail.com", "mot_de_passe": "x"}), 401)
verif("parent refusé dans l'espace école", c.post("/api/auth/connexion", json={"identifiant": "josee.mbuyi@gmail.com", "mot_de_passe": "Parent@2026", "espace": "ecole"}), 403)
r = verif("inscription", c.post("/api/auth/inscription", json={"nom": "Test", "prenom": "Parent", "email": "test.parent@exemple.cd",
                                                              "telephone": "0991234567", "mot_de_passe": "Test@2026"}), 201)
verif("inscription doublon", c.post("/api/auth/inscription", json={"nom": "T", "prenom": "P", "email": "test.parent@exemple.cd",
                                                                   "mot_de_passe": "Test@2026"}), 409)
code = verif("mot de passe oublié", c.post("/api/auth/mot-de-passe-oublie", json={"identifiant": "+243991234567"})).get("code_dev")
verif("mauvais code", c.post("/api/auth/reinitialiser", json={"identifiant": "+243991234567", "code": "000000", "nouveau_mot_de_passe": "Nouveau@2026"}), 400)
verif("réinitialisation", c.post("/api/auth/reinitialiser", json={"identifiant": "+243991234567", "code": code, "nouveau_mot_de_passe": "Nouveau@2026"}))
jt = verif("connexion nouveau mdp", c.post("/api/auth/connexion", json={"identifiant": "test.parent@exemple.cd", "mot_de_passe": "Nouveau@2026"}))["jeton"]
verif("moi", c.get("/api/auth/moi", headers=h(j)))
verif("profil", c.put("/api/auth/profil", headers=h(jt), json={"nom": "Test", "prenom": "Parent2", "email": "test.parent@exemple.cd"}))

print("== Espace parent")
enf = verif("enfants", c.get("/api/parent/enfants", headers=h(j)))["enfants"]
assert len(enf) == 3, enf
g_id = enf[0]["id"]
for route in ("fiche", "bulletin", "evolution", "conduite", "paiements", "horaire", "devoirs", "calendrier"):
    verif(route, c.get(f"/api/parent/enfants/{g_id}/{route}", headers=h(j)))
rep = c.get(f"/api/parent/enfants/{g_id}/bulletin.pdf", headers=h(j))
verif("bulletin PDF", rep)
assert rep.data[:4] == b"%PDF"
verif("accès refusé à un enfant non rattaché", c.get(f"/api/parent/enfants/{g_id}/bulletin", headers=h(jt)), 403)
verif("aperçu matricule", c.get("/api/parent/verifier-matricule/CSB-2026-0104", headers=h(jt)))
verif("ajouter enfant mauvais code", c.post("/api/parent/enfants", headers=h(jt), json={"matricule": "CSB-2026-0104", "code": "00-00-00"}), 400)
verif("ajouter enfant", c.post("/api/parent/enfants", headers=h(jt), json={"matricule": "CSB-2026-0101", "code": "48-21-76", "lien": "tuteur"}), 201)
daniel = enf[1]["id"]
pay = verif("paiements Daniel", c.get(f"/api/parent/enfants/{daniel}/paiements", headers=h(j)))
assert pay["banque"]["nom"] == "Rawbank", pay["banque"]
verif("plus de paiement depuis l'app", c.post(f"/api/parent/enfants/{daniel}/payer", headers=h(j), json={}), 405)
verif("annonces", c.get("/api/parent/annonces", headers=h(j)))
convs = verif("conversations", c.get("/api/parent/conversations", headers=h(j)))["conversations"]
verif("messages", c.get(f"/api/parent/conversations/{convs[0]['id']}/messages", headers=h(j)))
verif("envoyer message", c.post(f"/api/parent/conversations/{convs[0]['id']}/messages", headers=h(j), json={"texte": "Merci beaucoup !"}), 201)
verif("envoyer pièce jointe", c.post(f"/api/parent/conversations/{convs[0]['id']}/messages", headers=h(j),
                                     data={"texte": "Photo", "fichier": (io.BytesIO(b"\x89PNG test"), "devoir.png")},
                                     content_type="multipart/form-data"), 201)
verif("nouvelle conversation", c.post("/api/parent/conversations", headers=h(j),
                                      json={"eleve_id": daniel, "destinataire": "titulaire", "texte": "Bonjour Madame"}), 201)
notifs = verif("notifications", c.get("/api/notifications", headers=h(j)))
verif("lire notification", c.post(f"/api/notifications/{notifs['notifications'][0]['id']}/lu", headers=h(j)))
verif("tout lire", c.post("/api/notifications/lire-tout", headers=h(j)))
b = c.get(f"/api/parent/enfants/{g_id}/bulletin", headers=h(j)).get_json()["bulletin"]
verif("vérification QR", c.get(f"/verifier/{b['eleve']['matricule']}/{b['code_verification']}"))

print("== Espace école")
ja = verif("connexion admin", c.post("/api/auth/connexion", json={"identifiant": "admin@lesbatisseurs.cd", "mot_de_passe": "Admin@2026", "espace": "ecole"}))["jeton"]
verif("admin refusé dans l'espace parent", c.post("/api/auth/connexion", json={"identifiant": "admin@lesbatisseurs.cd", "mot_de_passe": "Admin@2026"}), 403)
verif("tableau de bord", c.get("/api/admin/tableau-de-bord", headers=h(ja)))
el = verif("élèves", c.get("/api/admin/eleves?classe_id=1", headers=h(ja)))["eleves"]
nv = verif("créer élève", c.post("/api/admin/eleves", headers=h(ja), json={"nom": "Kabila", "prenom": "Joël", "sexe": "M", "classe_id": 1,
                                                                       "date_naissance": "2014-05-05"}), 201)
verif("fiche élève", c.get(f"/api/admin/eleves/{nv['id']}", headers=h(ja)))
verif("modifier élève", c.put(f"/api/admin/eleves/{nv['id']}", headers=h(ja), json={"nom": "Kabila", "prenom": "Joël", "sexe": "M", "classe_id": 2}))
verif("nouveau code", c.post(f"/api/admin/eleves/{nv['id']}/nouveau-code", headers=h(ja)))
csv_txt = "nom;post_nom;prenom;sexe;date_naissance;lieu_naissance;classe\nMwamba;Ilunga;Sarah;F;2014-02-02;Kinshasa;6e primaire A\nX;;;Z;;;inconnue\n"
imp = verif("import CSV", c.post("/api/admin/eleves/import", headers=h(ja), data={"fichier": (io.BytesIO(csv_txt.encode()), "liste.csv")},
                                 content_type="multipart/form-data"))
assert imp["crees"] == 1 and len(imp["erreurs"]) == 1, imp
ra = verif("rattachements", c.get("/api/admin/rattachements", headers=h(ja)))["rattachements"]
att = next(r for r in ra if r["statut"] == "en_attente")
verif("valider rattachement", c.post(f"/api/admin/rattachements/{att['id']}", headers=h(ja), json={"decision": "valide"}))
verif("personnel", c.get("/api/admin/personnel", headers=h(ja)))
np_ = verif("créer personnel", c.post("/api/admin/personnel", headers=h(ja), json={"nom": "Mbala", "prenom": "Rose", "email": "r.mbala@lesbatisseurs.cd",
                                                                                 "role": "enseignant", "fonction": "Anglais"}), 201)
verif("modifier personnel", c.put(f"/api/admin/personnel/{np_['id']}", headers=h(ja), json={"actif": False}))
verif("réinit mdp personnel", c.post(f"/api/admin/personnel/{np_['id']}/reinitialiser", headers=h(ja)))
verif("classes", c.get("/api/admin/classes", headers=h(ja)))
ncl = verif("créer classe", c.post("/api/admin/classes", headers=h(ja), json={"nom": "1re secondaire", "niveau": "Secondaire", "cours_par_defaut": True}), 201)
co = verif("cours", c.get(f"/api/admin/classes/{ncl['id']}/cours", headers=h(ja)))["cours"]
assert len(co) == 8
nco = verif("créer cours", c.post(f"/api/admin/classes/{ncl['id']}/cours", headers=h(ja), json={"nom": "Informatique", "maxima_periode": 10, "maxima_examen": 20}), 201)
verif("modifier cours", c.put(f"/api/admin/cours/{nco['id']}", headers=h(ja), json={"maxima_periode": 20}))
verif("supprimer cours", c.delete(f"/api/admin/cours/{nco['id']}", headers=h(ja)))
gr = verif("grille notes", c.get("/api/admin/notes?classe_id=1", headers=h(ja)))
e0 = gr["eleves"][0]["id"]
verif("note hors maxima", c.put("/api/admin/notes", headers=h(ja), json={"cours_id": gr["cours"]["id"], "notes": [{"eleve_id": e0, "periode": "P4", "valeur": 99}]}), 400)
verif("saisir notes", c.put("/api/admin/notes", headers=h(ja), json={"cours_id": gr["cours"]["id"], "notes": [
    {"eleve_id": e0, "periode": "P4", "valeur": "15,5"}, {"eleve_id": e0, "periode": "P1", "valeur": 12}]}))
verif("bulletins classe", c.get("/api/admin/bulletins/classe/1", headers=h(ja)))
verif("publier P4", c.post("/api/admin/bulletins/publier", headers=h(ja), json={"classe_id": 1, "periode": "P4"}))
verif("publier déjà publié", c.post("/api/admin/bulletins/publier", headers=h(ja), json={"classe_id": 1, "periode": "P4"}), 400)
rep = c.get(f"/api/admin/eleves/{e0}/bulletin.pdf", headers=h(ja))
verif("bulletin PDF admin", rep)
verif("présences", c.get("/api/admin/presences?classe_id=1", headers=h(ja)))
verif("enregistrer présences", c.post("/api/admin/presences", headers=h(ja), json={"classe_id": 1, "presences": [
    {"eleve_id": e0, "statut": "absent", "motif": "Malade"}, {"eleve_id": gr["eleves"][1]["id"], "statut": "present"}]}))
verif("conduite", c.get("/api/admin/conduite?classe_id=1&periode=P4", headers=h(ja)))
verif("enregistrer conduite", c.post("/api/admin/conduite", headers=h(ja), json={"classe_id": 1, "periode": "P4",
                                                                               "appreciations": [{"eleve_id": e0, "appreciation": "tres_bien"}]}))
verif("remarque", c.post("/api/admin/remarques", headers=h(ja), json={"eleve_id": e0, "type": "felicitation", "texte": "Bravo"}), 201)
fr = verif("frais", c.get("/api/admin/frais", headers=h(ja)))["frais"]
verif("créer frais", c.post("/api/admin/frais", headers=h(ja), json={"type": "scolaire", "libelle": "Frais d'examen", "montant": 15,
                                                                   "echeance": "2027-05-01"}), 201)
verif("modifier frais", c.put(f"/api/admin/frais/{fr[0]['id']}", headers=h(ja), json={"montant": 60}))
verif("paiements", c.get("/api/admin/paiements", headers=h(ja)))
verif("paiement sans bordereau", c.post("/api/admin/paiements", headers=h(ja), json={"eleve_id": nv["id"], "frais_id": 1, "montant": 60}), 400)
pa = verif("enregistrer paiement banque", c.post("/api/admin/paiements", headers=h(ja), json={"eleve_id": nv["id"], "frais_id": 1, "montant": 60,
                                                                                         "reference": "brd-test-001", "banque": "Rawbank", "date_versement": "2026-12-10"}), 201)
verif("bordereau en double", c.post("/api/admin/paiements", headers=h(ja), json={"eleve_id": daniel, "frais_id": 2, "montant": 10, "reference": "BRD-TEST-001"}), 400)
verif("paiement en trop", c.post("/api/admin/paiements", headers=h(ja), json={"eleve_id": nv["id"], "frais_id": 1, "montant": 10, "reference": "BRD-TEST-002"}), 400)
verif("paiement Daniel (parent notifié)", c.post("/api/admin/paiements", headers=h(ja), json={"eleve_id": daniel, "frais_id": 2, "montant": 30, "reference": "BRD-TEST-003"}), 201)
pay2 = c.get(f"/api/parent/enfants/{daniel}/paiements", headers=h(j)).get_json()
assert any(x["reference"] == "BRD-TEST-003" and x["banque"] == "Rawbank" for x in pay2["historique"]), pay2["historique"][:2]
rep = c.get(f"/api/parent/paiements/{pay2['historique'][0]['id']}/recu.pdf", headers=h(j))
verif("reçu PDF côté parent", rep)
assert rep.data[:4] == b"%PDF"
verif("reçu admin", c.get(f"/api/admin/paiements/{pa['id']}/recu.pdf", headers=h(ja)))
verif("débiteurs", c.get("/api/admin/debiteurs", headers=h(ja)))
verif("relances", c.post("/api/admin/relances", headers=h(ja)))
cv = verif("conversations école", c.get("/api/admin/conversations", headers=h(ja)))["conversations"]
verif("messages école", c.get(f"/api/admin/conversations/{cv[0]['id']}/messages", headers=h(ja)))
verif("répondre", c.post(f"/api/admin/conversations/{cv[0]['id']}/messages", headers=h(ja), json={"texte": "Bien reçu."}), 201)
verif("annonces école", c.get("/api/admin/annonces", headers=h(ja)))
verif("publier annonce", c.post("/api/admin/annonces", headers=h(ja), json={"cible": "ecole", "titre": "Test", "contenu": "Contenu"}), 201)
verif("annonce retard", c.post("/api/admin/annonces", headers=h(ja), json={"cible": "retard_paiement", "titre": "Rappel", "contenu": "Merci de régulariser"}), 201)
verif("événements", c.get("/api/admin/evenements", headers=h(ja)))
verif("créer événement", c.post("/api/admin/evenements", headers=h(ja), json={"titre": "Fête", "type": "autre", "date_debut": "2027-02-01"}), 201)
verif("devoirs", c.get("/api/admin/devoirs?classe_id=1", headers=h(ja)))
verif("créer devoir", c.post("/api/admin/devoirs", headers=h(ja), json={"classe_id": 1, "titre": "Lecture", "date_remise": "2026-12-20"}), 201)
hor = verif("horaires", c.get("/api/admin/horaires?classe_id=1", headers=h(ja)))["horaires"]
verif("ajouter horaire", c.post("/api/admin/horaires", headers=h(ja), json={"classe_id": 1, "jour": 6, "heure_debut": "08:00",
                                                                          "heure_fin": "09:00", "cours_id": hor[0]["cours_id"]}), 201)
verif("palmarès", c.get("/api/admin/rapports/palmares?classe_id=1", headers=h(ja)))
for t in ("palmares&classe_id=1", "debiteurs", "paiements", "eleves"):
    verif("export " + t, c.get("/api/admin/rapports/export?type=" + t, headers=h(ja)))
verif("école", c.get("/api/admin/ecole", headers=h(ja)))
verif("modifier école", c.put("/api/admin/ecole", headers=h(ja), json={"nom": "C.S. Les Bâtisseurs", "adresse": "Av. de la Libération 24, Limete", "ville": "Kinshasa",
                                                                  "banque_nom": "Rawbank", "banque_compte": "05100-01234567-89"}))
verif("journal audit", c.get("/api/admin/journal-audit", headers=h(ja)))
verif("journal connexions", c.get("/api/admin/journal-connexions", headers=h(ja)))

print("== Droits des rôles")
je = verif("connexion enseignant", c.post("/api/auth/connexion", json={"identifiant": "p.ilunga@lesbatisseurs.cd", "mot_de_passe": "Admin@2026", "espace": "ecole"}))["jeton"]
verif("enseignant : ses notes", c.get("/api/admin/notes?classe_id=1", headers=h(je)))
verif("enseignant : autre classe refusée", c.get("/api/admin/notes?classe_id=4", headers=h(je)), 400)
verif("enseignant : pas de personnel", c.post("/api/admin/personnel", headers=h(je), json={}), 403)
verif("enseignant : pas de paiements", c.get("/api/admin/paiements", headers=h(je)), 403)
jc = verif("connexion comptable", c.post("/api/auth/connexion", json={"identifiant": "e.mavungu@lesbatisseurs.cd", "mot_de_passe": "Admin@2026", "espace": "ecole"}))["jeton"]
verif("comptable : paiements", c.get("/api/admin/paiements", headers=h(jc)))
verif("comptable : pas de notes", c.get("/api/admin/notes?classe_id=1", headers=h(jc)), 403)
js = verif("connexion super-admin", c.post("/api/auth/connexion", json={"identifiant": "support@mwanaschool.cd", "mot_de_passe": "Admin@2026", "espace": "ecole"}))["jeton"]
verif("super : écoles", c.get("/api/admin/super/ecoles", headers=h(js)))
verif("sans jeton", c.get("/api/parent/enfants"), 401)

print("\nRésultat :", "TOUT EST OK ✅" if not ECHECS else f"{len(ECHECS)} échec(s) : {ECHECS}")
sys.exit(1 if ECHECS else 0)
