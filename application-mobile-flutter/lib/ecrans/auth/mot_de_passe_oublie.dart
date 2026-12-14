import 'package:flutter/material.dart';

import '../../services/api.dart';
import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';

/// Mot de passe oublié : 1) e-mail ou téléphone  2) code à 6 chiffres + nouveau mot de passe  3) terminé.
class EcranMotDePasseOublie extends StatefulWidget {
  const EcranMotDePasseOublie({super.key});

  @override
  State<EcranMotDePasseOublie> createState() => _EcranMotDePasseOublieState();
}

class _EcranMotDePasseOublieState extends State<EcranMotDePasseOublie> {
  int _etape = 1;
  String _identifiant = '';
  bool _envoi = false;
  final _saisie = TextEditingController();
  final _code = TextEditingController();
  final _nouveau = TextEditingController();
  final _confirmation = TextEditingController();

  @override
  void dispose() {
    for (final c in [_saisie, _code, _nouveau, _confirmation]) {
      c.dispose();
    }
    super.dispose();
  }

  String _normaliser(String t) => t.contains('@') ? t.trim().toLowerCase() : telephoneCongo(t);

  Future<void> _demanderCode() async {
    if (_saisie.text.trim().isEmpty) {
      afficherMessage(context, 'Saisissez votre e-mail ou téléphone.', erreur: true);
      return;
    }
    _identifiant = _normaliser(_saisie.text);
    setState(() => _envoi = true);
    try {
      final r = await Api.instance.post('/api/auth/mot-de-passe-oublie', {'identifiant': _identifiant});
      if (r['code_dev'] != null) {
        _code.text = r['code_dev'].toString();
        if (mounted) afficherMessage(context, 'Mode développement : code ${r['code_dev']}');
      }
      setState(() => _etape = 2);
    } catch (e) {
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  Future<void> _changer() async {
    if (_code.text.trim().length != 6) {
      afficherMessage(context, 'Le code contient 6 chiffres.', erreur: true);
      return;
    }
    if (_nouveau.text.length < 8) {
      afficherMessage(context, 'Mot de passe : 8 caractères minimum.', erreur: true);
      return;
    }
    if (_nouveau.text != _confirmation.text) {
      afficherMessage(context, 'Les mots de passe sont différents.', erreur: true);
      return;
    }
    setState(() => _envoi = true);
    try {
      await Api.instance.post('/api/auth/reinitialiser', {'identifiant': _identifiant, 'code': _code.text.trim(), 'nouveau_mot_de_passe': _nouveau.text});
      setState(() => _etape = 3);
    } catch (e) {
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  Widget _indicateur() {
    Widget rond(int n) => CircleAvatar(
          radius: 16,
          backgroundColor: n <= _etape ? Couleurs.bleu : const Color(0xFFEEF2F7),
          child: Text('$n', style: TextStyle(color: n <= _etape ? Colors.white : Couleurs.texte3, fontWeight: FontWeight.w700)),
        );
    Widget trait() => Container(width: 44, height: 2, color: Couleurs.bordure);
    return Row(mainAxisAlignment: MainAxisAlignment.center, children: [rond(1), trait(), rond(2), trait(), rond(3)]);
  }

  @override
  Widget build(BuildContext context) {
    final bouton = (String texte, VoidCallback action) => FilledButton(
          style: styleBouton(),
          onPressed: _envoi ? null : action,
          child: _envoi ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : Text(texte),
        );
    return Scaffold(
      appBar: barreHaut('Mot de passe oublié'),
      body: ListView(
        padding: const EdgeInsets.all(22),
        children: [
          _indicateur(),
          const SizedBox(height: 24),
          if (_etape == 1) ...[
            const Text('Entrez l\'e-mail ou le numéro de téléphone de votre compte. Nous vous envoyons un code à 6 chiffres.',
                textAlign: TextAlign.center, style: TextStyle(color: Couleurs.texte2)),
            const SizedBox(height: 18),
            TextField(controller: _saisie, decoration: decorationChamp('E-mail ou téléphone', icone: Icons.person_outline)),
            const SizedBox(height: 18),
            bouton('Recevoir le code', _demanderCode),
          ],
          if (_etape == 2) ...[
            Text('Code envoyé à $_identifiant. Il expire dans 15 minutes.', textAlign: TextAlign.center, style: const TextStyle(color: Couleurs.texte2)),
            const SizedBox(height: 18),
            TextField(
              controller: _code,
              keyboardType: TextInputType.number,
              maxLength: 6,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 24, letterSpacing: 10, fontWeight: FontWeight.w800),
              decoration: decorationChamp('Code à 6 chiffres'),
            ),
            const SizedBox(height: 8),
            TextField(controller: _nouveau, obscureText: true, decoration: decorationChamp('Nouveau mot de passe', icone: Icons.lock_outline)),
            const SizedBox(height: 14),
            TextField(controller: _confirmation, obscureText: true, decoration: decorationChamp('Confirmer', icone: Icons.lock_outline)),
            const SizedBox(height: 18),
            bouton('Changer le mot de passe', _changer),
            TextButton(onPressed: _envoi ? null : _demanderCode, child: const Text('Renvoyer le code')),
          ],
          if (_etape == 3) ...[
            const CircleAvatar(radius: 38, backgroundColor: Couleurs.vertPale, child: Icon(Icons.check_rounded, color: Couleurs.vert, size: 42)),
            const SizedBox(height: 14),
            const Text('Mot de passe modifié', textAlign: TextAlign.center, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            const Text('Vous pouvez maintenant vous connecter.', textAlign: TextAlign.center, style: TextStyle(color: Couleurs.texte2)),
            const SizedBox(height: 22),
            bouton('Se connecter', () => Navigator.pop(context)),
          ],
        ],
      ),
    );
  }
}
