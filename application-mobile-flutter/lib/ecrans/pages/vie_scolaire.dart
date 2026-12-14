import 'package:flutter/material.dart';

import '../../services/api.dart';
import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';

List<Map<String, dynamic>> _liste(dynamic v) => (v as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();

Widget _blocDate(dynamic date, {bool passe = false}) {
  final d = versDate(date) ?? DateTime.now();
  return Container(
    width: 52,
    padding: const EdgeInsets.symmetric(vertical: 6),
    decoration: BoxDecoration(color: passe ? const Color(0xFFF1F5F9) : Couleurs.bleuPale, borderRadius: BorderRadius.circular(12)),
    child: Column(children: [
      Text('${d.day}', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: passe ? Couleurs.texte3 : Couleurs.bleu)),
      Text(moisCourts[d.month - 1].toUpperCase(), style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: passe ? Couleurs.texte3 : Couleurs.bleu)),
    ]),
  );
}

/* ---------------------------------------------------------------- Présences */
class EcranPresences extends StatelessWidget {
  const EcranPresences({super.key});

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Présences',
      chemin: (id) => '/api/parent/enfants/$id/conduite',
      construire: (context, d, recharger, enfant) {
        final p = Map<String, dynamic>.from(d['presences'] as Map);
        final jours = (p['jours'] as num?)?.toInt() ?? 0;
        final abs = (p['absences'] as num?)?.toInt() ?? 0;
        final ret = (p['retards'] as num?)?.toInt() ?? 0;
        final evts = _liste(p['evenements']);
        Widget stat(String t, String v, Color c) => Expanded(
              child: Carte(
                child: Column(children: [
                  Text(t, style: const TextStyle(fontSize: 12, color: Couleurs.texte3, fontWeight: FontWeight.w600)),
                  Text(v, style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: c)),
                ]),
              ),
            );
        return ListView(padding: const EdgeInsets.all(16), children: [
          Carte(
            child: Row(children: [
              Anneau(valeur: nombre(p['taux']), couleur: (nombre(p['taux']) ?? 0) >= 90 ? Couleurs.vert : Couleurs.orange),
              const SizedBox(width: 16),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('Taux de présence (3 derniers mois)', style: TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
                  Text(pct(p['taux']), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
                  Text("$jours jours d'école enregistrés", style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
                ]),
              ),
            ]),
          ),
          const SizedBox(height: 10),
          Row(children: [
            stat('Présences', '${jours - abs - ret}', Couleurs.vert),
            const SizedBox(width: 8),
            stat('Absences', '$abs', Couleurs.rouge),
            const SizedBox(width: 8),
            stat('Retards', '$ret', const Color(0xFFB45309)),
          ]),
          const SizedBox(height: 14),
          Carte(
            child: Column(children: [
              const TitreSection('Absences et retards'),
              if (evts.isEmpty) const EtatVide(icone: Icons.verified_outlined, texte: 'Aucune absence ni retard. Bravo !'),
              for (final e in evts)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: IconeRonde(e['statut'] == 'absent' ? Icons.close_rounded : Icons.schedule_rounded,
                      couleur: e['statut'] == 'absent' ? const Color(0xFFDB2777) : Couleurs.orange, taille: 40),
                  title: Text(e['statut'] == 'absent' ? 'Absence' : 'Retard', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text((e['motif'] ?? 'Sans motif').toString()),
                  trailing: Text(dateCourte(e['date']), style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
                ),
            ]),
          ),
          const SizedBox(height: 10),
          const Text("Vous êtes prévenu le jour même par notification (et par SMS en cas d'absence).", style: TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
        ]);
      },
    );
  }
}

/* ---------------------------------------------------------------- Conduite */
class EcranConduite extends StatelessWidget {
  const EcranConduite({super.key});

  static const _periodes = {'P1': '1re période', 'P2': '2e période', 'P3': '3e période', 'P4': '4e période'};
  static const _types = {'felicitation': 'Félicitations', 'remarque': 'Remarque', 'sanction': 'Sanction'};

