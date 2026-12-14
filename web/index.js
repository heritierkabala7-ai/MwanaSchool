/* Page d'accueil MwanaSchool (web/index.js) : place les icônes communes */
$$("[data-i]").forEach((s) => (s.innerHTML = icone(s.dataset.i)));
