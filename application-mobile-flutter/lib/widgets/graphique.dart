import 'package:flutter/material.dart';

import '../theme.dart';

/// Courbe d'évolution (élève en bleu, moyenne de la classe en gris pointillé).
class GraphiqueCourbe extends StatelessWidget {
  final List<String> etiquettes;
  final List<double?> eleve;
  final List<double?> classe;
  const GraphiqueCourbe({super.key, required this.etiquettes, required this.eleve, required this.classe});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 210,
      width: double.infinity,
      child: CustomPaint(painter: _PeintreCourbe(etiquettes, eleve, classe)),
    );
  }
}

class _PeintreCourbe extends CustomPainter {
  final List<String> etiquettes;
  final List<double?> eleve;
  final List<double?> classe;
  _PeintreCourbe(this.etiquettes, this.eleve, this.classe);

  static const double gauche = 30, droite = 12, haut = 22, bas = 26;

  Offset _point(Size s, int i, double v) {
    final n = etiquettes.length > 1 ? etiquettes.length - 1 : 1;
    final x = gauche + i * (s.width - gauche - droite) / n;
    final y = s.height - bas - v / 100 * (s.height - haut - bas);
    return Offset(x, y);
  }

  void _texte(Canvas c, String t, Offset o, {double taille = 10.5, Color couleur = Couleurs.texte3, bool gras = false}) {
    final tp = TextPainter(
      text: TextSpan(text: t, style: TextStyle(fontSize: taille, color: couleur, fontWeight: gras ? FontWeight.w700 : FontWeight.w400)),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(c, Offset(o.dx - tp.width / 2, o.dy - tp.height / 2));
  }

  @override
  void paint(Canvas canvas, Size size) {
    final grille = Paint()
      ..color = const Color(0xFFEEF2F7)
      ..strokeWidth = 1;
    for (final g in [0, 25, 50, 75, 100]) {
      final y = _point(size, 0, g.toDouble()).dy;
      canvas.drawLine(Offset(gauche, y), Offset(size.width - droite, y), grille);
      _texte(canvas, '$g', Offset(gauche - 14, y));
    }
    // seuil de réussite (50 %)
    final ySeuil = _point(size, 0, 50).dy;
    final seuil = Paint()
      ..color = Couleurs.rouge.withAlpha(110)
      ..strokeWidth = 1.2;
    for (double x = gauche; x < size.width - droite; x += 10) {
      canvas.drawLine(Offset(x, ySeuil), Offset(x + 5, ySeuil), seuil);
    }
    for (var i = 0; i < etiquettes.length; i++) {
      _texte(canvas, etiquettes[i], Offset(_point(size, i, 0).dx, size.height - 9));
    }
    _serie(canvas, size, classe, const Color(0xFF94A3B8), false);
    _serie(canvas, size, eleve, Couleurs.bleu, true);
  }

  void _serie(Canvas canvas, Size size, List<double?> valeurs, Color couleur, bool principale) {
    final points = <Offset>[];
    final vals = <double>[];
    for (var i = 0; i < valeurs.length; i++) {
      final v = valeurs[i];
      if (v != null) {
        points.add(_point(size, i, v));
        vals.add(v);
      }
    }
    if (points.isEmpty) return;
    final chemin = Path()..moveTo(points.first.dx, points.first.dy);
    for (final p in points.skip(1)) {
      chemin.lineTo(p.dx, p.dy);
    }
    if (principale && points.length > 1) {
      final aire = Path.from(chemin)
        ..lineTo(points.last.dx, size.height - bas)
        ..lineTo(points.first.dx, size.height - bas)
        ..close();
      canvas.drawPath(
        aire,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [couleur.withAlpha(60), couleur.withAlpha(0)],
          ).createShader(Rect.fromLTWH(0, 0, size.width, size.height)),
      );
    }
    canvas.drawPath(
      chemin,
      Paint()
        ..color = couleur
        ..style = PaintingStyle.stroke
        ..strokeWidth = principale ? 3 : 2
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
    for (var k = 0; k < points.length; k++) {
      canvas.drawCircle(points[k], principale ? 5 : 3.5, Paint()..color = Colors.white);
      canvas.drawCircle(
        points[k],
        principale ? 5 : 3.5,
        Paint()
          ..color = couleur
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.5,
      );
      if (principale) {
        final v = vals[k];
        final t = v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toStringAsFixed(1).replaceAll('.', ',');
        _texte(canvas, t, points[k].translate(0, -13), taille: 11, couleur: couleur, gras: true);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _PeintreCourbe ancien) => true;
}
