"""
Génère base-de-donnees/02_donnees_demo.sql (données de démonstration réalistes).

Usage :  python outils/generer_donnees_demo.py
(à lancer depuis le dossier backend). Le fichier SQL produit est déjà fourni :
ce script ne sert que si vous voulez régénérer d'autres données.
"""
import os
import random
from datetime import date, datetime, timedelta

import bcrypt

random.seed(2026)
ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.normpath(os.path.join(ICI, "..", "..", "base-de-donnees", "02_donnees_demo.sql"))
AUJOURDHUI = date(2026, 12, 14)
ANNEE = "2026-2027"

lignes = ["-- Données de démonstration MwanaSchool (générées par backend/outils/generer_donnees_demo.py)",
          "USE mwanaschool;", "SET NAMES utf8mb4;", "SET FOREIGN_KEY_CHECKS = 0;", ""]


def q(v):
    """Convertit une valeur Python en littéral SQL."""
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (date, datetime)):
        return "'" + v.isoformat(sep=" ") + "'" if isinstance(v, datetime) else "'" + v.isoformat() + "'"
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"


def insert(table, colonnes, rangs):
    if not rangs:
        return
    lignes.append(f"INSERT INTO {table} ({', '.join(colonnes)}) VALUES")
    lignes.append(",\n".join("  (" + ", ".join(q(v) for v in r) + ")" for r in rangs) + ";")
    lignes.append("")


def h(mdp):
    return bcrypt.hashpw(mdp.encode(), bcrypt.gensalt(rounds=10)).decode()


# ------------------------------------------------------------------ écoles
ecoles = [
    (1, "CSB", "C.S. Les Bâtisseurs", "Av. de la Libération 24, Limete", "Kinshasa", "+243 81 000 1000", "contact@lesbatisseurs.cd", ANNEE, "USD", "pilote",
     "Rawbank", "05100-01234567-89", "C.S. Les Bâtisseurs - Frais scolaires"),
    (2, "CLC", "Complexe Scolaire La Colombe", "Bd Lumumba 112, Masina", "Kinshasa", "+243 99 000 2000", "info@lacolombe.cd", ANNEE, "USD", "standard",
     "Equity BCDC", "00011-02003004-05", "Complexe Scolaire La Colombe"),
]
BANQUE_ECOLE = {1: "Rawbank", 2: "Equity BCDC"}
insert("ecole", ["id", "code", "nom", "adresse", "ville", "telephone", "email", "annee_scolaire", "devise", "abonnement",
                 "banque_nom", "banque_compte", "banque_intitule"], ecoles)

# ------------------------------------------------------------------ utilisateurs
H_ADMIN, H_PARENT = h("Admin@2026"), h("Parent@2026")
users = [
    # id, ecole, nom, prenom, email, tel, mdp, role, fonction
    (1, None, "MwanaSchool", "Support", "support@mwanaschool.cd", None, H_ADMIN, "super_admin", "Super-administrateur"),
    (2, 1, "Kabala", "Abbé Héritier", "admin@lesbatisseurs.cd", "+243810001001", H_ADMIN, "admin", "Préfet des études"),
    (3, 1, "Ilunga", "Patrick", "p.ilunga@lesbatisseurs.cd", "+243810001002", H_ADMIN, "enseignant", "Titulaire 6e primaire A"),
    (4, 1, "Nsimba", "Marthe", "m.nsimba@lesbatisseurs.cd", "+243810001003", H_ADMIN, "enseignant", "Titulaire 4e primaire A"),
    (5, 1, "Lukusa", "Jean-Pierre", "jp.lukusa@lesbatisseurs.cd", "+243810001004", H_ADMIN, "enseignant", "Titulaire 2e secondaire"),
    (6, 1, "Mavungu", "Esther", "e.mavungu@lesbatisseurs.cd", "+243810001005", H_ADMIN, "comptable", "Économe"),
    (7, 1, "Tshibangu", "Albert", "etudes@lesbatisseurs.cd", "+243810001006", H_ADMIN, "directeur_etudes", "Directeur des études"),
    (8, 2, "Makiese", "Odette", "admin@lacolombe.cd", "+243990002001", H_ADMIN, "admin", "Directrice"),
    (9, 2, "Kalonji", "Rémy", "r.kalonji@lacolombe.cd", "+243990002002", H_ADMIN, "enseignant", "Titulaire 3e primaire"),
    # parents
    (10, None, "Mbuyi", "Josée", "josee.mbuyi@gmail.com", "+243810000001", H_PARENT, "parent", None),
    (11, None, "Lokwa", "Christian", "c.lokwa@gmail.com", "+243820000002", H_PARENT, "parent", None),
    (12, None, "Mukendi", "Sarah", "sarah.mukendi@yahoo.fr", "+243970000003", H_PARENT, "parent", None),
]
insert("utilisateur", ["id", "ecole_id", "nom", "prenom", "email", "telephone", "mot_de_passe", "role", "fonction", "email_verifie"],
       [u + (1,) for u in users])

