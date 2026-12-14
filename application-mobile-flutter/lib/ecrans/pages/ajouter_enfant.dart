import 'package:flutter/material.dart';

import '../../services/api.dart';
import '../../services/enfants.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';

/// Ajouter un enfant : matricule + code de vérification remis par l'école.
class EcranAjouterEnfant extends StatefulWidget {
  const EcranAjouterEnfant({super.key});

  @override
  State<EcranAjouterEnfant> createState() => _EcranAjouterEnfantState();
}

class _EcranAjouterEnfantState extends State<EcranAjouterEnfant> {
  final _matricule = TextEditingController();
  final _code = TextEditingController();
  String _lien = 'mere';
  Map<String, dynamic>? _apercu;
  String? _erreurApercu;
  bool _envoi = false;
  String? _succes;

  @override
  void dispose() {
    _matricule.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _verifier() async {
    final m = _matricule.text.trim().toUpperCase();
    if (m.length < 6) return;
    try {
      final r = await Api.instance.get('/api/parent/verifier-matricule/${Uri.encodeComponent(m)}');
      setState(() {
        _apercu = Map<String, dynamic>.from(r['eleve'] as Map);
        _erreurApercu = null;
      });
    } catch (_) {
      setState(() {
        _apercu = null;
        _erreurApercu = 'Aucun élève trouvé avec ce matricule.';
      });
    }
  }

  void _formaterCode(String v) {
    final chiffres = v.replaceAll(RegExp(r'\D'), '');
    final coupe = chiffres.length > 6 ? chiffres.substring(0, 6) : chiffres;
    final buffer = StringBuffer();
    for (var i = 0; i < coupe.length; i++) {
      if (i > 0 && i % 2 == 0) buffer.write('-');
      buffer.write(coupe[i]);
    }
    final texte = buffer.toString();
    if (texte != v) {
      _code.value = TextEditingValue(text: texte, selection: TextSelection.collapsed(offset: texte.length));
    }
  }

  Future<void> _envoyer() async {
    if (_matricule.text.trim().isEmpty || _code.text.trim().isEmpty) {
      afficherMessage(context, 'Saisissez le matricule et le code.', erreur: true);
      return;
    }
    setState(() => _envoi = true);
    try {
      final r = await Api.instance.post('/api/parent/enfants', {'matricule': _matricule.text.trim().toUpperCase(), 'code': _code.text.trim(), 'lien': _lien});
      await EnfantsEtat.instance.recharger();
      setState(() => _succes = (r['message'] ?? 'Demande envoyée.').toString());
    } catch (e) {
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    } finally {
      if (mounted) setState(() => _envoi = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: barreHaut('Ajouter un enfant'),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (_succes != null)
          Carte(
            padding: const EdgeInsets.all(24),
            child: Column(children: [
              const CircleAvatar(radius: 36, backgroundColor: Couleurs.vertPale, child: Icon(Icons.check_rounded, color: Couleurs.vert, size: 40)),
              const SizedBox(height: 12),
              const Text('Demande envoyée', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Text(_succes!, textAlign: TextAlign.center, style: const TextStyle(color: Couleurs.texte2)),
              const SizedBox(height: 18),
              FilledButton(style: styleBouton(), onPressed: () => Navigator.pop(context), child: const Text("Retour à l'accueil")),
            ]),
          )
        else ...[
          Carte(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text("Saisissez le matricule de votre enfant et le code de vérification remis par l'école. L'école confirme ensuite le lien.",
                  style: TextStyle(color: Couleurs.texte2)),
              const SizedBox(height: 18),
              Focus(
                onFocusChange: (f) {
                  if (!f) _verifier();
                },
                child: TextField(
                  controller: _matricule,
                  textCapitalization: TextCapitalization.characters,
                  decoration: decorationChamp("Matricule de l'élève", icone: Icons.badge_outlined, aide: 'ex. CSB-2026-0142'),
                  onSubmitted: (_) => _verifier(),
                ),
              ),
              if (_apercu != null)
                Container(
                  margin: const EdgeInsets.only(top: 10),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: Couleurs.bleuPale, borderRadius: BorderRadius.circular(12)),
                  child: Row(children: [
                    const Icon(Icons.verified_rounded, color: Couleurs.bleu),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text('${_apercu!['prenom']} ${_apercu!['nom']}\n${_apercu!['classe']} · ${_apercu!['ecole']}',
                          style: const TextStyle(fontWeight: FontWeight.w600, color: Couleurs.marine)),
                    ),
                  ]),
                ),
              if (_erreurApercu != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_erreurApercu!, style: const TextStyle(color: Couleurs.rouge, fontSize: 12.5))),
              const SizedBox(height: 14),
              TextField(
                controller: _code,
                keyboardType: TextInputType.number,
                onChanged: _formaterCode,
                decoration: decorationChamp('Code de vérification', icone: Icons.pin_outlined, aide: "Fourni par l'école, ex. 48-21-76"),
              ),
              const SizedBox(height: 14),
              const Text("Votre lien avec l'élève", style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Couleurs.texte2)),
              const SizedBox(height: 8),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'mere', label: Text('Mère')),
                  ButtonSegment(value: 'pere', label: Text('Père')),
                  ButtonSegment(value: 'tuteur', label: Text('Tuteur')),
                ],
                selected: {_lien},
                onSelectionChanged: (s) => setState(() => _lien = s.first),
              ),
              const SizedBox(height: 18),
              FilledButton.icon(
                style: styleBouton(),
                onPressed: _envoi ? null : _envoyer,
                icon: _envoi ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Icon(Icons.add),
                label: const Text('Ajouter à mes enfants'),
              ),
            ]),
          ),
          const SizedBox(height: 14),
          const Carte(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              TitreSection('Où trouver ces informations ?'),
              Text(
                "Le matricule et le code figurent sur la fiche d'inscription ou sur le papier « Accès parents MwanaSchool » remis par le secrétariat. "
                'Vous pouvez suivre plusieurs enfants, même inscrits dans des écoles différentes.',
                style: TextStyle(color: Couleurs.texte2),
              ),
            ]),
          ),
        ],
      ]),
    );
  }
}
