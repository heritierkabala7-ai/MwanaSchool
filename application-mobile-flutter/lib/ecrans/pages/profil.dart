import 'package:flutter/material.dart';

import '../../services/api.dart';
import '../../services/enfants.dart';
import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';
import '../auth/connexion.dart';

/// Profil du parent : informations, mot de passe, enfants suivis, déconnexion.
class EcranProfil extends StatefulWidget {
  const EcranProfil({super.key});

  @override
  State<EcranProfil> createState() => _EcranProfilState();
}

class _EcranProfilState extends State<EcranProfil> {
  late final TextEditingController _prenom;
  late final TextEditingController _nom;
  late final TextEditingController _email;
  late final TextEditingController _tel;
  final _ancien = TextEditingController();
  final _nouveau = TextEditingController();
  bool _envoi = false;

  @override
  void initState() {
    super.initState();
    final u = Api.instance.utilisateur ?? {};
    _prenom = TextEditingController(text: (u['prenom'] ?? '').toString());
    _nom = TextEditingController(text: (u['nom'] ?? '').toString());
    _email = TextEditingController(text: (u['email'] ?? '').toString());
    _tel = TextEditingController(text: (u['telephone'] ?? '').toString());
  }

  @override
  void dispose() {
    for (final c in [_prenom, _nom, _email, _tel, _ancien, _nouveau]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _enregistrer() async {
    setState(() => _envoi = true);
    try {
      final r = await Api.instance.put('/api/auth/profil', {
        'prenom': _prenom.text.trim(),
        'nom': _nom.text.trim(),
        'email': _email.text.trim(),
        'telephone': _tel.text.trim(),
      });
      await Api.instance.majUtilisateur(Map<String, dynamic>.from(r['utilisateur'] as Map));
      if (mounted) afficherMessage(context, 'Profil mis à jour.', succes: true);
    } catch (e) {
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  Future<void> _changerMdp() async {
    try {
      await Api.instance.put('/api/auth/mot-de-passe', {'ancien': _ancien.text, 'nouveau': _nouveau.text});
      _ancien.clear();
      _nouveau.clear();
      if (mounted) afficherMessage(context, 'Mot de passe modifié.', succes: true);
    } catch (e) {
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    }
  }

  Future<void> _deconnexion() async {
    await Api.instance.deconnecter();
    EnfantsEtat.instance.vider();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute(builder: (_) => const EcranConnexion()), (route) => false);
  }

  @override
  Widget build(BuildContext context) {
    final enfants = EnfantsEtat.instance.enfants;
    const liens = {'pere': 'Père', 'mere': 'Mère', 'tuteur': 'Tuteur'};
    return Scaffold(
      appBar: barreHaut('Mon profil'),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Carte(
          padding: const EdgeInsets.all(22),
          child: Column(children: [
            Container(
              width: 84,
              height: 84,
              alignment: Alignment.center,
              decoration: const BoxDecoration(gradient: Couleurs.degradeEntete, shape: BoxShape.circle),
              child: Text(initiales(_prenom.text, _nom.text), style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800)),
            ),
            const SizedBox(height: 10),
            Text('${_prenom.text} ${_nom.text}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            Text('Compte parent · ${EnfantsEtat.instance.valides.length} enfant(s) suivi(s)', style: const TextStyle(color: Couleurs.texte3)),
          ]),
        ),
        const SizedBox(height: 14),
        Carte(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const TitreSection('Mes informations'),
            TextField(controller: _prenom, decoration: decorationChamp('Prénom')),
            const SizedBox(height: 12),
            TextField(controller: _nom, decoration: decorationChamp('Nom')),
            const SizedBox(height: 12),
            TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: decorationChamp('E-mail', icone: Icons.mail_outline)),
            const SizedBox(height: 12),
            TextField(controller: _tel, keyboardType: TextInputType.phone, decoration: decorationChamp('Téléphone', icone: Icons.phone_outlined)),
            const SizedBox(height: 14),
            FilledButton(style: styleBouton(), onPressed: _envoi ? null : _enregistrer, child: const Text('Enregistrer')),
          ]),
        ),
        const SizedBox(height: 14),
        Carte(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const TitreSection('Changer le mot de passe'),
            TextField(controller: _ancien, obscureText: true, decoration: decorationChamp('Mot de passe actuel', icone: Icons.lock_outline)),
            const SizedBox(height: 12),
            TextField(controller: _nouveau, obscureText: true, decoration: decorationChamp('Nouveau mot de passe', icone: Icons.lock_reset, aide: '8 caractères, lettres et chiffres')),
            const SizedBox(height: 14),
            OutlinedButton(
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
              onPressed: _changerMdp,
              child: const Text('Modifier le mot de passe'),
            ),
          ]),
        ),
        const SizedBox(height: 14),
        Carte(
          child: Column(children: [
            const TitreSection('Mes enfants'),
            for (final e in enfants)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: AvatarEnfant(e, taille: 40),
                title: Text('${e['prenom']} ${e['nom']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text('${e['classe'] ?? ''} · ${e['ecole']}'),
                trailing: e['statut_lien'] == 'valide' ? Pastille.verte(liens[e['lien']] ?? 'Parent') : const Pastille.orange('En attente'),
              ),
          ]),
        ),
        const SizedBox(height: 18),
        FilledButton.icon(
          style: styleBouton(couleur: Couleurs.rouge),
          onPressed: _deconnexion,
          icon: const Icon(Icons.logout_rounded),
          label: const Text('Se déconnecter'),
        ),
      ]),
    );
  }
}
