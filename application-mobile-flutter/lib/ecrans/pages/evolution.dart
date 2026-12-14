import 'package:flutter/material.dart';

import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';
import '../../widgets/graphique.dart';

/// Moyenne, place et courbe d'évolution période par période.
class EcranEvolution extends StatelessWidget {
  const EcranEvolution({super.key});

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Moyenne et évolution',
      chemin: (id) => '/api/parent/enfants/$id/evolution',
      construire: (context, d, recharger, enfant) {
        final ev = Map<String, dynamic>.from(d['evolution'] as Map);
        final points = (ev['points'] as List).map((p) => Map<String, dynamic>.from(p as Map)).toList();
        final parCours = (ev['par_cours'] as List).map((p) => Map<String, dynamic>.from(p as Map)).toList();
        Widget stat(String titre, String valeur) => Expanded(
              child: Carte(
                child: Column(children: [
                  Text(titre, style: const TextStyle(fontSize: 12, color: Couleurs.texte3, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 4),
                  Text(valeur, textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                ]),
              ),
            );
        return ListView(padding: const EdgeInsets.all(16), children: [
          Row(children: [
            stat('Moyenne', pct(ev['pourcentage'])),
            const SizedBox(width: 10),
            stat('Place', ev['place'] != null ? '${ev['place']} / ${ev['effectif']}' : '–'),
          ]),
          const SizedBox(height: 10),
          Row(children: [
            stat('Meilleur cours', parCours.isNotEmpty ? parCours.first['cours'].toString() : '–'),
            const SizedBox(width: 10),
            stat('À renforcer', parCours.isNotEmpty ? parCours.last['cours'].toString() : '–'),
          ]),
          if (ev['alerte'] != null) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: Couleurs.rougePale, borderRadius: BorderRadius.circular(14)),
              child: Row(children: [
                const Icon(Icons.trending_down_rounded, color: Couleurs.rouge),
                const SizedBox(width: 10),
                Expanded(child: Text(ev['alerte'].toString(), style: const TextStyle(color: Color(0xFF991B1B)))),
              ]),
            ),
          ],
          const SizedBox(height: 14),
          Carte(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const TitreSection('Évolution par période'),
              Row(children: [
                _legende(Couleurs.bleu, enfant['prenom'].toString()),
                const SizedBox(width: 16),
                _legende(const Color(0xFF94A3B8), 'Moyenne de la classe'),
              ]),
              const SizedBox(height: 10),
              points.isEmpty
                  ? const EtatVide(icone: Icons.show_chart, texte: 'Aucune période publiée.')
                  : GraphiqueCourbe(
                      etiquettes: points.map((p) => p['libelle'].toString()).toList(),
                      eleve: points.map((p) => nombre(p['eleve'])).toList(),
                      classe: points.map((p) => nombre(p['classe'])).toList(),
                    ),
            ]),
          ),
          const SizedBox(height: 14),
          Carte(
            child: Column(children: [
              const TitreSection('Résultats par cours'),
              for (final c in parCours)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Row(children: [
                    SizedBox(width: 110, child: Text(c['cours'].toString(), style: const TextStyle(fontSize: 13.5))),
                    Expanded(
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(99),
                        child: LinearProgressIndicator(
                          value: ((nombre(c['pourcentage']) ?? 0) / 100).clamp(0.0, 1.0),
                          minHeight: 8,
                          backgroundColor: const Color(0xFFEEF2F7),
                          color: (nombre(c['pourcentage']) ?? 0) < 50 ? Couleurs.rouge : ((nombre(c['pourcentage']) ?? 0) < 60 ? Couleurs.orange : Couleurs.bleu),
                        ),
                      ),
                    ),
                    SizedBox(width: 58, child: Text(pct(c['pourcentage']), textAlign: TextAlign.right, style: const TextStyle(fontWeight: FontWeight.w700))),
                  ]),
                ),
            ]),
          ),
        ]);
      },
    );
  }

  Widget _legende(Color c, String t) => Row(children: [
        Container(width: 14, height: 4, decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(2))),
        const SizedBox(width: 6),
        Text(t, style: const TextStyle(fontSize: 12.5, color: Couleurs.texte2)),
      ]);
}
