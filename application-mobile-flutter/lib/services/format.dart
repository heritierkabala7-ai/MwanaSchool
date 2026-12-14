/// Petites fonctions de mise en forme (nombres, dates, montants) en français.

const List<String> moisCourts = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const List<String> moisLongs = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

double? nombre(dynamic v) {
  if (v == null) return null;
  if (v is num) return v.toDouble();
  return double.tryParse(v.toString());
}

String _virgule(double n) {
  if (n == n.roundToDouble()) return n.toStringAsFixed(0);
  return n.toStringAsFixed(1).replaceAll('.', ',');
}

String pct(dynamic v) {
  final n = nombre(v);
  return n == null ? '–' : '${_virgule(n)} %';
}

String note(dynamic v) {
  final n = nombre(v);
  return n == null ? '–' : _virgule(n);
}

String montant(dynamic v, [String devise = 'USD']) {
  final n = nombre(v) ?? 0;
  final t = n == n.roundToDouble() ? n.toStringAsFixed(0) : n.toStringAsFixed(2).replaceAll('.', ',');
  return devise == 'CDF' ? '$t FC' : '$t \$';
}

DateTime? versDate(dynamic s) {
  if (s == null) return null;
  return DateTime.tryParse(s.toString());
}

String dateCourte(dynamic s) {
  final d = versDate(s);
  if (d == null) return '–';
  return '${d.day} ${moisCourts[d.month - 1]} ${d.year}';
}

String heure(dynamic s) {
  final d = versDate(s);
  if (d == null) return '';
  return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
}

String ilYa(dynamic s) {
  final d = versDate(s);
  if (d == null) return '';
  final minutes = DateTime.now().difference(d).inMinutes;
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return 'il y a $minutes min';
  if (minutes < 1440) return 'il y a ${minutes ~/ 60} h';
  if (minutes < 2880) return 'hier';
  return dateCourte(s);
}

int joursAvant(dynamic s) {
  final d = versDate(s);
  if (d == null) return 0;
  final maintenant = DateTime.now();
  final aujourdhui = DateTime(maintenant.year, maintenant.month, maintenant.day);
  return DateTime(d.year, d.month, d.day).difference(aujourdhui).inDays;
}

String initiales(dynamic prenom, dynamic nom) {
  final p = (prenom ?? '').toString();
  final n = (nom ?? '').toString();
  return ((p.isNotEmpty ? p[0] : '') + (n.isNotEmpty ? n[0] : '')).toUpperCase();
}

/// '0810000000' ou '81 000 0000' -> '+243810000000'
String telephoneCongo(String saisie) {
  final chiffres = saisie.replaceAll(RegExp(r'\D'), '');
  var local = chiffres;
  if (local.startsWith('243')) local = local.substring(3);
  if (local.startsWith('0')) local = local.substring(1);
  return '+243$local';
}
