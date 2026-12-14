/* =====================================================================
   Espace Parents — application (web/parents/espace/index.js)
   L'interface reste la même pour chaque enfant : les boutons en haut
   permettent de passer de l'espace d'un enfant à celui d'un autre.
   ===================================================================== */

API.definirEspace("parent");
if (!API.jeton()) location.replace("../");
bandeauDemo();

const etat = {
    enfants: [],
    enfantId: null,
    notifications: [],
    nonLues: 0,
    minuterie: null,
};

const LIENS = { pere: "Père", mere: "Mère", tuteur: "Tuteur" };
const APPRECIATION_COULEUR = { elite: "badge-vert", tres_bien: "badge-vert", bien: "badge-bleu", assez_bien: "badge-orange", mauvais: "badge-rouge" };
const TYPE_NOTIF = {
    bulletin: ["bulletin", "c-bleu"],
    conduite: ["bouclier", "c-violet"],
    message: ["message", "c-cyan"],
    annonce: ["megaphone", "c-orange"],
    paiement: ["cocheRond", "c-vert"],
    echeance: ["alerte", "c-orange"],
    presence: ["horloge", "c-rose"],
    rattachement: ["utilisateurs", "c-marine"],
};

/* ---------- Icônes de l'en-tête ---------- */
$("#btn-menu").innerHTML = icone("grille");
$("#btn-cloche").insertAdjacentHTML("afterbegin", icone("cloche"));
$("#btn-quitter").innerHTML = icone("power");
$("#vue-retour").innerHTML = icone("retour");
$$("[data-i]").forEach((s) => (s.outerHTML = icone(s.dataset.i)));

/* ---------- Outils ---------- */
const valides = () => etat.enfants.filter((e) => e.statut_lien === "valide");
const enfant = () => etat.enfants.find((e) => e.id === etat.enfantId);
const devise = () => (enfant() && enfant().devise) || "USD";

function avatarEnfant(e, classe) {
    const contenu = e.photo ? '<img src="' + API.urlFichier(e.photo) + '" alt="">' : echapper((e.prenom || "?").charAt(0));
    return '<span class="avatar ' + (classe || "") + '" style="background:' + couleurAvatar(e.id) + '">' + contenu + "</span>";
}

function statutFrais(f) {
    if (!f) return ["–", "badge-gris"];
    const s = f.scolaire.statut;
    if (s === "payes") return ["Frais scolaires payés", "badge-vert"];
    if (s === "en_retard") return ["Frais en retard", "badge-rouge"];
    return ["Frais à jour", "badge-bleu"];
}

function joursAvant(dateIso) {
    const d = versDate(dateIso);
    const auj = new Date();
    auj.setHours(0, 0, 0, 0);
    return Math.round((d - auj) / 86400000);
}

/* =====================================================================
   CHARGEMENT
   ===================================================================== */
async function charger() {
    try {
        const r = await API.get("/api/parent/enfants");
        etat.enfants = r.enfants || [];
    } catch (e) {
        toast(e.message, "erreur");
    }
    let memo = null;
    try {
        memo = Number(localStorage.getItem("mw_enfant"));
    } catch (e) {
        memo = null;
    }
    const v = valides();
    etat.enfantId = v.some((e) => e.id === memo) ? memo : v.length ? v[0].id : null;
    afficherAccueil();
    chargerNotifications();
    route();
    clearInterval(etat.minuterie);
    etat.minuterie = setInterval(chargerNotifications, 60000);
}

function choisirEnfant(id) {
    const e = etat.enfants.find((x) => x.id === id);
    if (!e) return;
    if (e.statut_lien !== "valide") {
        toast("La demande pour " + e.prenom + " attend la validation de l'école.");
        return;
    }
    etat.enfantId = id;
    try {
        localStorage.setItem("mw_enfant", id);
    } catch (err) {}
    afficherAccueil();
}

/* =====================================================================
   ACCUEIL
   ===================================================================== */
function afficherAccueil() {
    afficherSelecteur();
    const e = enfant();
    const u = API.utilisateur() || {};

    if (!e) {
        $("#tete-titre").textContent = "MWANASCHOOL";
        $("#identite").innerHTML =
            '<div class="grand-avatar">' + echapper((u.prenom || "P").charAt(0)) + "</div>" +
            "<div><h1>Bonjour " + echapper(u.prenom || "") + " 👋</h1><p>Espace parent · MwanaSchool</p></div>";
        const attente = etat.enfants.filter((x) => x.statut_lien === "en_attente");
        $("#etablissement").innerHTML =
            '<div class="bienvenue"><div class="illu">' + icone("utilisateurs") + "</div>" +
            "<h2>" + (attente.length ? "Demande en cours de validation" : "Ajoutez votre premier enfant") + "</h2>" +
            "<p>" + (attente.length
                ? "L'école doit confirmer le lien avec " + attente.map((a) => "<b>" + echapper(a.prenom) + "</b>").join(", ") + ". Vous serez notifié dès la validation."
                : "Saisissez le <b>matricule</b> de votre enfant et le <b>code de vérification</b> remis par l'école.") + "</p>" +
            '<button class="btn btn-primaire" onclick="location.hash=\'ajouter\'">' + icone("plus") + " Ajouter un enfant</button></div>";
        $("#alertes").innerHTML = "";
        $("#tuiles").innerHTML = "";
        afficherLaterale();
        return;
    }

    $("#tete-titre").textContent = (e.ecole || "MwanaSchool").replace(/^C\.S\.\s*/i, "");
    $("#identite").innerHTML =
        '<div class="grand-avatar" style="color:' + couleurAvatar(e.id) + '">' +
        (e.photo ? '<img src="' + API.urlFichier(e.photo) + '" alt="">' : echapper(e.prenom.charAt(0))) + "</div>" +
        "<div><h1>" + echapper((e.nom + " " + (e.post_nom || "")).toUpperCase()) + " " + echapper(e.prenom) + "</h1>" +
        "<p>" + echapper(e.classe || "") + " • " + echapper(e.annee_scolaire || "") + "</p></div>";

    $("#etablissement").innerHTML =
        '<div class="etab-haut">' + icone("ecole") + " VOTRE ÉTABLISSEMENT</div>" +
        '<h2 class="etab-nom">' + echapper(e.ecole) + "</h2>" +
        '<div class="etab-pied">' +
        '<div class="etab-info"><span class="ok">' + icone("coche") + "</span>Compte actif</div>" +
        '<div class="etab-info"><span class="empreinte">' + icone("empreinte") + "</span>ID : " + echapper(e.matricule) + "</div>" +
        '<div class="etab-info"><b>' + pct(e.pourcentage) + "</b>Moyenne</div>" +
        '<div class="etab-info"><b>' + (e.place ? e.place + "<small style='font-size:13px;color:var(--texte-3)'>/" + e.effectif + "</small>" : "–") + "</b>Place</div>" +
        "</div>";

    // Alertes : retard, échéance proche, frais de l'application
    const al = [];
    const f = e.frais;
    if (f && f.scolaire.statut === "en_retard") {
        al.push(["rouge", "alerte", "Frais scolaires en retard", "Reste à payer : " + montant(f.scolaire.reste, e.devise), "paiements"]);
    } else if (f && f.scolaire.prochaine) {
        const j = joursAvant(f.scolaire.prochaine.echeance);
        if (j >= 0 && j <= 14)
            al.push(["orange", "alerte", j === 0 ? "Échéance aujourd'hui" : "Échéance dans " + j + " jour" + (j > 1 ? "s" : ""),
                f.scolaire.prochaine.libelle + " : " + montant(f.scolaire.prochaine.reste, e.devise) + " avant le " + dateCourte(f.scolaire.prochaine.echeance), "paiements"]);
    }
    if (f && f.application.statut !== "paye")
        al.push(["bleu", "carte", "Frais de l'application à payer", montant(f.application.reste, e.devise) + " pour garder l'accès aux services", "paiements"]);
    $("#alertes").innerHTML = al.map((a) =>
        '<div class="bandeau ' + a[0] + '" onclick="location.hash=\'' + a[4] + '\'"><span class="ic">' + icone(a[1]) + "</span>" +
        "<div><b>" + echapper(a[2]) + "</b><span>" + echapper(a[3]) + "</span></div>" + icone("droite") + "</div>").join("");

    // Tuiles
    const [libFrais] = statutFrais(f);
    const tuiles = [
        ["bulletin", "bulletin", "Bulletin", "Moyenne " + pct(e.pourcentage), "c-bleu"],
        ["moyenne", "barres", "Moyenne", e.place ? "Place " + e.place + " / " + e.effectif : "Évolution", "c-violet"],
        ["paiements", "carte", "Paiement", libFrais, "c-vert"],
        ["recus", "recu", "Mes reçus", "Historique des paiements", "c-cyan"],
        ["presences", "horloge", "Présences", "Absences et retards", "c-rose"],
        ["conduite", "bouclier", "Conduite", "Appréciations", "c-marine"],
        ["horaires", "calendrier", "Horaires", "Emploi du temps", "c-orange"],
        ["devoirs", "crayon", "Devoirs", "Travail à faire", "c-jaune"],
        ["messages", "message", "Communiquer", "Titulaire, direction", "c-cyan"],
        ["annonces", "megaphone", "Annonces", "De l'école", "c-orange"],
        ["calendrier", "historique", "Calendrier", "Dates importantes", "c-violet"],
        ["fiche", "profil", "Fiche élève", "Profil complet", "c-bleu"],
    ];
    $("#tuiles").innerHTML = tuiles.map((t) =>
        '<button class="tuile" data-route="' + t[0] + '"><span class="ic ' + t[4] + '">' + icone(t[1]) + "</span>" +
        "<div><b>" + t[2] + "</b><small>" + echapper(t[3]) + "</small></div>" +
        (t[0] === "messages" ? '<span class="bulle cache" id="bulle-messages"></span>' : "") + "</button>").join("");
    $$("#tuiles .tuile").forEach((b) => (b.onclick = () => (location.hash = b.dataset.route)));
    chargerNonLusMessages();
    afficherLaterale();
}

