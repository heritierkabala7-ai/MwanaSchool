import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';

/// Paiements : tranches des frais scolaires, frais de l'application et comment payer.
/// Les frais sont versés à la banque ; l'école enregistre le bordereau et le paiement apparaît ici.
class EcranPaiements extends StatelessWidget {
  const EcranPaiements({super.key});

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Paiements',
      chemin: (id) => '/api/parent/enfants/$id/paiements',
      construire: (context, d, recharger, enfant) {
        final devise = (d['devise'] ?? 'USD').toString();
        final frais = (d['frais'] as List).map((f) => Map<String, dynamic>.from(f as Map)).toList();
        final resume = Map<String, dynamic>.from(d['resume'] as Map);
        final sco = Map<String, dynamic>.from(resume['scolaire'] as Map);
        final app = Map<String, dynamic>.from(resume['application'] as Map);
        final total = nombre(sco['total']) ?? 0;
        final paye = nombre(sco['paye']) ?? 0;
        final taux = total > 0 ? 100 * paye / total : 0.0;
        final aPayer = frais.where((f) => (nombre(f['reste']) ?? 0) > 0).toList();

        Widget ligne(Map<String, dynamic> f) {
          final statut = f['statut'];
          final (String lib, Widget badge, IconData ic, Color c) = switch (statut) {
            'paye' => ('Payé', const Pastille.verte('Payé'), Icons.check_circle_outline, Couleurs.vert),
            'partiel' => ('Partiel', const Pastille.orange('Partiel'), Icons.timelapse_rounded, Couleurs.orange),
            'en_retard' => ('En retard', const Pastille.rouge('En retard'), Icons.warning_amber_rounded, Couleurs.rouge),
            _ => ('À payer', const Pastille('À payer'), Icons.credit_card, Couleurs.bleu),
          };
          return Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(children: [
              IconeRonde(ic, couleur: c, taille: 40),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${f['libelle']} · ${montant(f['montant'], devise)}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text(statut == 'paye' ? 'Soldé' : 'Échéance ${dateCourte(f['echeance'])}', style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
                ]),
              ),
              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                badge,
                if ((nombre(f['reste']) ?? 0) > 0)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text('Reste ${montant(f['reste'], devise)}', semanticsLabel: lib, style: TextStyle(fontSize: 12, color: statut == 'en_retard' ? Couleurs.rouge : Couleurs.texte3)),
                  ),
              ]),
            ]),
          );
        }

        return ListView(padding: const EdgeInsets.all(16), children: [
          Carte(
            child: Row(children: [
              Anneau(valeur: taux, couleur: taux >= 100 ? Couleurs.vert : Couleurs.bleu),
              const SizedBox(width: 16),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Frais scolaires ${enfant['annee_scolaire'] ?? ''}', style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
                  Text.rich(TextSpan(children: [
                    TextSpan(text: montant(paye, devise), style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
                    TextSpan(text: ' / ${montant(total, devise)}', style: const TextStyle(fontSize: 14, color: Couleurs.texte3)),
                  ])),
                  const SizedBox(height: 6),
                  Wrap(spacing: 6, runSpacing: 6, children: [
                    sco['statut'] == 'payes'
                        ? const Pastille.verte('Frais scolaires payés')
                        : (sco['statut'] == 'en_retard' ? const Pastille.rouge('En retard') : const Pastille('Frais à jour')),
                    app['statut'] == 'paye' ? const Pastille.verte("Frais de l'appli payés") : const Pastille.orange("Appli à payer"),
                  ]),
                ]),
              ),
            ]),
          ),
          const SizedBox(height: 14),
          Carte(
            child: Column(children: [
              const TitreSection('Tranches des frais scolaires'),
              for (final f in frais.where((f) => f['type'] == 'scolaire')) ligne(f),
            ]),
          ),
          const SizedBox(height: 14),
          Carte(
            child: Column(children: [
              const TitreSection("Frais de l'application"),
              for (final f in frais.where((f) => f['type'] == 'application')) ligne(f),
            ]),
          ),
          const SizedBox(height: 14),
          if (aPayer.isEmpty)
            Carte(
              couleur: Couleurs.vertPale,
              child: Row(children: [
                const Icon(Icons.celebration_outlined, color: Couleurs.vert),
                const SizedBox(width: 10),
                Expanded(child: Text('Tout est payé pour ${enfant['prenom']} 🎉', style: const TextStyle(color: Couleurs.vert, fontWeight: FontWeight.w700))),
              ]),
            )
          else
            CarteBanque(
              banque: Map<String, dynamic>.from((d['banque'] as Map?) ?? {}),
              enfant: enfant,
              prochain: aPayer.firstWhere((f) => f['type'] == 'scolaire', orElse: () => aPayer.first),
              devise: devise,
            ),
        ]);
      },
    );
  }
}

