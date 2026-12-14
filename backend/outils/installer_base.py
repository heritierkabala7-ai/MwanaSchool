"""
Vérifie que MySQL est joignable et crée la base « mwanaschool » si elle n'existe pas
(en exécutant base-de-donnees/01_schema.sql puis 02_donnees_demo.sql).

Usage :  python outils/installer_base.py            (ne touche pas une base existante)
         python outils/installer_base.py --reinitialiser   (efface et recrée tout)
"""
import os
import sys

import pymysql

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(ICI))
from config import Config  # noqa: E402

DOSSIER_SQL = os.path.normpath(os.path.join(ICI, "..", "..", "base-de-donnees"))


def executer_fichier(cur, chemin):
    """Exécute un fichier .sql instruction par instruction."""
    with open(chemin, encoding="utf-8") as f:
        texte = f.read()
    instruction = []
    for ligne in texte.splitlines():
        if ligne.strip().startswith("--") and not instruction:
            continue
        instruction.append(ligne)
        if ligne.rstrip().endswith(";"):
            sql = "\n".join(instruction).strip()
            instruction = []
            if sql and sql != ";":
                cur.execute(sql)


MIGRATIONS = [
    # Paiement à la banque (version 1.1) : coordonnées bancaires de l'école, banque et date du bordereau
    ("ecole", "banque_nom", "ALTER TABLE ecole ADD COLUMN banque_nom VARCHAR(80) NULL AFTER devise, "
                            "ADD COLUMN banque_compte VARCHAR(60) NULL AFTER banque_nom, "
                            "ADD COLUMN banque_intitule VARCHAR(150) NULL AFTER banque_compte"),
    ("paiement", "banque", "ALTER TABLE paiement ADD COLUMN banque VARCHAR(80) NULL AFTER moyen, "
                           "ADD COLUMN date_versement DATE NULL AFTER banque"),
]


def mettre_a_jour(cur):
    """Met à jour une base créée avec une version précédente, sans perdre les données."""
    for table, colonne, sql in MIGRATIONS:
        cur.execute("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=%s AND table_name=%s AND column_name=%s",
                    (Config.DB_NOM, table, colonne))
        if cur.fetchone()[0] == 0:
            cur.execute(f"USE `{Config.DB_NOM}`")
            cur.execute(sql)
            print(f"      Mise à jour : colonne {table}.{colonne} ajoutée.")
    cur.execute(f"USE `{Config.DB_NOM}`")
    cur.execute("UPDATE paiement SET moyen='banque' WHERE moyen NOT IN ('banque','especes')")
    cur.execute("ALTER TABLE paiement MODIFY moyen ENUM('banque','especes') NOT NULL DEFAULT 'banque'")


def main():
    reinit = "--reinitialiser" in sys.argv
    try:
        cnx = pymysql.connect(host=Config.DB_HOTE, port=Config.DB_PORT, user=Config.DB_UTILISATEUR,
                              password=Config.DB_MOT_DE_PASSE, charset="utf8mb4", autocommit=True)
    except pymysql.MySQLError as exc:
        print(f"      Connexion MySQL impossible : {exc}")
        return 1
    with cnx.cursor() as cur:
        cur.execute("SHOW DATABASES LIKE %s", (Config.DB_NOM,))
        existe = cur.fetchone() is not None
        if existe and not reinit:
            cur.execute(f"SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=%s", (Config.DB_NOM,))
            if cur.fetchone()[0] > 0:
                mettre_a_jour(cur)
                print(f"      Base « {Config.DB_NOM} » déjà installée et à jour.")
                return 0
        print("      Création de la base et des tables...")
        executer_fichier(cur, os.path.join(DOSSIER_SQL, "01_schema.sql"))
        print("      Ajout des données de démonstration...")
        executer_fichier(cur, os.path.join(DOSSIER_SQL, "02_donnees_demo.sql"))
    print("      Base installée avec succès.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