# ------------------------------------------------------------------ classes et cours
classes = [
    (1, 1, "6e primaire A", "Primaire", None, 3),
    (2, 1, "6e primaire B", "Primaire", None, None),
    (3, 1, "4e primaire A", "Primaire", None, 4),
    (4, 1, "2e secondaire", "Secondaire", "Éducation de base", 5),
    (5, 2, "3e primaire", "Primaire", None, 9),
]
insert("classe", ["id", "ecole_id", "nom", "niveau", "section", "titulaire_id"], classes)

MATIERES = [("Mathématiques", 20, 40), ("Français", 20, 40), ("Sciences", 10, 20), ("Histoire", 10, 20),
            ("Géographie", 10, 20), ("Anglais", 10, 20), ("Éduc. civique", 10, 20), ("Religion", 10, 20)]
cours, cid = [], 1
cours_par_classe = {}
for c in classes:
    cours_par_classe[c[0]] = []
    for i, (nom, mp, me) in enumerate(MATIERES):
        ens = c[5]
        cours.append((cid, c[0], nom, mp, me, ens, i + 1))
        cours_par_classe[c[0]].append((cid, mp, me))
        cid += 1
insert("cours", ["id", "classe_id", "nom", "maxima_periode", "maxima_examen", "enseignant_id", "ordre"], cours)

# ------------------------------------------------------------------ élèves
PRENOMS_F = ["Grâce", "Ruth", "Merveille", "Divine", "Esther", "Naomie", "Prisca", "Benedicte", "Glodie", "Christelle", "Rebecca", "Sarah"]
PRENOMS_M = ["Daniel", "Jonathan", "Christ", "Exaucé", "David", "Josué", "Patient", "Glody", "Emmanuel", "Joël", "Samuel", "Héritier"]
NOMS = ["Kabeya", "Lukusa", "Tshala", "Mbala", "Nzuzi", "Kasongo", "Mwamba", "Ngoy", "Lokwa", "Kalombo", "Bolingo", "Mayala", "Kitenge", "Makengo"]
POSTNOMS = ["Kabedi", "Mutombo", "Ngalula", "Kanku", "Mbiya", "Kapinga", "Ilunga", "Ndaya", "Mulumba", "Tshimanga"]

eleves = []
eid = 1
compteur_matricule = {1: 100, 2: 50}


def nouvel_eleve(ecole_id, classe_id, nom, postnom, prenom, sexe, naissance, code=None):
    global eid
    compteur_matricule[ecole_id] += 1
    pref = "CSB" if ecole_id == 1 else "CLC"
    mat = f"{pref}-2026-{compteur_matricule[ecole_id]:04d}"
    code = code or f"{random.randint(10, 99)}-{random.randint(10, 99)}-{random.randint(10, 99)}"
    e = (eid, ecole_id, classe_id, mat, code, nom, postnom, prenom, sexe, naissance, "Kinshasa",
         "Av. Kasa-Vubu 15, Kinshasa", None, None)
    eleves.append(e)
    eid += 1
    return e