function afficherSelecteur() {
    const html = etat.enfants.map((e) =>
        '<button class="puce-enfant ' + (e.id === etat.enfantId ? "actif" : "") + '" data-id="' + e.id + '" role="tab">' +
        avatarEnfant(e) + "<span>" + echapper(e.prenom) + "</span>" +
        (e.statut_lien === "en_attente" ? '<span class="attente">· en attente</span>' : "") +
        (e.non_lues ? '<span class="pastille"></span>' : "") + "</button>").join("");
    $("#selecteur-enfants").innerHTML = html +
        '<button class="puce-enfant puce-ajouter" onclick="location.hash=\'ajouter\'">' + icone("plus") + " Ajouter</button>";
    $$("#selecteur-enfants [data-id]").forEach((b) => (b.onclick = () => choisirEnfant(Number(b.dataset.id))));
}

async function afficherLaterale() {
    const lat = $("#laterale");
    if (window.innerWidth <= 980) return;
    lat.innerHTML = '<div class="carte">' + chargement() + "</div>";
    const blocs = [];
    try {
        const n = etat.notifications.length ? { notifications: etat.notifications } : await API.get("/api/notifications");
        const liste = n.notifications.slice(0, 5);
        blocs.push('<div class="carte"><div class="carte-titre"><h3>Dernières alertes</h3><a href="#notifications">Tout voir</a></div><div class="fil">' +
            (liste.length ? liste.map(ligneFil).join("") : videHtml("cloche", "Aucune alerte")) + "</div></div>");
        if (enfant()) {
            const [a, c] = await Promise.all([API.get("/api/parent/annonces"), API.get("/api/parent/enfants/" + etat.enfantId + "/calendrier")]);
            blocs.push('<div class="carte"><div class="carte-titre"><h3>Annonces</h3><a href="#annonces">Tout voir</a></div><div class="fil">' +
                (a.annonces.slice(0, 3).map((x) => '<div class="fil-item" onclick="location.hash=\'annonces\'"><span class="ic c-orange">' + icone("megaphone") +
                    "</span><div><b>" + echapper(x.titre) + "</b><small>" + dateCourte(x.date) + "</small></div></div>").join("") || videHtml("megaphone", "Aucune annonce")) +
                "</div></div>");
            const avenir = c.evenements.filter((x) => joursAvant(x.date_fin || x.date_debut) >= 0).slice(0, 4);
            blocs.push('<div class="carte"><div class="carte-titre"><h3>Prochaines dates</h3><a href="#calendrier">Calendrier</a></div><div class="fil">' +
                (avenir.map((x) => {
                    const d = versDate(x.date_debut);
                    return '<div class="fil-item"><div class="date-bloc"><b>' + d.getDate() + "</b><small>" + MOIS[d.getMonth()] + "</small></div><div><b>" +
                        echapper(x.titre) + "</b><small>" + (joursAvant(x.date_debut) <= 0 ? "En cours" : "Dans " + joursAvant(x.date_debut) + " j") + "</small></div></div>";
                }).join("") || videHtml("calendrier", "Rien de prévu")) + "</div></div>");
        }
    } catch (e) {
        blocs.push('<div class="carte">' + videHtml("alerte", e.message) + "</div>");
    }
    lat.innerHTML = blocs.join("");
}

function ligneFil(n) {
    const [ic, c] = TYPE_NOTIF[n.type] || ["info", "c-bleu"];
    return '<div class="fil-item ' + (n.lu ? "" : "non-lu") + '" data-notif="' + n.id + '" onclick="ouvrirNotification(' + n.id + ')">' +
        '<span class="ic ' + c + '">' + icone(ic) + "</span><div><b>" + echapper(n.titre) + "</b><p>" + echapper(n.contenu || "") + "</p><small>" + ilYa(n.date) + "</small></div></div>";
}

/* ---------- Notifications ---------- */
async function chargerNotifications() {
    try {
        const r = await API.get("/api/notifications");
        etat.notifications = r.notifications || [];
        etat.nonLues = r.non_lues || 0;
    } catch (e) {
        return;
    }
    const c = $("#compteur");
    c.textContent = etat.nonLues > 9 ? "9+" : etat.nonLues;
    c.classList.toggle("cache", !etat.nonLues);
    $("#point-alertes").classList.toggle("cache", !etat.nonLues);
}

async function chargerNonLusMessages() {
    try {
        const r = await API.get("/api/parent/conversations");
        const n = (r.conversations || []).reduce((s, c) => s + (c.non_lus || 0), 0);
        const b = $("#bulle-messages");
        if (b) {
            b.textContent = n;
            b.classList.toggle("cache", !n);
        }
        $("#point-messages").classList.toggle("cache", !n);
    } catch (e) {}
}

async function ouvrirNotification(id) {
    const n = etat.notifications.find((x) => x.id === id);
    if (!n) return;
    if (!n.lu) {
        n.lu = 1;
        API.post("/api/notifications/" + id + "/lu").then(chargerNotifications).catch(() => {});
    }
    if (n.eleve_id && valides().some((e) => e.id === n.eleve_id) && n.eleve_id !== etat.enfantId) choisirEnfant(n.eleve_id);
    const vers = { bulletin: "bulletin", conduite: "conduite", message: "messages", annonce: "annonces", paiement: "recus", echeance: "paiements", presence: "presences" };
    location.hash = vers[n.type] || "notifications";
}