  Widget _pastille(String code, String libelle) {
    switch (code) {
      case 'elite':
      case 'tres_bien':
        return Pastille.verte(libelle);
      case 'bien':
        return Pastille(libelle);
      case 'assez_bien':
        return Pastille.orange(libelle);
      default:
        return Pastille.rouge(libelle);
    }
  }

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Conduite',
      chemin: (id) => '/api/parent/enfants/$id/conduite',
      construire: (context, d, recharger, enfant) {
        final apps = _liste(d['appreciations']);
        final histo = _liste(d['historique']);
        return ListView(padding: const EdgeInsets.all(16), children: [
          Carte(
            child: Column(children: [
              const TitreSection('Appréciation par période'),
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 8,
                crossAxisSpacing: 8,
                childAspectRatio: 2.1,
                children: [
                  for (final p in _periodes.entries)
                    Container(
                      decoration: BoxDecoration(color: const Color(0xFFF8FAFC), borderRadius: BorderRadius.circular(14)),
                      alignment: Alignment.center,
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        Text(p.value, style: const TextStyle(fontSize: 12, color: Couleurs.texte3, fontWeight: FontWeight.w600)),
                        const SizedBox(height: 6),
                        Builder(builder: (_) {
                          final a = apps.where((x) => x['periode'] == p.key).toList();
                          if (a.isEmpty) return const Text('À venir', style: TextStyle(color: Couleurs.texte3, fontWeight: FontWeight.w700));
                          return _pastille(a.first['appreciation'].toString(), a.first['libelle'].toString());
                        }),
                      ]),
                    ),
                ],
              ),
            ]),
          ),
          const SizedBox(height: 14),
          Carte(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const TitreSection('Historique'),
              if (histo.isEmpty) const EtatVide(icone: Icons.shield_outlined, texte: 'Aucune remarque pour le moment.'),
              for (final h in histo)
                Padding(
                  padding: const EdgeInsets.only(bottom: 14),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Container(
                      margin: const EdgeInsets.only(top: 4, right: 12),
                      width: 12,
                      height: 12,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: h['type'] == 'felicitation' ? Couleurs.vert : (h['type'] == 'sanction' ? Couleurs.rouge : Couleurs.orange),
                      ),
                    ),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(_types[h['type']] ?? '', style: const TextStyle(fontWeight: FontWeight.w700)),
                        Text(h['texte'].toString()),
                        Text('${dateCourte(h['date'])} · ${h['auteur'] ?? 'École'}', style: const TextStyle(fontSize: 12, color: Couleurs.texte3)),
                      ]),
                    ),
                  ]),
                ),
            ]),
          ),
        ]);
      },
    );
  }
}

/* ---------------------------------------------------------------- Emploi du temps */
class EcranHoraires extends StatelessWidget {
  const EcranHoraires({super.key});

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Emploi du temps',
      chemin: (id) => '/api/parent/enfants/$id/horaire',
      construire: (context, d, recharger, enfant) {
        final semaine = _liste(d['semaine']);
        if (semaine.isEmpty) {
          return ListView(children: const [EtatVide(icone: Icons.calendar_month_outlined, texte: "L'emploi du temps n'est pas encore disponible.")]);
        }
        final aujourdhui = DateTime.now().weekday;
        final index = semaine.indexWhere((j) => j['numero'] == aujourdhui);
        return DefaultTabController(
          length: semaine.length,
          initialIndex: index < 0 ? 0 : index,
          child: Column(children: [
            Material(
              color: Colors.white,
              child: TabBar(
                isScrollable: true,
                tabAlignment: TabAlignment.start,
                tabs: [for (final j in semaine) Tab(text: j['jour'].toString())],
              ),
            ),
            Expanded(
              child: TabBarView(children: [
                for (final j in semaine)
                  ListView(padding: const EdgeInsets.all(16), children: [
                    for (final c in _liste(j['cours']))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Carte(
                          child: Row(children: [
                            SizedBox(
                              width: 64,
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(c['heure_debut'].toString(), style: const TextStyle(fontWeight: FontWeight.w800, color: Couleurs.bleu)),
                                Text(c['heure_fin'].toString(), style: const TextStyle(fontSize: 12, color: Couleurs.texte3)),
                              ]),
                            ),
                            Expanded(child: Text(c['cours'].toString(), style: const TextStyle(fontWeight: FontWeight.w700))),
                          ]),
                        ),
                      ),
                  ]),
              ]),
            ),
          ]),
        );
      },
    );
  }
}

