import 'dart:async';

import 'package:flutter/material.dart';

import '../services/api.dart';
import '../services/enfants.dart';
import '../services/format.dart';
import '../theme.dart';
import '../widgets/communs.dart';
import 'auth/connexion.dart';
import 'pages/ajouter_enfant.dart';
import 'pages/bulletin.dart';
import 'pages/evolution.dart';
import 'pages/fiche.dart';
import 'pages/messages.dart';
import 'pages/notifications.dart';
import 'pages/paiements.dart';
import 'pages/profil.dart';
import 'pages/vie_scolaire.dart';

/// Écran principal : l'espace de l'enfant choisi.
/// Les boutons en haut permettent de passer d'un enfant à l'autre ; l'interface reste la même.
class EcranAccueil extends StatefulWidget {
  final bool ouvrirAjout;
  const EcranAccueil({super.key, this.ouvrirAjout = false});

  @override
  State<EcranAccueil> createState() => _EcranAccueilState();
}

class _EcranAccueilState extends State<EcranAccueil> {
  int _onglet = 0;
  int _nonLues = 0;
  Timer? _minuterie;
  final _etat = EnfantsEtat.instance;

  @override
  void initState() {
    super.initState();
    _etat.recharger();
    _chargerNotifications();
    _minuterie = Timer.periodic(const Duration(seconds: 60), (_) => _chargerNotifications());
    if (widget.ouvrirAjout) {
      WidgetsBinding.instance.addPostFrameCallback((_) => ouvrir(const EcranAjouterEnfant()));
    }
  }

  @override
  void dispose() {
    _minuterie?.cancel();
    super.dispose();
  }

  Future<void> _chargerNotifications() async {
    try {
      final r = await Api.instance.get('/api/notifications');
      if (mounted) setState(() => _nonLues = (r['non_lues'] as num?)?.toInt() ?? 0);
    } catch (_) {}
  }

  Future<void> ouvrir(Widget page) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => page));
    _etat.recharger();
    _chargerNotifications();
  }

  Future<void> _deconnexion() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Se déconnecter'),
        content: const Text('Voulez-vous vous déconnecter de MwanaSchool ?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Annuler')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Se déconnecter')),
        ],
      ),
    );
    if (ok != true) return;
    await Api.instance.deconnecter();
    _etat.vider();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute(builder: (_) => const EcranConnexion()), (route) => false);
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      _OngletAccueil(parent: this, nonLues: _nonLues),
      const ListeConversations(integree: true),
      const EcranPaiements(),
      EcranNotifications(integree: true, apresLecture: _chargerNotifications),
    ];
    return Scaffold(
      drawer: _Tiroir(parent: this),
      body: IndexedStack(index: _onglet, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _onglet,
        backgroundColor: Colors.white,
        indicatorColor: Couleurs.bleuPale,
        onDestinationSelected: (i) {
          setState(() => _onglet = i);
          if (i == 3) _chargerNotifications();
        },
        destinations: [
          const NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home_rounded), label: 'Accueil'),
          const NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat_bubble), label: 'Messages'),
          const NavigationDestination(icon: Icon(Icons.credit_card_outlined), selectedIcon: Icon(Icons.credit_card), label: 'Paiements'),
          NavigationDestination(
            icon: Badge(isLabelVisible: _nonLues > 0, label: Text('$_nonLues'), child: const Icon(Icons.notifications_none_rounded)),
            selectedIcon: const Icon(Icons.notifications_rounded),
            label: 'Alertes',
          ),
        ],
      ),
    );
  }
}

/* --------------------------------------------------------------------------
   Onglet « Accueil »
   -------------------------------------------------------------------------- */
class _OngletAccueil extends StatelessWidget {
  final _EcranAccueilState parent;
  final int nonLues;
  const _OngletAccueil({required this.parent, required this.nonLues});