/* =====================================================================
   ROUTAGE DES PAGES
   ===================================================================== */
const VUES = {
    bulletin: ["Bulletin", vueBulletin, true],
    moyenne: ["Moyenne et évolution", vueMoyenne, true],
    paiements: ["Paiements", vuePaiements, true],
    recus: ["Mes reçus", vueRecus, true],
    presences: ["Présences", vuePresences, true],
    conduite: ["Conduite", vueConduite, true],
    horaires: ["Emploi du temps", vueHoraires, true],
    devoirs: ["Devoirs", vueDevoirs, true],
    calendrier: ["Calendrier scolaire", vueCalendrier, true],
    fiche: ["Fiche élève", vueFiche, true],
    messages: ["Discussion avec l'école", vueMessages, false],
    annonces: ["Annonces de l'école", vueAnnonces, false],
    notifications: ["Notifications", vueNotifications, false],
    ajouter: ["Ajouter un enfant", vueAjouter, false],
    profil: ["Mon profil", vueProfil, false],
    apropos: ["À propos", vueApropos, false],
};

let routeActuelle = "";

function route() {
    const h = decodeURIComponent(location.hash.replace("#", ""));
    routeActuelle = h;
    $$("#nav-bas button").forEach((b) => b.classList.toggle("actif", b.dataset.route === (h.startsWith("conversation") ? "messages" : h)));
    clearInterval(etat.minuterieChat);
    if (!h) {
        $("#vue-fond").classList.add("cache");
        document.body.style.overflow = "";
        return;
    }
    let titre, rendu, parEnfant;
    if (h.startsWith("conversation-")) {
        [titre, rendu, parEnfant] = ["Conversation", (c) => vueConversation(c, Number(h.split("-")[1])), false];
    } else if (VUES[h]) {
        [titre, rendu, parEnfant] = VUES[h];
    } else {
        location.hash = "";
        return;
    }
    if (parEnfant && !enfant()) {
        toast("Ajoutez d'abord un enfant.");
        location.hash = "ajouter";
        return;
    }
    $("#vue-fond").classList.remove("cache");
    document.body.style.overflow = "hidden";
    $("#vue-titre").textContent = titre;
    $("#vue-sous-titre").textContent = parEnfant ? enfant().prenom + " · " + (enfant().classe || "") : "";
    $("#vue-action").innerHTML = "";
    const corps = $("#vue-corps");
    corps.innerHTML = chargement();
    corps.scrollTop = 0;
    Promise.resolve(rendu(corps)).catch((e) => (corps.innerHTML = videHtml("alerte", e.message)));
}

window.addEventListener("hashchange", route);
$("#vue-retour").onclick = () => (location.hash = routeActuelle.startsWith("conversation") ? "messages" : "");
$("#vue-fond").onclick = (e) => {
    if (e.target.id === "vue-fond") location.hash = "";
};
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#modale") && routeActuelle) location.hash = "";
});
$$("#nav-bas button").forEach((b) => (b.onclick = () => (location.hash = b.dataset.route)));
$("#btn-cloche").onclick = () => (location.hash = "notifications");
$("#btn-quitter").onclick = deconnexion;
$("#btn-menu").onclick = ouvrirTiroir;

/* Puce de choix de l'enfant en haut des pages (si plusieurs enfants) */
function choixEnfantHtml() {
    const v = valides();
    if (v.length < 2) return "";
    return '<div class="choix-enfant">' + v.map((e) =>
        '<button class="' + (e.id === etat.enfantId ? "actif" : "") + '" data-choix="' + e.id + '">' + avatarEnfant(e) + echapper(e.prenom) + "</button>").join("") + "</div>";
}

function activerChoixEnfant(corps) {
    $$("[data-choix]", corps).forEach((b) => (b.onclick = () => {
        choisirEnfant(Number(b.dataset.choix));
        route();
    }));
}

/* =====================================================================
   PAGES
   ===================================================================== */

/* ---------- Bulletin ---------- */
async function vueBulletin(corps) {
    const b = (await API.get("/api/parent/enfants/" + etat.enfantId + "/bulletin")).bulletin;
    $("#vue-action").innerHTML = '<button class="btn btn-leger btn-petit" id="pdf">' + icone("telecharger") + " PDF</button>";
    $("#pdf").onclick = () => telechargerBulletin();
    const m = b.mention || "";
    const clsMention = m === "Échec" ? "echec" : m === "Ajourné" ? "ajourne" : "";
    const P = ["P1", "P2", "EX1", "S1", "P3", "P4", "EX2", "S2"];
    const lib = { P1: "1re P", P2: "2e P", EX1: "Ex. 1", S1: "Tot. S1", P3: "3e P", P4: "4e P", EX2: "Ex. 2", S2: "Tot. S2" };
    const cellule = (l, p) => {
        if (p === "S1" || p === "S2") return '<td class="total-col">' + note(l[p]) + "</td>";
        return '<td class="' + (l.notes[p + "_echec"] ? "rouge" : "") + '">' + note(l.notes[p]) + "</td>";
    };
    corps.innerHTML =
        choixEnfantHtml() +
        '<div class="resume-bulletin"><div><small>Total sur l\'année · ' + echapper(b.eleve.annee_scolaire) + '</small><div class="gros">' + pct(b.pourcentage) + "</div>" +
        "<small>" + note(b.totaux.TG) + " / " + note(b.maxima.TG || null) + " · place " + (b.place || "–") + " sur " + b.effectif + " élèves</small></div>" +
        (m ? '<span class="mention ' + clsMention + '">' + m + "</span>" : "") + "</div>" +
        '<div class="periodes">' + b.periodes.map((p) =>
            '<div class="periode ' + (p.publiee ? "" : "non-publie") + '"><small>' + p.libelle + "</small><b>" + (p.publiee && b.pourcentages[p.code] !== null ? pct(b.pourcentages[p.code]) : "—") + "</b></div>").join("") + "</div>" +
        '<div class="carte" style="padding:6px 0"><div class="tableau-conteneur"><table class="tableau table-bulletin"><thead><tr><th>Cours</th>' +
        P.map((p) => "<th>" + lib[p] + "</th>").join("") + "<th>TG</th></tr></thead><tbody>" +
        b.lignes.map((l) => "<tr><td>" + echapper(l.cours) + '<br><small style="color:var(--texte-3);font-weight:500">Max ' + note(l.maxima_periode) + "/" + note(l.maxima_examen) + "</small></td>" +
            P.map((p) => cellule(l, p)).join("") + '<td class="total-col">' + note(l.TG) + "</td></tr>").join("") +
        "</tbody><tfoot><tr><td>Total</td>" + P.map((p) => '<td class="' + (p[0] === "S" ? "total-col" : "") + '">' + note(b.totaux[p]) + "</td>").join("") +
        '<td class="total-col">' + note(b.totaux.TG) + "</td></tr><tr><td>Maxima</td>" + P.map((p) => "<td>" + (b.maxima[p] ? note(b.maxima[p]) : "–") + "</td>").join("") +
        "<td>" + note(b.maxima.TG || null) + "</td></tr><tr><td>%</td>" + P.map((p) => "<td>" + (b.pourcentages[p] !== null && b.pourcentages[p] !== undefined ? note(b.pourcentages[p]) : "–") + "</td>").join("") +
        "<td>" + note(b.pourcentage) + "</td></tr></tfoot></table></div></div>" +
        '<p class="aide">Les notes en <b class="rouge">rouge</b> sont sous la moitié des maxima. Les périodes grisées ne sont pas encore publiées par l\'école. Titulaire : ' + echapper(b.eleve.titulaire || "–") + ".</p>" +
        '<button class="btn btn-primaire btn-bloc" id="pdf2">' + icone("telecharger") + " Télécharger le bulletin PDF (avec QR code)</button>";
    $("#pdf2").onclick = () => telechargerBulletin();
    activerChoixEnfant(corps);
}

