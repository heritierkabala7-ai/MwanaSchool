import 'dart:async';

import 'package:flutter/material.dart';

import '../../services/api.dart';
import '../../services/enfants.dart';
import '../../services/format.dart';
import '../../theme.dart';
import '../../widgets/communs.dart';

/// Liste des conversations avec l'école (titulaire, direction, comptabilité).
class ListeConversations extends StatefulWidget {
  final bool integree;
  const ListeConversations({super.key, this.integree = false});

  @override
  State<ListeConversations> createState() => _ListeConversationsState();
}

class _ListeConversationsState extends State<ListeConversations> {
  Key _cle = UniqueKey();

  void _recharger() => setState(() => _cle = UniqueKey());

  Future<void> _nouveau() async {
    final enfants = EnfantsEtat.instance.valides;
    if (enfants.isEmpty) {
      afficherMessage(context, "Ajoutez d'abord un enfant.");
      return;
    }
    int eleveId = EnfantsEtat.instance.idChoisi ?? enfants.first['id'] as int;
    String destinataire = 'titulaire';
    final texte = TextEditingController();
    final id = await showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (c) => StatefulBuilder(
        builder: (c, setLocal) => Padding(
          padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.of(c).viewInsets.bottom + 20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('Nouveau message', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
            const SizedBox(height: 16),
            DropdownButtonFormField<int>(
              value: eleveId,
              decoration: decorationChamp('Concernant'),
              items: [for (final e in enfants) DropdownMenuItem(value: e['id'] as int, child: Text('${e['prenom']} — ${e['classe']}'))],
              onChanged: (v) => setLocal(() => eleveId = v ?? eleveId),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              value: destinataire,
              decoration: decorationChamp('À qui écrire ?'),
              items: const [
                DropdownMenuItem(value: 'titulaire', child: Text('Le titulaire de classe')),
                DropdownMenuItem(value: 'direction', child: Text('La direction')),
                DropdownMenuItem(value: 'comptabilite', child: Text('La comptabilité')),
              ],
              onChanged: (v) => setLocal(() => destinataire = v ?? destinataire),
            ),
            const SizedBox(height: 12),
            TextField(controller: texte, minLines: 3, maxLines: 6, decoration: decorationChamp('Message')),
            const SizedBox(height: 16),
            FilledButton.icon(
              style: styleBouton(),
              icon: const Icon(Icons.send_rounded),
              label: const Text('Envoyer'),
              onPressed: () async {
                if (texte.text.trim().isEmpty) return;
                try {
                  final r = await Api.instance.post('/api/parent/conversations', {'eleve_id': eleveId, 'destinataire': destinataire, 'texte': texte.text.trim()});
                  if (c.mounted) Navigator.pop(c, (r['conversation_id'] as num?)?.toInt());
                } catch (e) {
                  if (c.mounted) afficherMessage(c, e.toString(), erreur: true);
                }
              },
            ),
          ]),
        ),
      ),
    );
    if (id != null && mounted) {
      await Navigator.push(context, MaterialPageRoute(builder: (_) => EcranConversation(id: id)));
      _recharger();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: barreHaut("Discussion avec l'école"),
      floatingActionButton: FloatingActionButton.extended(
        heroTag: widget.integree ? 'fab-onglet' : 'fab-page',
        onPressed: _nouveau,
        icon: const Icon(Icons.edit_outlined),
        label: const Text('Nouveau'),
      ),
      body: Chargeur(
        key: _cle,
        charger: () => Api.instance.get('/api/parent/conversations'),
        construire: (context, d, recharger) {
          final convs = (d['conversations'] as List).map((c) => Map<String, dynamic>.from(c as Map)).toList();
          if (convs.isEmpty) {
            return ListView(children: const [EtatVide(icone: Icons.forum_outlined, texte: 'Aucune conversation.\nÉcrivez au titulaire, à la direction ou à la comptabilité.')]);
          }
          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
            itemCount: convs.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (c, i) {
              final x = convs[i];
              final dest = x['destinataire'];
              final couleur = dest == 'titulaire' ? Couleurs.bleu : (dest == 'direction' ? Couleurs.violet : Couleurs.vert);
              final ic = dest == 'titulaire' ? Icons.person_outline : (dest == 'direction' ? Icons.apartment_rounded : Icons.account_balance_wallet_outlined);
              final nonLus = (x['non_lus'] as num?)?.toInt() ?? 0;
              return Carte(
                onTap: () async {
                  await Navigator.push(context, MaterialPageRoute(builder: (_) => EcranConversation(id: x['id'] as int)));
                  _recharger();
                },
                child: Row(children: [
                  CircleAvatar(backgroundColor: couleur, child: Icon(ic, color: Colors.white, size: 20)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${x['interlocuteur']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text('${x['role']}${x['eleve'] != null ? ' · ${x['eleve']}' : ''}', style: const TextStyle(fontSize: 12, color: Couleurs.texte3)),
                      Text((x['dernier'] ?? '').toString(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, color: Couleurs.texte2)),
                    ]),
                  ),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(ilYa(x['maj_le']), style: const TextStyle(fontSize: 11.5, color: Couleurs.texte3)),
                    if (nonLus > 0) Padding(padding: const EdgeInsets.only(top: 4), child: Badge(label: Text('$nonLus'))),
                  ]),
                ]),
              );
            },
          );
        },
      ),
    );
  }
}

/// Une conversation : bulles de messages, accusés de lecture, envoi.
class EcranConversation extends StatefulWidget {
  final int id;
  const EcranConversation({super.key, required this.id});

