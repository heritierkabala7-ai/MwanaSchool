/* =====================================================================
   MwanaSchool — petits outils partagés : icônes, messages, fenêtres, formats
   Fichier : web/commun/js/outils.js
   ===================================================================== */

/* ---------- Icônes (traits SVG) ---------- */
const ICONES = {
    accueil: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    grille: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
    cloche: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    bulletin: '<path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
    courbe: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
    barres: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
    carte: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/>',
    recu: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
    horloge: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    livre: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2Z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7Z"/>',
    message: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
    crayon: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    bouclier: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    profil: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.2 18.4a7 7 0 0 1 11.6 0"/>',
    utilisateurs: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    ecole: '<path d="M3 21h18"/><path d="M5 21V8l7-5 7 5v13"/><path d="M9 21v-5h6v5"/><path d="M10 10h4"/>',
    empreinte: '<path d="M12 11v3a8 8 0 0 1-1.5 4.7"/><path d="M8.5 14a3.5 3.5 0 0 1 7 0v1a12 12 0 0 1-.6 3.8"/><path d="M5.5 15.5a6.5 6.5 0 0 1 13 0"/><path d="M4 11a8 8 0 0 1 16 0"/><path d="M6.6 6.6A8 8 0 0 1 12 4"/>',
    coche: '<path d="M20 6 9 17l-5-5"/>',
    cocheRond: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    croix: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    retour: '<path d="m15 18-6-6 6-6"/>',
    droite: '<path d="m9 18 6-6-6-6"/>',
    bas: '<path d="m6 9 6 6 6-6"/>',
    telecharger: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    envoyer: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    trombone: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    alerte: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    calendrier: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    megaphone: '<path d="m3 11 18-5v12L3 13v-2Z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    telephone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/>',
    cadenas: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    oeil: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    oeilBarre: '<path d="M9.9 4.2A10 10 0 0 1 12 4c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/><path d="M14.1 14.1a3 3 0 0 1-4.2-4.2"/>',
    recherche: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    reglages: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    fichier: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>',
    lien: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    etoile: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1Z"/>',
    poubelle: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    import: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>',
    portefeuille: '<path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2"/><path d="M22 11h-6a2 2 0 0 0 0 4h6Z"/>',
    tableau: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    sortie: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    historique: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
};