  @override
  Widget build(BuildContext context) {
    final etat = EnfantsEtat.instance;
    return ListenableBuilder(
      listenable: etat,
      builder: (context, _) {
        final e = etat.actuel;
        return RefreshIndicator(
          onRefresh: etat.recharger,
          child: CustomScrollView(slivers: [
            SliverToBoxAdapter(child: _entete(context, e)),
            SliverToBoxAdapter(
              child: Transform.translate(
                offset: const Offset(0, -48),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: e == null ? _sansEnfant(context) : _contenu(context, e),
                ),
              ),
            ),
          ]),
        );
      },
    );
  }

  Widget _entete(BuildContext context, Map<String, dynamic>? e) {
    final etat = EnfantsEtat.instance;
    final u = Api.instance.utilisateur ?? {};
    final titre = e == null ? 'MWANASCHOOL' : (e['ecole'] ?? 'MwanaSchool').toString().replaceFirst(RegExp(r'^C\.S\.\s*', caseSensitive: false), '').toUpperCase();
    Widget rond(IconData i, VoidCallback a, {int compteur = 0}) => Material(
          color: Colors.white.withAlpha(36),
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: a,
            child: SizedBox(
              width: 42,
              height: 42,
              child: Center(child: Badge(isLabelVisible: compteur > 0, label: Text('$compteur'), child: Icon(i, color: Colors.white))),
            ),
          ),
        );
    return Container(
      decoration: const BoxDecoration(gradient: Couleurs.degradeEntete, borderRadius: BorderRadius.vertical(bottom: Radius.circular(32))),
      padding: EdgeInsets.fromLTRB(16, MediaQuery.of(context).padding.top + 10, 16, 64),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Builder(builder: (c) => rond(Icons.grid_view_rounded, () => Scaffold.of(c).openDrawer())),
          Expanded(
            child: Text(titre,
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800, letterSpacing: .8)),
          ),
          rond(Icons.notifications_none_rounded, () => parent.ouvrir(EcranNotifications(apresLecture: parent._chargerNotifications)), compteur: nonLues),
          const SizedBox(width: 8),
          rond(Icons.power_settings_new_rounded, parent._deconnexion),
        ]),
        const SizedBox(height: 14),
        // Boutons des enfants
        SizedBox(
          height: 42,
          child: ListView(scrollDirection: Axis.horizontal, children: [
            for (final x in etat.enfants) _puce(context, x),
            _puceAjouter(context),
          ]),
        ),
        const SizedBox(height: 18),
        Row(children: [
          Container(
            width: 80,
            height: 80,
            decoration: BoxDecoration(
              color: Couleurs.bleuPale,
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white.withAlpha(220), width: 4),
              boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 18, offset: Offset(0, 8))],
            ),
            alignment: Alignment.center,
            child: Text(
              e == null ? initiales(u['prenom'], '') : e['prenom'].toString().substring(0, 1),
              style: TextStyle(fontSize: 34, fontWeight: FontWeight.w800, color: e == null ? Couleurs.bleu : Couleurs.avatar(e['id'])),
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(
                e == null ? 'Bonjour ${u['prenom'] ?? ''} 👋' : '${'${e['nom']} ${e['post_nom'] ?? ''}'.toUpperCase().trim()} ${e['prenom']}',
                style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 2),
              Text(
                e == null ? 'Espace parent · MwanaSchool' : '${e['classe'] ?? ''} • ${e['annee_scolaire'] ?? ''}',
                style: const TextStyle(color: Color(0xFFBFD3FF), fontWeight: FontWeight.w500),
              ),
            ]),
          ),
        ]),
      ]),
    );
  }

  Widget _puce(BuildContext context, Map<String, dynamic> x) {
    final etat = EnfantsEtat.instance;
    final actif = x['id'] == etat.idChoisi;
    final attente = x['statut_lien'] == 'en_attente';
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: Material(
        color: actif ? Colors.white : Colors.white.withAlpha(22),
        shape: StadiumBorder(side: BorderSide(color: actif ? Colors.white : Colors.white.withAlpha(60), width: 1.5)),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: () async {
            final ok = await etat.choisir(x['id'] as int);
            if (!ok && context.mounted) afficherMessage(context, 'La demande pour ${x['prenom']} attend la validation de l\'école.');
          },
          child: Padding(
            padding: const EdgeInsets.fromLTRB(5, 5, 14, 5),
            child: Row(children: [
              AvatarEnfant(x, taille: 28),
              const SizedBox(width: 8),
              Text(x['prenom'].toString(), style: TextStyle(color: actif ? Couleurs.bleu : Colors.white, fontWeight: FontWeight.w700)),
              if (attente) Text(' · en attente', style: TextStyle(color: actif ? const Color(0xFFB45309) : const Color(0xFFFCD34D), fontSize: 11.5)),
              if (((x['non_lues'] as num?) ?? 0) > 0)
                Container(margin: const EdgeInsets.only(left: 6), width: 8, height: 8, decoration: const BoxDecoration(color: Color(0xFFF87171), shape: BoxShape.circle)),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _puceAjouter(BuildContext context) {
    return OutlinedButton.icon(
      style: OutlinedButton.styleFrom(
        foregroundColor: Colors.white,
        side: BorderSide(color: Colors.white.withAlpha(90)),
        shape: const StadiumBorder(),
      ),
      onPressed: () => parent.ouvrir(const EcranAjouterEnfant()),
      icon: const Icon(Icons.add, size: 18),
      label: const Text('Ajouter'),
    );
  }

  Widget _sansEnfant(BuildContext context) {
    final etat = EnfantsEtat.instance;
    final attente = etat.enfants.where((x) => x['statut_lien'] == 'en_attente').toList();
    if (etat.chargement && etat.enfants.isEmpty) {
      return const Carte(child: Padding(padding: EdgeInsets.all(30), child: Center(child: CircularProgressIndicator())));
    }
    return Carte(
      padding: const EdgeInsets.all(24),
      child: Column(children: [
        const IconeRonde(Icons.family_restroom, taille: 76),
        const SizedBox(height: 14),
        Text(attente.isNotEmpty ? 'Demande en cours de validation' : 'Ajoutez votre premier enfant',
            textAlign: TextAlign.center, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        Text(
          attente.isNotEmpty
              ? "L'école doit confirmer le lien avec ${attente.map((a) => a['prenom']).join(', ')}. Vous serez notifié dès la validation."
              : "Saisissez le matricule de votre enfant et le code de vérification remis par l'école.",
          textAlign: TextAlign.center,
          style: const TextStyle(color: Couleurs.texte2),
        ),
        if (etat.erreur != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(etat.erreur!, style: const TextStyle(color: Couleurs.rouge))),
        const SizedBox(height: 18),
        FilledButton.icon(style: styleBouton(), onPressed: () => parent.ouvrir(const EcranAjouterEnfant()), icon: const Icon(Icons.add), label: const Text('Ajouter un enfant')),
      ]),
    );
  }

  Widget _contenu(BuildContext context, Map<String, dynamic> e) {
    final frais = e['frais'] as Map? ?? {};
    final sco = frais['scolaire'] as Map? ?? {};
    final app = frais['application'] as Map? ?? {};
    final devise = (e['devise'] ?? 'USD').toString();
    final alertes = <Widget>[];
    if (sco['statut'] == 'en_retard') {
      alertes.add(_bandeau(Couleurs.rougePale, const Color(0xFF991B1B), Icons.warning_amber_rounded, 'Frais scolaires en retard',
          'Reste à payer : ${montant(sco['reste'], devise)}', () => parent.ouvrir(const EcranPaiements())));
    } else if (sco['prochaine'] is Map) {
      final p = sco['prochaine'] as Map;
      final j = joursAvant(p['echeance']);
      if (j >= 0 && j <= 14) {
        alertes.add(_bandeau(Couleurs.orangePale, const Color(0xFF92400E), Icons.schedule_rounded, j == 0 ? "Échéance aujourd'hui" : 'Échéance dans $j jour${j > 1 ? 's' : ''}',
            '${p['libelle']} : ${montant(p['reste'], devise)} avant le ${dateCourte(p['echeance'])}', () => parent.ouvrir(const EcranPaiements())));
      }
    }
    if (app['statut'] != null && app['statut'] != 'paye') {
      alertes.add(_bandeau(Couleurs.bleuPale, Couleurs.marine, Icons.credit_card, "Frais de l'application à payer", '${montant(app['reste'], devise)} pour garder l\'accès aux services',
          () => parent.ouvrir(const EcranPaiements())));
    }
    final libFrais = sco['statut'] == 'payes' ? 'Frais payés' : (sco['statut'] == 'en_retard' ? 'En retard' : 'Frais à jour');
    final tuiles = <_Tuile>[
      _Tuile('Bulletin', 'Moyenne ${pct(e['pourcentage'])}', Icons.school_outlined, Couleurs.bleu, const EcranBulletin()),
      _Tuile('Moyenne', e['place'] != null ? 'Place ${e['place']} / ${e['effectif']}' : 'Évolution', Icons.bar_chart_rounded, Couleurs.violet, const EcranEvolution()),
      _Tuile('Paiement', libFrais, Icons.credit_card, Couleurs.vert, const EcranPaiements()),
      _Tuile('Mes reçus', 'Historique', Icons.receipt_long_outlined, const Color(0xFF0891B2), const EcranRecus()),
      _Tuile('Présences', 'Absences, retards', Icons.access_time_rounded, const Color(0xFFDB2777), const EcranPresences()),
      _Tuile('Conduite', 'Appréciations', Icons.shield_outlined, Couleurs.marine, const EcranConduite()),
      _Tuile('Horaires', 'Emploi du temps', Icons.calendar_month_outlined, const Color(0xFFEA580C), const EcranHoraires()),
      _Tuile('Devoirs', 'Travail à faire', Icons.edit_note_rounded, const Color(0xFFCA8A04), const EcranDevoirs()),
      _Tuile('Communiquer', 'Titulaire, direction', Icons.chat_bubble_outline, const Color(0xFF0891B2), const ListeConversations()),
      _Tuile('Annonces', "De l'école", Icons.campaign_outlined, const Color(0xFFEA580C), const EcranAnnonces()),
      _Tuile('Calendrier', 'Dates clés', Icons.event_note_outlined, Couleurs.violet, const EcranCalendrier()),
      _Tuile('Fiche élève', 'Profil complet', Icons.account_circle_outlined, Couleurs.bleu, const EcranFiche()),
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      // Carte « Votre établissement »
      Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(24),
          boxShadow: const [BoxShadow(color: Color(0x14000000), blurRadius: 24, offset: Offset(0, 8))],
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Row(children: [
            Icon(Icons.apartment_rounded, color: Couleurs.bleu, size: 20),
            SizedBox(width: 8),
            Text('VOTRE ÉTABLISSEMENT', style: TextStyle(color: Couleurs.texte3, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: .6)),
          ]),
          const SizedBox(height: 8),
          Text((e['ecole'] ?? '').toString().toUpperCase(), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
          const Divider(height: 26),
          Row(children: [
            _info(const CircleAvatar(radius: 15, backgroundColor: Couleurs.vert, child: Icon(Icons.check, color: Colors.white, size: 18)), 'Compte actif'),
            _info(const Icon(Icons.fingerprint, color: Couleurs.bleu, size: 30), 'ID : ${e['matricule']}'),
          ]),
          const SizedBox(height: 14),
          Row(children: [
            _info(Text(pct(e['pourcentage']), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)), 'Moyenne'),
            _info(Text(e['place'] != null ? '${e['place']}/${e['effectif']}' : '–', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)), 'Place'),
          ]),
        ]),
      ),
      ...alertes,
      const SizedBox(height: 16),
      GridView.count(
        crossAxisCount: MediaQuery.of(context).size.width > 700 ? 3 : 2,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        padding: EdgeInsets.zero,
        mainAxisSpacing: 12,
        crossAxisSpacing: 12,
        childAspectRatio: 1.45,
        children: [for (final t in tuiles) _tuile(context, t)],
      ),
      const SizedBox(height: 20),
      const Center(child: Text('MwanaSchool · v1.0', style: TextStyle(color: Couleurs.texte3, fontSize: 12, fontWeight: FontWeight.w600))),
    ]);
  }

  Widget _info(Widget haut, String bas) => Expanded(
        child: Column(children: [
          SizedBox(height: 32, child: Center(child: haut)),
          const SizedBox(height: 4),
          Text(bas, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, color: Couleurs.texte2)),
        ]),
      );

  Widget _bandeau(Color fond, Color texte, IconData icone, String titre, String sous, VoidCallback action) {
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Material(
        color: fond,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: action,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(children: [
              Icon(icone, color: texte),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(titre, style: TextStyle(color: texte, fontWeight: FontWeight.w700)),
                  Text(sous, style: TextStyle(color: texte, fontSize: 12.5)),
                ]),
              ),
              Icon(Icons.chevron_right, color: texte),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _tuile(BuildContext context, _Tuile t) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: () => parent.ouvrir(t.page),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            IconeRonde(t.icone, couleur: t.couleur, taille: 42),
            Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t.titre, style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700, color: Color(0xFF1A3A8F))),
              Text(t.sous, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
            ]),
          ]),
        ),
      ),
    );
  }
}