  @override
  State<EcranConversation> createState() => _EcranConversationState();
}

class _EcranConversationState extends State<EcranConversation> {
  List<Map<String, dynamic>> _messages = [];
  String _titre = 'Conversation';
  String _sousTitre = '';
  String _horaires = '';
  bool _chargement = true;
  String? _erreur;
  final _texte = TextEditingController();
  final _defilement = ScrollController();
  Timer? _minuterie;

  @override
  void initState() {
    super.initState();
    _charger(defiler: true);
    _minuterie = Timer.periodic(const Duration(seconds: 15), (_) => _charger());
  }

  @override
  void dispose() {
    _minuterie?.cancel();
    _texte.dispose();
    _defilement.dispose();
    super.dispose();
  }

  Future<void> _charger({bool defiler = false}) async {
    try {
      final r = await Api.instance.get('/api/parent/conversations/${widget.id}/messages');
      if (!mounted) return;
      setState(() {
        _messages = (r['messages'] as List).map((m) => Map<String, dynamic>.from(m as Map)).toList();
        _titre = (r['interlocuteur'] ?? 'Conversation').toString();
        _sousTitre = '${r['role'] ?? ''}${r['eleve'] != null ? ' · ${r['eleve']}' : ''}';
        _horaires = (r['horaires'] ?? '').toString();
        _chargement = false;
        _erreur = null;
      });
      if (defiler) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (_defilement.hasClients) _defilement.jumpTo(_defilement.position.maxScrollExtent);
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _chargement = false;
          _erreur = e.toString();
        });
      }
    }
  }

  Future<void> _envoyer() async {
    final t = _texte.text.trim();
    if (t.isEmpty) return;
    _texte.clear();
    try {
      await Api.instance.post('/api/parent/conversations/${widget.id}/messages', {'texte': t});
      await _charger(defiler: true);
    } catch (e) {
      _texte.text = t;
      if (mounted) afficherMessage(context, e.toString(), erreur: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: barreHaut(_titre, sousTitre: _sousTitre),
      body: Column(children: [
        Expanded(
          child: _chargement
              ? const Center(child: CircularProgressIndicator())
              : _erreur != null
                  ? EtatVide(icone: Icons.wifi_off_rounded, texte: _erreur!)
                  : ListView(
                      controller: _defilement,
                      padding: const EdgeInsets.all(14),
                      children: [
                        if (_horaires.isNotEmpty)
                          Center(
                            child: Container(
                              margin: const EdgeInsets.only(bottom: 10),
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                              decoration: BoxDecoration(color: const Color(0xFFE9EEF7), borderRadius: BorderRadius.circular(99)),
                              child: Text(_horaires, style: const TextStyle(fontSize: 12, color: Couleurs.texte2)),
                            ),
                          ),
                        for (final m in _messages) _bulle(m),
                      ],
                    ),
        ),
        SafeArea(
          top: false,
          child: Container(
            padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
            decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: Couleurs.bordure))),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _texte,
                  minLines: 1,
                  maxLines: 4,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: InputDecoration(
                    hintText: 'Écrire un message…',
                    filled: true,
                    fillColor: Couleurs.fond,
                    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(22), borderSide: BorderSide.none),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filled(onPressed: _envoyer, icon: const Icon(Icons.send_rounded)),
            ]),
          ),
        ),
      ]),
    );
  }

  Widget _bulle(Map<String, dynamic> m) {
    final moi = m['moi'] == true;
    final piece = m['piece_jointe'];
    return Align(
      alignment: moi ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.78),
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
        decoration: BoxDecoration(
          gradient: moi ? const LinearGradient(colors: [Couleurs.bleu, Couleurs.bleuClair]) : null,
          color: moi ? null : Colors.white,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(18),
            topRight: const Radius.circular(18),
            bottomLeft: Radius.circular(moi ? 18 : 4),
            bottomRight: Radius.circular(moi ? 4 : 18),
          ),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (!moi) Text(m['auteur'].toString(), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Couleurs.bleu)),
          if ((m['texte'] ?? '').toString().isNotEmpty) Text(m['texte'].toString(), style: TextStyle(color: moi ? Colors.white : Couleurs.texte, fontSize: 14.5)),
          if (piece != null)
            InkWell(
              onTap: () => ouvrirPdf(context, '/api/fichiers/${Uri.encodeComponent(piece.toString())}'),
              child: Container(
                margin: const EdgeInsets.only(top: 6),
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(color: (moi ? Colors.white : Couleurs.texte).withAlpha(24), borderRadius: BorderRadius.circular(10)),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  Icon(Icons.insert_drive_file_outlined, size: 18, color: moi ? Colors.white : Couleurs.texte),
                  const SizedBox(width: 6),
                  Flexible(
                    child: Text(piece.toString().replaceFirst(RegExp(r'^[a-f0-9]{10}_'), ''),
                        overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w600, color: moi ? Colors.white : Couleurs.texte)),
                  ),
                ]),
              ),
            ),
          const SizedBox(height: 4),
          Align(
            alignment: Alignment.bottomRight,
            child: Text(
              '${heure(m['date'])}${moi ? (m['lu'] == 1 || m['lu'] == true ? ' · ✓✓ Lu' : ' · ✓ Envoyé') : ''}',
              style: TextStyle(fontSize: 11, color: moi ? Colors.white70 : Couleurs.texte3),
            ),
          ),
        ]),
      ),
    );
  }
}