# Enfants de la famille Mbuyi (parent démo)
grace = nouvel_eleve(1, 1, "Mbuyi", "Kabedi", "Grâce", "F", date(2014, 3, 14), "48-21-76")
daniel = nouvel_eleve(1, 3, "Mbuyi", "Kanku", "Daniel", "M", date(2016, 7, 2), "31-90-55")
ruth = nouvel_eleve(2, 5, "Mbuyi", "Ngalula", "Ruth", "F", date(2018, 1, 22), "77-14-08")
# Enfant de Christian Lokwa (rattachement en attente)
jonathan = nouvel_eleve(1, 1, "Lokwa", "Mbiya", "Jonathan", "M", date(2014, 9, 5), "12-34-56")
# Enfant de Sarah Mukendi
merveille = nouvel_eleve(1, 4, "Mukendi", "Kapinga", "Merveille", "F", date(2012, 11, 30), "65-43-21")

taille = {1: 12, 2: 11, 3: 12, 4: 12, 5: 10}
for c in classes:
    deja = sum(1 for e in eleves if e[2] == c[0])
    annee_naiss = {1: 2014, 2: 2014, 3: 2016, 4: 2012, 5: 2018}[c[0]]
    for _ in range(taille[c[0]] - deja):
        sexe = random.choice("MF")
        prenom = random.choice(PRENOMS_F if sexe == "F" else PRENOMS_M)
        nouvel_eleve(c[1], c[0], random.choice(NOMS), random.choice(POSTNOMS), prenom, sexe,
                     date(annee_naiss, random.randint(1, 12), random.randint(1, 28)))

eleves = [e[:12] + ("Josée Mbuyi (mère)" if e[5] == "Mbuyi" else "Parent / tuteur",
                    "+243810000001" if e[5] == "Mbuyi" else f"+2438{random.randint(10000000, 99999999)}") for e in eleves]
insert("eleve", ["id", "ecole_id", "classe_id", "matricule", "code_parent", "nom", "post_nom", "prenom", "sexe",
                 "date_naissance", "lieu_naissance", "adresse", "urgence_nom", "urgence_telephone"], eleves)

insert("parent_eleve", ["parent_id", "eleve_id", "lien", "statut", "demande_le", "traite_le"], [
    (10, grace[0], "mere", "valide", datetime(2026, 9, 5, 9, 0), datetime(2026, 9, 5, 11, 0)),
    (10, daniel[0], "mere", "valide", datetime(2026, 9, 5, 9, 5), datetime(2026, 9, 5, 11, 0)),
    (10, ruth[0], "mere", "valide", datetime(2026, 9, 8, 14, 0), datetime(2026, 9, 9, 8, 30)),
    (11, jonathan[0], "pere", "en_attente", datetime(2026, 12, 13, 18, 20), None),
    (12, merveille[0], "mere", "valide", datetime(2026, 9, 10, 10, 0), datetime(2026, 9, 10, 15, 0)),
])

# ------------------------------------------------------------------ notes
niveau_eleve = {}
for e in eleves:
    base = random.gauss(0.64, 0.13)
    if e[0] == grace[0]:
        base = 0.70
    if e[0] == daniel[0]:
        base = 0.72
    if e[0] == ruth[0]:
        base = 0.60
    niveau_eleve[e[0]] = min(0.95, max(0.32, base))

