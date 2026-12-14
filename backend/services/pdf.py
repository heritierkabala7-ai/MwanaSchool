"""Génération des PDF : bulletin (avec QR code de vérification) et reçu de paiement."""
import io

import qrcode
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, A5
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Table, TableStyle

from config import Config
from services.bulletin import PERIODES

BLEU = colors.HexColor("#1E4FD8")
BLEU_FONCE = colors.HexColor("#0B1F4B")
ROUGE = colors.HexColor("#DC2626")
VERT = colors.HexColor("#16A34A")
GRIS = colors.HexColor("#64748B")


def _fmt(v):
    if v is None:
        return "–"
    return str(int(v)) if float(v).is_integer() else f"{v:.1f}"


def _qr(texte):
    img = qrcode.make(texte, box_size=6, border=1)
    tampon = io.BytesIO()
    img.save(tampon, format="PNG")
    tampon.seek(0)
    return ImageReader(tampon)


def _entete(c, largeur, hauteur, titre, sous_titre, ecole):
    c.setFillColor(BLEU_FONCE)
    c.rect(0, hauteur - 32 * mm, largeur, 32 * mm, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(15 * mm, hauteur - 14 * mm, ecole)
    c.setFont("Helvetica", 9)
    c.drawString(15 * mm, hauteur - 20 * mm, sous_titre)
    c.setFont("Helvetica-Bold", 12)
    c.drawRightString(largeur - 15 * mm, hauteur - 14 * mm, titre)
    c.setFont("Helvetica", 8)
    c.drawRightString(largeur - 15 * mm, hauteur - 20 * mm, "Document généré par MwanaSchool")


def bulletin_pdf(b):
    from reportlab.pdfgen import canvas
    tampon = io.BytesIO()
    largeur, hauteur = A4
    c = canvas.Canvas(tampon, pagesize=A4)
    e = b["eleve"]
    _entete(c, largeur, hauteur, "BULLETIN SCOLAIRE", f"{e['adresse_ecole'] or ''} · Année scolaire {e['annee_scolaire']}", e["ecole"])

    # Identité de l'élève
    y = hauteur - 42 * mm
    c.setFillColor(BLEU_FONCE)
    c.setFont("Helvetica-Bold", 13)
    nom = f"{e['nom']} {e['post_nom'] or ''} {e['prenom']}".replace("  ", " ")
    c.drawString(15 * mm, y, nom.upper())
    c.setFont("Helvetica", 9)
    c.setFillColor(GRIS)
    c.drawString(15 * mm, y - 6 * mm, f"Matricule : {e['matricule']}   ·   Classe : {e['classe']}"
                 + (f" ({e['section']})" if e["section"] else "") + f"   ·   Titulaire : {e['titulaire'] or '–'}")
    c.drawString(15 * mm, y - 11 * mm, f"Né(e) le {e['date_naissance'] or '–'} à {e['lieu_naissance'] or '–'}   ·   Sexe : {e['sexe']}")

    # Tableau des notes
    entetes = ["Cours", "Max P", "1re P", "2e P", "Ex. 1", "Tot. S1", "3e P", "4e P", "Ex. 2", "Tot. S2", "TG"]
    data = [entetes]
    styles = []
    for i, l in enumerate(b["lignes"], start=1):
        n = l["notes"]
        data.append([l["cours"], _fmt(l["maxima_periode"]), _fmt(n["P1"]), _fmt(n["P2"]), _fmt(n["EX1"]), _fmt(l["S1"]),
                     _fmt(n["P3"]), _fmt(n["P4"]), _fmt(n["EX2"]), _fmt(l["S2"]), _fmt(l["TG"])])
        for j, p in zip((2, 3, 4, 6, 7, 8), ("P1", "P2", "EX1", "P3", "P4", "EX2")):
            if n.get(p + "_echec"):
                styles.append(("TEXTCOLOR", (j, i), (j, i), ROUGE))
    t, m = b["totaux"], b["maxima"]
    data.append(["TOTAL", "", _fmt(t["P1"]), _fmt(t["P2"]), _fmt(t["EX1"]), _fmt(t["S1"]),
                 _fmt(t["P3"]), _fmt(t["P4"]), _fmt(t["EX2"]), _fmt(t["S2"]), _fmt(t["TG"])])
    data.append(["MAXIMA", "", _fmt(m["P1"] or None), _fmt(m["P2"] or None), _fmt(m["EX1"] or None), _fmt(m["S1"] or None),
                 _fmt(m["P3"] or None), _fmt(m["P4"] or None), _fmt(m["EX2"] or None), _fmt(m["S2"] or None), _fmt(m["TG"] or None)])
    pc = b["pourcentages"]
    data.append(["POURCENTAGE"] + [""] + [(_fmt(pc[k]) + " %" if pc.get(k) is not None else "–")
                                          for k in ("P1", "P2", "EX1", "S1", "P3", "P4", "EX2", "S2")] + [""])
    tableau = Table(data, colWidths=[44 * mm] + [13.6 * mm] * 10)
    n_lignes = len(data)
    tableau.setStyle(TableStyle([
        ("FONT", (0, 0), (-1, -1), "Helvetica", 8.5),
        ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 8),
        ("BACKGROUND", (0, 0), (-1, 0), BLEU),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("ALIGN", (1, 0), (-1, -1), "CENTER"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
        ("BACKGROUND", (5, 1), (5, n_lignes - 1), colors.HexColor("#EEF2FF")),
        ("BACKGROUND", (9, 1), (9, n_lignes - 1), colors.HexColor("#EEF2FF")),
        ("BACKGROUND", (10, 1), (10, n_lignes - 1), colors.HexColor("#E0E7FF")),
        ("FONT", (0, n_lignes - 3), (-1, -1), "Helvetica-Bold", 8.5),
        ("BACKGROUND", (0, n_lignes - 3), (-1, -1), colors.HexColor("#F1F5F9")),
        ("ROWBACKGROUNDS", (0, 1), (4, n_lignes - 4), [colors.white, colors.HexColor("#F8FAFC")]),
    ] + styles))
    w, h = tableau.wrapOn(c, largeur, hauteur)
    y_tab = y - 18 * mm - h
    tableau.drawOn(c, 15 * mm, y_tab)

    # Résultat
    y2 = y_tab - 14 * mm
    pct = b["pourcentage"]
    c.setFillColor(BLEU_FONCE)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(15 * mm, y2, f"Pourcentage : {_fmt(pct)} %" if pct is not None else "Pourcentage : –")
    c.drawString(75 * mm, y2, f"Place : {b['place'] or '–'} / {b['effectif']}")
    c.setFillColor(VERT if b["mention"] == "Réussite" else ROUGE)
    c.drawString(120 * mm, y2, f"Mention : {b['mention'] or '–'}")
    c.setFillColor(GRIS)
    c.setFont("Helvetica", 8)
    c.drawString(15 * mm, y2 - 6 * mm, "Notes en rouge : sous la moitié des maxima. Mentions : 50 % et plus Réussite, 40 à 49,9 % Ajourné, moins de 40 % Échec.")

    # Signatures + QR
    y3 = y2 - 30 * mm
    c.setFillColor(BLEU_FONCE)
    c.setFont("Helvetica", 9)
    c.drawString(15 * mm, y3 + 12 * mm, "Le Titulaire")
    c.drawString(70 * mm, y3 + 12 * mm, "Le Chef d'établissement")
    c.line(15 * mm, y3, 55 * mm, y3)
    c.line(70 * mm, y3, 115 * mm, y3)
    url = f"{Config.URL_PUBLIQUE}/verifier/{e['matricule']}/{b['code_verification']}"
    c.drawImage(_qr(url), largeur - 50 * mm, y3 - 8 * mm, 34 * mm, 34 * mm)
    c.setFont("Helvetica", 7)
    c.drawCentredString(largeur - 33 * mm, y3 - 12 * mm, f"Vérification : {b['code_verification']}")
    c.drawCentredString(largeur - 33 * mm, y3 - 15.5 * mm, "Scannez pour vérifier l'authenticité")
    c.showPage()
    c.save()
    return tampon.getvalue()


MOYENS = {"banque": "Banque", "especes": "Espèces"}


def recu_pdf(p):
    from reportlab.pdfgen import canvas
    tampon = io.BytesIO()
    largeur, hauteur = A5
    c = canvas.Canvas(tampon, pagesize=A5)
    _entete(c, largeur, hauteur, "REÇU DE PAIEMENT", f"Année scolaire {p['annee_scolaire']}", p["ecole"])
    lignes = [
        ("Reçu n°", f"R-{p['id']:06d}"),
        ("Enregistré le", p["date"]),
        ("Élève", f"{p['prenom']} {p['nom']} ({p['matricule']})"),
        ("Classe", p["classe"] or "–"),
        ("Objet", p["libelle"]),
        ("Versé à", (p.get("banque") or MOYENS.get(p["moyen"], p["moyen"])) + (f" le {p['date_versement']}" if p.get("date_versement") else "")),
        ("Bordereau", p["reference"]),
        ("Statut", "Confirmé" if p["statut"] == "confirme" else p["statut"]),
    ]
    y = hauteur - 46 * mm
    for k, v in lignes:
        c.setFont("Helvetica", 9)
        c.setFillColor(GRIS)
        c.drawString(14 * mm, y, k)
        c.setFillColor(BLEU_FONCE)
        c.setFont("Helvetica-Bold", 10)
        c.drawString(48 * mm, y, str(v))
        y -= 9 * mm
    c.setFillColor(colors.HexColor("#ECFDF5"))
    c.roundRect(14 * mm, y - 10 * mm, largeur - 28 * mm, 16 * mm, 4, stroke=0, fill=1)
    c.setFillColor(VERT)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(20 * mm, y - 4 * mm, f"Montant payé : {p['montant']:.2f} {p['devise']}")
    c.drawImage(_qr(f"{Config.URL_PUBLIQUE}/recu/{p['reference']}"), largeur - 40 * mm, 14 * mm, 26 * mm, 26 * mm)
    c.setFont("Helvetica", 7)
    c.setFillColor(GRIS)
    c.drawString(14 * mm, 16 * mm, "Merci pour votre paiement. Conservez ce reçu.")
    c.showPage()
    c.save()
    return tampon.getvalue()