function telechargerBulletin() {
    if (!API.ouvrirFichier("/api/parent/enfants/" + etat.enfantId + "/bulletin.pdf"))
        toast("Le PDF est généré par le serveur : lancez lancer.bat pour le télécharger.");
}

/* ---------- Moyenne et évolution ---------- */
async function vueMoyenne(corps) {
    const ev = (await API.get("/api/parent/enfants/" + etat.enfantId + "/evolution")).evolution;
    const pts = ev.points;
    corps.innerHTML =
        choixEnfantHtml() +
        '<div class="grille-4">' +
        '<div class="case-stat"><small>Moyenne</small><b>' + pct(ev.pourcentage) + "</b></div>" +
        '<div class="case-stat"><small>Place</small><b>' + (ev.place || "–") + "<small style='display:inline'> / " + ev.effectif + "</small></b></div>" +
        '<div class="case-stat"><small>Meilleur cours</small><b style="font-size:15px">' + echapper((ev.par_cours[0] || {}).cours || "–") + "</b></div>" +
        '<div class="case-stat"><small>À renforcer</small><b style="font-size:15px">' + echapper((ev.par_cours[ev.par_cours.length - 1] || {}).cours || "–") + "</b></div></div>" +
        (ev.alerte ? '<div class="bandeau rouge"><span class="ic">' + icone("alerte") + "</span><div><b>Baisse de la moyenne</b><span>" + echapper(ev.alerte) + "</span></div></div>" : "") +
        '<div class="carte"><div class="carte-titre"><h3>Évolution par période</h3><div class="legende"><span><i style="background:#1E4FD8"></i>' + echapper(enfant().prenom) +
        '</span><span><i style="background:#94A3B8"></i>Classe</span></div></div>' +
        (pts.length ? graphiqueCourbe(pts.map((p) => p.libelle), [
            { nom: enfant().prenom, couleur: "#1E4FD8", valeurs: pts.map((p) => p.eleve) },
            { nom: "Classe", couleur: "#94A3B8", valeurs: pts.map((p) => p.classe), pointille: true },
        ], { seuil: 50, largeur: largeurGraphique() }) : videHtml("courbe", "Aucune période publiée pour le moment.")) + "</div>" +
        '<div class="carte"><div class="carte-titre"><h3>Résultats par cours</h3><small class="aide">périodes publiées</small></div>' +
        ev.par_cours.map((c) => '<div class="ligne-cours"><span>' + echapper(c.cours) + '</span><div class="barre"><span style="width:' + c.pourcentage + "%;" +
            (c.pourcentage < 50 ? "background:#DC2626" : c.pourcentage < 60 ? "background:#F59E0B" : "") + '"></span></div><b>' + pct(c.pourcentage) + "</b></div>").join("") + "</div>";
    activerChoixEnfant(corps);
}

/* ---------- Paiements ---------- */
async function vuePaiements(corps) {
    const p = await API.get("/api/parent/enfants/" + etat.enfantId + "/paiements");
    const d = p.devise;
    const sco = p.frais.filter((f) => f.type === "scolaire");
    const app = p.frais.filter((f) => f.type === "application");
    const r = p.resume;
    const taux = r.scolaire.total ? Math.round((100 * r.scolaire.paye) / r.scolaire.total) : 0;
    const aPayer = p.frais.filter((f) => f.reste > 0);
    const statut = {
        paye: ["Payé", "badge-vert", "cocheRond", "c-vert"],
        partiel: ["Partiel", "badge-orange", "horloge", "c-orange"],
        a_payer: ["À payer", "badge-bleu", "carte", "c-bleu"],
        en_retard: ["En retard", "badge-rouge", "alerte", "c-rose"],
    };
    const ligne = (f) => {
        const s = statut[f.statut];
        return '<div class="tranche"><span class="ic ' + s[3] + '">' + icone(s[2]) + '</span><div class="infos"><b>' + echapper(f.libelle) + " · " + montant(f.montant, d) + "</b><small>" +
            (f.statut === "paye" ? "Soldé" : "Échéance " + dateCourte(f.echeance) + (f.paye > 0 ? " · payé " + montant(f.paye, d) : "")) +
            '</small></div><div class="droite"><span class="badge ' + s[1] + '">' + s[0] + "</span>" +
            (f.reste > 0 ? '<br><small class="' + (f.statut === "en_retard" ? "rouge" : "") + '">Reste ' + montant(f.reste, d) + "</small>" : "") + "</div></div>";
    };
    const [libS, clsS] = statutFrais(r);
    const b = p.banque || {};
    const prochaine = aPayer.find((f) => f.type === "scolaire") || aPayer[0];
    corps.innerHTML =
        choixEnfantHtml() +
        '<div class="carte resume-frais">' + anneau(taux, taux >= 100 ? "#16A34A" : "#1E4FD8") +
        "<div style='flex:1'><small class='aide'>Frais scolaires " + echapper(enfant().annee_scolaire) + "</small>" +
        '<div class="gros">' + montant(r.scolaire.paye, d) + ' <small style="font-size:15px;color:var(--texte-3)">/ ' + montant(r.scolaire.total, d) + "</small></div>" +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><span class="badge ' + clsS + '">' + libS + "</span>" +
        '<span class="badge ' + (r.application.statut === "paye" ? "badge-vert" : "badge-orange") + '">' + (r.application.statut === "paye" ? "Appli payée" : "Appli à payer") + "</span></div></div></div>" +
        '<div class="carte"><div class="carte-titre"><h3>Tranches des frais scolaires</h3></div>' + sco.map(ligne).join("") + "</div>" +
        '<div class="carte"><div class="carte-titre"><h3>Frais de l\'application</h3></div>' + (app.map(ligne).join("") || videHtml("carte", "Aucun frais")) + "</div>" +
        (aPayer.length
            ? '<div class="carte"><div class="carte-titre"><h3>Comment payer</h3><span class="badge badge-bleu">À la banque</span></div>' +
            '<div class="carte-banque"><small>Banque</small><b>' + echapper(b.nom || "Voir avec l'école") + "</b>" +
            (b.compte ? '<small>N° de compte</small><div class="compte"><span id="numero-compte">' + echapper(b.compte) + '</span><button class="btn btn-leger btn-petit" id="copier-compte">Copier</button></div>' : "") +
            "<small>Au nom de</small><b>" + echapper(b.intitule || b.ecole || "") + "</b>" +
            (prochaine ? '<small>Prochain montant</small><b>' + montant(prochaine.reste, d) + " · " + echapper(prochaine.libelle) + "</b>" : "") + "</div>" +
            '<ol class="etapes-banque">' +
            "<li><b>Versez le montant à la banque.</b> Sur le bordereau, écrivez le nom et le matricule de l'élève : <b>" + echapper(enfant().prenom + " " + enfant().nom) + " · " + echapper(enfant().matricule) + "</b>.</li>" +
            "<li><b>Remettez le bordereau à l'école</b> (comptabilité). L'élève peut l'apporter lui-même.</li>" +
            "<li><b>L'école enregistre le paiement.</b> Il apparaît ici automatiquement, avec le reçu, et vous recevez une notification.</li></ol></div>"
            : '<div class="bandeau bleu"><span class="ic">' + icone("cocheRond") + "</span><div><b>Tout est payé 🎉</b><span>Aucun frais en attente pour " + echapper(enfant().prenom) + ".</span></div></div>");
    activerChoixEnfant(corps);
    const copier = $("#copier-compte");
    if (copier) copier.onclick = async () => {
        try {
            await navigator.clipboard.writeText(b.compte);
            toast("Numéro de compte copié.", "succes");
        } catch (e) {
            toast("Numéro de compte : " + b.compte);
        }
    };
}

