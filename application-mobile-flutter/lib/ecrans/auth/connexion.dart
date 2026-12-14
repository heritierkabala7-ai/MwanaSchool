import 'package:flutter/material.dart';

import '../../services/api.dart';
import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';
import '../accueil.dart';
import 'inscription.dart';
import 'mot_de_passe_oublie.dart';

/// Connexion du parent : par e-mail OU par numéro de téléphone + mot de passe.
class EcranConnexion extends StatefulWidget {
  final String? message;
  const EcranConnexion({super.key, this.message});

  @override
  State<EcranConnexion> createState() => _EcranConnexionState();
}

class _EcranConnexionState extends State<EcranConnexion> {
  final _identifiant = TextEditingController();
  final _mdp = TextEditingController();
  bool _parTelephone = false;
  bool _masque = true;
  bool _envoi = false;

  @override
  void initState() {
    super.initState();
    if (widget.message != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) => afficherMessage(context, widget.message!));
    }
  }

  @override
  void dispose() {
    _identifiant.dispose();
    _mdp.dispose();
    super.dispose();
  }

  Future<void> _connecter() async {
    var id = _identifiant.text.trim();
    if (id.isEmpty || _mdp.text.isEmpty) {
      afficherMessage(context, 'Remplissez tous les champs.', erreur: true);
      return;
    }
    if (_parTelephone) id = telephoneCongo(id);
    setState(() => _envoi = true);
    try {
      final r = await Api.instance.post('/api/auth/connexion', {'identifiant': id, 'mot_de_passe': _mdp.text, 'espace': 'parent'});
      await Api.instance.enregistrerSession(r);
      if (!mounted) return;
      Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => const EcranAccueil()));
    } catch (e) {
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  Future<void> _reglerServeur() async {
    final ctrl = TextEditingController(text: Api.instance.baseUrl);
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Adresse du serveur'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: ctrl, keyboardType: TextInputType.url, decoration: decorationChamp('URL', icone: Icons.dns_outlined)),
          const SizedBox(height: 10),
          const Text('Émulateur : http://10.0.2.2:5000\nTéléphone : http://IP-DU-PC:5000', style: TextStyle(fontSize: 12.5, color: Couleurs.texte3)),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Annuler')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Enregistrer')),
        ],
      ),
    );
    if (ok == true) {
      await Api.instance.definirServeur(ctrl.text);
      if (mounted) afficherMessage(context, 'Serveur : ${Api.instance.baseUrl}', succes: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Stack(children: [
          ListView(
            padding: const EdgeInsets.fromLTRB(22, 36, 22, 24),
            children: [
              Center(
                child: Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(gradient: Couleurs.degradeEntete, borderRadius: BorderRadius.circular(18)),
                  child: const Icon(Icons.school_rounded, color: Colors.white, size: 34),
                ),
              ),
              const SizedBox(height: 16),
              const Text('Bon retour !', textAlign: TextAlign.center, style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
              const SizedBox(height: 4),
              const Text('Connectez-vous pour suivre vos enfants.', textAlign: TextAlign.center, style: TextStyle(color: Couleurs.texte2)),
              const SizedBox(height: 26),
              SegmentedButton<bool>(
                segments: const [
                  ButtonSegment(value: false, label: Text('E-mail'), icon: Icon(Icons.mail_outline)),
                  ButtonSegment(value: true, label: Text('Téléphone'), icon: Icon(Icons.phone_outlined)),
                ],
                selected: {_parTelephone},
                onSelectionChanged: (s) => setState(() {
                  _parTelephone = s.first;
                  _identifiant.clear();
                }),
              ),
              const SizedBox(height: 18),
              TextField(
                controller: _identifiant,
                keyboardType: _parTelephone ? TextInputType.phone : TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                autofillHints: [_parTelephone ? AutofillHints.telephoneNumber : AutofillHints.email],
                decoration: decorationChamp(
                  _parTelephone ? 'Numéro de téléphone' : 'Adresse e-mail',
                  icone: _parTelephone ? Icons.phone_outlined : Icons.mail_outline,
                  prefixe: _parTelephone ? '+243 ' : null,
                ),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _mdp,
                obscureText: _masque,
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => _connecter(),
                decoration: decorationChamp(
                  'Mot de passe',
                  icone: Icons.lock_outline,
                  suffixe: IconButton(
                    icon: Icon(_masque ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                    onPressed: () => setState(() => _masque = !_masque),
                  ),
                ),
              ),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const EcranMotDePasseOublie())),
                  child: const Text('Mot de passe oublié ?'),
                ),
              ),
              const SizedBox(height: 6),
              FilledButton(
                style: styleBouton(),
                onPressed: _envoi ? null : _connecter,
                child: _envoi
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                    : const Text('Se connecter'),
              ),
              const SizedBox(height: 14),
              OutlinedButton(
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const EcranInscription())),
                child: const Text('Créer un compte parent'),
              ),
              const SizedBox(height: 22),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: Couleurs.orangePale, borderRadius: BorderRadius.circular(12)),
                child: const Text(
                  'Démo : josee.mbuyi@gmail.com ou 0810000001\nMot de passe : Parent@2026',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 12.5, color: Color(0xFF92400E)),
                ),
              ),
              const SizedBox(height: 18),
              const Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(Icons.verified_user_outlined, size: 16, color: Couleurs.vert),
                SizedBox(width: 6),
                Text('Données visibles uniquement par vous et l\'école', style: TextStyle(fontSize: 12, color: Couleurs.texte3)),
              ]),
            ],
          ),
          Positioned(
            top: 4,
            right: 4,
            child: IconButton(tooltip: 'Adresse du serveur', icon: const Icon(Icons.settings_outlined, color: Couleurs.texte3), onPressed: _reglerServeur),
          ),
        ]),
      ),
    );
  }
}