function icone(nom, classe) {
    return '<svg class="icone ' + (classe || "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONES[nom] || "") + "</svg>";
}

/* ---------- Raccourcis DOM ---------- */
const $ = (sel, parent) => (parent || document).querySelector(sel);
const $$ = (sel, parent) => Array.from((parent || document).querySelectorAll(sel));

function echapper(t) {
    return String(t === null || t === undefined ? "" : t)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/* ---------- Formats ---------- */
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MOIS_LONG = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function versDate(s) {
    if (!s) return null;
    return new Date(String(s).replace(" ", "T"));
}

function dateCourte(s) {
    const d = versDate(s);
    return d ? d.getDate() + " " + MOIS[d.getMonth()] + " " + d.getFullYear() : "–";
}

function dateJJMM(s) {
    const d = versDate(s);
    return d ? String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") : "";
}

function heure(s) {
    const d = versDate(s);
    return d ? String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") : "";
}

function ilYa(s) {
    const d = versDate(s);
    if (!d) return "";
    const min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return "à l'instant";
    if (min < 60) return "il y a " + min + " min";
    if (min < 1440) return "il y a " + Math.round(min / 60) + " h";
    if (min < 2880) return "hier";
    return dateCourte(s);
}

function montant(v, devise) {
    const n = Number(v || 0);
    const t = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ",");
    return (devise === "CDF" ? t + " FC" : t + " $");
}

function pct(v) {
    return v === null || v === undefined ? "–" : String(v).replace(".", ",") + " %";
}

function note(v) {
    if (v === null || v === undefined) return "–";
    return Number.isInteger(Number(v)) ? String(Number(v)) : String(Number(v).toFixed(1)).replace(".", ",");
}

function initiales(prenom, nom) {
    return ((prenom || "").charAt(0) + (nom || "").charAt(0)).toUpperCase();
}

const COULEURS_AVATAR = ["#7C3AED", "#0EA5E9", "#EA580C", "#16A34A", "#DB2777", "#1E4FD8", "#0D9488"];

function couleurAvatar(id) {
    return COULEURS_AVATAR[Math.abs(Number(id) || 0) % COULEURS_AVATAR.length];
}

/* ---------- Messages (toast) ---------- */
function toast(message, type) {
    let zone = $("#toasts");
    if (!zone) {
        zone = document.createElement("div");
        zone.id = "toasts";
        document.body.appendChild(zone);
    }
    const t = document.createElement("div");
    t.className = "toast " + (type || "");
    t.innerHTML = icone(type === "erreur" ? "alerte" : type === "succes" ? "cocheRond" : "info") + "<span>" + echapper(message) + "</span>";
    zone.appendChild(t);
    setTimeout(() => t.remove(), 4200);
}

/* ---------- Fenêtre modale ---------- */
function ouvrirModale(titre, contenuHtml, options) {
    options = options || {};
    fermerModale();
    const fond = document.createElement("div");
    fond.className = "modale-fond";
    fond.id = "modale";
    fond.innerHTML =
        '<div class="modale" style="max-width:' + (options.largeur || 520) + 'px" role="dialog" aria-modal="true">' +
        '<div class="modale-entete"><h3>' + echapper(titre) + '</h3><button class="fermer" data-fermer aria-label="Fermer">' + icone("croix") + "</button></div>" +
        '<div class="modale-corps">' + contenuHtml + "</div>" +
        (options.pied ? '<div class="modale-pied">' + options.pied + "</div>" : "") +
        "</div>";
    fond.addEventListener("click", (e) => {
        if (e.target === fond || e.target.closest("[data-fermer]")) fermerModale();
    });
    document.body.appendChild(fond);
    const premier = fond.querySelector("input, select, textarea");
    if (premier && window.innerWidth > 600) premier.focus();
    return fond;
}

function fermerModale() {
    const m = $("#modale");
    if (m) m.remove();
}

function confirmer(titre, texte, libelle) {
    return new Promise((ok) => {
        const m = ouvrirModale(titre, "<p style='color:var(--texte-2)'>" + texte + "</p>", {
            pied: '<button class="btn btn-secondaire" data-fermer>Annuler</button><button class="btn btn-primaire" id="btn-confirmer">' + (libelle || "Confirmer") + "</button>",
        });
        $("#btn-confirmer", m).onclick = () => {
            fermerModale();
            ok(true);
        };
    });
}

function chargement() {
    return '<div class="chargement"><div class="roue"></div></div>';
}

function videHtml(nomIcone, texte) {
    return '<div class="vide">' + icone(nomIcone) + "<p>" + echapper(texte) + "</p></div>";
}

/* Bouton : état "en cours" pendant une action */
async function avecAttente(bouton, action) {
    const texte = bouton.innerHTML;
    bouton.disabled = true;
    bouton.innerHTML = '<span class="roue" style="width:18px;height:18px;border-width:2px"></span>';
    try {
        return await action();
    } finally {
        bouton.disabled = false;
        bouton.innerHTML = texte;
    }
}

/* Valeurs d'un formulaire -> objet */
function valeursFormulaire(form) {
    const o = {};
    new FormData(form).forEach((v, k) => (o[k] = typeof v === "string" ? v.trim() : v));
    return o;
}

/* Afficher / masquer le mot de passe */
function activerYeux(racine) {
    $$(".oeil", racine).forEach((b) => {
        b.innerHTML = icone("oeil");
        b.onclick = () => {
            const input = b.parentElement.querySelector("input");
            const visible = input.type === "text";
            input.type = visible ? "password" : "text";
            b.innerHTML = icone(visible ? "oeil" : "oeilBarre");
        };
    });
}

function bandeauDemo() {
    if (API.estDemo() && !$(".bandeau-demo")) {
        const b = document.createElement("div");
        b.className = "bandeau-demo";
        b.textContent = "Mode démo — serveur non lancé";
        document.body.appendChild(b);
    }
}

/* Bouton qui a envoyé un formulaire (compatible anciens navigateurs) */
function boutonEnvoi(e) {
    return e.submitter || e.target.querySelector("[type=submit]") || e.target.querySelector("button");
}

/* Largeur de dessin des graphiques selon l'écran (textes lisibles sur téléphone) */
function largeurGraphique() {
    return window.innerWidth < 600 ? 360 : 560;
}