/* ---------- Reçus ---------- */
async function vueRecus(corps) {
    const p = await API.get("/api/parent/enfants/" + etat.enfantId + "/paiements");
    corps.innerHTML = choixEnfantHtml() + '<div class="carte">' +
        (p.historique.length ? p.historique.map((h) =>
            '<div class="tranche"><span class="ic c-vert">' + icone("recu") + '</span><div class="infos"><b>' + echapper(h.libelle) + "</b><small>" +
            echapper(h.banque || "Banque") + " · versé le " + dateCourte(h.date_versement || h.date) + "<br>Bordereau " + echapper(h.reference) +
            '</small></div><div class="droite"><b>' + montant(h.montant, p.devise) + '</b><br><button class="btn btn-leger btn-petit" data-recu="' + h.id + '">' + icone("telecharger") + " Reçu</button></div></div>").join("")
            : videHtml("recu", "Aucun paiement enregistré par l'école pour le moment.")) + "</div>" +
        '<p class="aide">Les paiements apparaissent ici dès que l\'école a enregistré le bordereau de la banque.</p>';
    $$("[data-recu]", corps).forEach((b) => (b.onclick = () => {
        if (!API.ouvrirFichier("/api/parent/paiements/" + b.dataset.recu + "/recu.pdf")) toast("Reçu PDF disponible quand le serveur est lancé.");
    }));
    activerChoixEnfant(corps);
}

/* ---------- Présences ---------- */
async function vuePresences(corps) {
    const c = await API.get("/api/parent/enfants/" + etat.enfantId + "/conduite");
    const p = c.presences;
    corps.innerHTML = choixEnfantHtml() +
        '<div class="carte resume-frais">' + anneau(p.taux, p.taux >= 90 ? "#16A34A" : "#F59E0B") +
        "<div><small class='aide'>Taux de présence (3 derniers mois)</small><div class='gros'>" + pct(p.taux) + "</div><small class='aide'>" + p.jours + " jours d'école enregistrés</small></div></div>" +
        '<div class="grille-4"><div class="case-stat"><small>Présences</small><b class="vert">' + (p.jours - p.absences - p.retards) + '</b></div>' +
        '<div class="case-stat"><small>Absences</small><b class="rouge">' + p.absences + '</b></div><div class="case-stat"><small>Retards</small><b style="color:#B45309">' + p.retards + "</b></div>" +
        '<div class="case-stat"><small>Jours</small><b>' + p.jours + "</b></div></div>" +
        '<div class="carte"><div class="carte-titre"><h3>Absences et retards</h3></div>' +
        (p.evenements.length ? p.evenements.map((e) =>
            '<div class="tranche"><span class="ic ' + (e.statut === "absent" ? "c-rose" : "c-orange") + '">' + icone(e.statut === "absent" ? "croix" : "horloge") + '</span><div class="infos"><b>' +
            (e.statut === "absent" ? "Absence" : "Retard") + "</b><small>" + echapper(e.motif || "Sans motif") + '</small></div><div class="droite"><small>' + dateCourte(e.date) + "</small></div></div>").join("")
            : videHtml("cocheRond", "Aucune absence ni retard. Bravo !")) + "</div>" +
        '<p class="aide">Vous êtes prévenu le jour même par notification (et par SMS en cas d\'absence).</p>';
    activerChoixEnfant(corps);
}

/* ---------- Conduite ---------- */
async function vueConduite(corps) {
    const c = await API.get("/api/parent/enfants/" + etat.enfantId + "/conduite");
    const lib = { P1: "1re période", P2: "2e période", P3: "3e période", P4: "4e période" };
    const types = { felicitation: "Félicitations", remarque: "Remarque", sanction: "Sanction" };
    corps.innerHTML = choixEnfantHtml() +
        '<div class="carte"><div class="carte-titre"><h3>Appréciation par période</h3></div><div class="grille-4">' +
        ["P1", "P2", "P3", "P4"].map((per) => {
            const a = c.appreciations.find((x) => x.periode === per);
            return '<div class="case-stat" style="box-shadow:none;background:#F8FAFC"><small>' + lib[per] + "</small>" +
                (a ? '<span class="badge ' + APPRECIATION_COULEUR[a.appreciation] + '" style="margin-top:8px">' + echapper(a.libelle) + "</span>" : '<b style="color:var(--texte-3);font-size:15px">À venir</b>') + "</div>";
        }).join("") + "</div></div>" +
        '<div class="carte"><div class="carte-titre"><h3>Historique</h3></div>' +
        (c.historique.length ? '<div class="chronologie">' + c.historique.map((h) =>
            '<div class="evenement ' + h.type + '"><b>' + types[h.type] + "</b><p>" + echapper(h.texte) + "</p><small>" + dateCourte(h.date) + " · " + echapper(h.auteur || "École") + "</small></div>").join("") + "</div>"
            : videHtml("bouclier", "Aucune remarque pour le moment.")) + "</div>";
    activerChoixEnfant(corps);
}

/* ---------- Emploi du temps ---------- */
async function vueHoraires(corps) {
    const s = (await API.get("/api/parent/enfants/" + etat.enfantId + "/horaire")).semaine;
    if (!s.length) {
        corps.innerHTML = choixEnfantHtml() + videHtml("calendrier", "L'emploi du temps n'est pas encore disponible.");
        return activerChoixEnfant(corps);
    }
    let jour = Math.min(Math.max(new Date().getDay(), 1), s[s.length - 1].numero);
    if (!s.some((j) => j.numero === jour)) jour = s[0].numero;
    const dessiner = () => {
        const j = s.find((x) => x.numero === jour);
        $("#creneaux").innerHTML = j.cours.map((c) =>
            '<div class="creneau"><div class="h">' + c.heure_debut + "<small>" + c.heure_fin + "</small></div><div><b>" + echapper(c.cours) + "</b></div></div>").join("");
        $$(".jours button", corps).forEach((b) => b.classList.toggle("actif", Number(b.dataset.j) === jour));
    };
    corps.innerHTML = choixEnfantHtml() + '<div class="jours">' + s.map((j) => '<button data-j="' + j.numero + '">' + j.jour.slice(0, 3) + "</button>").join("") + '</div><div id="creneaux"></div>';
    $$(".jours button", corps).forEach((b) => (b.onclick = () => {
        jour = Number(b.dataset.j);
        dessiner();
    }));
    dessiner();
    activerChoixEnfant(corps);
}

/* ---------- Devoirs ---------- */
async function vueDevoirs(corps) {
    const d = (await API.get("/api/parent/enfants/" + etat.enfantId + "/devoirs")).devoirs;
    corps.innerHTML = choixEnfantHtml() + (d.length ? d.map((x) => {
        const j = joursAvant(x.date_remise);
        const quand = j < 0 ? ["Passé", "badge-gris"] : j === 0 ? ["Aujourd'hui", "badge-rouge"] : j === 1 ? ["Pour demain", "badge-orange"] : ["Dans " + j + " jours", "badge-bleu"];
        const dt = versDate(x.date_remise);
        return '<div class="creneau"><div class="date-bloc"><b>' + dt.getDate() + "</b><small>" + MOIS[dt.getMonth()] + '</small></div><div style="flex:1"><b>' + echapper(x.titre) + "</b><p class='aide'>" +
            echapper(x.cours || "") + (x.description ? " · " + echapper(x.description) : "") + '</p></div><span class="badge ' + quand[1] + '">' + quand[0] + "</span></div>";
    }).join("") : videHtml("crayon", "Aucun devoir à faire."));
    activerChoixEnfant(corps);
}

