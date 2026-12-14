/* Espace École — connexion du personnel (web/ecole/index.js) */

API.definirEspace("ecole");
if (API.jeton()) location.replace("tableau-de-bord/");

$$("[data-icone]").forEach((b) => b.insertAdjacentHTML("afterbegin", icone(b.dataset.icone)));
activerYeux(document);

function normaliser(t) {
    t = (t || "").trim();
    if (t.includes("@")) return t.toLowerCase();
    return "+243" + t.replace(/\D/g, "").replace(/^243/, "").replace(/^0/, "");
}

$("#form-connexion").onsubmit = async (e) => {
    e.preventDefault();
    const v = valeursFormulaire(e.target);
    if (!v.identifiant || !v.mot_de_passe) return toast("Remplissez tous les champs.", "erreur");
    try {
        const r = await avecAttente(boutonEnvoi(e), () =>
            API.post("/api/auth/connexion", { identifiant: normaliser(v.identifiant), mot_de_passe: v.mot_de_passe, espace: "ecole" })
        );
        API.enregistrerSession(r, API.estDemo());
        location.replace("tableau-de-bord/");
    } catch (err) {
        toast(err.message, "erreur");
    }
};

$$(".liste-demo button").forEach((b) => (b.onclick = () => {
    const f = $("#form-connexion");
    f.identifiant.value = b.dataset.email;
    f.mot_de_passe.value = "Admin@2026";
    f.mot_de_passe.focus();
}));

/* Mot de passe oublié */
let identifiant = "";
$("#lien-oublie").onclick = (e) => {
    e.preventDefault();
    $("#vue-connexion").classList.add("cache");
    $("#vue-oublie").classList.remove("cache");
};
$("#retour").onclick = () => {
    $("#vue-oublie").classList.add("cache");
    $("#vue-connexion").classList.remove("cache");
    $("#form-oublie-1").classList.remove("cache");
    $("#form-oublie-2").classList.add("cache");
};
$("#form-oublie-1").onsubmit = async (e) => {
    e.preventDefault();
    identifiant = normaliser(e.target.identifiant.value);
    try {
        const r = await avecAttente(boutonEnvoi(e), () => API.post("/api/auth/mot-de-passe-oublie", { identifiant }));
        toast(r.code_dev ? "Mode développement : code " + r.code_dev : r.message);
        if (r.code_dev) $("#form-oublie-2").code.value = r.code_dev;
        e.target.classList.add("cache");
        $("#form-oublie-2").classList.remove("cache");
    } catch (err) {
        toast(err.message, "erreur");
    }
};
$("#form-oublie-2").onsubmit = async (e) => {
    e.preventDefault();
    const v = valeursFormulaire(e.target);
    try {
        const r = await avecAttente(boutonEnvoi(e), () => API.post("/api/auth/reinitialiser", { identifiant, code: v.code, nouveau_mot_de_passe: v.nouveau }));
        toast(r.message, "succes");
        $("#retour").click();
    } catch (err) {
        toast(err.message, "erreur");
    }
};