/// Coordonnées bancaires de l'école et étapes pour payer.
class CarteBanque extends StatelessWidget {
  final Map<String, dynamic> banque;
  final Map<String, dynamic> enfant;
  final Map<String, dynamic> prochain;
  final String devise;
  const CarteBanque({super.key, required this.banque, required this.enfant, required this.prochain, required this.devise});

  @override
  Widget build(BuildContext context) {
    Widget ligne(String titre, String valeur, {bool copier = false}) => Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(titre, style: const TextStyle(fontSize: 12, color: Color(0xFFA5B4FC))),
            Row(children: [
              Expanded(child: Text(valeur, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700))),
              if (copier)
                TextButton(
                  style: TextButton.styleFrom(foregroundColor: Colors.white, backgroundColor: Colors.white.withAlpha(30)),
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: valeur));
                    if (context.mounted) afficherMessage(context, 'Numéro de compte copié.', succes: true);
                  },
                  child: const Text('Copier'),
                ),
            ]),
          ]),
        );
    Widget etape(int n, String titre, String texte) => Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            CircleAvatar(radius: 13, backgroundColor: Couleurs.bleuPale, child: Text('$n', style: const TextStyle(color: Couleurs.bleu, fontWeight: FontWeight.w800, fontSize: 13))),
            const SizedBox(width: 10),
            Expanded(
              child: Text.rich(TextSpan(children: [
                TextSpan(text: '$titre ', style: const TextStyle(fontWeight: FontWeight.w700, color: Couleurs.texte)),
                TextSpan(text: texte, style: const TextStyle(color: Couleurs.texte2)),
              ])),
            ),
          ]),
        );
    final nomBanque = (banque['nom'] ?? "Voir avec l'école").toString();
    return Carte(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const TitreSection('Comment payer', droite: Pastille('À la banque')),
        Container(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            gradient: const LinearGradient(colors: [Couleurs.marine, Couleurs.bleu]),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            ligne('Banque', nomBanque),
            if (banque['compte'] != null) ligne('N° de compte', banque['compte'].toString(), copier: true),
            ligne('Au nom de', (banque['intitule'] ?? banque['ecole'] ?? '').toString()),
            ligne('Prochain montant', '${montant(prochain['reste'], devise)} · ${prochain['libelle']}'),
          ]),
        ),
        etape(1, 'Versez le montant à la banque.', "Sur le bordereau, écrivez le nom et le matricule de l'élève : ${enfant['prenom']} ${enfant['nom']} · ${enfant['matricule']}."),
        etape(2, "Remettez le bordereau à l'école", "(comptabilité). L'élève peut l'apporter lui-même."),
        etape(3, "L'école enregistre le paiement.", 'Il apparaît ici automatiquement avec le reçu, et vous recevez une notification.'),
      ]),
    );
  }
}

/// Historique des paiements et reçus PDF.
class EcranRecus extends StatelessWidget {
  const EcranRecus({super.key});

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Mes reçus',
      chemin: (id) => '/api/parent/enfants/$id/paiements',
      construire: (context, d, recharger, enfant) {
        final histo = (d['historique'] as List).map((h) => Map<String, dynamic>.from(h as Map)).toList();
        final devise = (d['devise'] ?? 'USD').toString();
        if (histo.isEmpty) {
          return ListView(children: const [EtatVide(icone: Icons.receipt_long_outlined, texte: "Aucun paiement enregistré par l'école pour le moment.")]);
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: histo.length,
          separatorBuilder: (_, __) => const SizedBox(height: 10),
          itemBuilder: (c, i) {
            final h = histo[i];
            return Carte(
              child: Row(children: [
                const IconeRonde(Icons.receipt_long_outlined, couleur: Color(0xFF0891B2)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(h['libelle'].toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text('${h['banque'] ?? 'Banque'} · versé le ${dateCourte(h['date_versement'] ?? h['date'])}', style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
                    Text('Bordereau ${h['reference']}', style: const TextStyle(fontSize: 11.5, color: Couleurs.texte3)),
                  ]),
                ),
                Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                  Text(montant(h['montant'], devise), style: const TextStyle(fontWeight: FontWeight.w800, color: Couleurs.vert)),
                  TextButton.icon(
                    onPressed: () => ouvrirPdf(c, '/api/parent/paiements/${h['id']}/recu.pdf'),
                    icon: const Icon(Icons.download_rounded, size: 18),
                    label: const Text('Reçu'),
                  ),
                ]),
              ]),
            );
          },
        );
      },
    );
  }
}