/* ---------- Calendrier ---------- */
async function vueCalendrier(corps) {
    const ev = (await API.get("/api/parent/enfants/" + etat.enfantId + "/calendrier")).evenements;
    const types = { periode: ["Période", "badge-bleu"], examen: ["Examens", "badge-rouge"], conge: ["Congé", "badge-vert"], echeance: ["Paiement", "badge-orange"], reunion: ["Réunion", "badge-bleu"], autre: ["Activité", "badge-gris"] };
    let mois = "";
    corps.innerHTML = choixEnfantHtml() + (ev.length ? ev.map((e) => {
        const d = versDate(e.date_debut);
        const m = MOIS_LONG[d.getMonth()] + " " + d.getFullYear();
        const titre = m !== mois ? '<div class="mois">' + m + "</div>" : "";
        mois = m;
        const passe = joursAvant(e.date_fin || e.date_debut) < 0;
        return titre + '<div class="creneau" style="' + (passe ? "opacity:.55" : "") + '"><div class="date-bloc"><b>' + d.getDate() + "</b><small>" + MOIS[d.getMonth()] + '</small></div><div style="flex:1"><b>' +
            echapper(e.titre) + "</b><p class='aide'>" + (e.date_fin ? "Du " + dateCourte(e.date_debut) + " au " + dateCourte(e.date_fin) : dateCourte(e.date_debut)) + '</p></div><span class="badge ' +
            types[e.type][1] + '">' + types[e.type][0] + "</span></div>";
    }).join("") : videHtml("calendrier", "Aucune date pour le moment."));
    activerChoixEnfant(corps);
}