/* ---------------------------------------------------------------- Devoirs */
class EcranDevoirs extends StatelessWidget {
  const EcranDevoirs({super.key});

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Devoirs',
      chemin: (id) => '/api/parent/enfants/$id/devoirs',
      construire: (context, d, recharger, enfant) {
        final devoirs = _liste(d['devoirs']);
        if (devoirs.isEmpty) return ListView(children: const [EtatVide(icone: Icons.edit_note_rounded, texte: 'Aucun devoir à faire.')]);
        return ListView(padding: const EdgeInsets.all(16), children: [
          for (final x in devoirs)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Carte(
                child: Row(children: [
                  _blocDate(x['date_remise'], passe: joursAvant(x['date_remise']) < 0),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(x['titre'].toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text('${x['cours'] ?? ''}${x['description'] != null ? ' · ${x['description']}' : ''}', style: const TextStyle(fontSize: 12.5, color: Couleurs.texte2)),
                    ]),
                  ),
                  Builder(builder: (_) {
                    final j = joursAvant(x['date_remise']);
                    if (j < 0) return const Pastille.grise('Passé');
                    if (j == 0) return const Pastille.rouge("Aujourd'hui");
                    if (j == 1) return const Pastille.orange('Demain');
                    return Pastille('Dans $j j');
                  }),
                ]),
              ),
            ),
        ]);
      },
    );
  }
}

/* ---------------------------------------------------------------- Calendrier */
class EcranCalendrier extends StatelessWidget {
  const EcranCalendrier({super.key});

  static const _types = {'periode': 'Période', 'examen': 'Examens', 'conge': 'Congé', 'echeance': 'Paiement', 'reunion': 'Réunion', 'autre': 'Activité'};

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Calendrier scolaire',
      chemin: (id) => '/api/parent/enfants/$id/calendrier',
      construire: (context, d, recharger, enfant) {
        final evts = _liste(d['evenements']);
        if (evts.isEmpty) return ListView(children: const [EtatVide(icone: Icons.event_note_outlined, texte: 'Aucune date pour le moment.')]);
        final enfants = <Widget>[];
        var mois = '';
        for (final e in evts) {
          final dt = versDate(e['date_debut']) ?? DateTime.now();
          final m = '${moisLongs[dt.month - 1]} ${dt.year}'.toUpperCase();
          if (m != mois) {
            mois = m;
            enfants.add(Padding(
              padding: const EdgeInsets.fromLTRB(4, 14, 0, 8),
              child: Text(m, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: Couleurs.texte3, letterSpacing: .6)),
            ));
          }
          final passe = joursAvant(e['date_fin'] ?? e['date_debut']) < 0;
          enfants.add(Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Opacity(
              opacity: passe ? .55 : 1,
              child: Carte(
                child: Row(children: [
                  _blocDate(e['date_debut'], passe: passe),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(e['titre'].toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text(e['date_fin'] != null ? 'Du ${dateCourte(e['date_debut'])} au ${dateCourte(e['date_fin'])}' : dateCourte(e['date_debut']),
                          style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
                    ]),
                  ),
                  e['type'] == 'examen'
                      ? Pastille.rouge(_types['examen']!)
                      : (e['type'] == 'conge' ? Pastille.verte(_types['conge']!) : (e['type'] == 'echeance' ? Pastille.orange(_types['echeance']!) : Pastille(_types[e['type']] ?? ''))),
                ]),
              ),
            ),
          ));
        }
        return ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 16), children: enfants);
      },
    );
  }
}

/* ---------------------------------------------------------------- Annonces */
class EcranAnnonces extends StatelessWidget {
  const EcranAnnonces({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: barreHaut("Annonces de l'école"),
      body: Chargeur(
        charger: () => Api.instance.get('/api/parent/annonces'),
        construire: (context, d, recharger) {
          final a = _liste(d['annonces']);
          if (a.isEmpty) return ListView(children: const [EtatVide(icone: Icons.campaign_outlined, texte: 'Aucune annonce pour le moment.')]);
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: a.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (c, i) {
              final x = a[i];
              final cible = x['cible'] == 'classe' ? (x['classe'] ?? 'Classe').toString() : (x['cible'] == 'retard_paiement' ? 'Paiement' : "Toute l'école");
              return Carte(
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const IconeRonde(Icons.campaign_outlined, couleur: Color(0xFFEA580C)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text(x['titre'].toString(), style: const TextStyle(fontWeight: FontWeight.w700))),
                        Pastille.grise(cible),
                      ]),
                      const SizedBox(height: 6),
                      Text(x['contenu'].toString(), style: const TextStyle(color: Couleurs.texte2)),
                      const SizedBox(height: 6),
                      Text('${x['ecole']} · ${dateCourte(x['date'])}', style: const TextStyle(fontSize: 12, color: Couleurs.texte3)),
                    ]),
                  ),
                ]),
              );
            },
          );
        },
      ),
    );
  }
}
