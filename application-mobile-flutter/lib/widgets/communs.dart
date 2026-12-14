import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/api.dart';
import '../services/enfants.dart';
import '../theme.dart';

/// ---------------------------------------------------------------------------
/// Widgets réutilisés dans toute l'application
/// ---------------------------------------------------------------------------

void afficherMessage(BuildContext context, String texte, {bool erreur = false, bool succes = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Text(texte),
      behavior: SnackBarBehavior.floating,
      backgroundColor: erreur ? Couleurs.rouge : (succes ? Couleurs.vert : Couleurs.marine),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ));
}

Future<void> ouvrirLien(BuildContext context, String url) async {
  final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) afficherMessage(context, "Impossible d'ouvrir le fichier.", erreur: true);
}

/// Ouvre un PDF protégé (bulletin, reçu) dans le navigateur du téléphone.
Future<void> ouvrirPdf(BuildContext context, String chemin) => ouvrirLien(context, Api.instance.urlProtegee(chemin));

InputDecoration decorationChamp(String libelle, {IconData? icone, String? aide, Widget? suffixe, String? prefixe}) {
  OutlineInputBorder bord(Color c) => OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: c, width: 1.5));
  return InputDecoration(
    labelText: libelle,
    helperText: aide,
    helperMaxLines: 2,
    prefixIcon: icone == null ? null : Icon(icone, color: Couleurs.texte3),
    prefixText: prefixe,
    suffixIcon: suffixe,
    filled: true,
    fillColor: Colors.white,
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    border: bord(Couleurs.bordure),
    enabledBorder: bord(Couleurs.bordure),
    focusedBorder: bord(Couleurs.bleu),
  );
}

ButtonStyle styleBouton({Color? couleur}) => FilledButton.styleFrom(
      backgroundColor: couleur ?? Couleurs.bleu,
      minimumSize: const Size.fromHeight(50),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      textStyle: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w600),
    );

PreferredSizeWidget barreHaut(String titre, {String? sousTitre, List<Widget>? actions, PreferredSizeWidget? bas}) {
  return AppBar(
    backgroundColor: Colors.white,
    surfaceTintColor: Colors.white,
    foregroundColor: Couleurs.texte,
    elevation: 0,
    titleSpacing: 0,
    title: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(titre, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
        if (sousTitre != null) Text(sousTitre, style: const TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
      ],
    ),
    actions: actions,
    bottom: bas,
  );
}

class Carte extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  final Color? couleur;
  const Carte({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.onTap, this.couleur});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: couleur ?? Colors.white,
      borderRadius: BorderRadius.circular(18),
      elevation: 0,
      shadowColor: Colors.black12,
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

class TitreSection extends StatelessWidget {
  final String texte;
  final Widget? droite;
  const TitreSection(this.texte, {super.key, this.droite});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(children: [
        Expanded(child: Text(texte, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
        if (droite != null) droite!,
      ]),
    );
  }
}

class Pastille extends StatelessWidget {
  final String texte;
  final Color couleur;
  final Color fond;
  const Pastille(this.texte, {super.key, this.couleur = Couleurs.bleu, this.fond = Couleurs.bleuPale});

  const Pastille.verte(this.texte, {super.key})
      : couleur = Couleurs.vert,
        fond = Couleurs.vertPale;
  const Pastille.rouge(this.texte, {super.key})
      : couleur = Couleurs.rouge,
        fond = Couleurs.rougePale;
  const Pastille.orange(this.texte, {super.key})
      : couleur = const Color(0xFFB45309),
        fond = Couleurs.orangePale;
  const Pastille.grise(this.texte, {super.key})
      : couleur = Couleurs.texte2,
        fond = const Color(0xFFF1F5F9);

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: fond, borderRadius: BorderRadius.circular(99)),
      child: Text(texte, style: TextStyle(color: couleur, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}

class IconeRonde extends StatelessWidget {
  final IconData icone;
  final Color couleur;
  final double taille;
  const IconeRonde(this.icone, {super.key, this.couleur = Couleurs.bleu, this.taille = 42});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: taille,
      height: taille,
      decoration: BoxDecoration(color: couleur.withAlpha(28), borderRadius: BorderRadius.circular(taille * 0.32)),
      child: Icon(icone, color: couleur, size: taille * 0.52),
    );
  }
}

class AvatarEnfant extends StatelessWidget {
  final Map<String, dynamic> enfant;
  final double taille;
  const AvatarEnfant(this.enfant, {super.key, this.taille = 32});

  @override
  Widget build(BuildContext context) {
    final prenom = (enfant['prenom'] ?? '?').toString();
    return CircleAvatar(
      radius: taille / 2,
      backgroundColor: Couleurs.avatar(enfant['id']),
      child: Text(prenom.isNotEmpty ? prenom[0] : '?', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: taille * 0.42)),
    );
  }
}