/* ---------- Fiche élève ---------- */
async function vueFiche(corps) {
    const e = (await API.get("/api/parent/enfants/" + etat.enfantId + "/fiche")).eleve;
    const [libS, clsS] = statutFrais(e.frais);
    const info = (k, v) => "<div><span>" + k + "</span><b>" + echapper(v || "–") + "</b></div>";
    corps.innerHTML = choixEnfantHtml() +
        '<div class="carte fiche-haut"><div class="grand-avatar" style="background:' + couleurAvatar(e.id) + '">' +
        (e.photo ? '<img src="' + API.urlFichier(e.photo) + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%">' : echapper(e.prenom.charAt(0) + e.nom.charAt(0))) + "</div>" +
        "<h2>" + echapper(e.prenom + " " + e.nom) + '</h2><p class="aide">Matricule ' + echapper(e.matricule) + "</p>" +
        '<div style="display:flex;gap:6px;justify-content:center;margin-top:10px;flex-wrap:wrap"><span class="badge ' + clsS + '">' + libS + '</span><span class="badge ' +
        (e.frais.application.statut === "paye" ? "badge-vert" : "badge-orange") + '">' + (e.frais.application.statut === "paye" ? "Appli payée" : "Appli à payer") + "</span></div>" +
        '<div class="raccourcis"><button data-r="bulletin">' + icone("bulletin") + "Bulletin</button><button data-r=\"conduite\">" + icone("bouclier") +
        'Conduite</button><button data-r="paiements">' + icone("carte") + 'Paiements</button><button data-r="messages">' + icone("message") + "Écrire</button></div></div>" +
        '<div class="carte"><div class="carte-titre"><h3>Informations de l\'élève</h3></div><div class="infos-liste">' +
        info("Nom complet", e.nom + " " + (e.post_nom || "") + " " + e.prenom) + info("Sexe", e.sexe === "F" ? "Féminin" : "Masculin") +
        info("Né(e) le", dateCourte(e.date_naissance) + " à " + (e.lieu_naissance || "–")) + info("École", e.ecole) + info("Classe", e.classe) +
        (e.section ? info("Section / option", e.section) : "") + info("Titulaire", e.titulaire) + info("Année scolaire", e.annee_scolaire) +
        info("Adresse", e.adresse) + "</div></div>" +
        '<div class="carte"><div class="carte-titre"><h3>Parents et contacts</h3></div><div class="infos-liste">' +
        e.parents.map((p) => info(LIENS[p.lien] || "Parent", p.prenom + " " + p.nom + (p.telephone ? " · " + p.telephone : ""))).join("") +
        info("En cas d'urgence", (e.urgence_nom || "–") + (e.urgence_telephone ? " · " + e.urgence_telephone : "")) +
        info("Téléphone de l'école", e.tel_ecole) + "</div></div>";
    $$("[data-r]", corps).forEach((b) => (b.onclick = () => (location.hash = b.dataset.r)));
    activerChoixEnfant(corps);
}

/* ---------- Messages ---------- */
async function vueMessages(corps) {
    const c = (await API.get("/api/parent/conversations")).conversations;
    $("#vue-action").innerHTML = '<button class="btn btn-primaire btn-petit" id="nouveau">' + icone("plus") + " Nouveau</button>";
    $("#nouveau").onclick = nouveauMessage;
    corps.innerHTML = c.length ? c.map((x) =>
        '<div class="conversation-item" data-c="' + x.id + '"><span class="avatar" style="background:' + (x.destinataire === "titulaire" ? "#1E4FD8" : x.destinataire === "direction" ? "#7C3AED" : "#16A34A") + '">' +
        icone(x.destinataire === "titulaire" ? "profil" : x.destinataire === "direction" ? "ecole" : "portefeuille") + '</span><div class="infos"><b>' + echapper(x.interlocuteur) + "</b> <small class='aide'>· " +
        echapper(x.role) + (x.eleve ? " · " + echapper(x.eleve) : "") + "</small><p>" + echapper(x.dernier || "") + '</p></div><div class="droite">' + ilYa(x.maj_le) +
        (x.non_lus ? '<span class="badge badge-rouge">' + x.non_lus + "</span>" : "") + "</div></div>").join("")
        : '<div class="bienvenue"><div class="illu">' + icone("message") + "</div><h2>Aucune conversation</h2><p>Écrivez au titulaire, à la direction ou à la comptabilité.</p>" +
        '<button class="btn btn-primaire" onclick="nouveauMessage()">' + icone("plus") + " Nouveau message</button></div>";
    $$("[data-c]", corps).forEach((b) => (b.onclick = () => (location.hash = "conversation-" + b.dataset.c)));
}

function nouveauMessage() {
    const v = valides();
    if (!v.length) return toast("Ajoutez d'abord un enfant.");
    const m = ouvrirModale("Nouveau message",
        '<form id="form-nouveau"><div class="champ"><label>Concernant</label><select name="eleve_id">' +
        v.map((e) => '<option value="' + e.id + '" ' + (e.id === etat.enfantId ? "selected" : "") + ">" + echapper(e.prenom + " — " + e.classe) + "</option>").join("") + "</select></div>" +
        '<div class="champ"><label>À qui écrire ?</label><select name="destinataire"><option value="titulaire">Le titulaire de classe</option><option value="direction">La direction</option><option value="comptabilite">La comptabilité</option></select></div>' +
        '<div class="champ"><label>Message</label><textarea name="texte" placeholder="Bonjour..." required></textarea></div>' +
        '<button class="btn btn-primaire btn-bloc" type="submit">' + icone("envoyer") + " Envoyer</button></form>");
    $("#form-nouveau", m).onsubmit = async (e) => {
        e.preventDefault();
        const d = valeursFormulaire(e.target);
        if (!d.texte) return toast("Écrivez votre message.", "erreur");
        try {
            const r = await avecAttente(boutonEnvoi(e), () => API.post("/api/parent/conversations", { eleve_id: Number(d.eleve_id), destinataire: d.destinataire, texte: d.texte }));
            fermerModale();
            toast("Message envoyé.", "succes");
            location.hash = r.conversation_id ? "conversation-" + r.conversation_id : "messages";
            if (!r.conversation_id) route();
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
}

async function vueConversation(corps, id) {
    const dessiner = async (defiler) => {
        const r = await API.get("/api/parent/conversations/" + id + "/messages");
        $("#vue-titre").textContent = r.interlocuteur;
        $("#vue-sous-titre").textContent = r.role + (r.eleve ? " · " + r.eleve : "");
        const zone = $("#fil-chat");
        if (!zone) return;
        let jour = "";
        zone.innerHTML = '<div class="chat-info">' + echapper(r.horaires) + "</div>" + r.messages.map((m) => {
            const j = dateCourte(m.date);
            const sep = j !== jour ? '<div class="chat-info">' + j + "</div>" : "";
            jour = j;
            const piece = m.piece_jointe ? '<a class="piece" href="' + API.urlFichier(m.piece_jointe) + '" target="_blank">' + icone("fichier") + echapper(m.piece_jointe.replace(/^[a-f0-9]{10}_/, "")) + "</a>" : "";
            return sep + '<div class="bulle-msg ' + (m.moi ? "moi" : "") + '">' + (m.moi ? "" : '<span class="auteur">' + echapper(m.auteur) + "</span>") + echapper(m.texte || "") + piece +
                "<small>" + heure(m.date) + (m.moi ? (m.lu ? " · ✓✓ Lu" : " · ✓ Envoyé") : "") + "</small></div>";
        }).join("");
        if (defiler) corps.scrollTop = corps.scrollHeight;
    };
    corps.innerHTML = '<div class="chat" id="fil-chat"></div>' +
        '<form class="zone-saisie" id="form-chat"><label class="btn btn-secondaire btn-icone" title="Joindre une photo ou un PDF">' + icone("trombone") +
        '<input type="file" name="fichier" accept="image/*,.pdf" hidden></label><textarea name="texte" rows="1" placeholder="Écrire un message..."></textarea>' +
        '<button class="btn btn-primaire btn-icone" type="submit" aria-label="Envoyer">' + icone("envoyer") + "</button></form>";
    await dessiner(true);
    const form = $("#form-chat");
    form.fichier.onchange = () => form.fichier.files[0] && toast("Pièce jointe : " + form.fichier.files[0].name);
    form.texte.onkeydown = (e) => {
        if (e.key === "Enter" && !e.shiftKey && window.innerWidth > 700) {
            e.preventDefault();
            form.requestSubmit ? form.requestSubmit() : form.onsubmit(e);
        }
    };
    form.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        if (!String(fd.get("texte")).trim() && !form.fichier.files.length) return;
        try {
            await API.post("/api/parent/conversations/" + id + "/messages", fd);
            form.reset();
            await dessiner(true);
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
    etat.minuterieChat = setInterval(() => dessiner(false), 15000);
    chargerNonLusMessages();
}

/* ---------- Annonces ---------- */
async function vueAnnonces(corps) {
    const a = (await API.get("/api/parent/annonces")).annonces;
    corps.innerHTML = a.length ? a.map((x) =>
        '<div class="carte"><div style="display:flex;gap:12px"><span class="ic c-orange" style="width:42px;height:42px;border-radius:12px;display:grid;place-items:center;flex-shrink:0">' + icone("megaphone") +
        '</span><div style="flex:1"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>' + echapper(x.titre) + '</b><span class="badge ' +
        (x.cible === "classe" ? "badge-bleu" : x.cible === "retard_paiement" ? "badge-rouge" : "badge-gris") + '">' + (x.cible === "classe" ? echapper(x.classe) : x.cible === "retard_paiement" ? "Paiement" : "Toute l'école") +
        "</span></div><p style='margin:6px 0;color:var(--texte-2)'>" + echapper(x.contenu) + "</p><small class='aide'>" + echapper(x.ecole) + " · " + echapper(x.auteur || "") + " · " + dateCourte(x.date) +
        "</small></div></div></div>").join("") : videHtml("megaphone", "Aucune annonce pour le moment.");
}

/* ---------- Notifications ---------- */
async function vueNotifications(corps) {
    await chargerNotifications();
    let filtre = "tout";
    const filtres = [["tout", "Toutes"], ["paiement", "Paiements"], ["bulletin", "Bulletins"], ["message", "Messages"], ["presence", "Présences"], ["annonce", "Annonces"]];
    $("#vue-action").innerHTML = '<button class="btn btn-leger btn-petit" id="tout-lu">' + icone("coche") + " Tout lu</button>";
    $("#tout-lu").onclick = async () => {
        await API.post("/api/notifications/lire-tout");
        etat.notifications.forEach((n) => (n.lu = 1));
        await chargerNotifications();
        dessiner();
    };
    const dessiner = () => {
        const liste = etat.notifications.filter((n) => filtre === "tout" || n.type === filtre || (filtre === "paiement" && n.type === "echeance") || (filtre === "bulletin" && n.type === "conduite"));
        $("#liste-notifs").innerHTML = liste.length ? liste.map((n) => {
            const [ic, c] = TYPE_NOTIF[n.type] || ["info", "c-bleu"];
            return '<div class="notif ' + (n.lu ? "" : "non-lu") + '" onclick="ouvrirNotification(' + n.id + ')"><span class="ic ' + c + '">' + icone(ic) + '</span><div class="infos"><b>' + echapper(n.titre) +
                "</b><p>" + echapper(n.contenu || "") + "</p></div><small>" + ilYa(n.date) + "</small></div>";
        }).join("") : videHtml("cloche", "Aucune notification.");
        $$(".filtres button", corps).forEach((b) => b.classList.toggle("actif", b.dataset.f === filtre));
    };
    corps.innerHTML = '<div class="filtres">' + filtres.map((f) => '<button data-f="' + f[0] + '">' + f[1] + "</button>").join("") + '</div><div id="liste-notifs"></div>';
    $$(".filtres button", corps).forEach((b) => (b.onclick = () => {
        filtre = b.dataset.f;
        dessiner();
    }));
    dessiner();
}

/* ---------- Ajouter un enfant ---------- */
async function vueAjouter(corps) {
    let lien = "mere";
    corps.innerHTML =
        '<div class="carte"><p style="color:var(--texte-2);margin-bottom:16px">Saisissez le <b>matricule</b> de votre enfant et le <b>code de vérification</b> remis par l\'école. L\'école confirme ensuite le lien.</p>' +
        '<form id="form-ajout"><div class="champ"><label>Matricule de l\'élève</label><input name="matricule" placeholder="CSB-2026-0142" autocapitalize="characters" required></div>' +
        '<div id="apercu"></div>' +
        '<div class="champ"><label>Code de vérification (fourni par l\'école)</label><input name="code" placeholder="48-21-76" inputmode="numeric" maxlength="8" required></div>' +
        '<div class="champ"><label>Votre lien avec l\'élève</label><div class="segments" id="liens"><button type="button" data-l="mere" class="actif">Mère</button><button type="button" data-l="pere">Père</button><button type="button" data-l="tuteur">Tuteur</button></div></div>' +
        '<button class="btn btn-primaire btn-bloc" type="submit">' + icone("plus") + " Ajouter à mes enfants</button></form></div>" +
        '<div class="carte"><div class="carte-titre"><h3>Où trouver ces informations ?</h3></div><p class="aide" style="font-size:14px">Le matricule et le code figurent sur la fiche d\'inscription ou sur le papier « Accès parents MwanaSchool » remis par le secrétariat. ' +
        "Vous pouvez suivre plusieurs enfants, même inscrits dans des écoles différentes.</p></div>";
    const form = $("#form-ajout");
    $$("#liens button").forEach((b) => (b.onclick = () => {
        lien = b.dataset.l;
        $$("#liens button").forEach((x) => x.classList.toggle("actif", x === b));
    }));
    form.code.oninput = () => {
        const c = form.code.value.replace(/\D/g, "").slice(0, 6);
        form.code.value = c.replace(/(\d{2})(?=\d)/g, "$1-");
    };
    form.matricule.onblur = async () => {
        const m = form.matricule.value.trim().toUpperCase();
        form.matricule.value = m;
        if (m.length < 6) return;
        try {
            const r = await API.get("/api/parent/verifier-matricule/" + encodeURIComponent(m));
            if (r.eleve) $("#apercu").innerHTML = '<div class="bandeau bleu" style="margin:-4px 0 14px;cursor:default"><span class="ic">' + icone("cocheRond") + "</span><div><b>" + echapper(r.eleve.prenom + " " + r.eleve.nom) +
                "</b><span>" + echapper(r.eleve.classe + " · " + r.eleve.ecole) + "</span></div></div>";
        } catch (e) {
            $("#apercu").innerHTML = '<p class="rouge aide" style="margin:-8px 0 12px">Aucun élève trouvé avec ce matricule.</p>';
        }
    };
    form.onsubmit = async (e) => {
        e.preventDefault();
        const v = valeursFormulaire(form);
        try {
            const r = await avecAttente(boutonEnvoi(e), () => API.post("/api/parent/enfants", { matricule: v.matricule, code: v.code, lien }));
            corps.innerHTML = '<div class="carte bienvenue"><div class="illu" style="background:var(--vert-pale);color:var(--vert)">' + icone("cocheRond") + "</div><h2>Demande envoyée</h2><p>" +
                echapper(r.message) + '</p><button class="btn btn-primaire" onclick="location.hash=\'\'">Retour à l\'accueil</button></div>';
            charger();
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
}

/* ---------- Profil du parent ---------- */
async function vueProfil(corps) {
    const u = (await API.get("/api/auth/moi")).utilisateur || API.utilisateur() || {};
    corps.innerHTML =
        '<div class="carte fiche-haut"><div class="grand-avatar" style="background:linear-gradient(135deg,#1E4FD8,#0B1F4B)">' + echapper(initiales(u.prenom, u.nom)) + "</div><h2>" + echapper((u.prenom || "") + " " + (u.nom || "")) +
        '</h2><p class="aide">Compte parent · ' + valides().length + " enfant(s) suivi(s)</p></div>" +
        '<form class="carte" id="form-profil"><div class="carte-titre"><h3>Mes informations</h3></div><div class="ligne-2"><div class="champ"><label>Prénom</label><input name="prenom" value="' + echapper(u.prenom) + '"></div>' +
        '<div class="champ"><label>Nom</label><input name="nom" value="' + echapper(u.nom) + '"></div></div><div class="champ"><label>E-mail</label><input name="email" type="email" value="' + echapper(u.email || "") + '"></div>' +
        '<div class="champ"><label>Téléphone</label><input name="telephone" type="tel" value="' + echapper(u.telephone || "") + '"></div><button class="btn btn-primaire btn-bloc" type="submit">Enregistrer</button></form>' +
        '<form class="carte" id="form-mdp"><div class="carte-titre"><h3>Changer le mot de passe</h3></div><div class="champ"><label>Mot de passe actuel</label><input name="ancien" type="password" autocomplete="current-password"></div>' +
        '<div class="champ"><label>Nouveau mot de passe</label><input name="nouveau" type="password" autocomplete="new-password" placeholder="8 caractères, lettres et chiffres"></div><button class="btn btn-secondaire btn-bloc" type="submit">Modifier le mot de passe</button></form>' +
        '<div class="carte"><div class="carte-titre"><h3>Mes enfants</h3><button class="btn btn-leger btn-petit" onclick="location.hash=\'ajouter\'">' + icone("plus") + " Ajouter</button></div>" +
        etat.enfants.map((e) => '<div class="tranche">' + avatarEnfant(e) + '<div class="infos"><b>' + echapper(e.prenom + " " + e.nom) + "</b><small>" + echapper((e.classe || "") + " · " + e.ecole) +
            '</small></div><span class="badge ' + (e.statut_lien === "valide" ? "badge-vert" : "badge-orange") + '">' + (e.statut_lien === "valide" ? LIENS[e.lien] : "En attente") + "</span></div>").join("") + "</div>" +
        '<button class="btn btn-danger btn-bloc" id="quitter">' + icone("sortie") + " Se déconnecter</button>";
    $("#form-profil").onsubmit = async (e) => {
        e.preventDefault();
        try {
            const r = await avecAttente(boutonEnvoi(e), () => API.put("/api/auth/profil", valeursFormulaire(e.target)));
            if (r.utilisateur) API.enregistrerSession({ jeton: API.jeton(), utilisateur: r.utilisateur }, API.estDemo());
            toast("Profil mis à jour.", "succes");
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
    $("#form-mdp").onsubmit = async (e) => {
        e.preventDefault();
        try {
            await avecAttente(boutonEnvoi(e), () => API.put("/api/auth/mot-de-passe", valeursFormulaire(e.target)));
            e.target.reset();
            toast("Mot de passe modifié.", "succes");
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
    $("#quitter").onclick = deconnexion;
}

function vueApropos(corps) {
    corps.innerHTML = '<div class="carte bienvenue"><img src="../../commun/img/logo.svg" style="width:72px;margin:0 auto 12px" alt=""><h2>MwanaSchool</h2><p>L\'application qui relie l\'école et les parents : bulletins, conduite, présences, paiements et discussion, pour chacun de vos enfants.</p>' +
        '<span class="badge badge-bleu">Version 1.0</span></div><div class="carte"><div class="infos-liste"><div><span>Assistance</span><b>support@mwanaschool.cd</b></div><div><span>Confidentialité</span><b>Données visibles par vous et l\'école uniquement</b></div>' +
        "<div><span>Paiements</span><b>Versement à la banque, enregistré par l'école</b></div></div></div>";
}

/* =====================================================================
   MENU LATÉRAL ET DÉCONNEXION
   ===================================================================== */
function ouvrirTiroir() {
    const u = API.utilisateur() || {};
    const lien = (route, ic, texte) => '<a href="#' + route + '" data-fermer-tiroir>' + icone(ic) + texte + "</a>";
    $("#tiroir").innerHTML =
        '<div class="tiroir-profil"><span class="avatar" style="background:rgba(255,255,255,.2)">' + echapper(initiales(u.prenom, u.nom)) + "</span><div><b>" + echapper((u.prenom || "") + " " + (u.nom || "")) +
        "</b><br><small>" + echapper(u.email || u.telephone || "") + "</small></div></div>" +
        lien("", "accueil", "Accueil") + lien("ajouter", "plus", "Ajouter un enfant") + lien("notifications", "cloche", "Notifications") + lien("messages", "message", "Messages") +
        lien("annonces", "megaphone", "Annonces") + lien("calendrier", "calendrier", "Calendrier") + "<hr>" + lien("profil", "profil", "Mon profil") + lien("apropos", "info", "À propos") +
        '<button class="lien" id="tiroir-quitter">' + icone("sortie") + "Se déconnecter</button>";
    $("#tiroir-fond").classList.remove("cache");
    $("#tiroir-fond").onclick = (e) => {
        if (e.target.id === "tiroir-fond" || e.target.closest("[data-fermer-tiroir]")) $("#tiroir-fond").classList.add("cache");
    };
    $("#tiroir-quitter").onclick = deconnexion;
}

async function deconnexion() {
    if (!(await confirmer("Se déconnecter", "Voulez-vous vous déconnecter de MwanaSchool ?", "Se déconnecter"))) return;
    API.deconnecter();
    try {
        localStorage.removeItem("mw_enfant");
    } catch (e) {}
    location.replace("../");
}

window.addEventListener("resize", () => {
    if (window.innerWidth > 980 && !$("#laterale").innerHTML) afficherLaterale();
});

charger();
