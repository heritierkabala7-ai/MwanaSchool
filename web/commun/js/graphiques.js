/* =====================================================================
   MwanaSchool — graphiques SVG simples (sans bibliothèque externe)
   Fichier : web/commun/js/graphiques.js
   ===================================================================== */

/* Courbe : series = [{nom, couleur, valeurs:[nombre|null]}], etiquettes = ["1re P", ...] */
function graphiqueCourbe(etiquettes, series, options) {
    options = options || {};
    const L = options.largeur || 560, H = options.hauteur || 220, m = { h: 18, d: 16, b: 30, g: 36 };
    const max = options.max || 100, min = options.min || 0;
    const n = Math.max(etiquettes.length - 1, 1);
    const x = (i) => m.g + (i * (L - m.g - m.d)) / n;
    const y = (v) => H - m.b - ((v - min) * (H - m.h - m.b)) / (max - min);
    let svg = '<svg viewBox="0 0 ' + L + " " + H + '" class="graphique" role="img">';
    [0, 25, 50, 75, 100].forEach((g) => {
        const yy = y(min + ((max - min) * g) / 100);
        svg += '<line x1="' + m.g + '" x2="' + (L - m.d) + '" y1="' + yy + '" y2="' + yy + '" stroke="#EEF2F7"/>';
        svg += '<text x="' + (m.g - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#94A3B8">' + Math.round(min + ((max - min) * g) / 100) + "</text>";
    });
    if (options.seuil !== undefined) {
        const ys = y(options.seuil);
        svg += '<line x1="' + m.g + '" x2="' + (L - m.d) + '" y1="' + ys + '" y2="' + ys + '" stroke="#DC2626" stroke-dasharray="5 5" opacity=".5"/>';
    }
    etiquettes.forEach((e, i) => {
        svg += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11.5" fill="#64748B">' + echapper(e) + "</text>";
    });
    series.forEach((s, k) => {
        const pts = s.valeurs.map((v, i) => (v === null || v === undefined ? null : [x(i), y(v)])).filter(Boolean);
        if (!pts.length) return;
        const chemin = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
        if (k === 0 && pts.length > 1) {
            const aire = chemin + " L" + pts[pts.length - 1][0] + " " + (H - m.b) + " L" + pts[0][0] + " " + (H - m.b) + " Z";
            svg += '<defs><linearGradient id="deg' + k + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + s.couleur + '" stop-opacity=".22"/><stop offset="1" stop-color="' + s.couleur + '" stop-opacity="0"/></linearGradient></defs>';
            svg += '<path d="' + aire + '" fill="url(#deg' + k + ')"/>';
        }
        svg += '<path d="' + chemin + '" fill="none" stroke="' + s.couleur + '" stroke-width="' + (k === 0 ? 3 : 2) + '" ' + (s.pointille ? 'stroke-dasharray="6 5"' : "") + ' stroke-linecap="round" stroke-linejoin="round"/>';
        pts.forEach((p, i) => {
            svg += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (k === 0 ? 5 : 3.5) + '" fill="#fff" stroke="' + s.couleur + '" stroke-width="2.5"/>';
            if (k === 0) {
                const v = s.valeurs.filter((q) => q !== null && q !== undefined)[i];
                svg += '<text x="' + p[0] + '" y="' + (p[1] - 11) + '" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + s.couleur + '">' + String(v).replace(".", ",") + "</text>";
            }
        });
    });
    return svg + "</svg>";
}

/* Barres verticales : donnees = [{etiquette, valeur, couleur?}] (0 à 100) */
function graphiqueBarres(donnees, options) {
    options = options || {};
    const L = options.largeur || 600, H = options.hauteur || 230, m = { h: 22, b: 42, g: 10 };
    const n = donnees.length || 1;
    const pas = (L - 2 * m.g) / n;
    const larg = Math.min(46, pas * 0.6);
    const petit = L < 450; // écran de téléphone : on n'écrit que le premier mot sous chaque barre
    let svg = '<svg viewBox="0 0 ' + L + " " + H + '" class="graphique" role="img">';
    [25, 50, 75, 100].forEach((g) => {
        const yy = H - m.b - (g * (H - m.h - m.b)) / 100;
        svg += '<line x1="0" x2="' + L + '" y1="' + yy + '" y2="' + yy + '" stroke="#F1F5F9"/>';
    });
    donnees.forEach((d, i) => {
        const h = (Math.max(0, Math.min(100, d.valeur || 0)) * (H - m.h - m.b)) / 100;
        const xx = m.g + i * pas + (pas - larg) / 2;
        const yy = H - m.b - h;
        const c = d.couleur || (d.valeur >= 50 ? "#1E4FD8" : "#F59E0B");
        svg += '<rect x="' + xx + '" y="' + yy + '" width="' + larg + '" height="' + h + '" rx="7" fill="' + c + '"/>';
        svg += '<text x="' + (xx + larg / 2) + '" y="' + (yy - 6) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#0F172A">' + String(d.valeur ?? "–").replace(".", ",") + "%</text>";
        const lignes = String(d.etiquette).split(" ");
        const l1 = petit ? lignes[0] : lignes.slice(0, 2).join(" "), l2 = petit ? lignes.slice(1).join(" ") : lignes.slice(2).join(" ");
        svg += '<text x="' + (xx + larg / 2) + '" y="' + (H - 24) + '" text-anchor="middle" font-size="11" fill="#64748B">' + echapper(l1) + "</text>";
        if (l2) svg += '<text x="' + (xx + larg / 2) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="11" fill="#64748B">' + echapper(l2) + "</text>";
    });
    return svg + "</svg>";
}

/* Anneau de progression (0 à 100) */
function anneau(valeur, couleur, taille) {
    taille = taille || 86;
    const r = 34, c = 2 * Math.PI * r;
    const v = Math.max(0, Math.min(100, valeur || 0));
    return '<svg viewBox="0 0 86 86" width="' + taille + '" height="' + taille + '" class="anneau">' +
        '<circle cx="43" cy="43" r="' + r + '" fill="none" stroke="#EEF2F7" stroke-width="9"/>' +
        '<circle cx="43" cy="43" r="' + r + '" fill="none" stroke="' + (couleur || "#1E4FD8") + '" stroke-width="9" stroke-linecap="round" ' +
        'stroke-dasharray="' + ((v / 100) * c).toFixed(1) + " " + c.toFixed(1) + '" transform="rotate(-90 43 43)"/>' +
        '<text x="43" y="48" text-anchor="middle" font-size="16" font-weight="800" fill="#0F172A" font-family="Plus Jakarta Sans, Inter, sans-serif">' +
        (valeur === null || valeur === undefined ? "–" : Math.round(v) + "%") + "</text></svg>";
}
