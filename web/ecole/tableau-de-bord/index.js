/* =====================================================================
   Espace École — tableau de bord (web/ecole/tableau-de-bord/index.js)
   Une page par rubrique du menu : #/tableau, #/eleves, #/bulletins …
   ===================================================================== */

API.definirEspace("ecole");
if (!API.jeton()) location.replace("../");
bandeauDemo();

const MOI = API.utilisateur() || { role: "admin", prenom: "", nom: "" };
const ROLE = MOI.role;
const TOUS = ["admin", "directeur_etudes", "enseignant", "comptable"];
const DIRECTION = ["admin", "directeur_etudes"];
const PEDAGOGIE = ["admin", "directeur_etudes", "enseignant"];
const FINANCES = ["admin", "comptable"];
const peut = (roles) => roles.includes(ROLE);

const LIB_ROLES = { admin: "Administration", directeur_etudes: "Directeur des études", enseignant: "Enseignant", comptable: "Comptable", super_admin: "Super-admin" };
const MOYENS = { banque: "Banque", especes: "Espèces" };
const PERIODES = ["P1", "P2", "EX1", "P3", "P4", "EX2"];
const LIB_PER = { P1: "1re P", P2: "2e P", EX1: "Ex. 1", P3: "3e P", P4: "4e P", EX2: "Ex. 2" };
const APPRECIATIONS = { elite: "Élite", tres_bien: "Très bien", bien: "Bien", assez_bien: "Assez bien", mauvais: "Mauvais" };

const PAGES = [
    { id: "tableau", titre: "Tableau de bord", ic: "grille", roles: TOUS, groupe: "Pilotage" },
    { id: "eleves", titre: "Élèves", ic: "utilisateurs", roles: TOUS, groupe: "Scolarité" },
    { id: "rattachements", titre: "Rattachements", ic: "lien", roles: DIRECTION },
    { id: "classes", titre: "Classes et cours", ic: "ecole", roles: TOUS },
    { id: "bulletins", titre: "Notes et bulletins", ic: "bulletin", roles: PEDAGOGIE },
    { id: "presences", titre: "Présences et conduite", ic: "horloge", roles: PEDAGOGIE },
    { id: "calendrier", titre: "Calendrier et devoirs", ic: "calendrier", roles: TOUS },
    { id: "paiements", titre: "Paiements", ic: "carte", roles: FINANCES, groupe: "Finances" },
    { id: "discussion", titre: "Discussion", ic: "message", roles: TOUS, groupe: "Communication" },
    { id: "annonces", titre: "Annonces", ic: "megaphone", roles: TOUS },
    { id: "personnel", titre: "Personnel", ic: "profil", roles: TOUS, groupe: "Administration" },
    { id: "rapports", titre: "Rapports", ic: "barres", roles: ["admin", "directeur_etudes", "enseignant", "comptable"] },
    { id: "parametres", titre: "Paramètres", ic: "reglages", roles: TOUS.concat(["super_admin"]) },
    { id: "ecoles", titre: "Écoles abonnées", ic: "ecole", roles: ["super_admin"], groupe: "Éditeur MwanaSchool" },
];

const cache = { classes: null, personnel: null, badges: {} };

/* ---------- Petits outils ---------- */
function badgePct(v) {
    if (v === null || v === undefined) return '<span class="badge badge-gris">–</span>';
    return '<span class="badge ' + (v >= 50 ? (v >= 70 ? "badge-vert" : "badge-bleu") : "badge-rouge") + '">' + pct(v) + "</span>";
}

function badgeMention(m) {
    if (!m) return "–";
    return '<span class="badge ' + (m === "Réussite" ? "badge-vert" : m === "Ajourné" ? "badge-orange" : "badge-rouge") + '">' + m + "</span>";
}

function celluleEleve(e) {
    return '<div class="cellule-eleve"><span class="avatar" style="background:' + couleurAvatar(e.id || e.eleve_id) + '">' + echapper(initiales(e.prenom, e.nom)) + "</span><div><b>" +
        echapper(e.nom + " " + (e.post_nom || "") + " " + e.prenom) + "</b><small>" + echapper(e.matricule || "") + "</small></div></div>";
}

async function listeClasses(forcer) {
    if (!cache.classes || forcer) cache.classes = (await API.get("/api/admin/classes")).classes || [];
    return cache.classes;
}

async function listePersonnel(forcer) {
    if (!cache.personnel || forcer) cache.personnel = (await API.get("/api/admin/personnel")).personnel || [];
    return cache.personnel;
}

function optionsClasses(classes, choisie, avecToutes) {
    return (avecToutes ? '<option value="">Toutes les classes</option>' : "") +
        classes.map((c) => '<option value="' + c.id + '" ' + (String(c.id) === String(choisie) ? "selected" : "") + ">" + echapper(c.nom) + "</option>").join("");
}

function telecharger(chemin) {
    if (!API.ouvrirFichier(chemin)) toast("Les fichiers (PDF, Excel) sont générés par le serveur : lancez lancer.bat.");
}

