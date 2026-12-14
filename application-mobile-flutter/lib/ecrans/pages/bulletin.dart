import 'package:flutter/material.dart';

import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';

/// Bulletin : 1re P, 2e P, Ex. 1, Total S1 ; 3e P, 4e P, Ex. 2, Total S2 ; TG.
class EcranBulletin extends StatelessWidget {
  const EcranBulletin({super.key});

  static const _colonnes = ['P1', 'P2', 'EX1', 'S1', 'P3', 'P4', 'EX2', 'S2'];
  static const _libelles = {'P1': '1re P', 'P2': '2e P', 'EX1': 'Ex. 1', 'S1': 'Tot. S1', 'P3': '3e P', 'P4': '4e P', 'EX2': 'Ex. 2', 'S2': 'Tot. S2'};

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Bulletin',
      chemin: (id) => '/api/parent/enfants/$id/bulletin',
      actions: (c, id) => [
        IconButton(tooltip: 'Télécharger le PDF', icon: const Icon(Icons.picture_as_pdf_outlined), onPressed: () => ouvrirPdf(c, '/api/parent/enfants/$id/bulletin.pdf')),
      ],
      construire: (context, d, recharger, enfant) {
        final b = Map<String, dynamic>.from(d['bulletin'] as Map);
        final lignes = (b['lignes'] as List).map((l) => Map<String, dynamic>.from(l as Map)).toList();
        final totaux = Map<String, dynamic>.from(b['totaux'] as Map);
        final maxima = Map<String, dynamic>.from(b['maxima'] as Map);
        final pcts = Map<String, dynamic>.from(b['pourcentages'] as Map);
        final periodes = (b['periodes'] as List).map((p) => Map<String, dynamic>.from(p as Map)).toList();
        final mention = (b['mention'] ?? '').toString();
        final couleurMention = mention == 'Réussite' ? Couleurs.vert : (mention == 'Ajourné' ? const Color(0xFFB45309) : Couleurs.rouge);

        DataCell cellule(Map<String, dynamic> l, String p) {
          final notes = Map<String, dynamic>.from(l['notes'] as Map);
          if (p == 'S1' || p == 'S2') {
            return DataCell(Text(note(l[p]), style: const TextStyle(fontWeight: FontWeight.w800, color: Couleurs.bleu)));
          }
          final echec = notes['${p}_echec'] == true;
          return DataCell(Text(note(notes[p]), style: TextStyle(color: echec ? Couleurs.rouge : Couleurs.texte, fontWeight: echec ? FontWeight.w700 : FontWeight.w400)));
        }

        return ListView(padding: const EdgeInsets.all(16), children: [
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: const LinearGradient(colors: [Couleurs.bleu, Couleurs.bleuClair]),
              borderRadius: BorderRadius.circular(20),
              boxShadow: const [BoxShadow(color: Color(0x4D1E4FD8), blurRadius: 22, offset: Offset(0, 10))],
            ),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text("Total sur l'année · ${(b['eleve'] as Map)['annee_scolaire']}", style: const TextStyle(color: Color(0xFFDBE5FF), fontSize: 12.5)),
                  Text(pct(b['pourcentage']), style: const TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w800)),
                  Text('${note(totaux['TG'])} / ${note(maxima['TG'])} · place ${b['place'] ?? '–'} sur ${b['effectif']}',
                      style: const TextStyle(color: Color(0xFFDBE5FF), fontSize: 12.5)),
                ]),
              ),
              if (mention.isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(99)),
                  child: Text(mention, style: TextStyle(color: couleurMention, fontWeight: FontWeight.w700)),
                ),
            ]),
          ),
          const SizedBox(height: 14),
          GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: 1.9,
            children: [
              for (final p in periodes)
                Carte(
                  padding: const EdgeInsets.all(8),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(p['libelle'].toString(), style: const TextStyle(fontSize: 11.5, color: Couleurs.texte3, fontWeight: FontWeight.w600)),
                    Text(p['publiee'] == true && pcts[p['code']] != null ? pct(pcts[p['code']]) : '—',
                        style: TextStyle(fontWeight: FontWeight.w800, color: p['publiee'] == true ? Couleurs.texte : Couleurs.texte3)),
                  ]),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Carte(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: DataTable(
                columnSpacing: 18,
                horizontalMargin: 14,
                headingTextStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Couleurs.texte3),
                columns: [
                  const DataColumn(label: Text('Cours')),
                  for (final c in _colonnes) DataColumn(label: Text(_libelles[c]!), numeric: true),
                  const DataColumn(label: Text('TG'), numeric: true),
                ],
                rows: [
                  for (final l in lignes)
                    DataRow(cells: [
                      DataCell(Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(l['cours'].toString(), style: const TextStyle(fontWeight: FontWeight.w600)),
                        Text('Max ${note(l['maxima_periode'])}/${note(l['maxima_examen'])}', style: const TextStyle(fontSize: 11, color: Couleurs.texte3)),
                      ])),
                      for (final c in _colonnes) cellule(l, c),
                      DataCell(Text(note(l['TG']), style: const TextStyle(fontWeight: FontWeight.w800, color: Couleurs.bleu))),
                    ]),
                  DataRow(color: WidgetStateProperty.all(const Color(0xFFF1F5F9)), cells: [
                    const DataCell(Text('TOTAL', style: TextStyle(fontWeight: FontWeight.w800))),
                    for (final c in _colonnes) DataCell(Text(note(totaux[c]), style: const TextStyle(fontWeight: FontWeight.w800))),
                    DataCell(Text(note(totaux['TG']), style: const TextStyle(fontWeight: FontWeight.w800))),
                  ]),
                  DataRow(cells: [
                    const DataCell(Text('%', style: TextStyle(fontWeight: FontWeight.w800))),
                    for (final c in _colonnes) DataCell(Text(note(pcts[c]))),
                    DataCell(Text(note(b['pourcentage']))),
                  ]),
                ],
              ),
            ),
          ),
          const SizedBox(height: 10),
          Text("Notes en rouge : sous la moitié des maxima. « — » : période pas encore publiée. Titulaire : ${(b['eleve'] as Map)['titulaire'] ?? '–'}.",
              style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
          const SizedBox(height: 14),
          FilledButton.icon(
            style: styleBouton(),
            onPressed: () => ouvrirPdf(context, '/api/parent/enfants/${enfant['id']}/bulletin.pdf'),
            icon: const Icon(Icons.download_rounded),
            label: const Text('Télécharger le bulletin PDF (QR code)'),
          ),
        ]);
      },
    );
  }
}
