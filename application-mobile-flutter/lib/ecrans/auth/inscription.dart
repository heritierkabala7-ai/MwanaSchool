import 'package:flutter/material.dart';

import '../../services/api.dart';
import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';
import '../accueil.dart';

/// Création d'un compte parent (e-mail et/ou téléphone + mot de passe).
class EcranInscription extends StatefulWidget {
  const EcranInscription({super.key});

  @override
  State<EcranInscription> createState() => _EcranInscriptionState();
}

class _EcranInscriptionState extends State<EcranInscription> {
  final _cle = GlobalKey<FormState>();
  final _prenom = TextEditingController();
  final _nom = TextEditingController();
  final _email = TextEditingController();
  final _tel = TextEditingController();
  final _mdp = TextEditingController();
  final _confirmation = TextEditingController();
  bool _masque = true;
  bool _accepte = false;
  bool _envoi = false;

  @override
  void dispose() {
    for (final c in [_prenom, _nom, _email, _tel, _mdp, _confirmation]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _creer() async {
    if (!_cle.currentState!.validate()) return;
    if (_email.text.trim().isEmpty && _tel.text.trim().isEmpty) {
      afficherMessage(context, 'Indiquez un e-mail ou un numéro de téléphone.', erreur: true);
      return;
    }
    if (!_accepte) {
      afficherMessage(context, 'Veuillez accepter les conditions.', erreur: true);
      return;
    }
    setState(() => _envoi = true);
    try {
      final r = await Api.instance.post('/api/auth/inscription', {
        'prenom': _prenom.text.trim(),
        'nom': _nom.text.trim(),
        'email': _email.text.trim(),
        'telephone': _tel.text.trim().isEmpty ? '' : telephoneCongo(_tel.text),
        'mot_de_passe': _mdp.text,
      });
      await Api.instance.enregistrerSession(r);
      if (!mounted) return;
      Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute(builder: (_) => const EcranAccueil(ouvrirAjout: true)), (route) => false);
    } catch (e) {
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: barreHaut('Créer un compte parent', sousTitre: 'Gratuit · moins d\'une minute'),
      body: Form(
        key: _cle,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Row(children: [
              Expanded(
                child: TextFormField(
                  controller: _prenom,
                  textCapitalization: TextCapitalization.words,
                  decoration: decorationChamp('Prénom'),
                  validator: (v) => (v ?? '').trim().isEmpty ? 'Obligatoire' : null,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: TextFormField(
                  controller: _nom,
                  textCapitalization: TextCapitalization.words,
                  decoration: decorationChamp('Nom'),
                  validator: (v) => (v ?? '').trim().isEmpty ? 'Obligatoire' : null,
                ),
              ),
            ]),
            const SizedBox(height: 14),
            TextFormField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              decoration: decorationChamp('Adresse e-mail', icone: Icons.mail_outline),
              validator: (v) {
                final t = (v ?? '').trim();
                if (t.isEmpty) return null;
                return RegExp(r'^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$').hasMatch(t) ? null : 'E-mail invalide';
              },
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _tel,
              keyboardType: TextInputType.phone,
              decoration: decorationChamp('Numéro de téléphone', icone: Icons.phone_outlined, prefixe: '+243 ', aide: 'Au moins l\'e-mail ou le téléphone. Sert aussi aux SMS de secours.'),
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _mdp,
              obscureText: _masque,
              decoration: decorationChamp(
                'Mot de passe',
                icone: Icons.lock_outline,
                aide: '8 caractères minimum, avec lettres et chiffres',
                suffixe: IconButton(
                  icon: Icon(_masque ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                  onPressed: () => setState(() => _masque = !_masque),
                ),
              ),
              validator: (v) {
                final t = v ?? '';
                if (t.length < 8) return '8 caractères minimum';
                if (!RegExp(r'\d').hasMatch(t) || !RegExp(r'[A-Za-z]').hasMatch(t)) return 'Lettres et chiffres obligatoires';
                return null;
              },
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _confirmation,
              obscureText: true,
              decoration: decorationChamp('Confirmer le mot de passe', icone: Icons.lock_outline),
              validator: (v) => v != _mdp.text ? 'Les mots de passe sont différents' : null,
            ),
            const SizedBox(height: 8),
            CheckboxListTile(
              value: _accepte,
              onChanged: (v) => setState(() => _accepte = v ?? false),
              controlAffinity: ListTileControlAffinity.leading,
              contentPadding: EdgeInsets.zero,
              title: const Text('J\'accepte que mes données servent uniquement au suivi scolaire de mes enfants.', style: TextStyle(fontSize: 13.5, color: Couleurs.texte2)),
            ),
            const SizedBox(height: 10),
            FilledButton(
              style: styleBouton(),
              onPressed: _envoi ? null : _creer,
              child: _envoi
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                  : const Text('Créer mon compte'),
            ),
          ],
        ),
      ),
    );
  }
}
