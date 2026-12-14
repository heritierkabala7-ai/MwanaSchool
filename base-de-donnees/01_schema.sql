-- =====================================================================
--  MwanaSchool — Schéma complet de la base de données (MySQL 8 / MariaDB 10.6+)
--  Fichier : base-de-donnees/01_schema.sql
--  Ordre d'exécution : 01_schema.sql  puis  02_donnees_demo.sql
-- =====================================================================

SET NAMES utf8mb4;
DROP DATABASE IF EXISTS mwanaschool;
CREATE DATABASE mwanaschool CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mwanaschool;

-- ---------------------------------------------------------------------
-- 1. ÉCOLES
-- ---------------------------------------------------------------------
CREATE TABLE ecole (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    code            VARCHAR(10)  NOT NULL UNIQUE,          -- ex. CSB (préfixe des matricules)
    nom             VARCHAR(150) NOT NULL,
    logo            VARCHAR(255) NULL,
    adresse         VARCHAR(255) NULL,
    ville           VARCHAR(80)  NULL DEFAULT 'Kinshasa',
    telephone       VARCHAR(30)  NULL,
    email           VARCHAR(120) NULL,
    annee_scolaire  VARCHAR(9)   NOT NULL,                 -- ex. 2026-2027
    devise          VARCHAR(5)   NOT NULL DEFAULT 'USD',
    banque_nom      VARCHAR(80)  NULL,                     -- banque où les parents versent les frais
    banque_compte   VARCHAR(60)  NULL,                     -- numéro de compte de l'école
    banque_intitule VARCHAR(150) NULL,                     -- intitulé du compte
    abonnement      ENUM('pilote','standard','premium') NOT NULL DEFAULT 'pilote',
    active          TINYINT(1)   NOT NULL DEFAULT 1,
    cree_le         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. UTILISATEURS (parents, personnel de l'école, super-admin)
-- ---------------------------------------------------------------------
CREATE TABLE utilisateur (
    id                  INT AUTO_INCREMENT PRIMARY KEY,
    ecole_id            INT NULL,                          -- NULL pour les parents et le super-admin
    nom                 VARCHAR(80)  NOT NULL,
    prenom              VARCHAR(80)  NOT NULL,
    email               VARCHAR(120) NULL UNIQUE,
    telephone           VARCHAR(20)  NULL UNIQUE,          -- format +243XXXXXXXXX
    mot_de_passe        VARCHAR(255) NOT NULL,             -- haché avec bcrypt
    role                ENUM('parent','admin','directeur_etudes','enseignant','comptable','super_admin') NOT NULL,
    fonction            VARCHAR(80)  NULL,                 -- ex. Préfet, Titulaire 6e A
    photo               VARCHAR(255) NULL,
    actif               TINYINT(1)   NOT NULL DEFAULT 1,
    email_verifie       TINYINT(1)   NOT NULL DEFAULT 0,
    derniere_connexion  DATETIME     NULL,
    cree_le             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_util_ecole FOREIGN KEY (ecole_id) REFERENCES ecole(id) ON DELETE SET NULL,
    CONSTRAINT chk_util_contact CHECK (email IS NOT NULL OR telephone IS NOT NULL)
) ENGINE=InnoDB;

-- Codes à usage unique : mot de passe oublié, vérification e-mail
CREATE TABLE code_verification (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id  INT NOT NULL,
    code            VARCHAR(6)  NOT NULL,
    type            ENUM('reinitialisation','verification_email') NOT NULL,
    tentatives      TINYINT     NOT NULL DEFAULT 0,
    expire_le       DATETIME    NOT NULL,
    utilise         TINYINT(1)  NOT NULL DEFAULT 0,
    cree_le         DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_code_util FOREIGN KEY (utilisateur_id) REFERENCES utilisateur(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. CLASSES, COURS, ÉLÈVES
-- ---------------------------------------------------------------------
CREATE TABLE classe (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    ecole_id      INT NOT NULL,
    nom           VARCHAR(60) NOT NULL,                    -- ex. 6e primaire A
    niveau        VARCHAR(30) NOT NULL,                    -- primaire / secondaire
    section       VARCHAR(60) NULL,                        -- ex. Scientifique
    titulaire_id  INT NULL,
    CONSTRAINT fk_classe_ecole FOREIGN KEY (ecole_id) REFERENCES ecole(id) ON DELETE CASCADE,
    CONSTRAINT fk_classe_tit   FOREIGN KEY (titulaire_id) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE cours (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    classe_id       INT NOT NULL,
    nom             VARCHAR(80) NOT NULL,
    maxima_periode  DECIMAL(5,2) NOT NULL DEFAULT 10,
    maxima_examen   DECIMAL(5,2) NOT NULL DEFAULT 20,
    enseignant_id   INT NULL,
    ordre           INT NOT NULL DEFAULT 0,
    CONSTRAINT fk_cours_classe FOREIGN KEY (classe_id) REFERENCES classe(id) ON DELETE CASCADE,
    CONSTRAINT fk_cours_ens    FOREIGN KEY (enseignant_id) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE eleve (
    id                   INT AUTO_INCREMENT PRIMARY KEY,
    ecole_id             INT NOT NULL,
    classe_id            INT NULL,
    matricule            VARCHAR(20) NOT NULL UNIQUE,      -- ex. CSB-2026-0142
    code_parent          VARCHAR(10) NOT NULL,             -- code de vérification remis aux parents
    nom                  VARCHAR(60) NOT NULL,
    post_nom             VARCHAR(60) NULL,
    prenom               VARCHAR(60) NOT NULL,
    sexe                 ENUM('M','F') NOT NULL,
    date_naissance       DATE NULL,
    lieu_naissance       VARCHAR(80) NULL,
    photo                VARCHAR(255) NULL,
    adresse              VARCHAR(255) NULL,
    urgence_nom          VARCHAR(120) NULL,
    urgence_telephone    VARCHAR(20)  NULL,
    statut               ENUM('actif','transfere','abandon') NOT NULL DEFAULT 'actif',
    cree_le              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_eleve_ecole  FOREIGN KEY (ecole_id)  REFERENCES ecole(id)  ON DELETE CASCADE,
    CONSTRAINT fk_eleve_classe FOREIGN KEY (classe_id) REFERENCES classe(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Lien parent ↔ élève (un parent peut avoir plusieurs enfants, même dans des écoles différentes)
CREATE TABLE parent_eleve (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    parent_id    INT NOT NULL,
    eleve_id     INT NOT NULL,
    lien         ENUM('pere','mere','tuteur') NOT NULL DEFAULT 'tuteur',
    statut       ENUM('en_attente','valide','refuse') NOT NULL DEFAULT 'en_attente',
    demande_le   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    traite_le    DATETIME NULL,
    UNIQUE KEY uq_parent_eleve (parent_id, eleve_id),
    CONSTRAINT fk_pe_parent FOREIGN KEY (parent_id) REFERENCES utilisateur(id) ON DELETE CASCADE,
    CONSTRAINT fk_pe_eleve  FOREIGN KEY (eleve_id)  REFERENCES eleve(id)       ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. NOTES ET BULLETINS
-- ---------------------------------------------------------------------
CREATE TABLE note (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    eleve_id   INT NOT NULL,
    cours_id   INT NOT NULL,
    periode    ENUM('P1','P2','EX1','P3','P4','EX2') NOT NULL,
    valeur     DECIMAL(5,2) NOT NULL,
    saisi_par  INT NULL,
    modifie_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_note (eleve_id, cours_id, periode),
    CONSTRAINT fk_note_eleve FOREIGN KEY (eleve_id)  REFERENCES eleve(id)       ON DELETE CASCADE,
    CONSTRAINT fk_note_cours FOREIGN KEY (cours_id)  REFERENCES cours(id)       ON DELETE CASCADE,
    CONSTRAINT fk_note_util  FOREIGN KEY (saisi_par) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Périodes publiées par classe (les parents ne voient que ce qui est publié)
CREATE TABLE publication_bulletin (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    classe_id  INT NOT NULL,
    periode    ENUM('P1','P2','EX1','P3','P4','EX2') NOT NULL,
    publie_par INT NULL,
    publie_le  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_pub (classe_id, periode),
    CONSTRAINT fk_pub_classe FOREIGN KEY (classe_id)  REFERENCES classe(id)      ON DELETE CASCADE,
    CONSTRAINT fk_pub_util   FOREIGN KEY (publie_par) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. CONDUITE ET PRÉSENCES
-- ---------------------------------------------------------------------
CREATE TABLE conduite (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    eleve_id      INT NOT NULL,
    periode       ENUM('P1','P2','P3','P4') NOT NULL,
    appreciation  ENUM('elite','tres_bien','bien','assez_bien','mauvais') NOT NULL,  -- libellés : Élite, Très bien, Bien, Assez bien, Mauvais
    auteur_id     INT NULL,
    date          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_conduite (eleve_id, periode),
    CONSTRAINT fk_cond_eleve FOREIGN KEY (eleve_id)  REFERENCES eleve(id)       ON DELETE CASCADE,
    CONSTRAINT fk_cond_util  FOREIGN KEY (auteur_id) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE remarque_conduite (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    eleve_id   INT NOT NULL,
    type       ENUM('felicitation','remarque','sanction') NOT NULL,
    texte      VARCHAR(500) NOT NULL,
    auteur_id  INT NULL,
    date       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_rem_eleve FOREIGN KEY (eleve_id)  REFERENCES eleve(id)       ON DELETE CASCADE,
    CONSTRAINT fk_rem_util  FOREIGN KEY (auteur_id) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE presence (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    eleve_id   INT NOT NULL,
    date       DATE NOT NULL,
    statut     ENUM('present','absent','retard') NOT NULL,
    motif      VARCHAR(255) NULL,
    saisi_par  INT NULL,
    UNIQUE KEY uq_presence (eleve_id, date),
    CONSTRAINT fk_pres_eleve FOREIGN KEY (eleve_id)  REFERENCES eleve(id)       ON DELETE CASCADE,
    CONSTRAINT fk_pres_util  FOREIGN KEY (saisi_par) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. FRAIS ET PAIEMENTS
-- ---------------------------------------------------------------------
CREATE TABLE frais (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    ecole_id   INT NOT NULL,
    classe_id  INT NULL,                                   -- NULL = toutes les classes
    type       ENUM('scolaire','application') NOT NULL,
    libelle    VARCHAR(100) NOT NULL,                      -- ex. 1re tranche
    tranche    TINYINT NOT NULL DEFAULT 1,
    montant    DECIMAL(10,2) NOT NULL,
    echeance   DATE NOT NULL,
    CONSTRAINT fk_frais_ecole  FOREIGN KEY (ecole_id)  REFERENCES ecole(id)  ON DELETE CASCADE,
    CONSTRAINT fk_frais_classe FOREIGN KEY (classe_id) REFERENCES classe(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE paiement (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    eleve_id        INT NOT NULL,
    frais_id        INT NOT NULL,
    parent_id       INT NULL,                              -- non utilisé (paiement à la banque)
    montant         DECIMAL(10,2) NOT NULL,
    moyen           ENUM('banque','especes') NOT NULL DEFAULT 'banque',
    banque          VARCHAR(80) NULL,                      -- banque où le versement a été fait
    date_versement  DATE NULL,                             -- date inscrite sur le bordereau
    telephone       VARCHAR(20) NULL,
    reference       VARCHAR(40) NOT NULL UNIQUE,           -- numéro du bordereau bancaire
    statut          ENUM('en_attente','confirme','echoue') NOT NULL DEFAULT 'confirme',
    enregistre_par  INT NULL,
    date            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_paie_eleve  FOREIGN KEY (eleve_id)       REFERENCES eleve(id)       ON DELETE CASCADE,
    CONSTRAINT fk_paie_frais  FOREIGN KEY (frais_id)       REFERENCES frais(id)       ON DELETE CASCADE,
    CONSTRAINT fk_paie_parent FOREIGN KEY (parent_id)      REFERENCES utilisateur(id) ON DELETE SET NULL,
    CONSTRAINT fk_paie_util   FOREIGN KEY (enregistre_par) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. COMMUNICATION
-- ---------------------------------------------------------------------
CREATE TABLE conversation (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    ecole_id      INT NOT NULL,
    parent_id     INT NOT NULL,
    eleve_id      INT NULL,
    destinataire  ENUM('titulaire','direction','comptabilite') NOT NULL,
    maj_le        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_conv_ecole  FOREIGN KEY (ecole_id)  REFERENCES ecole(id)       ON DELETE CASCADE,
    CONSTRAINT fk_conv_parent FOREIGN KEY (parent_id) REFERENCES utilisateur(id) ON DELETE CASCADE,
    CONSTRAINT fk_conv_eleve  FOREIGN KEY (eleve_id)  REFERENCES eleve(id)       ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE message (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    conversation_id  INT NOT NULL,
    auteur_id        INT NOT NULL,
    texte            TEXT NULL,
    piece_jointe     VARCHAR(255) NULL,
    lu               TINYINT(1) NOT NULL DEFAULT 0,
    date             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_msg_conv FOREIGN KEY (conversation_id) REFERENCES conversation(id) ON DELETE CASCADE,
    CONSTRAINT fk_msg_util FOREIGN KEY (auteur_id)       REFERENCES utilisateur(id)  ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE annonce (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    ecole_id   INT NOT NULL,
    cible      ENUM('ecole','classe','retard_paiement') NOT NULL DEFAULT 'ecole',
    classe_id  INT NULL,
    titre      VARCHAR(150) NOT NULL,
    contenu    TEXT NOT NULL,
    auteur_id  INT NULL,
    date       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ann_ecole  FOREIGN KEY (ecole_id)  REFERENCES ecole(id)       ON DELETE CASCADE,
    CONSTRAINT fk_ann_classe FOREIGN KEY (classe_id) REFERENCES classe(id)      ON DELETE CASCADE,
    CONSTRAINT fk_ann_util   FOREIGN KEY (auteur_id) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE notification (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id  INT NOT NULL,
    type            ENUM('bulletin','conduite','message','annonce','paiement','echeance','presence','rattachement') NOT NULL,
    titre           VARCHAR(150) NOT NULL,
    contenu         VARCHAR(500) NULL,
    eleve_id        INT NULL,
    lu              TINYINT(1) NOT NULL DEFAULT 0,
    date            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notif_util (utilisateur_id, lu),
    CONSTRAINT fk_notif_util  FOREIGN KEY (utilisateur_id) REFERENCES utilisateur(id) ON DELETE CASCADE,
    CONSTRAINT fk_notif_eleve FOREIGN KEY (eleve_id)       REFERENCES eleve(id)       ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8. VIE SCOLAIRE : calendrier, horaires, devoirs
-- ---------------------------------------------------------------------
CREATE TABLE evenement (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    ecole_id    INT NOT NULL,
    titre       VARCHAR(150) NOT NULL,
    type        ENUM('periode','examen','conge','echeance','reunion','autre') NOT NULL DEFAULT 'autre',
    date_debut  DATE NOT NULL,
    date_fin    DATE NULL,
    CONSTRAINT fk_evt_ecole FOREIGN KEY (ecole_id) REFERENCES ecole(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE horaire (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    classe_id    INT NOT NULL,
    jour         TINYINT NOT NULL,                         -- 1 = lundi ... 6 = samedi
    heure_debut  TIME NOT NULL,
    heure_fin    TIME NOT NULL,
    cours_id     INT NOT NULL,
    CONSTRAINT fk_hor_classe FOREIGN KEY (classe_id) REFERENCES classe(id) ON DELETE CASCADE,
    CONSTRAINT fk_hor_cours  FOREIGN KEY (cours_id)  REFERENCES cours(id)  ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE devoir (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    classe_id    INT NOT NULL,
    cours_id     INT NULL,
    titre        VARCHAR(150) NOT NULL,
    description  TEXT NULL,
    date_remise  DATE NOT NULL,
    cree_par     INT NULL,
    cree_le      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_dev_classe FOREIGN KEY (classe_id) REFERENCES classe(id)      ON DELETE CASCADE,
    CONSTRAINT fk_dev_cours  FOREIGN KEY (cours_id)  REFERENCES cours(id)       ON DELETE SET NULL,
    CONSTRAINT fk_dev_util   FOREIGN KEY (cree_par)  REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 9. TRAÇABILITÉ
-- ---------------------------------------------------------------------
CREATE TABLE journal_audit (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    ecole_id         INT NULL,
    utilisateur_id   INT NULL,
    action           VARCHAR(60)  NOT NULL,                -- ex. modification_note
    cible            VARCHAR(120) NULL,                    -- ex. note élève 12 / Maths / P1
    ancienne_valeur  VARCHAR(255) NULL,
    nouvelle_valeur  VARCHAR(255) NULL,
    date             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_util FOREIGN KEY (utilisateur_id) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE journal_connexion (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id  INT NULL,
    identifiant     VARCHAR(120) NOT NULL,
    ip              VARCHAR(45)  NULL,
    appareil        VARCHAR(255) NULL,
    succes          TINYINT(1)   NOT NULL,
    date            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_jc_util FOREIGN KEY (utilisateur_id) REFERENCES utilisateur(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 10. VUES UTILES (rapports)
-- ---------------------------------------------------------------------
CREATE VIEW v_paiements_par_frais AS
SELECT e.id AS eleve_id, f.id AS frais_id, f.type, f.libelle, f.montant, f.echeance,
       COALESCE(SUM(CASE WHEN p.statut = 'confirme' THEN p.montant END), 0) AS paye
FROM eleve e
JOIN frais f ON f.ecole_id = e.ecole_id AND (f.classe_id IS NULL OR f.classe_id = e.classe_id)
LEFT JOIN paiement p ON p.eleve_id = e.id AND p.frais_id = f.id
GROUP BY e.id, f.id, f.type, f.libelle, f.montant, f.echeance;
