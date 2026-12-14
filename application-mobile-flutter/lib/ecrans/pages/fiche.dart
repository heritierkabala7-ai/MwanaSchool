import 'package:flutter/material.dart';

import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';
import 'bulletin.dart';
import 'messages.dart';
import 'paiements.dart';
import 'vie_scolaire.dart';

/// Fiche complète de l'élève : identité, école, classe, titulaire, contacts.
class EcranFiche extends StatelessWidget {
  const EcranFiche({super.key});

  static const _liens = {'pere': 'Père', 'mere': 'Mère', 'tuteur': 'Tuteur'};

  @override
  Widget build(BuildContext context) {
    return PageEnfant(
      titre: 'Fiche élève',
      chemin: (id) => '/api/parent/enfants/$id/fiche',
      construire: (context, d, recharger, enfant) {
        final e = Map<String, dynamic>.from(d['eleve'] as Map);
        final frais = Map<String, dynamic>.from(e['frais'] as Map);
        final sco = Map<String, dynamic>.from(frais['scolaire'] as Map);
        final app = Map<String, dynamic>.from(frais['application'] as Map);
        final parents = (e['parents'] as List).map((p) => Map<String, dynamic>.from(p as Map)).toList();
        Widget info(String k, dynamic v) => Padding(
              padding: const EdgeInsets.symmetric(vertical: 9),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SizedBox(width: 120, child: Text(k, style: const TextStyle(color: Couleurs.texte3))),
                Expanded(child: Text((v ?? '–').toString(), textAlign: TextAlign.right, style: const TextStyle(fontWeight: FontWeight.w700))),
              ]),
            );
        Widget raccourci(IconData i, String t, Widget page) => Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Material(
                  color: Couleurs.bleuPale,
                  borderRadius: BorderRadius.circular(14),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => page)),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      child: Column(children: [
                        Icon(i, color: Couleurs.bleu),
                        const SizedBox(height: 4),
                        Text(t, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Couleurs.bleu)),
                      ]),
                    ),
                  ),
                ),
              ),
            );
        return ListView(padding: const EdgeInsets.all(16), children: [
          Carte(
            padding: const EdgeInsets.all(22),
            child: Column(children: [
              CircleAvatar(
                radius: 46,
                backgroundColor: Couleurs.avatar(e['id']),
                child: Text(initiales(e['prenom'], e['nom']), style: const TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w800)),
              ),
              const SizedBox(height: 10),
              Text('${e['prenom']} ${e['nom']}', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800)),
              Text('Matricule ${e['matricule']}', style: const TextStyle(color: Couleurs.texte3)),
              const SizedBox(height: 10),
              Wrap(spacing: 6, children: [
                sco['statut'] == 'en_retard'
                    ? const Pastille.rouge('Frais en retard')
                    : (sco['statut'] == 'payes' ? const Pastille.verte('Frais scolaires payés') : const Pastille('Frais à jour')),
                app['statut'] == 'paye' ? const Pastille.verte('Appli payée') : const Pastille.orange('Appli à payer'),
              ]),
              const SizedBox(height: 16),
              Row(children: [
                raccourci(Icons.school_outlined, 'Bulletin', const EcranBulletin()),
                raccourci(Icons.shield_outlined, 'Conduite', const EcranConduite()),
                raccourci(Icons.credit_card, 'Paiements', const EcranPaiements()),
                raccourci(Icons.chat_bubble_outline, 'Écrire', const ListeConversations()),
              ]),
            ]),
          ),
          const SizedBox(height: 14),
          Carte(
            child: Column(children: [
              const TitreSection("Informations de l'élève"),
              info('Nom complet', '${e['nom']} ${e['post_nom'] ?? ''} ${e['prenom']}'),
              info('Sexe', e['sexe'] == 'F' ? 'Féminin' : 'Masculin'),
              info('Né(e) le', '${dateCourte(e['date_naissance'])} à ${e['lieu_naissance'] ?? '–'}'),
              info('École', e['ecole']),
              info('Classe', e['classe']),
              if (e['section'] != null) info('Section / option', e['section']),
              info('Titulaire', e['titulaire']),
              info('Année scolaire', e['annee_scolaire']),
              info('Adresse', e['adresse']),
            ]),
          ),
          const SizedBox(height: 14),
          Carte(
            child: Column(children: [
              const TitreSection('Parents et contacts'),
              for (final p in parents) info(_liens[p['lien']] ?? 'Parent', '${p['prenom']} ${p['nom']}${p['telephone'] != null ? '\n${p['telephone']}' : ''}'),
              info("En cas d'urgence", '${e['urgence_nom'] ?? '–'}${e['urgence_telephone'] != null ? '\n${e['urgence_telephone']}' : ''}'),
              info("Téléphone de l'école", e['tel_ecole']),
            ]),
          ),
        ]);
      },
    );
  }
}
