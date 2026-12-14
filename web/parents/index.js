/* Espace Parents — connexion, inscription, mot de passe oublié (web/parents/index.js) */

API.definirEspace("parent");

// Déjà connecté ? On va directement dans l'espace des enfants
if (API.jeton()) location.replace("espace/");

/* ---------- Icônes dans les champs ---------- */
$$("[data-icone]").forEach((b) => b.insertAdjacentHTML("afterbegin", icone(b.dataset.icone)));
activerYeux(document);

const modes = $("#mode-connexion").children;
modes[0].innerHTML = icone("mail") + " E-mail";
modes[1].innerHTML = icone("telephone") + " Téléphone";

/* ---------- Choix e-mail / téléphone pour la connexion ---------- */
let mode = "email";

function appliquerMode(m) {
    mode = m;
    $$("#mode-connexion button").forEach((b) => b.classList.toggle("actif", b.dataset.mode === m));
    const boite = $("#boite-identifiant");
    const input = $("#identifiant");
    boite.querySelectorAll("svg, .prefixe").forEach((x) => x.remove());
    boite.classList.toggle("telephone-cd", m === "telephone");
    if (m === "email") {
        $("#label-identifiant").textContent = "Adresse e-mail";
        input.type = "email";
        input.inputMode = "email";
        input.placeholder = "exemple@gmail.com";
        boite.insertAdjacentHTML("afterbegin", icone("mail"));
    } else {
        $("#label-identifiant").textContent = "Numéro de téléphone";
        input.type = "tel";
        input.inputMode = "numeric";
        input.placeholder = "81 000 0001";
        boite.insertAdjacentHTML("afterbegin", icone("telephone") + '<span class="prefixe">+243</span>');
    }
    input.value = "";
    input.focus();
}

$$("#mode-connexion button").forEach((b) => (b.onclick = () => appliquerMode(b.dataset.mode)));
appliquerMode("email");

/* ---------- Navigation entre les vues ---------- */
const TEXTES = {
    connexion: ["Bon retour !", "Connectez-vous pour suivre vos enfants."],
    inscription: ["Créer un compte parent", "Gratuit · en moins d'une minute."],
    oublie: ["Mot de passe oublié", "Récupérez l'accès à votre compte."],
};

function afficher(vue) {
    $("#form-connexion").classList.toggle("cache", vue !== "connexion");
    $("#form-inscription").classList.toggle("cache", vue !== "inscription");
    $("#vue-oublie").classList.toggle("cache", vue !== "oublie");
    $("#onglets").classList.toggle("cache", vue === "oublie");
    $$("#onglets button").forEach((b) => b.classList.toggle("actif", b.dataset.vue === vue));
    $("#titre").textContent = TEXTES[vue][0];
    $("#sous-titre").textContent = TEXTES[vue][1];
    if (vue === "oublie") etapeOublie(1);
}

$$("#onglets button").forEach((b) => (b.onclick = () => afficher(b.dataset.vue)));
$("#lien-oublie").onclick = (e) => {
    e.preventDefault();
    afficher("oublie");
};
$("#retour-connexion").onclick = () => afficher("connexion");
$("#retour-connexion-2").onclick = () => afficher("connexion");
if (location.hash === "#inscription") afficher("inscription");
if (location.hash === "#oublie") afficher("oublie");

/* ---------- Connexion ---------- */
$("#form-connexion").onsubmit = async (e) => {
    e.preventDefault();
    let identifiant = $("#identifiant").value.trim();
    const mdp = $("#mdp").value;
    if (!identifiant || !mdp) return toast("Remplissez tous les champs.", "erreur");
    if (mode === "telephone") identifiant = "+243" + identifiant.replace(/\D/g, "").replace(/^0/, "").replace(/^243/, "");
    const bouton = boutonEnvoi(e) || $("#form-connexion button[type=submit]");
    try {
        const r = await avecAttente(bouton, () => API.post("/api/auth/connexion", { identifiant, mot_de_passe: mdp, espace: "parent" }));
        API.enregistrerSession(r, API.estDemo());
        toast("Bienvenue " + r.utilisateur.prenom + " !", "succes");
        setTimeout(() => location.replace("espace/"), 400);
    } catch (err) {
        toast(err.message, "erreur");
    }
};

/* ---------- Inscription ---------- */
function forceMotDePasse(m) {
    let s = 0;
    if (m.length >= 8) s++;
    if (/[A-Z]/.test(m) && /[a-z]/.test(m)) s++;
    if (/\d/.test(m)) s++;
    if (/[^A-Za-z0-9]/.test(m) || m.length >= 12) s++;
    return s;
}

$("#mdp-inscription").oninput = (e) => {
    const s = forceMotDePasse(e.target.value);
    const couleurs = ["#DC2626", "#F59E0B", "#3B82F6", "#16A34A"];
    $$(".force span").forEach((b, i) => (b.style.background = i < s ? couleurs[s - 1] : ""));
    $("#aide-force").textContent = ["Lettres et chiffres, 8 caractères minimum.", "Faible", "Moyen", "Bon", "Excellent"][s];
};