class _Tuile {
  final String titre;
  final String sous;
  final IconData icone;
  final Color couleur;
  final Widget page;
  const _Tuile(this.titre, this.sous, this.icone, this.couleur, this.page);
}

/* --------------------------------------------------------------------------
   Menu latéral
   -------------------------------------------------------------------------- */
class _Tiroir extends StatelessWidget {
  final _EcranAccueilState parent;
  const _Tiroir({required this.parent});

  @override
  Widget build(BuildContext context) {
    final u = Api.instance.utilisateur ?? {};
    Widget lien(IconData i, String t, VoidCallback a) => ListTile(
          leading: Icon(i, color: Couleurs.texte2),
          title: Text(t),
          onTap: () {
            Navigator.pop(context);
            a();
          },
        );
    return Drawer(
      backgroundColor: Colors.white,
      child: SafeArea(
        child: ListView(padding: const EdgeInsets.all(12), children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(gradient: Couleurs.degradeEntete, borderRadius: BorderRadius.circular(16)),
            child: Row(children: [
              CircleAvatar(
                backgroundColor: Colors.white.withAlpha(50),
                child: Text(initiales(u['prenom'], u['nom']), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${u['prenom'] ?? ''} ${u['nom'] ?? ''}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                  Text((u['email'] ?? u['telephone'] ?? '').toString(), style: const TextStyle(color: Color(0xFFBFD3FF), fontSize: 12.5)),
                ]),
              ),
            ]),
          ),
          const SizedBox(height: 8),
          lien(Icons.add_circle_outline, 'Ajouter un enfant', () => parent.ouvrir(const EcranAjouterEnfant())),
          lien(Icons.notifications_none_rounded, 'Notifications', () => parent.ouvrir(EcranNotifications(apresLecture: parent._chargerNotifications))),
          lien(Icons.chat_bubble_outline, 'Messages', () => parent.ouvrir(const ListeConversations())),
          lien(Icons.campaign_outlined, 'Annonces', () => parent.ouvrir(const EcranAnnonces())),
          lien(Icons.event_note_outlined, 'Calendrier', () => parent.ouvrir(const EcranCalendrier())),
          const Divider(),
          lien(Icons.person_outline, 'Mon profil', () => parent.ouvrir(const EcranProfil())),
          lien(Icons.info_outline, 'À propos', () => showAboutDialog(
                context: parent.context,
                applicationName: 'MwanaSchool',
                applicationVersion: '1.0.0',
                children: const [Text("L'application qui relie l'école et les parents.")],
              )),
          lien(Icons.logout_rounded, 'Se déconnecter', parent._deconnexion),
        ]),
      ),
    );
  }
}
