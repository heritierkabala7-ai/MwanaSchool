import 'package:flutter/material.dart';

import '../../services/api.dart';
import '../../services/enfants.dart';
import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';
import 'bulletin.dart';
import 'messages.dart';
import 'paiements.dart';
import 'vie_scolaire.dart';

/// Notifications : nouveaux bulletins, conduite, messages, annonces, échéances (J-7, J-3, jour J, retard).
class EcranNotifications extends StatefulWidget {
  final bool integree;
  final Future<void> Function()? apresLecture;
  const EcranNotifications({super.key, this.integree = false, this.apresLecture});

  @override
  State<EcranNotifications> createState() => _EcranNotificationsState();
}

class _EcranNotificationsState extends State<EcranNotifications> {
  Key _cle = UniqueKey();
  String _filtre = 'tout';

  static const _filtres = {'tout': 'Toutes', 'paiement': 'Paiements', 'bulletin': 'Bulletins', 'message': 'Messages', 'presence': 'Présences', 'annonce': 'Annonces'};

  static const Map<String, (IconData, Color)> _styles = {
    'bulletin': (Icons.school_outlined, Couleurs.bleu),
    'conduite': (Icons.shield_outlined, Couleurs.violet),
    'message': (Icons.chat_bubble_outline, Color(0xFF0891B2)),
    'annonce': (Icons.campaign_outlined, Color(0xFFEA580C)),
    'paiement': (Icons.check_circle_outline, Couleurs.vert),
    'echeance': (Icons.warning_amber_rounded, Couleurs.orange),
    'presence': (Icons.access_time_rounded, Color(0xFFDB2777)),
    'rattachement': (Icons.family_restroom, Couleurs.marine),
  };

  Future<void> _toutLire() async {
    try {
      await Api.instance.post('/api/notifications/lire-tout');
      setState(() => _cle = UniqueKey());
      await widget.apresLecture?.call();
    } catch (e) {
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    }
  }

  Future<void> _ouvrir(Map<String, dynamic> n) async {
    if (n['lu'] != 1 && n['lu'] != true) {
      Api.instance.post('/api/notifications/${n['id']}/lu').then((_) => widget.apresLecture?.call()).catchError((_) => null);
    }
    final eleve = n['eleve_id'];
    if (eleve is int) await EnfantsEtat.instance.choisir(eleve);
    if (!mounted) return;
    Widget? page;
    switch (n['type']) {
      case 'bulletin':
        page = const EcranBulletin();
      case 'conduite':
        page = const EcranConduite();
      case 'message':
        page = const ListeConversations();
      case 'annonce':
        page = const EcranAnnonces();
      case 'paiement':
        page = const EcranRecus();
      case 'echeance':
        page = const EcranPaiements();
      case 'presence':
        page = const EcranPresences();
    }
    if (page != null) {
      await Navigator.push(context, MaterialPageRoute(builder: (_) => page!));
    }
    setState(() => _cle = UniqueKey());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: barreHaut('Notifications', actions: [TextButton.icon(onPressed: _toutLire, icon: const Icon(Icons.done_all, size: 18), label: const Text('Tout lu'))]),
      body: Column(children: [
        SizedBox(
          height: 52,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            children: [
              for (final f in _filtres.entries)
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(f.value),
                    selected: _filtre == f.key,
                    showCheckmark: false,
                    selectedColor: Couleurs.marine,
                    labelStyle: TextStyle(color: _filtre == f.key ? Colors.white : Couleurs.texte2, fontWeight: FontWeight.w600),
                    onSelected: (_) => setState(() => _filtre = f.key),
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: Chargeur(
            key: _cle,
            charger: () => Api.instance.get('/api/notifications'),
            construire: (context, d, recharger) {
              final toutes = (d['notifications'] as List).map((n) => Map<String, dynamic>.from(n as Map)).toList();
              final liste = toutes.where((n) {
                final t = n['type'];
                if (_filtre == 'tout') return true;
                if (_filtre == 'paiement') return t == 'paiement' || t == 'echeance';
                if (_filtre == 'bulletin') return t == 'bulletin' || t == 'conduite';
                return t == _filtre;
              }).toList();
              if (liste.isEmpty) return ListView(children: const [EtatVide(icone: Icons.notifications_off_outlined, texte: 'Aucune notification.')]);
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
                itemCount: liste.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (c, i) {
                  final n = liste[i];
                  final style = _styles[n['type']] ?? (Icons.info_outline, Couleurs.bleu);
                  final lu = n['lu'] == 1 || n['lu'] == true;
                  return Carte(
                    onTap: () => _ouvrir(n),
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      IconeRonde(style.$1, couleur: style.$2, taille: 40),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Row(children: [
                            Expanded(child: Text(n['titre'].toString(), style: TextStyle(fontWeight: lu ? FontWeight.w600 : FontWeight.w800))),
                            if (!lu) Container(width: 8, height: 8, decoration: const BoxDecoration(color: Couleurs.bleu, shape: BoxShape.circle)),
                          ]),
                          const SizedBox(height: 2),
                          Text((n['contenu'] ?? '').toString(), style: const TextStyle(fontSize: 13.5, color: Couleurs.texte2)),
                          const SizedBox(height: 4),
                          Text(ilYa(n['date']), style: const TextStyle(fontSize: 12, color: Couleurs.texte3)),
                        ]),
                      ),
                    ]),
                  );
                },
              );
            },
          ),
        ),
      ]),
    );
  }
}
