/* =====================================================================
   MwanaSchool — client de l'API (utilisé par l'espace Parents et l'espace École)
   Fichier : web/commun/js/api.js

   • Si la page est servie par le serveur Python (http://localhost:5000), l'API
     est appelée directement.
   • Si la page est ouverte avec Live Server (VS Code) ou en double-cliquant le
     fichier, on essaie http://localhost:5000. Si le serveur n'est pas lancé,
     on passe en MODE DÉMO : les écrans s'affichent avec des données d'exemple
     (fichier donnees-demo.js) et les actions sont simulées.
   ===================================================================== */

const API = (function () {
    const PORT_SERVEUR = 5000;
    const SERVI_PAR_PYTHON = location.protocol.startsWith("http") && String(location.port) === String(PORT_SERVEUR);
    const BASE = SERVI_PAR_PYTHON ? "" : "http://localhost:" + PORT_SERVEUR;

    let espace = "parent"; // "parent" ou "ecole" : chaque espace garde sa propre session

    function stockage(cle, valeur) {
        try {
            if (valeur === undefined) return localStorage.getItem(cle);
            if (valeur === null) localStorage.removeItem(cle);
            else localStorage.setItem(cle, valeur);
        } catch (e) {
            return null;
        }
    }

    function estDemo() {
        return stockage("mw_demo_" + espace) === "1";
    }

    function jeton() {
        return stockage("mw_jeton_" + espace);
    }

    function utilisateur() {
        try {
            return JSON.parse(stockage("mw_utilisateur_" + espace) || "null");
        } catch (e) {
            return null;
        }
    }

    function enregistrerSession(donnees, demo) {
        stockage("mw_jeton_" + espace, donnees.jeton);
        stockage("mw_utilisateur_" + espace, JSON.stringify(donnees.utilisateur));
        stockage("mw_demo_" + espace, demo ? "1" : null);
    }

    function deconnecter() {
        stockage("mw_jeton_" + espace, null);
        stockage("mw_utilisateur_" + espace, null);
        stockage("mw_demo_" + espace, null);
    }

    /* ---------- Données de démonstration ---------- */
    function reponseDemo(methode, chemin) {
        const D = window.DONNEES_DEMO || {};
        if (methode !== "GET") {
            return { ok: true, demo: true, message: "Mode démo : action simulée (lancez le serveur pour l'enregistrer)." };
        }
        if (D[chemin]) return JSON.parse(JSON.stringify(D[chemin]));
        const [base, query] = chemin.split("?");
        const cles = Object.keys(D).filter((k) => k.split("?")[0] === base);
        if (query) {
            const params = new URLSearchParams(query);
            const meilleure = cles.find((k) => {
                const p = new URLSearchParams(k.split("?")[1] || "");
                return [...params].every(([a, b]) => !p.has(a) || p.get(a) === b) && p.get("classe_id") === params.get("classe_id");
            });
            if (meilleure) return JSON.parse(JSON.stringify(D[meilleure]));
        }
        if (cles.length) return JSON.parse(JSON.stringify(D[cles[0]]));
        return { ok: true, demo: true };
    }

    function connexionDemo(corps) {
        const D = window.DONNEES_DEMO || {};
        const u = espace === "parent" ? D["UTILISATEUR parent"] : D["UTILISATEUR ecole"];
        return { ok: true, jeton: "demo", utilisateur: u || { prenom: "Démo", nom: "", role: espace === "parent" ? "parent" : "admin" } };
    }

    /* ---------- Appel principal ---------- */
    async function appel(methode, chemin, corps) {
        const estAuth = chemin.startsWith("/api/auth/") && chemin !== "/api/auth/moi" && methode === "POST";
        if (estDemo() && !estAuth) return reponseDemo(methode, chemin);

        const options = { method: methode, headers: {} };
        if (jeton() && jeton() !== "demo") options.headers.Authorization = "Bearer " + jeton();
        if (corps instanceof FormData) {
            options.body = corps;
        } else if (corps !== undefined) {
            options.headers["Content-Type"] = "application/json";
            options.body = JSON.stringify(corps);
        }

        let reponse;
        try {
            reponse = await fetch(BASE + chemin, options);
        } catch (e) {
            // Serveur injoignable : mode démo (uniquement hors serveur Python)
            if (!SERVI_PAR_PYTHON && window.DONNEES_DEMO) {
                if (chemin === "/api/auth/connexion" || chemin === "/api/auth/inscription") {
                    stockage("mw_demo_" + espace, "1");
                    return connexionDemo(corps);
                }
                if (chemin === "/api/auth/mot-de-passe-oublie") return { ok: true, message: "Mode démo : code 123456", code_dev: "123456" };
                if (chemin === "/api/auth/reinitialiser") return { ok: true, message: "Mode démo : mot de passe modifié." };
                stockage("mw_demo_" + espace, "1");
                return reponseDemo(methode, chemin);
            }
            throw new Error("Le serveur ne répond pas. Vérifiez qu'il est lancé (lancer.bat).");
        }
        let donnees = {};
        try {
            donnees = await reponse.json();
        } catch (e) {
            donnees = {};
        }
        if (reponse.status === 401 && !estAuth) {
            deconnecter();
            const vers = espace === "parent" ? "../" : "../";
            setTimeout(() => (location.href = vers), 1200);
        }
        if (!reponse.ok || donnees.ok === false) {
            throw new Error(donnees.erreur || "Erreur " + reponse.status);
        }
        return donnees;
    }

    /* Ouvre un PDF protégé (bulletin, reçu) dans un nouvel onglet */
    function ouvrirFichier(chemin) {
        if (estDemo()) {
            return false;
        }
        window.open(BASE + chemin + (chemin.includes("?") ? "&" : "?") + "jeton=" + encodeURIComponent(jeton()), "_blank");
        return true;
    }

    function urlFichier(nom) {
        return BASE + "/api/fichiers/" + encodeURIComponent(nom) + "?jeton=" + encodeURIComponent(jeton() || "");
    }

    return {
        BASE,
        definirEspace: (e) => (espace = e),
        estDemo,
        jeton,
        utilisateur,
        enregistrerSession,
        deconnecter,
        ouvrirFichier,
        urlFichier,
        get: (c) => appel("GET", c),
        post: (c, d) => appel("POST", c, d === undefined ? {} : d),
        put: (c, d) => appel("PUT", c, d),
        supprimer: (c) => appel("DELETE", c),
    };
})();