$("#form-inscription").onsubmit = async (e) => {
    e.preventDefault();
    const v = valeursFormulaire(e.target);
    if (!v.prenom || !v.nom) return toast("Le prénom et le nom sont obligatoires.", "erreur");
    if (!v.email && !v.telephone) return toast("Indiquez un e-mail ou un numéro de téléphone.", "erreur");
    if (v.mot_de_passe.length < 8 || !/\d/.test(v.mot_de_passe) || !/[A-Za-z]/.test(v.mot_de_passe))
        return toast("Mot de passe : 8 caractères minimum, avec lettres et chiffres.", "erreur");
    if (v.mot_de_passe !== v.confirmation) return toast("Les deux mots de passe ne sont pas identiques.", "erreur");
    if (!e.target.conditions.checked) return toast("Veuillez accepter les conditions.", "erreur");
    const tel = v.telephone ? "+243" + v.telephone.replace(/\D/g, "").replace(/^0/, "").replace(/^243/, "") : "";
    try {
        const r = await avecAttente(boutonEnvoi(e), () =>
            API.post("/api/auth/inscription", { prenom: v.prenom, nom: v.nom, email: v.email, telephone: tel, mot_de_passe: v.mot_de_passe })
        );
        API.enregistrerSession(r, API.estDemo());
        toast("Compte créé ! Ajoutez maintenant votre premier enfant.", "succes");
        setTimeout(() => location.replace("espace/#ajouter"), 600);
    } catch (err) {
        toast(err.message, "erreur");
    }
};

/* ---------- Mot de passe oublié (3 étapes) ---------- */
let identifiantOublie = "";

function etapeOublie(n) {
    $("#form-oublie-1").classList.toggle("cache", n !== 1);
    $("#form-oublie-2").classList.toggle("cache", n !== 2);
    $("#oublie-3").classList.toggle("cache", n !== 3);
    $("#retour-connexion").classList.toggle("cache", n === 3);
    $$(".etapes span").forEach((s, i) => s.classList.toggle("on", i < n));
}

function normaliserIdentifiant(t) {
    t = t.trim();
    if (t.includes("@")) return t.toLowerCase();
    const chiffres = t.replace(/\D/g, "");
    return "+243" + chiffres.replace(/^243/, "").replace(/^0/, "");
}

async function demanderCode(bouton) {
    const r = await avecAttente(bouton, () => API.post("/api/auth/mot-de-passe-oublie", { identifiant: identifiantOublie }));
    $("#explication-code").innerHTML = "Un code a été envoyé à <b>" + echapper(identifiantOublie) + "</b>. Il expire dans 15 minutes.";
    if (r.code_dev) {
        toast("Mode développement : votre code est " + r.code_dev);
        $$("#code-otp input").forEach((c, i) => (c.value = r.code_dev[i]));
    }
}

$("#form-oublie-1").onsubmit = async (e) => {
    e.preventDefault();
    const v = e.target.identifiant.value;
    if (!v.trim()) return toast("Saisissez votre e-mail ou téléphone.", "erreur");
    identifiantOublie = normaliserIdentifiant(v);
    try {
        await demanderCode(boutonEnvoi(e));
        etapeOublie(2);
    } catch (err) {
        toast(err.message, "erreur");
    }
};

$("#renvoyer").onclick = async (e) => {
    try {
        await demanderCode(e.currentTarget);
        toast("Nouveau code envoyé.", "succes");
    } catch (err) {
        toast(err.message, "erreur");
    }
};

// Cases du code : passage automatique à la case suivante, collage du code complet
const cases = $$("#code-otp input");
cases.forEach((c, i) => {
    c.oninput = () => {
        c.value = c.value.replace(/\D/g, "");
        if (c.value && cases[i + 1]) cases[i + 1].focus();
    };
    c.onkeydown = (e) => {
        if (e.key === "Backspace" && !c.value && cases[i - 1]) cases[i - 1].focus();
    };
    c.onpaste = (e) => {
        const t = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
        if (t.length) {
            e.preventDefault();
            cases.forEach((x, j) => (x.value = t[j] || ""));
        }
    };
});

$("#form-oublie-2").onsubmit = async (e) => {
    e.preventDefault();
    const code = cases.map((c) => c.value).join("");
    const v = valeursFormulaire(e.target);
    if (code.length !== 6) return toast("Le code contient 6 chiffres.", "erreur");
    if (v.nouveau.length < 8 || !/\d/.test(v.nouveau)) return toast("Mot de passe : 8 caractères minimum, avec des chiffres.", "erreur");
    if (v.nouveau !== v.confirmation) return toast("Les mots de passe ne correspondent pas.", "erreur");
    try {
        await avecAttente(boutonEnvoi(e), () =>
            API.post("/api/auth/reinitialiser", { identifiant: identifiantOublie, code, nouveau_mot_de_passe: v.nouveau })
        );
        etapeOublie(3);
    } catch (err) {
        toast(err.message, "erreur");
    }
};