notes = []
PERIODES_SAISIES = ["P1", "P2", "EX1", "P3"]
for e in eleves:
    for (cid_, mp, me) in cours_par_classe[e[2]]:
        for per in PERIODES_SAISIES:
            mx = me if per.startswith("EX") else mp
            tendance = -0.03 if per == "P3" and e[0] == ruth[0] else 0
            v = random.gauss(niveau_eleve[e[0]] + tendance, 0.10) * mx
            v = round(max(0, min(mx, v)))
            notes.append((e[0], cid_, per, v, classes[e[2] - 1][5] or 2))
insert("note", ["eleve_id", "cours_id", "periode", "valeur", "saisi_par"], notes)

pubs = []
for c in classes:
    for i, per in enumerate(["P1", "P2", "EX1", "P3"]):
        pubs.append((c[0], per, 2 if c[1] == 1 else 8, datetime(2026, 10 + i // 2, 10 + (i % 2) * 10, 16, 0)))
insert("publication_bulletin", ["classe_id", "periode", "publie_par", "publie_le"], pubs)

# ------------------------------------------------------------------ conduite
APPS = ["elite", "tres_bien", "bien", "assez_bien", "mauvais"]
cond = []
for e in eleves:
    for per in ["P1", "P2", "P3"]:
        idx = min(4, max(0, int(random.gauss(1.6, 0.9))))
        if e[0] == grace[0]:
            idx = {"P1": 1, "P2": 2, "P3": 1}[per]
        cond.append((e[0], per, APPS[idx], classes[e[2] - 1][5] or 2))
insert("conduite", ["eleve_id", "periode", "appreciation", "auteur_id"], cond)

insert("remarque_conduite", ["eleve_id", "type", "texte", "auteur_id", "date"], [
    (grace[0], "felicitation", "Excellente participation en sciences cette semaine.", 3, datetime(2026, 12, 9, 10, 15)),
    (grace[0], "remarque", "Devoir de français non remis.", 3, datetime(2026, 11, 18, 12, 0)),
    (grace[0], "felicitation", "Première place au concours de lecture de l'école.", 2, datetime(2026, 10, 30, 9, 0)),
    (daniel[0], "felicitation", "Très bon comportement en classe, aide ses camarades.", 4, datetime(2026, 12, 2, 11, 0)),
    (daniel[0], "sanction", "Bavardage répété pendant le cours d'histoire.", 4, datetime(2026, 11, 6, 10, 0)),
    (ruth[0], "remarque", "Doit revoir les tables de multiplication à la maison.", 9, datetime(2026, 12, 4, 13, 0)),
    (merveille[0], "felicitation", "Déléguée de classe exemplaire.", 5, datetime(2026, 11, 20, 9, 0)),
])

# ------------------------------------------------------------------ présences (30 derniers jours ouvrables)
pres = []
jours = []
d = AUJOURDHUI - timedelta(days=1)
while len(jours) < 30:
    if d.weekday() < 5:
        jours.append(d)
    d -= timedelta(days=1)
for e in eleves:
    for j in jours:
        r = random.random()
        st = "present" if r < 0.93 else ("retard" if r < 0.97 else "absent")
        if e[0] == grace[0]:
            st = "present"
            if j == date(2026, 12, 7):
                st = "retard"
            if j in (date(2026, 11, 20), date(2026, 11, 27)):
                st = "absent"
        motif = "Arrivée à 7 h 55" if st == "retard" else ("Malade (justifié)" if st == "absent" and random.random() < .5 else None)
        pres.append((e[0], j, st, motif, classes[e[2] - 1][5] or 2))
insert("presence", ["eleve_id", "date", "statut", "motif", "saisi_par"], pres)

# ------------------------------------------------------------------ frais et paiements
frais = [
    (1, 1, None, "scolaire", "1re tranche", 1, 60, date(2026, 10, 15)),
    (2, 1, None, "scolaire", "2e tranche", 2, 60, date(2026, 12, 17)),
    (3, 1, None, "scolaire", "3e tranche", 3, 60, date(2027, 3, 15)),
    (4, 1, None, "application", "Frais de l'application 2026-2027", 1, 10, date(2026, 11, 30)),
    (5, 2, None, "scolaire", "1re tranche", 1, 50, date(2026, 10, 20)),
    (6, 2, None, "scolaire", "2e tranche", 2, 50, date(2027, 1, 20)),
    (7, 2, None, "scolaire", "3e tranche", 3, 50, date(2027, 4, 20)),
    (8, 2, None, "application", "Frais de l'application 2026-2027", 1, 10, date(2026, 11, 30)),
]
insert("frais", ["id", "ecole_id", "classe_id", "type", "libelle", "tranche", "montant", "echeance"], frais)

paiements, ref = [], 1000
ECOLE_DE_FRAIS = {f[0]: f[1] for f in frais}


def payer(eleve_id, frais_id, montant, quand):
    """Paiement versé à la banque par le parent, puis enregistré à l'école (comptabilité) avec le bordereau."""
    global ref
    ref += 1
    ecole = ECOLE_DE_FRAIS[frais_id]
    versement = (quand - timedelta(days=random.randint(0, 2))).date()
    paiements.append((eleve_id, frais_id, montant, "banque", BANQUE_ECOLE[ecole], versement, f"BRD-{quand:%y%m}-{ref}",
                      "confirme", 6 if ecole == 1 else 8, quand))


payer(grace[0], 1, 60, datetime(2026, 10, 2, 9, 30))
payer(grace[0], 2, 60, datetime(2026, 12, 1, 10, 12))
payer(grace[0], 4, 10, datetime(2026, 9, 6, 8, 0))
payer(daniel[0], 1, 60, datetime(2026, 10, 9, 10, 0))
payer(daniel[0], 4, 10, datetime(2026, 9, 6, 8, 5))
payer(ruth[0], 5, 50, datetime(2026, 10, 15, 11, 0))
payer(merveille[0], 1, 60, datetime(2026, 10, 10, 9, 0))
payer(merveille[0], 4, 10, datetime(2026, 9, 12, 8, 0))
for e in eleves:
    if e[0] in (grace[0], daniel[0], ruth[0], merveille[0]):
        continue
    f1, f2, fa = (1, 2, 4) if e[1] == 1 else (5, 6, 8)
    mt = 60 if e[1] == 1 else 50
    if random.random() < 0.85:
        payer(e[0], f1, mt, datetime(2026, 10, random.randint(1, 20), random.randint(8, 15), 0))
    if random.random() < 0.40:
        payer(e[0], f2, mt, datetime(2026, 12, random.randint(1, 13), random.randint(8, 15), 0))
    if random.random() < 0.70:
        payer(e[0], fa, 10, datetime(2026, 9, random.randint(5, 30), 9, 0))
insert("paiement", ["eleve_id", "frais_id", "montant", "moyen", "banque", "date_versement", "reference", "statut",
                    "enregistre_par", "date"], paiements)

# ------------------------------------------------------------------ communication
insert("conversation", ["id", "ecole_id", "parent_id", "eleve_id", "destinataire", "maj_le"], [
    (1, 1, 10, grace[0], "titulaire", datetime(2026, 12, 12, 10, 4)),
    (2, 1, 10, daniel[0], "comptabilite", datetime(2026, 12, 10, 15, 0)),
    (3, 1, 10, grace[0], "direction", datetime(2026, 11, 25, 9, 0)),
])
insert("message", ["conversation_id", "auteur_id", "texte", "piece_jointe", "lu", "date"], [
    (1, 3, "Bonjour Madame Mbuyi, Grâce a très bien participé au cours de sciences cette semaine.", None, 1, datetime(2026, 12, 12, 8, 15)),
    (1, 10, "Merci Monsieur ! Elle a eu des difficultés en anglais. Pouvez-vous me préciser les exercices à la maison ?", None, 1, datetime(2026, 12, 12, 9, 2)),
    (1, 3, "Oui, je vous envoie une fiche d'exercices. Une révision est prévue jeudi.", None, 0, datetime(2026, 12, 12, 10, 3)),
    (1, 3, "Voici la fiche.", "exercices_anglais.pdf", 0, datetime(2026, 12, 12, 10, 4)),
    (2, 10, "Bonjour, je souhaite verser la 2e tranche de Daniel à la banque en deux fois. Est-ce possible ?", None, 1, datetime(2026, 12, 10, 14, 0)),
    (2, 6, "Bonjour Madame, oui : 30 $ avant le 17/12 puis 30 $ avant le 10/01. Apportez chaque bordereau à la comptabilité.", None, 1, datetime(2026, 12, 10, 15, 0)),
    (3, 10, "Bonjour, à quelle date aura lieu la réunion des parents ?", None, 1, datetime(2026, 11, 25, 8, 0)),
    (3, 2, "Bonjour Madame, le samedi 12/12 à 9 h dans la grande salle.", None, 1, datetime(2026, 11, 25, 9, 0)),
])

insert("annonce", ["ecole_id", "cible", "classe_id", "titre", "contenu", "auteur_id", "date"], [
    (1, "ecole", None, "Réunion des parents", "Réunion des parents samedi 12/12 à 9 h dans la grande salle. Ordre du jour : bilan du 1er semestre.", 2, datetime(2026, 12, 1, 9, 0)),
    (1, "ecole", None, "Congé de Noël", "Les cours seront suspendus du 21/12 au 4/01. Reprise le lundi 5 janvier 2027.", 2, datetime(2026, 12, 8, 10, 0)),
    (1, "classe", 1, "Sortie pédagogique 6e A", "Visite du Jardin botanique de Kinshasa le vendredi 18/12. Prévoir 5 $ et une collation.", 3, datetime(2026, 12, 9, 14, 0)),
    (2, "ecole", None, "Journée portes ouvertes", "Les parents sont invités à visiter les classes le samedi 19/12.", 8, datetime(2026, 12, 5, 8, 0)),
])

notifs = [
    (10, "echeance", "Échéance dans 3 jours", "2e tranche de Daniel : 60 $ avant le 17/12/2026.", daniel[0], 0, datetime(2026, 12, 14, 7, 0)),
    (10, "bulletin", "Nouveau bulletin publié", "Bulletin de la 3e période de Grâce disponible.", grace[0], 0, datetime(2026, 12, 13, 16, 0)),
    (10, "message", "Nouveau message", "M. Ilunga vous a envoyé une fiche d'exercices.", grace[0], 0, datetime(2026, 12, 12, 10, 4)),
    (10, "echeance", "Frais de l'application", "L'abonnement de Ruth est à renouveler (10 $).", ruth[0], 1, datetime(2026, 12, 10, 8, 0)),
    (10, "annonce", "Annonce de l'école", "Congé de Noël du 21/12 au 4/01.", grace[0], 1, datetime(2026, 12, 8, 10, 0)),
    (10, "paiement", "Paiement reçu", "2e tranche de Grâce (60 $) enregistrée par l'école. Reçu disponible.", grace[0], 1, datetime(2026, 12, 1, 10, 13)),
    (10, "conduite", "Nouvelle note de conduite", "Félicitations pour Grâce en sciences.", grace[0], 1, datetime(2026, 12, 9, 10, 15)),
    (10, "presence", "Retard signalé", "Grâce est arrivée en retard le 07/12 (7 h 55).", grace[0], 1, datetime(2026, 12, 7, 8, 0)),
    (2, "rattachement", "Rattachement à valider", "Christian Lokwa demande à suivre Jonathan Lokwa.", jonathan[0], 0, datetime(2026, 12, 13, 18, 20)),
    (2, "message", "Nouveau message", "Josée Mbuyi a écrit à la direction.", grace[0], 1, datetime(2026, 11, 25, 8, 0)),
    (2, "paiement", "Paiement reçu", "Grâce Mbuyi — 2e tranche, 60 $ (bordereau Rawbank).", grace[0], 0, datetime(2026, 12, 1, 10, 12)),
]
insert("notification", ["utilisateur_id", "type", "titre", "contenu", "eleve_id", "lu", "date"], notifs)

# ------------------------------------------------------------------ calendrier, horaires, devoirs
insert("evenement", ["ecole_id", "titre", "type", "date_debut", "date_fin"], [
    (1, "Rentrée scolaire", "periode", date(2026, 9, 2), None),
    (1, "Examens du 1er semestre", "examen", date(2026, 12, 7), date(2026, 12, 11)),
    (1, "Réunion des parents", "reunion", date(2026, 12, 12), None),
    (1, "Échéance 2e tranche", "echeance", date(2026, 12, 17), None),
    (1, "Sortie pédagogique 6e A", "autre", date(2026, 12, 18), None),
    (1, "Congé de Noël", "conge", date(2026, 12, 21), date(2027, 1, 4)),
    (1, "Début de la 3e période", "periode", date(2027, 1, 5), None),
    (1, "Échéance 3e tranche", "echeance", date(2027, 3, 15), None),
    (2, "Journée portes ouvertes", "reunion", date(2026, 12, 19), None),
    (2, "Congé de Noël", "conge", date(2026, 12, 21), date(2027, 1, 4)),
    (2, "Échéance 2e tranche", "echeance", date(2027, 1, 20), None),
])

hor = []
CRENEAUX = [("07:30", "08:20"), ("08:20", "09:10"), ("09:10", "10:00"), ("10:30", "11:20"), ("11:20", "12:10")]
for c in classes:
    ids = [x[0] for x in cours_par_classe[c[0]]]
    for jour in range(1, 6):
        for k, (a, b) in enumerate(CRENEAUX):
            hor.append((c[0], jour, a, b, ids[(jour * 2 + k) % len(ids)]))
insert("horaire", ["classe_id", "jour", "heure_debut", "heure_fin", "cours_id"], hor)

insert("devoir", ["classe_id", "cours_id", "titre", "description", "date_remise", "cree_par"], [
    (1, cours_par_classe[1][1][0], "Rédaction : mes vacances", "Une page, écriture soignée.", date(2026, 12, 16), 3),
    (1, cours_par_classe[1][0][0], "Exercices fractions p. 54", "Exercices 1 à 6.", date(2026, 12, 15), 3),
    (1, cours_par_classe[1][5][0], "Fiche d'anglais : verbes", "Compléter la fiche envoyée par message.", date(2026, 12, 17), 3),
    (3, cours_par_classe[3][2][0], "Les parties d'une plante", "Dessin légendé.", date(2026, 12, 16), 4),
    (5, cours_par_classe[5][0][0], "Tables de multiplication 6 et 7", "Réciter devant les parents.", date(2026, 12, 15), 9),
])

insert("journal_audit", ["ecole_id", "utilisateur_id", "action", "cible", "ancienne_valeur", "nouvelle_valeur", "date"], [
    (1, 3, "modification_note", "Grâce Mbuyi · Anglais · P3", "4", "5", datetime(2026, 12, 13, 15, 40)),
    (1, 2, "publication_bulletin", "6e primaire A · P3", None, "publié", datetime(2026, 12, 13, 16, 0)),
    (1, 6, "paiement_enregistre", "Daniel Mbuyi · 1re tranche · bordereau Rawbank", None, "60 $", datetime(2026, 10, 9, 10, 0)),
])

lignes.append("SET FOREIGN_KEY_CHECKS = 1;")
with open(SORTIE, "w", encoding="utf-8") as f:
    f.write("\n".join(lignes) + "\n")
print("Fichier écrit :", SORTIE, f"({len(eleves)} élèves, {len(notes)} notes, {len(paiements)} paiements)")