function soumettre(form, action) {
    form.onsubmit = async (e) => {
        e.preventDefault();
        try {
            await avecAttente(boutonEnvoi(e), () => action(valeursFormulaire(form)));
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
}

function onglets(conteneur, liste, actif, rappel) {
    conteneur.innerHTML = liste.map((o) => '<button data-o="' + o[0] + '" class="' + (o[0] === actif ? "actif" : "") + '">' + o[1] + "</button>").join("");
    $$("button", conteneur).forEach((b) => (b.onclick = () => {
        $$("button", conteneur).forEach((x) => x.classList.toggle("actif", x === b));
        rappel(b.dataset.o);
    }));
}

/* =====================================================================
   STRUCTURE : menu, barre du haut, routage
   ===================================================================== */
function construireMenu() {
    let groupe = "";
    $("#menu").innerHTML = PAGES.filter((p) => p.roles.includes(ROLE)).map((p) => {
        let h = "";
        if (p.groupe && p.groupe !== groupe) {
            groupe = p.groupe;
            h += '<div class="groupe-menu">' + p.groupe + "</div>";
        }
        return h + '<a href="#/' + p.id + '" data-page="' + p.id + '">' + icone(p.ic) + "<span>" + p.titre + '</span><span class="nb cache" data-nb="' + p.id + '"></span></a>';
    }).join("");
}

function majBadges() {
    Object.entries(cache.badges).forEach(([k, v]) => {
        const b = $('[data-nb="' + k + '"]');
        if (b) {
            b.textContent = v;
            b.classList.toggle("cache", !v);
        }
    });
}

function route() {
    const id = (location.hash.replace("#/", "") || (ROLE === "super_admin" ? "ecoles" : "tableau")).split("?")[0];
    const page = PAGES.find((p) => p.id === id && p.roles.includes(ROLE)) || PAGES.find((p) => p.roles.includes(ROLE));
    $$("#menu a").forEach((a) => a.classList.toggle("actif", a.dataset.page === page.id));
    $("#titre-page").textContent = page.titre;
    $("#sous-titre-page").textContent = "";
    document.body.classList.remove("menu-ouvert");
    clearInterval(cache.minuterieChat);
    const zone = $("#page");
    zone.innerHTML = chargement();
    const rendu = window["page_" + page.id];
    Promise.resolve(rendu(zone)).catch((e) => (zone.innerHTML = '<div class="carte">' + videHtml("alerte", e.message) + "</div>"));
}

window.addEventListener("hashchange", route);

function initialiserBarre() {
    $("#hamburger").innerHTML = icone("menu");
    $("#cloche").insertAdjacentHTML("afterbegin", icone("cloche"));
    $$("[data-i]").forEach((s) => (s.outerHTML = icone(s.dataset.i)));
    $("#hamburger").onclick = () => document.body.classList.toggle("menu-ouvert");
    $("#voile").onclick = () => document.body.classList.remove("menu-ouvert");
    $("#utilisateur").innerHTML = '<span class="avatar" style="background:linear-gradient(135deg,#1E4FD8,#7C3AED)">' + echapper(initiales(MOI.prenom, MOI.nom)) + "</span><div><b>" +
        echapper(MOI.prenom + " " + MOI.nom) + "</b><small>" + echapper(MOI.fonction || LIB_ROLES[ROLE]) + "</small></div>";
    $("#utilisateur").onclick = (e) => {
        e.stopPropagation();
        $("#panneau-notifs").classList.add("cache");
        const m = $("#menu-utilisateur");
        m.innerHTML = '<button onclick="location.hash=\'#/parametres\'">' + icone("profil") + "Mon compte</button>" +
            '<button onclick="location.hash=\'#/parametres\'">' + icone("reglages") + "Paramètres</button><hr style='border:0;border-top:1px solid var(--bordure)'>" +
            '<button id="deconnexion" style="color:var(--rouge)">' + icone("sortie") + "Se déconnecter</button>";
        m.classList.toggle("cache");
        $("#deconnexion").onclick = async () => {
            if (await confirmer("Se déconnecter", "Voulez-vous quitter le tableau de bord ?", "Se déconnecter")) {
                API.deconnecter();
                location.replace("../");
            }
        };
    };
    $("#cloche").onclick = (e) => {
        e.stopPropagation();
        $("#menu-utilisateur").classList.add("cache");
        const p = $("#panneau-notifs");
        p.classList.toggle("cache");
        if (!p.classList.contains("cache")) afficherNotifications();
    };
    document.addEventListener("click", (e) => {
        if (!e.target.closest("#panneau-notifs")) $("#panneau-notifs").classList.add("cache");
        if (!e.target.closest("#menu-utilisateur")) $("#menu-utilisateur").classList.add("cache");
        if (!e.target.closest(".recherche")) $("#resultats").classList.add("cache");
    });

    // Recherche rapide d'un élève
    let delai;
    $("#recherche").oninput = (e) => {
        clearTimeout(delai);
        const q = e.target.value.trim();
        if (q.length < 2) return $("#resultats").classList.add("cache");
        delai = setTimeout(async () => {
            try {
                const r = await API.get("/api/admin/eleves?q=" + encodeURIComponent(q));
                const liste = (r.eleves || []).filter((x) => !API.estDemo() || (x.nom + x.prenom + x.matricule).toLowerCase().includes(q.toLowerCase())).slice(0, 8);
                $("#resultats").innerHTML = liste.length ? liste.map((x) => '<button data-e="' + x.id + '">' + celluleEleve(x) + '<small style="margin-left:auto;color:var(--texte-3)">' +
                    echapper(x.classe || "") + "</small></button>").join("") : '<p class="aide" style="padding:10px">Aucun élève trouvé.</p>';
                $("#resultats").classList.remove("cache");
                $$("#resultats [data-e]").forEach((b) => (b.onclick = () => {
                    $("#resultats").classList.add("cache");
                    $("#recherche").value = "";
                    ficheEleve(Number(b.dataset.e));
                }));
            } catch (err) {}
        }, 250);
    };
}

async function chargerNotifications() {
    try {
        const r = await API.get("/api/notifications");
        cache.notifs = r.notifications || [];
        const c = $("#compteur");
        c.textContent = r.non_lues > 9 ? "9+" : r.non_lues;
        c.classList.toggle("cache", !r.non_lues);
    } catch (e) {}
}

function afficherNotifications() {
    const ic = { rattachement: ["lien", "c-violet"], message: ["message", "c-cyan"], paiement: ["cocheRond", "c-vert"], echeance: ["alerte", "c-orange"], annonce: ["megaphone", "c-orange"] };
    const liste = cache.notifs || [];
    $("#panneau-notifs").innerHTML = '<div class="carte-titre" style="padding:4px 6px 0"><h3>Notifications</h3><button class="btn btn-leger btn-petit" id="tout-lu">Tout marquer lu</button></div>' +
        (liste.length ? liste.slice(0, 20).map((n) => {
            const [i, c] = ic[n.type] || ["info", "c-bleu"];
            return '<div class="notif-ligne ' + (n.lu ? "" : "non-lu") + '" data-n="' + n.id + '" data-t="' + n.type + '"><span class="avatar ' + c + '" style="border-radius:11px;width:36px;height:36px">' + icone(i) +
                "</span><div><b>" + echapper(n.titre) + "</b><p>" + echapper(n.contenu || "") + "</p><small>" + ilYa(n.date) + "</small></div></div>";
        }).join("") : videHtml("cloche", "Aucune notification"));
    $("#tout-lu").onclick = async () => {
        await API.post("/api/notifications/lire-tout");
        (cache.notifs || []).forEach((n) => (n.lu = 1));
        chargerNotifications();
        afficherNotifications();
    };
    $$("[data-n]", $("#panneau-notifs")).forEach((l) => (l.onclick = () => {
        API.post("/api/notifications/" + l.dataset.n + "/lu").then(chargerNotifications).catch(() => {});
        const vers = { rattachement: "rattachements", message: "discussion", paiement: "paiements" };
        if (vers[l.dataset.t] && PAGES.find((p) => p.id === vers[l.dataset.t]).roles.includes(ROLE)) location.hash = "#/" + vers[l.dataset.t];
        $("#panneau-notifs").classList.add("cache");
    }));
}

/* =====================================================================
   1. TABLEAU DE BORD
   ===================================================================== */
async function page_tableau(zone) {
    const d = await API.get("/api/admin/tableau-de-bord");
    const i = d.indicateurs;
    const rec = d.recouvrement || {};
    const s = rec.scolaire || { attendu: 0, paye: 0, en_retard: 0, taux: 0 };
    const a = rec.application || { attendu: 0, paye: 0, taux: 0 };
    const dev = (d.ecole && d.ecole.devise) || "USD";
    $("#sous-titre-page").textContent = (d.ecole ? d.ecole.nom + " · Année " + d.ecole.annee_scolaire : "") + " · " + dateCourte(new Date().toISOString());
    cache.badges.rattachements = d.a_traiter.rattachements;
    cache.badges.discussion = d.a_traiter.messages_non_lus;
    majBadges();
    const kpi = (titre, valeur, sous, ic, c, cls) => '<div class="indicateur"><span class="ic ' + c + '">' + icone(ic) + "</span><small>" + titre + '</small><b class="' + (cls || "") + '">' + valeur + "</b><span>" + sous + "</span></div>";
    const traiter = (ic, c, titre, sous, page) => '<div class="a-traiter" onclick="location.hash=\'#/' + page + '\'"><span class="ic ' + c + '">' + icone(ic) + "</span><div><b>" + titre + "</b><small>" + sous + "</small></div>" + icone("droite") + "</div>";
    zone.innerHTML =
        '<div class="grille g-6">' +
        kpi("Élèves", i.eleves, i.parents + " parents connectés", "utilisateurs", "c-bleu") +
        kpi("Classes", i.classes, "année en cours", "ecole", "c-violet") +
        kpi("Personnel", i.personnel, i.enseignants + " enseignants", "profil", "c-cyan") +
        kpi("Moyenne école", pct(i.moyenne), "toutes périodes saisies", "barres", "c-bleu") +
        kpi("Réussite", pct(i.taux_reussite), "élèves ≥ 50 %", "cocheRond", "c-vert", "vert") +
        kpi("Échec", pct(i.taux_echec), "élèves < 50 %", "alerte", "c-rouge", "rouge") + "</div>" +
        '<div class="grille g-2-1" style="margin-top:18px">' +
        '<div class="carte"><div class="carte-titre"><h3>Réussite par classe</h3><div class="legende"><span><i style="background:#1E4FD8"></i>≥ 50 %</span><span><i style="background:#F59E0B"></i>&lt; 50 %</span></div></div>' +
        (d.par_classe.length ? graphiqueBarres(d.par_classe.map((c) => ({ etiquette: c.classe, valeur: c.taux_reussite })), { largeur: window.innerWidth < 600 ? 360 : 600 }) : videHtml("barres", "Aucune donnée")) + "</div>" +
        '<div class="carte"><div class="carte-titre"><h3>Recouvrement des frais</h3></div>' +
        '<div class="recouvrement-ligne"><div class="haut"><span>Frais scolaires</span><b>' + pct(s.taux) + '</b></div><div class="barre"><span style="width:' + s.taux + '%"></span></div><small class="aide">' +
        montant(s.paye, dev) + " encaissés sur " + montant(s.attendu, dev) + "</small></div>" +
        '<div class="recouvrement-ligne"><div class="haut"><span>Frais de l\'application</span><b>' + pct(a.taux) + '</b></div><div class="barre"><span style="width:' + a.taux + '%;background:linear-gradient(90deg,#16A34A,#4ADE80)"></span></div><small class="aide">' +
        montant(a.paye, dev) + " sur " + montant(a.attendu, dev) + "</small></div>" +
        '<div class="recouvrement-ligne"><div class="haut"><span>Paiements en retard</span><b class="rouge">' + montant(s.en_retard, dev) + '</b></div><div class="barre"><span style="width:' +
        (s.attendu ? Math.min(100, (100 * s.en_retard) / s.attendu) : 0) + '%;background:#DC2626"></span></div><small class="aide">' + d.a_traiter.debiteurs + " élève(s) en retard</small></div>" +
        (peut(FINANCES) ? '<a href="#/paiements" class="btn btn-leger btn-petit">Relancer les parents en retard →</a>' : "") + "</div></div>" +
        '<div class="grille g-2-1" style="margin-top:18px">' +
        '<div class="carte"><div class="carte-titre"><h3>Derniers paiements</h3>' + (peut(FINANCES) ? '<a href="#/paiements">Tout voir</a>' : "") + '</div><div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Élève</th><th>Classe</th><th>Objet</th><th>Montant</th><th>Banque</th><th>Date</th></tr></thead><tbody>' +
        d.derniers_paiements.map((p) => "<tr><td><b>" + echapper(p.eleve) + "</b></td><td>" + echapper(p.classe || "") + "</td><td>" + echapper(p.libelle) + '</td><td class="vert"><b>' + montant(p.montant, dev) + "</b></td><td>" +
            p.moyen_libelle + "</td><td>" + dateJJMM(p.date) + "</td></tr>").join("") + "</tbody></table></div></div>" +
        '<div class="carte"><div class="carte-titre"><h3>À traiter</h3></div>' +
        traiter("alerte", "c-orange", d.a_traiter.en_difficulte + " élèves en difficulté", "moyenne inférieure à 50 %", "rapports") +
        traiter("carte", "c-rouge", d.a_traiter.debiteurs + " paiements en retard", "à relancer", "paiements") +
        traiter("lien", "c-violet", d.a_traiter.rattachements + " rattachements à valider", "demandes des parents", "rattachements") +
        traiter("message", "c-cyan", d.a_traiter.messages_non_lus + " messages non lus", "des parents", "discussion") +
        traiter("horloge", "c-bleu", d.a_traiter.absents_dernier_jour + " absents", "au dernier appel", "presences") + "</div></div>" +
        (d.evolution.length ? '<div class="carte" style="margin-top:18px"><div class="carte-titre"><h3>Évolution de la moyenne de l\'école par période</h3></div>' +
            graphiqueCourbe(d.evolution.map((e) => e.periode), [{ couleur: "#1E4FD8", valeurs: d.evolution.map((e) => e.moyenne) }], { seuil: 50, hauteur: window.innerWidth < 600 ? 220 : 240, largeur: window.innerWidth < 600 ? 360 : 1100 }) + "</div>" : "");
}

/* =====================================================================
   2. ÉLÈVES
   ===================================================================== */
async function page_eleves(zone) {
    const classes = await listeClasses();
    zone.innerHTML =
        '<div class="barre-outils"><select class="entree" id="f-classe">' + optionsClasses(classes, "", true) + "</select>" +
        '<select class="entree" id="f-statut"><option value="actif">Actifs</option><option value="">Tous les statuts</option><option value="transfere">Transférés</option><option value="abandon">Abandons</option></select>' +
        '<input class="entree" id="f-q" placeholder="Nom ou matricule…"><span class="espace"></span>' +
        (peut(DIRECTION) ? '<button class="btn btn-secondaire" id="b-import">' + icone("import") + ' Importer Excel</button><button class="btn btn-secondaire" id="b-export">' + icone("telecharger") +
            ' Exporter</button><button class="btn btn-primaire" id="b-ajout">' + icone("plus") + " Inscrire un élève</button>" : "") + "</div>" +
        '<div class="carte" style="padding:6px 0"><div class="tableau-conteneur" id="liste"></div></div>';
    let delai;
    const charger = async () => {
        $("#liste").innerHTML = chargement();
        const p = new URLSearchParams();
        if ($("#f-classe").value) p.set("classe_id", $("#f-classe").value);
        if ($("#f-statut").value) p.set("statut", $("#f-statut").value);
        if ($("#f-q").value.trim()) p.set("q", $("#f-q").value.trim());
        const r = await API.get("/api/admin/eleves?" + p.toString());
        let liste = r.eleves || [];
        if (API.estDemo()) {
            const q = $("#f-q").value.trim().toLowerCase();
            liste = liste.filter((e) => (!$("#f-classe").value || String(e.classe_id) === $("#f-classe").value) && (!q || (e.nom + e.prenom + e.matricule).toLowerCase().includes(q)));
        }
        $("#sous-titre-page").textContent = liste.length + " élève(s)";
        $("#liste").innerHTML = liste.length ? '<table class="tableau"><thead><tr><th>Élève</th><th>Classe</th><th>Sexe</th><th>Naissance</th><th>Moyenne</th><th>Parents</th>' +
            (peut(DIRECTION) ? "<th>Code parent</th>" : "") + "<th>Statut</th></tr></thead><tbody>" +
            liste.map((e) => '<tr class="ligne-cliquable" data-e="' + e.id + '"><td>' + celluleEleve(e) + "</td><td>" + echapper(e.classe || "–") + "</td><td>" + e.sexe + "</td><td>" + dateCourte(e.date_naissance) +
                "</td><td>" + badgePct(e.pourcentage) + "</td><td>" + (e.parents ? '<span class="badge badge-vert">' + e.parents + " lié(s)</span>" : '<span class="badge badge-gris">Aucun</span>') + "</td>" +
                (peut(DIRECTION) ? '<td><span class="code">' + echapper(e.code_parent || "") + "</span></td>" : "") +
                '<td><span class="badge ' + (e.statut === "actif" ? "badge-bleu" : "badge-gris") + '">' + e.statut + "</span></td></tr>").join("") + "</tbody></table>"
            : videHtml("utilisateurs", "Aucun élève trouvé.");
        $$("[data-e]", zone).forEach((l) => (l.onclick = () => ficheEleve(Number(l.dataset.e), charger)));
    };
    $("#f-classe").onchange = charger;
    $("#f-statut").onchange = charger;
    $("#f-q").oninput = () => {
        clearTimeout(delai);
        delai = setTimeout(charger, 300);
    };
    if (peut(DIRECTION)) {
        $("#b-ajout").onclick = () => formulaireEleve(null, charger);
        $("#b-import").onclick = () => importerEleves(charger);
        $("#b-export").onclick = () => telecharger("/api/admin/rapports/export?type=eleves");
    }
    await charger();
}

async function formulaireEleve(e, apres) {
    const classes = await listeClasses();
    e = e || {};
    const m = ouvrirModale(e.id ? "Modifier l'élève" : "Inscrire un élève",
        '<form id="f-eleve"><div class="ligne-2"><div class="champ"><label>Nom *</label><input name="nom" value="' + echapper(e.nom || "") + '" required></div><div class="champ"><label>Post-nom</label><input name="post_nom" value="' +
        echapper(e.post_nom || "") + '"></div></div><div class="ligne-2"><div class="champ"><label>Prénom *</label><input name="prenom" value="' + echapper(e.prenom || "") + '" required></div><div class="champ"><label>Sexe *</label><select name="sexe"><option value="F" ' +
        (e.sexe === "F" ? "selected" : "") + '>Féminin</option><option value="M" ' + (e.sexe === "M" ? "selected" : "") + '>Masculin</option></select></div></div>' +
        '<div class="ligne-2"><div class="champ"><label>Date de naissance</label><input name="date_naissance" type="date" value="' + echapper(e.date_naissance || "") + '"></div><div class="champ"><label>Lieu de naissance</label><input name="lieu_naissance" value="' +
        echapper(e.lieu_naissance || "Kinshasa") + '"></div></div><div class="champ"><label>Classe</label><select name="classe_id"><option value="">— Sans classe —</option>' + optionsClasses(classes, e.classe_id) + "</select></div>" +
        '<div class="champ"><label>Adresse</label><input name="adresse" value="' + echapper(e.adresse || "") + '"></div><div class="ligne-2"><div class="champ"><label>Personne à prévenir</label><input name="urgence_nom" value="' +
        echapper(e.urgence_nom || "") + '"></div><div class="champ"><label>Téléphone d\'urgence</label><input name="urgence_telephone" value="' + echapper(e.urgence_telephone || "") + '"></div></div>' +
        (e.id ? '<div class="champ"><label>Statut</label><select name="statut"><option value="actif">Actif</option><option value="transfere" ' + (e.statut === "transfere" ? "selected" : "") +
            '>Transféré</option><option value="abandon" ' + (e.statut === "abandon" ? "selected" : "") + ">Abandon</option></select></div>" : "") +
        '<button class="btn btn-primaire btn-bloc" type="submit">' + (e.id ? "Enregistrer" : "Inscrire et générer le matricule") + "</button></form>", { largeur: 600 });
    soumettre($("#f-eleve", m), async (v) => {
        v.classe_id = v.classe_id ? Number(v.classe_id) : null;
        if (e.id) {
            await API.put("/api/admin/eleves/" + e.id, v);
            fermerModale();
            toast("Élève modifié.", "succes");
        } else {
            const r = await API.post("/api/admin/eleves", v);
            ouvrirModale("Élève inscrit", '<p>Remettez ces informations aux parents pour qu\'ils ajoutent l\'enfant dans l\'application :</p><div class="boite-code" style="margin-top:14px"><div><small class="aide">Matricule</small><br><span class="code">' +
                echapper(r.matricule || "CSB-2026-XXXX") + '</span></div><div><small class="aide">Code de vérification</small><br><span class="code">' + echapper(r.code_parent || "00-00-00") + "</span></div></div>",
                { pied: '<button class="btn btn-primaire" data-fermer>Terminé</button>' });
        }
        if (apres) apres();
    });
}

function importerEleves(apres) {
    const m = ouvrirModale("Importer une liste d'élèves",
        '<p class="aide" style="font-size:14px;margin-bottom:12px">Fichier <b>Excel (.xlsx)</b> ou <b>CSV</b> avec les colonnes :<br><span class="code">nom ; post_nom ; prenom ; sexe ; date_naissance ; lieu_naissance ; classe</span><br>' +
        "Le nom de la classe doit être identique à celui de MwanaSchool (ex. « 6e primaire A »). Les matricules et codes parents sont générés automatiquement.</p>" +
        '<button class="btn btn-leger btn-petit" id="modele" type="button">' + icone("telecharger") + " Télécharger le modèle</button>" +
        '<form id="f-import" style="margin-top:14px"><div class="champ"><input type="file" name="fichier" accept=".xlsx,.csv" required></div><button class="btn btn-primaire btn-bloc" type="submit">' + icone("import") + ' Importer</button></form><div id="res-import"></div>');
    $("#modele", m).onclick = () => {
        const csv = "﻿nom;post_nom;prenom;sexe;date_naissance;lieu_naissance;classe\nMbala;Kanku;Sarah;F;2014-02-14;Kinshasa;6e primaire A\n";
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        a.download = "modele_import_eleves.csv";
        a.click();
    };
    $("#f-import", m).onsubmit = async (e) => {
        e.preventDefault();
        try {
            const r = await avecAttente(boutonEnvoi(e), () => API.post("/api/admin/eleves/import", new FormData(e.target)));
            $("#res-import").innerHTML = '<div class="info-publication">' + icone("cocheRond") + " " + (r.crees || 0) + " élève(s) importé(s)." + "</div>" +
                ((r.erreurs || []).length ? '<ul class="aide rouge">' + r.erreurs.map((x) => "<li>" + echapper(x) + "</li>").join("") + "</ul>" : "");
            if (apres) apres();
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
}

async function ficheEleve(id, apres) {
    const fond = document.createElement("div");
    fond.className = "modale-fond";
    fond.id = "modale";
    fond.style.justifyContent = "flex-end";
    fond.style.padding = "0";
    fond.innerHTML = '<div class="panneau">' + chargement() + "</div>";
    fermerModale();
    document.body.appendChild(fond);
    fond.onclick = (e) => {
        if (e.target === fond || e.target.closest("[data-fermer]")) fond.remove();
    };
    let e;
    try {
        e = (await API.get("/api/admin/eleves/" + id)).eleve;
    } catch (err) {
        fond.remove();
        return toast(err.message, "erreur");
    }
    const b = e.bulletin;
    const info = (k, v) => "<div><span>" + k + "</span><b>" + echapper(v || "–") + "</b></div>";
    const dev = "USD";
    $(".panneau", fond).innerHTML =
        '<div class="panneau-entete"><span class="avatar" style="background:' + couleurAvatar(e.id) + '">' + echapper(initiales(e.prenom, e.nom)) + "</span><div><h2>" + echapper(e.nom + " " + (e.post_nom || "") + " " + e.prenom) +
        "</h2><small>" + echapper(e.matricule) + " · " + echapper((b && b.eleve.classe) || "Sans classe") + '</small></div><button class="fermer" data-fermer>' + icone("croix") + "</button></div>" +
        '<div class="panneau-corps">' +
        (b ? '<div class="grille g-3"><div class="indicateur"><small>Pourcentage</small><b>' + pct(b.pourcentage) + '</b></div><div class="indicateur"><small>Place</small><b>' + (b.place || "–") + "/" + b.effectif +
            '</b></div><div class="indicateur"><small>Mention</small><b style="font-size:16px;margin-top:8px">' + badgeMention(b.mention) + "</b></div></div>" : "") +
        (e.code_parent ? '<div class="boite-code">' + icone("qr") + '<div style="flex:1"><small class="aide">Code parent à remettre avec le matricule</small><br><span class="code">' + echapper(e.code_parent) +
            '</span></div><button class="btn btn-secondaire btn-petit" id="nv-code">Nouveau code</button></div>' : "") +
        '<div class="carte"><div class="carte-titre"><h3>Identité</h3>' + (peut(DIRECTION) ? '<button class="btn btn-leger btn-petit" id="modifier">' + icone("crayon") + " Modifier</button>" : "") + '</div><div class="infos-liste">' +
        info("Sexe", e.sexe === "F" ? "Féminin" : "Masculin") + info("Naissance", dateCourte(e.date_naissance) + " à " + (e.lieu_naissance || "–")) + info("Adresse", e.adresse) +
        info("Urgence", (e.urgence_nom || "–") + " · " + (e.urgence_telephone || "")) + info("Statut", e.statut) + info("Inscrit le", dateCourte(e.cree_le)) + "</div></div>" +
        '<div class="carte"><div class="carte-titre"><h3>Parents rattachés</h3></div>' + (e.parents.length ? e.parents.map((p) =>
            '<div class="a-traiter" style="cursor:default"><span class="avatar" style="background:#7C3AED;width:36px;height:36px;font-size:12px">' + echapper(initiales(p.prenom, p.nom)) + "</span><div><b>" + echapper(p.prenom + " " + p.nom) +
            "</b><small>" + echapper((p.telephone || "") + " " + (p.email || "")) + '</small></div><span class="badge ' + (p.statut === "valide" ? "badge-vert" : p.statut === "refuse" ? "badge-rouge" : "badge-orange") +
            '" style="margin-left:auto">' + p.statut.replace("_", " ") + "</span></div>").join("") : videHtml("utilisateurs", "Aucun parent n'a encore rattaché cet élève.")) + "</div>" +
        '<div class="carte"><div class="carte-titre"><h3>Frais</h3></div>' + e.paiements.map((f) =>
            '<div class="recouvrement-ligne"><div class="haut"><span>' + echapper(f.libelle) + "</span><b>" + montant(f.paye, dev) + " / " + montant(f.montant, dev) + '</b></div><div class="barre"><span style="width:' +
            Math.min(100, (100 * f.paye) / f.montant) + "%;" + (f.paye >= f.montant ? "background:#16A34A" : "") + '"></span></div></div>').join("") + "</div>" +
        (peut(PEDAGOGIE) ? '<button class="btn btn-primaire btn-bloc" id="pdf">' + icone("telecharger") + " Bulletin PDF (toutes périodes)</button>" : "") + "</div>";
    const nv = $("#nv-code", fond);
    if (nv) nv.onclick = async () => {
        if (!(await confirmer("Nouveau code parent", "L'ancien code ne fonctionnera plus. Continuer ?"))) return;
        const r = await API.post("/api/admin/eleves/" + id + "/nouveau-code");
        toast("Nouveau code : " + (r.code_parent || "(démo)"), "succes");
        ficheEleve(id, apres);
    };
    const mod = $("#modifier", fond);
    if (mod) mod.onclick = () => formulaireEleve(e, () => {
        if (apres) apres();
    });
    const pdf = $("#pdf", fond);
    if (pdf) pdf.onclick = () => telecharger("/api/admin/eleves/" + id + "/bulletin.pdf");
}

/* =====================================================================
   3. RATTACHEMENTS PARENTS
   ===================================================================== */
async function page_rattachements(zone) {
    zone.innerHTML = '<div class="onglets" id="ong"></div><div class="carte" style="padding:6px 0"><div class="tableau-conteneur" id="liste"></div></div>';
    let filtre = "en_attente";
    const charger = async () => {
        const r = (await API.get("/api/admin/rattachements")).rattachements || [];
        const liste = r.filter((x) => filtre === "tous" || x.statut === filtre);
        cache.badges.rattachements = r.filter((x) => x.statut === "en_attente").length;
        majBadges();
        $("#sous-titre-page").textContent = cache.badges.rattachements + " demande(s) en attente";
        $("#liste").innerHTML = liste.length ? '<table class="tableau"><thead><tr><th>Parent</th><th>Contact</th><th>Élève demandé</th><th>Classe</th><th>Lien</th><th>Demandé</th><th>Décision</th></tr></thead><tbody>' +
            liste.map((x) => "<tr><td><b>" + echapper(x.parent) + "</b></td><td>" + echapper(x.telephone || "") + "<br><small class='aide'>" + echapper(x.email || "") + "</small></td><td><b>" + echapper(x.eleve) +
                "</b><br><small class='aide'>" + echapper(x.matricule) + "</small></td><td>" + echapper(x.classe || "") + "</td><td>" + ({ pere: "Père", mere: "Mère", tuteur: "Tuteur" }[x.lien]) + "</td><td>" + ilYa(x.demande_le) + "</td><td>" +
                (x.statut === "en_attente" ? '<button class="btn btn-vert btn-petit" data-v="' + x.id + '">' + icone("coche") + ' Valider</button> <button class="btn btn-danger btn-petit" data-r="' + x.id + '">Refuser</button>'
                    : '<span class="badge ' + (x.statut === "valide" ? "badge-vert" : "badge-rouge") + '">' + (x.statut === "valide" ? "Validé" : "Refusé") + "</span>") + "</td></tr>").join("") + "</tbody></table>"
            : videHtml("lien", filtre === "en_attente" ? "Aucune demande en attente." : "Aucun rattachement.");
        const decider = async (rid, decision) => {
            try {
                await API.post("/api/admin/rattachements/" + rid, { decision });
                toast(decision === "valide" ? "Rattachement validé, le parent est notifié." : "Demande refusée.", "succes");
                charger();
            } catch (err) {
                toast(err.message, "erreur");
            }
        };
        $$("[data-v]", zone).forEach((b) => (b.onclick = () => decider(b.dataset.v, "valide")));
        $$("[data-r]", zone).forEach((b) => (b.onclick = async () => {
            if (await confirmer("Refuser la demande", "Le parent sera informé du refus. Continuer ?", "Refuser")) decider(b.dataset.r, "refuse");
        }));
    };
    onglets($("#ong"), [["en_attente", "En attente"], ["valide", "Validés"], ["refuse", "Refusés"], ["tous", "Tous"]], filtre, (o) => {
        filtre = o;
        charger();
    });
    await charger();
}

/* =====================================================================
   4. CLASSES ET COURS
   ===================================================================== */
async function page_classes(zone) {
    const classes = await listeClasses(true);
    $("#sous-titre-page").textContent = classes.length + " classe(s)";
    zone.innerHTML = (peut(DIRECTION) ? '<div class="barre-outils"><span class="espace"></span><button class="btn btn-primaire" id="b-classe">' + icone("plus") + " Nouvelle classe</button></div>" : "") +
        '<div class="grille g-3">' + classes.map((c) =>
            '<div class="carte carte-classe" data-c="' + c.id + '"><div style="display:flex;justify-content:space-between;gap:8px"><div><h3>' + echapper(c.nom) + '</h3><small class="aide">' + echapper(c.niveau + (c.section ? " · " + c.section : "")) +
            '</small></div><span class="avatar" style="background:' + couleurAvatar(c.id) + ';border-radius:12px">' + icone("ecole") + '</span></div><div class="chiffres"><div><b>' + c.effectif + "</b>élèves</div><div><b>" + c.nb_cours +
            "</b>cours</div><div><b>" + c.publiees.length + "/6</b>publiées</div></div><p class='aide' style='margin-top:12px'>" + icone("profil") + " Titulaire : " + echapper(c.titulaire || "non défini") + "</p></div>").join("") + "</div>";
    $$("[data-c]", zone).forEach((c) => (c.onclick = () => detailClasse(Number(c.dataset.c))));
    const b = $("#b-classe");
    if (b) b.onclick = () => formulaireClasse();
}

async function formulaireClasse(c) {
    const pers = (await listePersonnel()).filter((p) => p.role === "enseignant" || p.role === "directeur_etudes");
    c = c || {};
    const m = ouvrirModale(c.id ? "Modifier la classe" : "Nouvelle classe",
        '<form id="f-classe"><div class="champ"><label>Nom de la classe *</label><input name="nom" value="' + echapper(c.nom || "") + '" placeholder="ex. 5e primaire B" required></div>' +
        '<div class="ligne-2"><div class="champ"><label>Niveau</label><select name="niveau"><option ' + (c.niveau === "Primaire" ? "selected" : "") + ">Primaire</option><option " + (c.niveau === "Secondaire" ? "selected" : "") +
        '>Secondaire</option><option ' + (c.niveau === "Maternelle" ? "selected" : "") + '>Maternelle</option></select></div><div class="champ"><label>Section / option</label><input name="section" value="' + echapper(c.section || "") + '"></div></div>' +
        '<div class="champ"><label>Titulaire</label><select name="titulaire_id"><option value="">— Aucun —</option>' + pers.map((p) => '<option value="' + p.id + '" ' + (p.id === c.titulaire_id ? "selected" : "") + ">" + echapper(p.prenom + " " + p.nom) + "</option>").join("") + "</select></div>" +
        (c.id ? "" : '<label style="display:flex;gap:8px;align-items:center;margin-bottom:14px"><input type="checkbox" name="cours_par_defaut" checked> Créer les 8 cours habituels (Maths, Français, Sciences…)</label>') +
        '<button class="btn btn-primaire btn-bloc" type="submit">Enregistrer</button></form>');
    soumettre($("#f-classe", m), async (v) => {
        v.titulaire_id = v.titulaire_id ? Number(v.titulaire_id) : null;
        v.cours_par_defaut = !!$("#f-classe [name=cours_par_defaut]") && $("#f-classe [name=cours_par_defaut]").checked;
        if (c.id) await API.put("/api/admin/classes/" + c.id, v);
        else await API.post("/api/admin/classes", v);
        fermerModale();
        toast("Classe enregistrée.", "succes");
        cache.classes = null;
        route();
    });
}

async function detailClasse(id) {
    const c = (await listeClasses()).find((x) => x.id === id);
    const [r, pers] = await Promise.all([API.get("/api/admin/classes/" + id + "/cours"), listePersonnel()]);
    const ens = pers.filter((p) => p.role === "enseignant" || p.role === "directeur_etudes");
    const edit = peut(DIRECTION);
    const m = ouvrirModale(c.nom + " — cours et maxima",
        (edit ? '<div style="display:flex;gap:8px;margin-bottom:12px"><button class="btn btn-secondaire btn-petit" id="mod-classe">' + icone("crayon") + ' Modifier la classe</button></div>' : "") +
        '<div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Cours</th><th>Max période</th><th>Max examen</th><th>Enseignant</th>' + (edit ? "<th></th>" : "") + "</tr></thead><tbody>" +
        r.cours.map((co) => '<tr data-co="' + co.id + '"><td>' + (edit ? '<input class="entree" name="nom" value="' + echapper(co.nom) + '" style="min-height:36px">' : echapper(co.nom)) + "</td><td>" +
            (edit ? '<input class="entree" name="maxima_periode" type="number" value="' + co.maxima_periode + '" style="width:80px;min-height:36px">' : co.maxima_periode) + "</td><td>" +
            (edit ? '<input class="entree" name="maxima_examen" type="number" value="' + co.maxima_examen + '" style="width:80px;min-height:36px">' : co.maxima_examen) + "</td><td>" +
            (edit ? '<select class="entree" name="enseignant_id" style="min-height:36px"><option value="">—</option>' + ens.map((p) => '<option value="' + p.id + '" ' + (p.id === co.enseignant_id ? "selected" : "") + ">" + echapper(p.prenom + " " + p.nom) + "</option>").join("") + "</select>" : echapper(co.enseignant || "–")) +
            "</td>" + (edit ? '<td style="white-space:nowrap"><button class="btn btn-leger btn-petit" data-sauver>' + icone("coche") + '</button> <button class="btn btn-danger btn-petit" data-suppr>' + icone("poubelle") + "</button></td>" : "") + "</tr>").join("") +
        "</tbody></table></div>" +
        (edit ? '<form id="f-cours" class="barre-outils" style="margin-top:14px"><input class="entree" name="nom" placeholder="Nouveau cours" required style="flex:2"><input class="entree" name="maxima_periode" type="number" placeholder="Max P" value="10" style="width:90px"><input class="entree" name="maxima_examen" type="number" placeholder="Max Ex" value="20" style="width:90px"><button class="btn btn-primaire" type="submit">' + icone("plus") + " Ajouter</button></form>" : ""),
        { largeur: 820 });
    if (!edit) return;
    $("#mod-classe", m).onclick = () => formulaireClasse(c);
    $$("[data-co]", m).forEach((l) => {
        $("[data-sauver]", l).onclick = async () => {
            try {
                await API.put("/api/admin/cours/" + l.dataset.co, { nom: $("[name=nom]", l).value, maxima_periode: Number($("[name=maxima_periode]", l).value), maxima_examen: Number($("[name=maxima_examen]", l).value), enseignant_id: $("[name=enseignant_id]", l).value || null });
                toast("Cours enregistré.", "succes");
            } catch (err) {
                toast(err.message, "erreur");
            }
        };
        $("[data-suppr]", l).onclick = async () => {
            if (!(await confirmer("Supprimer le cours", "Ce cours sera supprimé (impossible s'il a déjà des notes)."))) return detailClasse(id);
            try {
                await API.supprimer("/api/admin/cours/" + l.dataset.co);
                toast("Cours supprimé.", "succes");
            } catch (err) {
                toast(err.message, "erreur");
            }
            detailClasse(id);
        };
    });
    soumettre($("#f-cours", m), async (v) => {
        await API.post("/api/admin/classes/" + id + "/cours", { nom: v.nom, maxima_periode: Number(v.maxima_periode), maxima_examen: Number(v.maxima_examen) });
        toast("Cours ajouté.", "succes");
        cache.classes = null;
        detailClasse(id);
    });
}

/* =====================================================================
   5. NOTES ET BULLETINS
   ===================================================================== */
async function page_bulletins(zone) {
    const classes = await listeClasses();
    if (!classes.length) return (zone.innerHTML = '<div class="carte">' + videHtml("ecole", "Aucune classe accessible.") + "</div>");
    const etatN = { classe: classes[0].id, cours: null, semestre: "1" };
    zone.innerHTML =
        '<div class="barre-outils"><select class="entree" id="s-classe">' + optionsClasses(classes, etatN.classe) + '</select><select class="entree" id="s-cours"></select><div class="onglets" id="s-sem" style="margin:0"></div>' +
        '<span class="espace"></span><button class="btn btn-secondaire" id="b-tableur" title="Exporter le palmarès">' + icone("telecharger") + ' Exporter</button><button class="btn btn-primaire" id="b-sauver">' + icone("coche") + " Enregistrer les notes</button></div>" +
        '<div class="grille g-4" id="stats"></div><div class="carte" style="margin-top:18px;padding:6px 0"><div class="tableau-conteneur" id="grille"></div></div>' +
        '<div class="info-publication">' + icone("info") + '<span id="info-pub">Les totaux se calculent seuls.</span></div>' +
        '<div class="grille g-2" style="margin-top:18px"><div class="carte"><div class="carte-titre"><h3>Publication des bulletins</h3></div><div id="publication"></div></div>' +
        '<div class="carte"><div class="carte-titre"><h3>Classement de la classe</h3><small class="aide">toutes périodes saisies</small></div><div class="tableau-conteneur" id="classement"></div></div></div>';
    onglets($("#s-sem"), [["1", "Semestre 1"], ["2", "Semestre 2"]], "1", (o) => {
        etatN.semestre = o;
        dessinerGrille();
    });
    let donnees = null;
    const modifs = new Map();

    async function chargerCours() {
        const r = await API.get("/api/admin/classes/" + etatN.classe + "/cours");
        $("#s-cours").innerHTML = r.cours.map((c) => '<option value="' + c.id + '">' + echapper(c.nom) + " (/" + note(c.maxima_periode) + ")</option>").join("");
        etatN.cours = r.cours.length ? r.cours[0].id : null;
    }

    async function chargerGrille() {
        if (modifs.size && !(await confirmer("Notes non enregistrées", modifs.size + " note(s) modifiée(s) seront perdues. Continuer ?"))) return;
        modifs.clear();
        $("#grille").innerHTML = chargement();
        donnees = await API.get("/api/admin/notes?classe_id=" + etatN.classe + "&cours_id=" + etatN.cours);
        const s = donnees.stats;
        $("#sous-titre-page").textContent = $("#s-classe").selectedOptions[0].text + " · " + donnees.cours.nom;
        $("#stats").innerHTML =
            '<div class="indicateur"><small>Moyenne du cours</small><b>' + pct(s.moyenne) + "</b><span>" + donnees.cours.nom + "</span></div>" +
            '<div class="indicateur"><small>Réussites</small><b class="vert">' + s.reussites + " / " + s.effectif + "</b><span>≥ 50 %</span></div>" +
            '<div class="indicateur"><small>Échecs</small><b class="rouge">' + s.echecs + " / " + s.effectif + "</b><span>&lt; 50 %</span></div>" +
            '<div class="indicateur"><small>Notes saisies</small><b>' + s.saisies + " / " + s.effectif + "</b><span>élèves</span></div>";
        $("#b-sauver").disabled = !donnees.peut_saisir;
        $("#info-pub").innerHTML = "Les totaux se calculent seuls. À la publication, les parents des <b>" + s.effectif + " élèves</b> reçoivent une notification. Toute modification après publication est tracée dans le journal d'audit.";
        dessinerGrille();
    }

    function dessinerGrille() {
        if (!donnees) return;
        const c = donnees.cours;
        const pers = etatN.semestre === "1" ? ["P1", "P2", "EX1"] : ["P3", "P4", "EX2"];
        const maxS = 2 * c.maxima_periode + c.maxima_examen;
        const ro = !donnees.peut_saisir;
        $("#grille").innerHTML = '<table class="tableau grille-notes"><thead><tr><th>#</th><th>Élève</th>' + pers.map((p) => "<th>" + LIB_PER[p] + "<br><small>/" + note(p.startsWith("EX") ? c.maxima_examen : c.maxima_periode) + "</small></th>").join("") +
            "<th>Total S" + etatN.semestre + "<br><small>/" + note(maxS) + "</small></th><th>%</th><th>Statut</th></tr></thead><tbody>" +
            donnees.eleves.map((e, i) => '<tr data-e="' + e.id + '"><td>' + (i + 1) + "</td><td>" + celluleEleve(e) + "</td>" +
                pers.map((p) => {
                    const v = modifs.has(e.id + p) ? modifs.get(e.id + p) : e.notes[p];
                    return '<td><input data-p="' + p + '" value="' + (v === null || v === undefined ? "" : String(v).replace(".", ",")) + '" inputmode="decimal" ' + (ro ? "disabled" : "") + "></td>";
                }).join("") + '<td class="tot"></td><td class="pc"></td><td class="st"></td></tr>').join("") + "</tbody></table>";
        $$("#grille tbody tr").forEach((l) => {
            const recalcul = () => {
                let total = 0, max = 0;
                $$("input", l).forEach((inp) => {
                    const p = inp.dataset.p;
                    const mx = p.startsWith("EX") ? c.maxima_examen : c.maxima_periode;
                    const v = inp.value.trim() === "" ? null : Number(inp.value.replace(",", "."));
                    inp.classList.toggle("echec", v !== null && v < mx / 2);
                    inp.style.borderColor = v !== null && (isNaN(v) || v < 0 || v > mx) ? "#DC2626" : "";
                    if (v !== null && !isNaN(v)) {
                        total += v;
                        max += mx;
                    }
                });
                $(".tot", l).textContent = max ? note(total) : "–";
                const pc = max ? Math.round((1000 * total) / max) / 10 : null;
                $(".pc", l).textContent = pct(pc);
                $(".st", l).innerHTML = pc === null ? "" : badgeMention(pc >= 50 ? "Réussite" : "Échec");
            };
            $$("input", l).forEach((inp) => {
                inp.oninput = () => {
                    inp.classList.add("modifie");
                    modifs.set(Number(l.dataset.e) + inp.dataset.p, inp.value.trim() === "" ? "" : inp.value.replace(",", "."));
                    $("#b-sauver").innerHTML = icone("coche") + " Enregistrer (" + modifs.size + ")";
                    recalcul();
                };
                inp.onkeydown = (ev) => {
                    if (ev.key === "Enter") {
                        const tous = $$("#grille input");
                        const idx = tous.indexOf(inp) + pers.length;
                        if (tous[idx]) tous[idx].focus();
                    }
                };
            });
            recalcul();
        });
    }

    async function chargerPublication() {
        const r = await API.get("/api/admin/bulletins/classe/" + etatN.classe);
        $("#publication").innerHTML = r.periodes.map((p) =>
            '<div class="periode-pub"><span class="avatar ' + (p.publiee ? "c-vert" : "c-bleu") + '" style="border-radius:11px;width:38px;height:38px">' + icone(p.publiee ? "cocheRond" : "bulletin") + '</span><div class="infos"><b>' + p.libelle +
            '</b><div class="barre" style="margin-top:6px;max-width:220px"><span style="width:' + p.saisie + '%"></span></div><small class="aide">' + p.saisie + "% des notes saisies</small></div>" +
            (p.publiee ? '<span class="badge badge-vert">Publié</span>' : peut(DIRECTION) ? '<button class="btn btn-primaire btn-petit" data-pub="' + p.code + '" ' + (p.saisie ? "" : "disabled") + ">Valider et publier</button>" : '<span class="badge badge-gris">Brouillon</span>') + "</div>").join("");
        $$("[data-pub]", zone).forEach((b) => (b.onclick = async () => {
            if (!(await confirmer("Publier " + LIB_PER[b.dataset.pub], "Les bulletins de la période <b>" + LIB_PER[b.dataset.pub] + "</b> seront visibles par les parents, qui recevront une notification. Continuer ?", "Valider et publier"))) return;
            try {
                const res = await API.post("/api/admin/bulletins/publier", { classe_id: etatN.classe, periode: b.dataset.pub });
                toast("Bulletins publiés · " + (res.parents_notifies || 0) + " parent(s) notifié(s).", "succes");
                chargerPublication();
            } catch (err) {
                toast(err.message, "erreur");
            }
        }));
        $("#classement").innerHTML = '<table class="tableau"><thead><tr><th>Place</th><th>Élève</th><th>%</th><th>Mention</th><th></th></tr></thead><tbody>' +
            r.eleves.map((e) => "<tr><td><b>" + (e.place ? (e.place <= 3 ? ["🥇", "🥈", "🥉"][e.place - 1] : e.place) : "–") + "</b></td><td>" + echapper(e.prenom + " " + e.nom) + "</td><td>" + badgePct(e.pourcentage) + "</td><td>" +
                badgeMention(e.mention) + '</td><td><button class="btn btn-leger btn-petit" data-pdf="' + e.id + '">PDF</button></td></tr>').join("") + "</tbody></table>";
        $$("[data-pdf]", zone).forEach((b) => (b.onclick = () => telecharger("/api/admin/eleves/" + b.dataset.pdf + "/bulletin.pdf")));
    }

    $("#b-sauver").onclick = async (ev) => {
        if (!modifs.size) return toast("Aucune modification à enregistrer.");
        const notes = [...modifs.entries()].map(([k, v]) => ({ eleve_id: Number(k.match(/^\d+/)[0]), periode: k.replace(/^\d+/, ""), valeur: v }));
        try {
            const r = await avecAttente(ev.currentTarget, () => API.put("/api/admin/notes", { cours_id: etatN.cours, notes }));
            toast((r.modifiees ?? notes.length) + " note(s) enregistrée(s).", "succes");
            modifs.clear();
            $("#b-sauver").innerHTML = icone("coche") + " Enregistrer les notes";
            await chargerGrille();
            chargerPublication();
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
    $("#b-tableur").onclick = () => telecharger("/api/admin/rapports/export?type=palmares&classe_id=" + etatN.classe);
    $("#s-classe").onchange = async () => {
        etatN.classe = Number($("#s-classe").value);
        await chargerCours();
        await chargerGrille();
        chargerPublication();
    };
    $("#s-cours").onchange = () => {
        etatN.cours = Number($("#s-cours").value);
        chargerGrille();
    };
    await chargerCours();
    await chargerGrille();
    await chargerPublication();
}

/* =====================================================================
   6. PRÉSENCES ET CONDUITE
   ===================================================================== */
async function page_presences(zone) {
    const classes = await listeClasses();
    if (!classes.length) return (zone.innerHTML = '<div class="carte">' + videHtml("ecole", "Aucune classe accessible.") + "</div>");
    zone.innerHTML = '<div class="onglets" id="ong"></div><div id="contenu-onglet"></div>';
    onglets($("#ong"), [["presences", "Appel du jour"], ["conduite", "Conduite par période"], ["remarques", "Remarques et félicitations"]], "presences", (o) => afficher(o));
    const afficher = (o) => ({ presences: ongletPresences, conduite: ongletConduite, remarques: ongletRemarques })[o]($("#contenu-onglet"), classes);
    afficher("presences");
}

async function ongletPresences(z, classes) {
    const aujourd = new Date().toISOString().slice(0, 10);
    z.innerHTML = '<div class="barre-outils"><select class="entree" id="p-classe">' + optionsClasses(classes) + '</select><input class="entree" type="date" id="p-date" value="' + aujourd +
        '"><span class="espace"></span><button class="btn btn-secondaire" id="tous">' + icone("cocheRond") + ' Tous présents</button><button class="btn btn-primaire" id="sauver">' + icone("coche") + " Enregistrer l'appel</button></div>" +
        '<div class="grille g-3" id="resume" style="margin-bottom:16px"></div><div class="carte" style="padding:6px 0"><div class="tableau-conteneur" id="liste"></div></div>' +
        '<div class="info-publication">' + icone("info") + " Les parents sont notifiés immédiatement en cas d'absence (avec SMS de secours) ou de retard.</div>";
    const statuts = {};
    const resume = () => {
        const v = Object.values(statuts);
        $("#resume").innerHTML = '<div class="indicateur"><small>Présents</small><b class="vert">' + v.filter((s) => s.statut === "present").length + '</b></div><div class="indicateur"><small>Absents</small><b class="rouge">' +
            v.filter((s) => s.statut === "absent").length + '</b></div><div class="indicateur"><small>Retards</small><b style="color:#B45309">' + v.filter((s) => s.statut === "retard").length + "</b></div>";
    };
    const charger = async () => {
        const r = await API.get("/api/admin/presences?classe_id=" + $("#p-classe").value + "&date=" + $("#p-date").value);
        Object.keys(statuts).forEach((k) => delete statuts[k]);
        r.eleves.forEach((e) => (statuts[e.id] = { statut: e.statut || "present", motif: e.motif || "" }));
        $("#liste").innerHTML = '<table class="tableau"><thead><tr><th>Élève</th><th>Statut</th><th>Motif</th></tr></thead><tbody>' + r.eleves.map((e) =>
            '<tr data-e="' + e.id + '"><td>' + celluleEleve(e) + '</td><td><div class="choix-statut"><button class="p" data-s="present">P</button><button class="a" data-s="absent">A</button><button class="r" data-s="retard">R</button></div></td>' +
            '<td><input class="entree" placeholder="Motif (facultatif)" value="' + echapper(e.motif || "") + '" style="min-height:36px"></td></tr>').join("") + "</tbody></table>";
        $$("#liste tr[data-e]").forEach((l) => {
            const id = l.dataset.e;
            const maj = () => $$("[data-s]", l).forEach((b) => b.classList.toggle("actif", b.dataset.s === statuts[id].statut));
            $$("[data-s]", l).forEach((b) => (b.onclick = () => {
                statuts[id].statut = b.dataset.s;
                maj();
                resume();
            }));
            $("input", l).oninput = (ev) => (statuts[id].motif = ev.target.value);
            maj();
        });
        resume();
    };
    $("#p-classe").onchange = charger;
    $("#p-date").onchange = charger;
    $("#tous").onclick = () => {
        Object.values(statuts).forEach((s) => (s.statut = "present"));
        $$("#liste [data-s]").forEach((b) => b.classList.toggle("actif", b.dataset.s === "present"));
        resume();
    };
    $("#sauver").onclick = async (ev) => {
        try {
            const r = await avecAttente(ev.currentTarget, () => API.post("/api/admin/presences", {
                classe_id: Number($("#p-classe").value), date: $("#p-date").value,
                presences: Object.entries(statuts).map(([id, s]) => ({ eleve_id: Number(id), statut: s.statut, motif: s.motif })),
            }));
            toast("Appel enregistré · " + (r.parents_alertes || 0) + " alerte(s) envoyée(s) aux parents.", "succes");
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
    await charger();
}

async function ongletConduite(z, classes) {
    z.innerHTML = '<div class="barre-outils"><select class="entree" id="c-classe">' + optionsClasses(classes) + '</select><select class="entree" id="c-per"><option value="P1">1re période</option><option value="P2">2e période</option><option value="P3" selected>3e période</option><option value="P4">4e période</option></select>' +
        '<span class="espace"></span><button class="btn btn-primaire" id="sauver">' + icone("coche") + " Enregistrer</button></div><div class=\"carte\" style=\"padding:6px 0\"><div class=\"tableau-conteneur\" id=\"liste\"></div></div>";
    const charger = async () => {
        const r = await API.get("/api/admin/conduite?classe_id=" + $("#c-classe").value + "&periode=" + $("#c-per").value);
        $("#liste").innerHTML = '<table class="tableau"><thead><tr><th>Élève</th><th>Appréciation</th></tr></thead><tbody>' + r.eleves.map((e) =>
            '<tr><td>' + celluleEleve(e) + '</td><td><select class="entree" data-e="' + e.id + '" style="max-width:220px;min-height:38px"><option value="">— Non noté —</option>' +
            Object.entries(APPRECIATIONS).map(([k, v]) => '<option value="' + k + '" ' + (e.appreciation === k ? "selected" : "") + ">" + v + "</option>").join("") + "</select></td></tr>").join("") + "</tbody></table>";
    };
    $("#c-classe").onchange = charger;
    $("#c-per").onchange = charger;
    $("#sauver").onclick = async (ev) => {
        const appreciations = $$("#liste select").filter((s) => s.value).map((s) => ({ eleve_id: Number(s.dataset.e), appreciation: s.value }));
        try {
            await avecAttente(ev.currentTarget, () => API.post("/api/admin/conduite", { classe_id: Number($("#c-classe").value), periode: $("#c-per").value, appreciations }));
            toast("Conduite enregistrée, les parents sont notifiés.", "succes");
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
    await charger();
}

async function ongletRemarques(z, classes) {
    z.innerHTML = '<div class="grille g-2-1"><div class="carte"><div class="carte-titre"><h3>Historique de la classe</h3><select class="entree" id="r-classe" style="width:auto;min-height:38px">' + optionsClasses(classes) +
        '</select></div><div id="liste"></div></div><form class="carte" id="f-rem"><div class="carte-titre"><h3>Nouvelle remarque</h3></div><div class="champ"><label>Élève</label><select name="eleve_id" id="r-eleve"></select></div>' +
        '<div class="champ"><label>Type</label><select name="type"><option value="felicitation">Félicitations</option><option value="remarque">Remarque</option><option value="sanction">Sanction</option></select></div>' +
        '<div class="champ"><label>Texte</label><textarea name="texte" placeholder="ex. Excellente participation en sciences." required></textarea></div><button class="btn btn-primaire btn-bloc" type="submit">Envoyer aux parents</button></form></div>';
    const charger = async () => {
        const [r, el] = await Promise.all([API.get("/api/admin/conduite?classe_id=" + $("#r-classe").value + "&periode=P1"), API.get("/api/admin/eleves?classe_id=" + $("#r-classe").value)]);
        $("#r-eleve").innerHTML = (el.eleves || []).filter((e) => !API.estDemo() || String(e.classe_id) === $("#r-classe").value).map((e) => '<option value="' + e.id + '">' + echapper(e.nom + " " + e.prenom) + "</option>").join("");
        const coul = { felicitation: "badge-vert", remarque: "badge-orange", sanction: "badge-rouge" };
        $("#liste").innerHTML = r.remarques.length ? r.remarques.map((x) => '<div class="a-traiter" style="cursor:default"><span class="badge ' + coul[x.type] + '">' + x.type + "</span><div><b>" + echapper(x.eleve) + "</b><small>" +
            echapper(x.texte) + " · " + echapper(x.auteur || "") + " · " + dateCourte(x.date) + "</small></div></div>").join("") : videHtml("bouclier", "Aucune remarque.");
    };
    $("#r-classe").onchange = charger;
    soumettre($("#f-rem"), async (v) => {
        await API.post("/api/admin/remarques", { eleve_id: Number(v.eleve_id), type: v.type, texte: v.texte });
        toast("Remarque envoyée aux parents.", "succes");
        $("#f-rem").texte.value = "";
        charger();
    });
    await charger();
}

/* =====================================================================
   7. CALENDRIER, DEVOIRS, EMPLOI DU TEMPS
   ===================================================================== */
async function page_calendrier(zone) {
    const classes = await listeClasses();
    zone.innerHTML = '<div class="onglets" id="ong"></div><div id="contenu-onglet"></div>';
    const z = () => $("#contenu-onglet");
    const afficher = (o) => (o === "calendrier" ? ongletCalendrier(z()) : o === "devoirs" ? ongletDevoirs(z(), classes) : ongletHoraires(z(), classes));
    onglets($("#ong"), [["calendrier", "Calendrier scolaire"], ["devoirs", "Devoirs"], ["horaires", "Emploi du temps"]], "calendrier", afficher);
    afficher("calendrier");
}

async function ongletCalendrier(z) {
    const types = { periode: "Période", examen: "Examens", conge: "Congé", echeance: "Échéance", reunion: "Réunion", autre: "Autre" };
    const ev = (await API.get("/api/admin/evenements")).evenements || [];
    z.innerHTML = '<div class="grille g-2-1"><div class="carte"><div class="carte-titre"><h3>Dates de l\'année</h3></div>' + (ev.length ? ev.map((e) => {
        const d = versDate(e.date_debut);
        return '<div class="a-traiter" style="cursor:default"><span class="ic c-bleu" style="flex-direction:column;width:46px;height:46px"><b style="font-size:16px;line-height:1">' + d.getDate() + '</b><small style="font-size:10px">' + MOIS[d.getMonth()] +
            "</small></span><div><b>" + echapper(e.titre) + "</b><small>" + types[e.type] + (e.date_fin ? " · jusqu'au " + dateCourte(e.date_fin) : "") + "</small></div>" +
            (peut(DIRECTION) ? '<button class="btn btn-danger btn-petit" style="margin-left:auto" data-sup="' + e.id + '">' + icone("poubelle") + "</button>" : "") + "</div>";
    }).join("") : videHtml("calendrier", "Aucune date.")) + "</div>" +
        (peut(DIRECTION) ? '<form class="carte" id="f-ev"><div class="carte-titre"><h3>Ajouter une date</h3></div><div class="champ"><label>Titre</label><input name="titre" required></div><div class="champ"><label>Type</label><select name="type">' +
            Object.entries(types).map(([k, v]) => '<option value="' + k + '">' + v + "</option>").join("") + '</select></div><div class="ligne-2"><div class="champ"><label>Début</label><input type="date" name="date_debut" required></div><div class="champ"><label>Fin (option)</label><input type="date" name="date_fin"></div></div>' +
            '<button class="btn btn-primaire btn-bloc" type="submit">Ajouter</button></form>' : "") + "</div>";
    $$("[data-sup]", z).forEach((b) => (b.onclick = async () => {
        if (!(await confirmer("Supprimer", "Supprimer cette date du calendrier ?"))) return;
        await API.supprimer("/api/admin/evenements/" + b.dataset.sup);
        ongletCalendrier(z);
    }));
    if ($("#f-ev")) soumettre($("#f-ev"), async (v) => {
        await API.post("/api/admin/evenements", v);
        toast("Date ajoutée.", "succes");
        ongletCalendrier(z);
    });
}

async function ongletDevoirs(z, classes) {
    if (!peut(PEDAGOGIE)) return (z.innerHTML = '<div class="carte">' + videHtml("crayon", "Réservé aux enseignants et à la direction.") + "</div>");
    z.innerHTML = '<div class="grille g-2-1"><div class="carte"><div class="carte-titre"><h3>Devoirs</h3><select class="entree" id="d-classe" style="width:auto;min-height:38px">' + optionsClasses(classes) + '</select></div><div id="liste"></div></div>' +
        '<form class="carte" id="f-dev"><div class="carte-titre"><h3>Donner un devoir</h3></div><div class="champ"><label>Cours</label><select name="cours_id" id="d-cours"></select></div><div class="champ"><label>Titre</label><input name="titre" required></div>' +
        '<div class="champ"><label>Consignes</label><textarea name="description"></textarea></div><div class="champ"><label>À remettre le</label><input type="date" name="date_remise" required></div><button class="btn btn-primaire btn-bloc" type="submit">Publier (parents notifiés)</button></form></div>';
    const charger = async () => {
        const [d, c] = await Promise.all([API.get("/api/admin/devoirs?classe_id=" + $("#d-classe").value), API.get("/api/admin/classes/" + $("#d-classe").value + "/cours")]);
        $("#d-cours").innerHTML = c.cours.map((x) => '<option value="' + x.id + '">' + echapper(x.nom) + "</option>").join("");
        $("#liste").innerHTML = d.devoirs.length ? d.devoirs.map((x) => '<div class="a-traiter" style="cursor:default"><span class="ic c-orange">' + icone("crayon") + "</span><div><b>" + echapper(x.titre) + "</b><small>" + echapper(x.cours || "") +
            " · pour le " + dateCourte(x.date_remise) + "</small></div></div>").join("") : videHtml("crayon", "Aucun devoir.");
    };
    $("#d-classe").onchange = charger;
    soumettre($("#f-dev"), async (v) => {
        await API.post("/api/admin/devoirs", { classe_id: Number($("#d-classe").value), cours_id: Number(v.cours_id), titre: v.titre, description: v.description, date_remise: v.date_remise });
        toast("Devoir publié.", "succes");
        $("#f-dev").reset();
        charger();
    });
    await charger();
}

async function ongletHoraires(z, classes) {
    const jours = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
    z.innerHTML = '<div class="barre-outils"><select class="entree" id="h-classe">' + optionsClasses(classes) + '</select><span class="espace"></span>' + (peut(DIRECTION) ? '<button class="btn btn-primaire" id="h-ajout">' + icone("plus") + " Ajouter un créneau</button>" : "") +
        '</div><div class="grille g-3" id="semaine"></div>';
    const charger = async () => {
        const h = (await API.get("/api/admin/horaires?classe_id=" + $("#h-classe").value)).horaires || [];
        $("#semaine").innerHTML = [1, 2, 3, 4, 5, 6].filter((j) => j < 6 || h.some((x) => x.jour === 6)).map((j) => '<div class="carte"><div class="carte-titre"><h3>' + jours[j] + "</h3></div>" +
            (h.filter((x) => x.jour === j).map((x) => '<div class="a-traiter" style="cursor:default;padding:8px 0"><span class="code">' + x.heure_debut + "–" + x.heure_fin + "</span><b>" + echapper(x.cours) + "</b>" +
                (peut(DIRECTION) ? '<button class="btn btn-danger btn-petit" style="margin-left:auto" data-sup="' + x.id + '">' + icone("croix") + "</button>" : "") + "</div>").join("") || '<p class="aide">Aucun cours</p>') + "</div>").join("");
        $$("[data-sup]", z).forEach((b) => (b.onclick = async () => {
            await API.supprimer("/api/admin/horaires/" + b.dataset.sup);
            charger();
        }));
    };
    $("#h-classe").onchange = charger;
    if ($("#h-ajout")) $("#h-ajout").onclick = async () => {
        const c = await API.get("/api/admin/classes/" + $("#h-classe").value + "/cours");
        const m = ouvrirModale("Nouveau créneau", '<form id="f-h"><div class="champ"><label>Jour</label><select name="jour">' + [1, 2, 3, 4, 5, 6].map((j) => '<option value="' + j + '">' + jours[j] + "</option>").join("") +
            '</select></div><div class="champ"><label>Cours</label><select name="cours_id">' + c.cours.map((x) => '<option value="' + x.id + '">' + echapper(x.nom) + "</option>").join("") +
            '</select></div><div class="ligne-2"><div class="champ"><label>Début</label><input type="time" name="heure_debut" value="07:30" required></div><div class="champ"><label>Fin</label><input type="time" name="heure_fin" value="08:20" required></div></div><button class="btn btn-primaire btn-bloc" type="submit">Ajouter</button></form>');
        soumettre($("#f-h", m), async (v) => {
            await API.post("/api/admin/horaires", { classe_id: Number($("#h-classe").value), jour: Number(v.jour), cours_id: Number(v.cours_id), heure_debut: v.heure_debut, heure_fin: v.heure_fin });
            fermerModale();
            charger();
        });
    };
    await charger();
}

/* =====================================================================
   8. PAIEMENTS
   ===================================================================== */
async function page_paiements(zone) {
    zone.innerHTML = '<div class="onglets" id="ong"></div><div id="contenu-onglet"></div>';
    const afficher = (o) => ({ paiements: ongletPaiements, debiteurs: ongletDebiteurs, frais: ongletFrais })[o]($("#contenu-onglet"));
    onglets($("#ong"), [["paiements", "Paiements reçus"], ["debiteurs", "Retards de paiement"], ["frais", "Frais et tranches"]], "paiements", afficher);
    afficher("paiements");
}

async function ongletPaiements(z) {
    const classes = await listeClasses();
    z.innerHTML = '<div class="barre-outils"><select class="entree" id="f-classe">' + optionsClasses(classes, "", true) + "</select>" +
        '<input class="entree" id="f-q" placeholder="Élève ou n° de bordereau…"><span class="espace"></span>' +
        '<button class="btn btn-secondaire" id="b-exp">' + icone("telecharger") + ' Exporter</button><button class="btn btn-primaire" id="b-ajout">' + icone("plus") + " Enregistrer un bordereau</button></div>" +
        '<div class="grille g-3" id="resume" style="margin-bottom:16px"></div><div class="carte" style="padding:6px 0"><div class="tableau-conteneur" id="liste"></div></div>';
    let delai;
    const charger = async () => {
        const p = new URLSearchParams();
        if ($("#f-classe").value) p.set("classe_id", $("#f-classe").value);
        if ($("#f-q").value.trim()) p.set("q", $("#f-q").value.trim());
        const r = await API.get("/api/admin/paiements?" + p.toString());
        let liste = r.paiements || [];
        if (API.estDemo()) {
            const q = $("#f-q").value.trim().toLowerCase();
            liste = liste.filter((x) => (!$("#f-classe").value || x.classe === $("#f-classe").selectedOptions[0].text) && (!q || (x.eleve + x.reference).toLowerCase().includes(q)));
        }
        const total = liste.reduce((t, x) => t + (x.statut === "confirme" ? x.montant : 0), 0);
        const mois = new Date().toISOString().slice(0, 7);
        const ceMois = liste.filter((x) => String(x.date).slice(0, 7) === mois);
        $("#resume").innerHTML = '<div class="indicateur"><span class="ic c-vert">' + icone("portefeuille") + '</span><small>Total enregistré</small><b class="vert">' + montant(total) + "</b><span>" + liste.length + " bordereau(x)</span></div>" +
            '<div class="indicateur"><span class="ic c-bleu">' + icone("calendrier") + "</span><small>Ce mois-ci</small><b>" + montant(ceMois.reduce((t, x) => t + x.montant, 0)) + "</b><span>" + ceMois.length + " bordereau(x)</span></div>" +
            '<div class="indicateur"><span class="ic c-violet">' + icone("ecole") + "</span><small>Mode de paiement</small><b style=\"font-size:18px\">À la banque</b><span>bordereau remis à l'école</span></div>";
        $("#liste").innerHTML = liste.length ? '<table class="tableau"><thead><tr><th>Enregistré le</th><th>Versé le</th><th>Banque</th><th>N° bordereau</th><th>Élève</th><th>Classe</th><th>Objet</th><th>Montant</th><th></th></tr></thead><tbody>' +
            liste.map((x) => "<tr><td>" + dateCourte(x.date) + "</td><td>" + dateCourte(x.date_versement || x.date) + "</td><td>" + echapper(x.banque || x.moyen_libelle) + '</td><td><span class="code">' + echapper(x.reference) +
                "</span></td><td><b>" + echapper(x.eleve) + "</b><br><small class='aide'>" + echapper(x.matricule || "") + "</small></td><td>" + echapper(x.classe || "") + "</td><td>" + echapper(x.libelle) +
                '</td><td class="vert"><b>' + montant(x.montant) + '</b></td><td><button class="btn btn-leger btn-petit" data-recu="' + x.id + '" title="Reçu">' + icone("recu") + "</button></td></tr>").join("") + "</tbody></table>"
            : videHtml("carte", "Aucun paiement enregistré.");
        $$("[data-recu]", z).forEach((b) => (b.onclick = () => telecharger("/api/admin/paiements/" + b.dataset.recu + "/recu.pdf")));
    };
    $("#f-classe").onchange = charger;
    $("#f-q").oninput = () => {
        clearTimeout(delai);
        delai = setTimeout(charger, 300);
    };
    $("#b-exp").onclick = () => telecharger("/api/admin/rapports/export?type=paiements");
    $("#b-ajout").onclick = () => formulairePaiement(charger);
    await charger();
}

async function formulairePaiement(apres) {
    const [el, fr, ec] = await Promise.all([API.get("/api/admin/eleves?statut=actif"), API.get("/api/admin/frais"), API.get("/api/admin/ecole")]);
    const banque = (ec.ecole && ec.ecole.banque_nom) || "";
    const aujourdhui = new Date().toISOString().slice(0, 10);
    const m = ouvrirModale("Enregistrer un bordereau bancaire",
        '<p class="aide" style="font-size:13.5px;margin-bottom:14px">Le parent a versé les frais à la banque. Saisissez les informations du bordereau présenté à l\'école : le paiement apparaîtra aussitôt dans l\'application des parents.</p>' +
        '<form id="f-p"><div class="champ"><label>Élève</label><input list="liste-eleves" id="choix-eleve" placeholder="Tapez le nom ou le matricule" required><datalist id="liste-eleves">' +
        (el.eleves || []).map((e) => '<option value="' + echapper(e.matricule + " — " + e.prenom + " " + e.nom + " (" + (e.classe || "") + ")") + '">').join("") + "</datalist></div>" +
        '<div class="champ"><label>Objet</label><select name="frais_id">' + (fr.frais || []).map((f) => '<option value="' + f.id + '" data-m="' + f.montant + '">' + echapper(f.libelle + (f.type === "application" ? "" : " (" + (f.classe || "toutes classes") + ")") + " — " + montant(f.montant)) + "</option>").join("") +
        '</select></div><div class="ligne-2"><div class="champ"><label>N° du bordereau *</label><input name="reference" placeholder="ex. BRD-2612-0458" required></div><div class="champ"><label>Banque</label><input name="banque" value="' + echapper(banque) + '" required></div></div>' +
        '<div class="ligne-2"><div class="champ"><label>Montant versé</label><input name="montant" type="number" step="0.01" min="1" required></div><div class="champ"><label>Date du versement</label><input name="date_versement" type="date" max="' + aujourdhui + '" value="' + aujourdhui + '" required></div></div>' +
        '<button class="btn btn-primaire btn-bloc" type="submit">Enregistrer et notifier les parents</button></form>', { largeur: 600 });
    const f = $("#f-p", m);
    f.frais_id.onchange = () => (f.montant.value = f.frais_id.selectedOptions[0].dataset.m);
    f.frais_id.onchange();
    soumettre(f, async (v) => {
        const mat = $("#choix-eleve").value.split(" — ")[0].trim();
        const e = (el.eleves || []).find((x) => x.matricule === mat);
        if (!e) throw new Error("Choisissez un élève dans la liste.");
        if (!v.reference) throw new Error("Saisissez le numéro du bordereau.");
        const r = await API.post("/api/admin/paiements", { eleve_id: e.id, frais_id: Number(v.frais_id), montant: Number(v.montant), reference: v.reference, banque: v.banque, date_versement: v.date_versement });
        fermerModale();
        toast("Bordereau enregistré · les parents sont notifiés.", "succes");
        if (r.id) telecharger("/api/admin/paiements/" + r.id + "/recu.pdf");
        apres();
    });
}

async function ongletDebiteurs(z) {
    const r = (await API.get("/api/admin/debiteurs")).debiteurs || [];
    const total = r.reduce((s, d) => s + d.du, 0);
    z.innerHTML = '<div class="barre-outils"><div class="indicateur" style="padding:10px 16px"><small>Total en retard</small><b class="rouge" style="font-size:20px">' + montant(total) + "</b></div><span class=\"aide\">" + r.length +
        ' élève(s)</span><span class="espace"></span><button class="btn btn-secondaire" id="exp">' + icone("telecharger") + ' Exporter la liste</button><button class="btn btn-primaire" id="relancer">' + icone("megaphone") +
        ' Relancer tous les parents</button></div><div class="carte" style="padding:6px 0"><div class="tableau-conteneur">' +
        (r.length ? '<table class="tableau"><thead><tr><th>Élève</th><th>Classe</th><th>Tranches</th><th>Depuis</th><th>Montant dû</th><th>Téléphones parents</th></tr></thead><tbody>' +
            r.map((d) => "<tr><td><b>" + echapper(d.eleve) + "</b><br><small class='aide'>" + echapper(d.matricule) + "</small></td><td>" + echapper(d.classe || "") + "</td><td>" + echapper(d.tranches) + "</td><td>" + dateCourte(d.plus_ancienne) +
                '</td><td class="rouge"><b>' + montant(d.du) + "</b></td><td>" + echapper(d.telephones || "Aucun parent lié") + "</td></tr>").join("") + "</tbody></table>" : videHtml("cocheRond", "Aucun retard de paiement 🎉")) + "</div></div>";
    $("#exp").onclick = () => telecharger("/api/admin/rapports/export?type=debiteurs");
    $("#relancer").onclick = async (ev) => {
        if (!(await confirmer("Relancer les parents", "Une notification et un SMS de secours seront envoyés aux parents des " + r.length + " élève(s) en retard.", "Relancer"))) return;
        try {
            const res = await API.post("/api/admin/relances");
            toast((res.parents_relances ?? 0) + " parent(s) relancé(s).", "succes");
        } catch (err) {
            toast(err.message, "erreur");
        }
    };
}

async function ongletFrais(z) {
    const [r, classes] = await Promise.all([API.get("/api/admin/frais"), listeClasses()]);
    z.innerHTML = '<div class="grille g-2-1"><div class="carte" style="padding:6px 0"><div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Type</th><th>Libellé</th><th>Classe</th><th>Montant</th><th>Échéance</th><th></th></tr></thead><tbody>' +
        (r.frais || []).map((f) => '<tr data-f="' + f.id + '"><td><span class="badge ' + (f.type === "scolaire" ? "badge-bleu" : "badge-vert") + '">' + f.type + "</span></td><td><b>" + echapper(f.libelle) + "</b></td><td>" + echapper(f.classe || "Toutes") +
            '</td><td><input class="entree" name="montant" type="number" value="' + f.montant + '" style="width:90px;min-height:36px"></td><td><input class="entree" name="echeance" type="date" value="' + f.echeance +
            '" style="min-height:36px"></td><td><button class="btn btn-leger btn-petit" data-s>' + icone("coche") + "</button></td></tr>").join("") + "</tbody></table></div></div>" +
        '<form class="carte" id="f-frais"><div class="carte-titre"><h3>Nouveau frais</h3></div><div class="champ"><label>Type</label><select name="type"><option value="scolaire">Frais scolaires</option><option value="application">Frais de l\'application</option></select></div>' +
        '<div class="champ"><label>Libellé</label><input name="libelle" placeholder="ex. 4e tranche" required></div><div class="ligne-2"><div class="champ"><label>Montant</label><input name="montant" type="number" step="0.01" required></div><div class="champ"><label>Tranche n°</label><input name="tranche" type="number" value="1"></div></div>' +
        '<div class="champ"><label>Classe</label><select name="classe_id"><option value="">Toutes les classes</option>' + optionsClasses(classes) + '</select></div><div class="champ"><label>Échéance</label><input name="echeance" type="date" required></div>' +
        '<button class="btn btn-primaire btn-bloc" type="submit">Créer</button></form></div>';
    $$("[data-f]", z).forEach((l) => ($("[data-s]", l).onclick = async () => {
        try {
            await API.put("/api/admin/frais/" + l.dataset.f, { montant: Number($("[name=montant]", l).value), echeance: $("[name=echeance]", l).value });
            toast("Frais modifié.", "succes");
        } catch (err) {
            toast(err.message, "erreur");
        }
    }));
    soumettre($("#f-frais"), async (v) => {
        await API.post("/api/admin/frais", { type: v.type, libelle: v.libelle, montant: Number(v.montant), tranche: Number(v.tranche || 1), classe_id: v.classe_id ? Number(v.classe_id) : null, echeance: v.echeance });
        toast("Frais créé.", "succes");
        ongletFrais(z);
    });
}

/* =====================================================================
   9. DISCUSSION
   ===================================================================== */
async function page_discussion(zone) {
    zone.innerHTML = '<div class="carte messagerie" id="msg"><div class="liste-conv" id="convs"></div><div class="fil-conv" id="fil">' + videHtml("message", "Choisissez une conversation.") + "</div></div>";
    let active = null;
    const chargerListe = async () => {
        const c = (await API.get("/api/admin/conversations")).conversations || [];
        cache.badges.discussion = c.reduce((s, x) => s + x.non_lus, 0);
        majBadges();
        $("#sous-titre-page").textContent = c.length + " conversation(s) · " + cache.badges.discussion + " non lu(s)";
        const dest = { titulaire: "Titulaire", direction: "Direction", comptabilite: "Comptabilité" };
        $("#convs").innerHTML = c.length ? c.map((x) => '<div class="conv ' + (x.id === active ? "actif" : "") + '" data-c="' + x.id + '"><span class="avatar" style="background:' + couleurAvatar(x.id) + '">' + echapper(initiales(...x.parent.split(" "))) +
            '</span><div class="infos"><b>' + echapper(x.parent) + "</b> " + (x.non_lus ? '<span class="badge badge-rouge">' + x.non_lus + "</span>" : "") + "<p>" + echapper(x.dernier || "") + "</p><small>" + echapper((x.eleve || "") + " · " + dest[x.destinataire] + " · " + ilYa(x.maj_le)) +
            "</small></div></div>").join("") : videHtml("message", "Aucune conversation.");
        $$("[data-c]", zone).forEach((b) => (b.onclick = () => ouvrir(Number(b.dataset.c))));
    };
    const ouvrir = async (id) => {
        active = id;
        $("#msg").classList.add("conv-ouverte");
        $$(".conv", zone).forEach((c) => c.classList.toggle("actif", Number(c.dataset.c) === id));
        const dessiner = async () => {
            const r = await API.get("/api/admin/conversations/" + id + "/messages");
            const f = $("#fil-messages");
            if (!f) return;
            f.innerHTML = r.messages.map((m) => '<div class="bulle-msg ' + (m.moi ? "moi" : "") + '"><span class="auteur">' + echapper(m.auteur) + "</span>" + echapper(m.texte || "") +
                (m.piece_jointe ? '<br><a href="' + API.urlFichier(m.piece_jointe) + '" target="_blank">📎 ' + echapper(m.piece_jointe.replace(/^[a-f0-9]{10}_/, "")) + "</a>" : "") + "<small>" + dateCourte(m.date) + " " + heure(m.date) + "</small></div>").join("");
            f.scrollTop = f.scrollHeight;
            $("#entete-conv").innerHTML = '<button class="btn btn-secondaire btn-petit" id="retour-liste" style="margin-right:8px">' + icone("retour") + "</button><b>" + echapper(r.parent) + "</b> <small class='aide'>· parent de " + echapper(r.eleve || "") + "</small>";
            $("#retour-liste").onclick = () => $("#msg").classList.remove("conv-ouverte");
        };
        $("#fil").innerHTML = '<div class="entete-conv" id="entete-conv"></div><div class="fil-messages" id="fil-messages">' + chargement() + '</div><form class="saisie-conv" id="f-rep"><label class="btn btn-secondaire btn-icone">' + icone("trombone") +
            '<input type="file" name="fichier" hidden accept="image/*,.pdf"></label><input type="text" class="entree" name="texte" placeholder="Répondre au parent…" autocomplete="off"><button class="btn btn-primaire" type="submit">' + icone("envoyer") + "</button></form>";
        await dessiner();
        chargerListe();
        $("#f-rep").onsubmit = async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            if (!String(fd.get("texte")).trim() && !e.target.fichier.files.length) return;
            try {
                await API.post("/api/admin/conversations/" + id + "/messages", fd);
                e.target.reset();
                dessiner();
            } catch (err) {
                toast(err.message, "erreur");
            }
        };
        clearInterval(cache.minuterieChat);
        cache.minuterieChat = setInterval(dessiner, 15000);
    };
    await chargerListe();
}

/* =====================================================================
   10. ANNONCES
   ===================================================================== */
async function page_annonces(zone) {
    const [a, classes] = await Promise.all([API.get("/api/admin/annonces"), listeClasses()]);
    const cibles = { ecole: "Toute l'école", classe: "Une classe", retard_paiement: "Parents en retard de paiement" };
    zone.innerHTML = '<div class="grille g-2-1"><div>' + ((a.annonces || []).map((x) => '<div class="carte" style="margin-bottom:14px"><div class="carte-titre"><h3>' + echapper(x.titre) + '</h3><span class="badge ' +
        (x.cible === "classe" ? "badge-bleu" : x.cible === "retard_paiement" ? "badge-rouge" : "badge-gris") + '">' + (x.cible === "classe" ? echapper(x.classe) : cibles[x.cible]) + "</span></div><p style='color:var(--texte-2)'>" + echapper(x.contenu) +
        "</p><small class='aide'>" + echapper(x.auteur || "") + " · " + dateCourte(x.date) + "</small></div>").join("") || '<div class="carte">' + videHtml("megaphone", "Aucune annonce.") + "</div>") + "</div>" +
        (peut(PEDAGOGIE) ? '<form class="carte" id="f-ann" style="align-self:start"><div class="carte-titre"><h3>Nouvelle annonce</h3></div><div class="champ"><label>Destinataires</label><select name="cible" id="cible">' +
            Object.entries(cibles).filter(([k]) => ROLE !== "enseignant" || k === "classe").map(([k, v]) => '<option value="' + k + '">' + v + "</option>").join("") + '</select></div><div class="champ" id="ch-classe"><label>Classe</label><select name="classe_id">' + optionsClasses(classes) + "</select></div>" +
            '<div class="champ"><label>Titre</label><input name="titre" placeholder="ex. Réunion des parents" required></div><div class="champ"><label>Message</label><textarea name="contenu" required></textarea></div>' +
            '<label style="display:flex;gap:8px;align-items:center;margin-bottom:14px;font-size:14px"><input type="checkbox" name="sms"> Envoyer aussi par SMS (parents sans internet)</label><button class="btn btn-primaire btn-bloc" type="submit">' + icone("envoyer") + " Publier l'annonce</button></form>" : "") + "</div>";
    const f = $("#f-ann");
    if (!f) return;
    const majCible = () => $("#ch-classe").classList.toggle("cache", f.cible.value !== "classe");
    f.cible.onchange = majCible;
    majCible();
    soumettre(f, async (v) => {
        const r = await API.post("/api/admin/annonces", { cible: v.cible, classe_id: v.cible === "classe" ? Number(v.classe_id) : null, titre: v.titre, contenu: v.contenu, sms: f.sms.checked });
        toast("Annonce publiée · " + (r.parents_notifies ?? 0) + " parent(s) notifié(s).", "succes");
        route();
    });
}

/* =====================================================================
   11. PERSONNEL
   ===================================================================== */
async function page_personnel(zone) {
    const p = await listePersonnel(true);
    $("#sous-titre-page").textContent = p.length + " membre(s)";
    const couleur = { admin: "badge-rouge", directeur_etudes: "badge-bleu", enseignant: "badge-vert", comptable: "badge-orange" };
    zone.innerHTML = (peut(["admin"]) ? '<div class="barre-outils"><span class="espace"></span><button class="btn btn-primaire" id="b-ajout">' + icone("plus") + " Ajouter un membre</button></div>" : "") +
        '<div class="carte" style="padding:6px 0"><div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Membre</th><th>Rôle</th><th>Fonction</th><th>Classes</th><th>Contact</th><th>Dernière connexion</th><th>Statut</th>' +
        (peut(["admin"]) ? "<th></th>" : "") + "</tr></thead><tbody>" +
        p.map((u) => '<tr><td><div class="cellule-eleve"><span class="avatar" style="background:' + couleurAvatar(u.id) + '">' + echapper(initiales(u.prenom, u.nom)) + "</span><div><b>" + echapper(u.prenom + " " + u.nom) + "</b></div></div></td>" +
            '<td><span class="badge ' + couleur[u.role] + '">' + u.role_libelle + "</span></td><td>" + echapper(u.fonction || "–") + '</td><td><small>' + echapper(u.classes || "–") + "</small></td><td><small>" + echapper(u.email || "") + "<br>" + echapper(u.telephone || "") +
            "</small></td><td>" + (u.derniere_connexion ? ilYa(u.derniere_connexion) : "Jamais") + '</td><td><span class="badge ' + (u.actif ? "badge-vert" : "badge-gris") + '">' + (u.actif ? "Actif" : "Désactivé") + "</span></td>" +
            (peut(["admin"]) ? '<td style="white-space:nowrap"><button class="btn btn-leger btn-petit" data-m="' + u.id + '">' + icone("crayon") + '</button> <button class="btn btn-secondaire btn-petit" data-r="' + u.id + '" title="Réinitialiser le mot de passe">' + icone("cadenas") + "</button></td>" : "") +
            "</tr>").join("") + "</tbody></table></div></div>";
    if (!peut(["admin"])) return;
    $("#b-ajout").onclick = () => formulaireMembre();
    $$("[data-m]", zone).forEach((b) => (b.onclick = () => formulaireMembre(p.find((u) => u.id === Number(b.dataset.m)))));
    $$("[data-r]", zone).forEach((b) => (b.onclick = async () => {
        if (!(await confirmer("Réinitialiser le mot de passe", "Un mot de passe provisoire sera créé pour ce membre."))) return;
        try {
            const r = await API.post("/api/admin/personnel/" + b.dataset.r + "/reinitialiser");
            ouvrirModale("Mot de passe provisoire", '<p>Communiquez ce mot de passe au membre (il pourra le changer dans Paramètres) :</p><div class="boite-code" style="margin-top:12px"><span class="code">' + echapper(r.mot_de_passe_provisoire || "Mwana@1234") + "</span></div>");
        } catch (err) {
            toast(err.message, "erreur");
        }
    }));
}

function formulaireMembre(u) {
    u = u || {};
    const m = ouvrirModale(u.id ? "Modifier le membre" : "Ajouter un membre du personnel",
        '<form id="f-m"><div class="ligne-2"><div class="champ"><label>Prénom</label><input name="prenom" value="' + echapper(u.prenom || "") + '" required></div><div class="champ"><label>Nom</label><input name="nom" value="' + echapper(u.nom || "") + '" required></div></div>' +
        (u.id ? "" : '<div class="champ"><label>E-mail professionnel</label><input name="email" type="email" required></div>') + '<div class="champ"><label>Téléphone</label><input name="telephone" value="' + echapper(u.telephone || "") + '"></div>' +
        '<div class="ligne-2"><div class="champ"><label>Rôle</label><select name="role">' + Object.entries(LIB_ROLES).filter(([k]) => k !== "super_admin").map(([k, v]) => '<option value="' + k + '" ' + (u.role === k ? "selected" : "") + ">" + v + "</option>").join("") +
        '</select></div><div class="champ"><label>Fonction</label><input name="fonction" value="' + echapper(u.fonction || "") + '" placeholder="ex. Titulaire 5e A"></div></div>' +
        (u.id ? '<label style="display:flex;gap:8px;align-items:center;margin-bottom:14px"><input type="checkbox" name="actif" ' + (u.actif ? "checked" : "") + "> Compte actif</label>" : '<p class="aide" style="margin-bottom:14px">Un mot de passe provisoire sera généré.</p>') +
        '<button class="btn btn-primaire btn-bloc" type="submit">Enregistrer</button></form>');
    soumettre($("#f-m", m), async (v) => {
        if (u.id) {
            v.actif = $("#f-m [name=actif]").checked;
            await API.put("/api/admin/personnel/" + u.id, v);
            fermerModale();
            toast("Membre modifié.", "succes");
        } else {
            const r = await API.post("/api/admin/personnel", v);
            ouvrirModale("Compte créé", "<p>Identifiant : <b>" + echapper(v.email) + '</b></p><p style="margin-top:8px">Mot de passe provisoire :</p><div class="boite-code" style="margin-top:8px"><span class="code">' + echapper(r.mot_de_passe_provisoire || "Mwana@1234") + "</span></div>");
        }
        cache.personnel = null;
        route();
    });
}

/* =====================================================================
   12. RAPPORTS
   ===================================================================== */
async function page_rapports(zone) {
    const peutPalmares = peut(PEDAGOGIE);
    const classes = peutPalmares ? await listeClasses() : [];
    const exports = [];
    if (peut(DIRECTION)) exports.push(["eleves", "Liste des élèves", "utilisateurs"]);
    if (peut(["admin", "directeur_etudes", "comptable"])) exports.push(["debiteurs", "Liste des débiteurs", "alerte"], ["paiements", "État des paiements", "carte"]);
    zone.innerHTML = (exports.length ? '<div class="grille g-3" style="margin-bottom:18px">' + exports.map((x) => '<div class="carte a-traiter" data-x="' + x[0] + '"><span class="ic c-bleu">' + icone(x[2]) + "</span><div><b>" + x[1] +
        "</b><small>Export Excel (CSV)</small></div>" + icone("telecharger") + "</div>").join("") + "</div>" : "") +
        (peutPalmares && classes.length ? '<div class="barre-outils"><select class="entree" id="r-classe">' + optionsClasses(classes) + '</select><span class="espace"></span><button class="btn btn-secondaire" id="exp-pal">' + icone("telecharger") +
            ' Exporter le palmarès</button></div><div class="grille g-2"><div class="carte"><div class="carte-titre"><h3>Palmarès</h3></div><div class="tableau-conteneur" id="palmares"></div></div><div class="carte"><div class="carte-titre"><h3>Statistiques par cours</h3></div><div id="stats-cours"></div></div></div>' : "");
    $$("[data-x]", zone).forEach((b) => (b.onclick = () => telecharger("/api/admin/rapports/export?type=" + b.dataset.x)));
    if (!(peutPalmares && classes.length)) return;
    const charger = async () => {
        const r = await API.get("/api/admin/rapports/palmares?classe_id=" + $("#r-classe").value);
        const reussites = r.eleves.filter((e) => e.mention === "Réussite").length;
        $("#sous-titre-page").textContent = $("#r-classe").selectedOptions[0].text + " · " + reussites + " réussite(s) sur " + r.eleves.length;
        $("#palmares").innerHTML = '<table class="tableau"><thead><tr><th>Place</th><th>Élève</th><th>%</th><th>Mention</th></tr></thead><tbody>' + r.eleves.map((e) => "<tr><td><b>" + (e.place ? (e.place <= 3 ? ["🥇", "🥈", "🥉"][e.place - 1] : e.place) : "–") +
            "</b></td><td>" + echapper(e.nom + " " + (e.post_nom || "") + " " + e.prenom) + "</td><td>" + badgePct(e.pourcentage) + "</td><td>" + badgeMention(e.mention) + "</td></tr>").join("") + "</tbody></table>";
        $("#stats-cours").innerHTML = graphiqueBarres(r.stats_cours.map((s) => ({ etiquette: s.cours, valeur: s.moyenne })), { hauteur: 240, largeur: window.innerWidth < 600 ? 360 : 600 }) +
            '<table class="tableau" style="margin-top:10px"><thead><tr><th>Cours</th><th>Moyenne</th><th>Taux de réussite</th></tr></thead><tbody>' + r.stats_cours.map((s) => "<tr><td>" + echapper(s.cours) + "</td><td>" + badgePct(s.moyenne) + "</td><td>" + pct(s.taux_reussite) + "</td></tr>").join("") + "</tbody></table>";
    };
    $("#r-classe").onchange = charger;
    $("#exp-pal").onclick = () => telecharger("/api/admin/rapports/export?type=palmares&classe_id=" + $("#r-classe").value);
    await charger();
}

/* =====================================================================
   13. PARAMÈTRES
   ===================================================================== */
async function page_parametres(zone) {
    zone.innerHTML = '<div class="onglets" id="ong"></div><div id="contenu-onglet"></div>';
    const liste = [["compte", "Mon compte"]];
    if (ROLE !== "super_admin") liste.unshift(["ecole", "Profil de l'école"]);
    if (peut(DIRECTION)) liste.push(["audit", "Journal d'audit"]);
    if (ROLE !== "super_admin") liste.push(["connexions", "Journal des connexions"]);
    const afficher = (o) => ({ ecole: ongletEcole, compte: ongletCompte, audit: ongletAudit, connexions: ongletConnexions })[o]($("#contenu-onglet"));
    onglets($("#ong"), liste, liste[0][0], afficher);
    afficher(liste[0][0]);
}

async function ongletEcole(z) {
    const e = (await API.get("/api/admin/ecole")).ecole;
    const ro = ROLE !== "admin" ? "disabled" : "";
    z.innerHTML = '<form class="carte" id="f-ecole" style="max-width:760px"><div class="carte-titre"><h3>' + echapper(e.nom) + '</h3><span class="badge badge-bleu">Code ' + echapper(e.code) + " · abonnement " + echapper(e.abonnement) + "</span></div>" +
        '<div class="champ"><label>Nom de l\'école</label><input name="nom" value="' + echapper(e.nom) + '" ' + ro + '></div><div class="ligne-2"><div class="champ"><label>Adresse</label><input name="adresse" value="' + echapper(e.adresse || "") + '" ' + ro +
        '></div><div class="champ"><label>Ville</label><input name="ville" value="' + echapper(e.ville || "") + '" ' + ro + '></div></div><div class="ligne-2"><div class="champ"><label>Téléphone</label><input name="telephone" value="' + echapper(e.telephone || "") + '" ' + ro +
        '></div><div class="champ"><label>E-mail</label><input name="email" value="' + echapper(e.email || "") + '" ' + ro + '></div></div><div class="ligne-2"><div class="champ"><label>Année scolaire</label><input name="annee_scolaire" value="' + echapper(e.annee_scolaire) + '" ' + ro +
        '></div><div class="champ"><label>Devise</label><select name="devise" ' + ro + '><option value="USD" ' + (e.devise === "USD" ? "selected" : "") + '>Dollar (USD)</option><option value="CDF" ' + (e.devise === "CDF" ? "selected" : "") + ">Franc congolais (CDF)</option></select></div></div>" +
        '<div class="carte-titre" style="margin-top:10px"><h3>Compte bancaire de l\'école</h3><small class="aide">affiché aux parents pour payer les frais</small></div>' +
        '<div class="ligne-2"><div class="champ"><label>Banque</label><input name="banque_nom" value="' + echapper(e.banque_nom || "") + '" placeholder="ex. Rawbank" ' + ro + '></div><div class="champ"><label>N° de compte</label><input name="banque_compte" value="' + echapper(e.banque_compte || "") + '" ' + ro +
        '></div></div><div class="champ"><label>Intitulé du compte</label><input name="banque_intitule" value="' + echapper(e.banque_intitule || "") + '" placeholder="ex. C.S. Les Bâtisseurs - Frais scolaires" ' + ro + "></div>" +
        (ro ? '<p class="aide">Seul l\'administrateur peut modifier ces informations.</p>' : '<button class="btn btn-primaire" type="submit">Enregistrer</button>') + "</form>";
    if (!ro) soumettre($("#f-ecole"), async (v) => {
        await API.put("/api/admin/ecole", v);
        toast("Profil de l'école mis à jour.", "succes");
        $("#nom-ecole").textContent = v.nom;
    });
}

async function ongletCompte(z) {
    z.innerHTML = '<div class="grille g-2" style="max-width:980px"><form class="carte" id="f-profil"><div class="carte-titre"><h3>Mon profil</h3><span class="badge badge-bleu">' + LIB_ROLES[ROLE] + "</span></div>" +
        '<div class="ligne-2"><div class="champ"><label>Prénom</label><input name="prenom" value="' + echapper(MOI.prenom) + '"></div><div class="champ"><label>Nom</label><input name="nom" value="' + echapper(MOI.nom) + '"></div></div>' +
        '<div class="champ"><label>E-mail</label><input name="email" value="' + echapper(MOI.email || "") + '"></div><div class="champ"><label>Téléphone</label><input name="telephone" value="' + echapper(MOI.telephone || "") + '"></div><button class="btn btn-primaire" type="submit">Enregistrer</button></form>' +
        '<form class="carte" id="f-mdp"><div class="carte-titre"><h3>Changer mon mot de passe</h3></div><div class="champ"><label>Mot de passe actuel</label><input type="password" name="ancien" required></div><div class="champ"><label>Nouveau mot de passe</label><input type="password" name="nouveau" placeholder="8 caractères, lettres et chiffres" required></div>' +
        '<button class="btn btn-primaire" type="submit">Modifier</button></form></div>';
    soumettre($("#f-profil"), async (v) => {
        const r = await API.put("/api/auth/profil", v);
        if (r.utilisateur) API.enregistrerSession({ jeton: API.jeton(), utilisateur: Object.assign({}, MOI, r.utilisateur) }, API.estDemo());
        toast("Profil mis à jour.", "succes");
    });
    soumettre($("#f-mdp"), async (v) => {
        await API.put("/api/auth/mot-de-passe", v);
        $("#f-mdp").reset();
        toast("Mot de passe modifié.", "succes");
    });
}

async function ongletAudit(z) {
    const j = (await API.get("/api/admin/journal-audit")).journal || [];
    z.innerHTML = '<div class="carte" style="padding:6px 0"><div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Cible</th><th>Avant</th><th>Après</th></tr></thead><tbody>' +
        j.map((x) => "<tr><td>" + dateCourte(x.date) + " " + heure(x.date) + "</td><td>" + echapper(x.utilisateur || "") + '</td><td><span class="badge badge-gris">' + echapper(x.action.replace(/_/g, " ")) + "</span></td><td>" + echapper(x.cible || "") +
            '</td><td class="rouge">' + echapper(x.ancienne_valeur ?? "") + '</td><td class="vert">' + echapper(x.nouvelle_valeur ?? "") + "</td></tr>").join("") + "</tbody></table></div></div>";
}

async function ongletConnexions(z) {
    const j = (await API.get("/api/admin/journal-connexions")).journal || [];
    z.innerHTML = '<div class="carte" style="padding:6px 0"><div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Date</th><th>Utilisateur</th><th>Identifiant</th><th>Adresse IP</th><th>Résultat</th></tr></thead><tbody>' +
        j.map((x) => "<tr><td>" + dateCourte(x.date) + " " + heure(x.date) + "</td><td>" + echapper(x.utilisateur || "") + "</td><td>" + echapper(x.identifiant) + "</td><td>" + echapper(x.ip || "") + '</td><td><span class="badge ' + (x.succes ? "badge-vert" : "badge-rouge") + '">' +
            (x.succes ? "Réussie" : "Échec") + "</span></td></tr>").join("") + "</tbody></table></div></div>";
}

/* =====================================================================
   14. SUPER-ADMIN : écoles abonnées
   ===================================================================== */
async function page_ecoles(zone) {
    const e = (await API.get("/api/admin/super/ecoles")).ecoles || [];
    zone.innerHTML = '<div class="barre-outils"><span class="espace"></span><button class="btn btn-primaire" id="b-ecole">' + icone("plus") + ' Nouvelle école</button></div><div class="carte" style="padding:6px 0"><div class="tableau-conteneur"><table class="tableau"><thead><tr><th>École</th><th>Code</th><th>Année</th><th>Élèves</th><th>Personnel</th><th>Abonnement</th></tr></thead><tbody>' +
        e.map((x) => "<tr><td><b>" + echapper(x.nom) + "</b><br><small class='aide'>" + echapper(x.adresse || "") + '</small></td><td><span class="code">' + echapper(x.code) + "</span></td><td>" + echapper(x.annee_scolaire) + "</td><td>" + x.eleves + "</td><td>" + x.personnel +
            '</td><td><span class="badge badge-bleu">' + echapper(x.abonnement) + "</span></td></tr>").join("") + "</tbody></table></div></div>";
    $("#b-ecole").onclick = () => {
        const m = ouvrirModale("Nouvelle école abonnée", '<form id="f-e"><div class="champ"><label>Nom</label><input name="nom" required></div><div class="ligne-2"><div class="champ"><label>Code (3 lettres)</label><input name="code" maxlength="10" required></div><div class="champ"><label>Année scolaire</label><input name="annee_scolaire" value="2026-2027" required></div></div>' +
            '<div class="champ"><label>Adresse</label><input name="adresse"></div><div class="champ"><label>E-mail de l\'administrateur</label><input name="admin_email" type="email" required></div><div class="champ"><label>Abonnement</label><select name="abonnement"><option value="pilote">Pilote (gratuit)</option><option value="standard">Standard</option><option value="premium">Premium</option></select></div>' +
            '<button class="btn btn-primaire btn-bloc" type="submit">Créer l\'école</button></form>');
        soumettre($("#f-e", m), async (v) => {
            const r = await API.post("/api/admin/super/ecoles", v);
            ouvrirModale("École créée", "<p>Compte administrateur : <b>" + echapper(v.admin_email) + '</b></p><div class="boite-code" style="margin-top:10px"><span class="code">' + echapper(r.mot_de_passe_provisoire || "Mwana@1234") + "</span></div>");
            route();
        });
    };
}

/* =====================================================================
   DÉMARRAGE
   ===================================================================== */
async function demarrer() {
    construireMenu();
    initialiserBarre();
    if (ROLE !== "super_admin") {
        try {
            const e = (await API.get("/api/admin/ecole")).ecole;
            $("#nom-ecole").textContent = e.nom;
        } catch (err) {}
        API.get("/api/admin/tableau-de-bord").then((d) => {
            cache.badges.rattachements = d.a_traiter.rattachements;
            cache.badges.discussion = d.a_traiter.messages_non_lus;
            majBadges();
        }).catch(() => {});
    } else {
        $("#nom-ecole").textContent = "Éditeur MwanaSchool";
    }
    chargerNotifications();
    setInterval(chargerNotifications, 60000);
    route();
}

demarrer();