class EtatVide extends StatelessWidget {
  final IconData icone;
  final String texte;
  final Widget? action;
  const EtatVide({super.key, required this.icone, required this.texte, this.action});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 40, horizontal: 24),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Icon(icone, size: 46, color: const Color(0xFFCBD5E1)),
        const SizedBox(height: 10),
        Text(texte, textAlign: TextAlign.center, style: const TextStyle(color: Couleurs.texte3)),
        if (action != null) ...[const SizedBox(height: 12), action!],
      ]),
    );
  }
}

/// Charge des données depuis l'API, affiche un indicateur puis le contenu.
/// Le contenu peut être rechargé en tirant vers le bas.
class Chargeur extends StatefulWidget {
  final Future<Map<String, dynamic>> Function() charger;
  final Widget Function(BuildContext context, Map<String, dynamic> donnees, Future<void> Function() recharger) construire;
  const Chargeur({super.key, required this.charger, required this.construire});

  @override
  State<Chargeur> createState() => _ChargeurState();
}

class _ChargeurState extends State<Chargeur> {
  late Future<Map<String, dynamic>> _futur;

  @override
  void initState() {
    super.initState();
    _futur = widget.charger();
  }

  Future<void> _recharger() async {
    final f = widget.charger();
    setState(() => _futur = f);
    try {
      await f;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, dynamic>>(
      future: _futur,
      builder: (context, s) {
        if (s.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (s.hasError) {
          return ListView(children: [
            EtatVide(
              icone: Icons.wifi_off_rounded,
              texte: s.error.toString(),
              action: OutlinedButton(onPressed: _recharger, child: const Text('Réessayer')),
            ),
          ]);
        }
        return RefreshIndicator(onRefresh: _recharger, child: widget.construire(context, s.data ?? <String, dynamic>{}, _recharger));
      },
    );
  }
}

/// Boutons pour changer d'enfant en haut d'une page (si le parent a plusieurs enfants).
class ChoixEnfant extends StatelessWidget {
  const ChoixEnfant({super.key});

  @override
  Widget build(BuildContext context) {
    final etat = EnfantsEtat.instance;
    return SizedBox(
      height: 52,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        children: [
          for (final e in etat.valides)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: ChoiceChip(
                selected: e['id'] == etat.idChoisi,
                onSelected: (_) => etat.choisir(e['id'] as int),
                avatar: AvatarEnfant(e, taille: 22),
                label: Text(e['prenom'].toString()),
                showCheckmark: false,
                selectedColor: Couleurs.bleuPale,
                labelStyle: TextStyle(
                  fontWeight: FontWeight.w600,
                  color: e['id'] == etat.idChoisi ? Couleurs.bleu : Couleurs.texte2,
                ),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(99)),
              ),
            ),
        ],
      ),
    );
  }
}

/// Page qui concerne l'enfant choisi (bulletin, paiements…).
/// Elle se recharge automatiquement quand on change d'enfant.
class PageEnfant extends StatelessWidget {
  final String titre;
  final String Function(int id) chemin;
  final Widget Function(BuildContext context, Map<String, dynamic> donnees, Future<void> Function() recharger, Map<String, dynamic> enfant) construire;
  final List<Widget> Function(BuildContext context, int id)? actions;
  const PageEnfant({super.key, required this.titre, required this.chemin, required this.construire, this.actions});

  @override
  Widget build(BuildContext context) {
    final etat = EnfantsEtat.instance;
    return ListenableBuilder(
      listenable: etat,
      builder: (context, _) {
        final e = etat.actuel;
        if (e == null) {
          return Scaffold(
            appBar: barreHaut(titre),
            body: const EtatVide(icone: Icons.child_care, texte: "Ajoutez d'abord un enfant."),
          );
        }
        final id = e['id'] as int;
        return Scaffold(
          appBar: barreHaut(
            titre,
            sousTitre: '${e['prenom']} · ${e['classe'] ?? ''}',
            actions: actions?.call(context, id),
            // pas de « const » ici : les boutons doivent se redessiner quand on change d'enfant
            bas: etat.valides.length > 1 ? PreferredSize(preferredSize: const Size.fromHeight(52), child: ChoixEnfant()) : null,
          ),
          body: Chargeur(
            key: ValueKey('$titre-$id'),
            charger: () => Api.instance.get(chemin(id)),
            construire: (c, d, r) => construire(c, d, r, e),
          ),
        );
      },
    );
  }
}

/// Anneau de progression (taux de paiement, taux de présence).
class Anneau extends StatelessWidget {
  final double? valeur;
  final Color couleur;
  final double taille;
  const Anneau({super.key, required this.valeur, this.couleur = Couleurs.bleu, this.taille = 84});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: taille,
      height: taille,
      child: Stack(alignment: Alignment.center, children: [
        SizedBox(
          width: taille,
          height: taille,
          child: CircularProgressIndicator(
            value: ((valeur ?? 0) / 100).clamp(0.0, 1.0),
            strokeWidth: 9,
            backgroundColor: const Color(0xFFEEF2F7),
            color: couleur,
            strokeCap: StrokeCap.round,
          ),
        ),
        Text(valeur == null ? '–' : '${valeur!.round()}%', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
      ]),
    );
  }
}
