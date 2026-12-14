"""Accès à MySQL : une connexion par requête HTTP, fermée automatiquement."""
from datetime import date, datetime, time, timedelta
from decimal import Decimal

import pymysql
from flask import g

from config import Config


def connexion():
    if "db" not in g:
        g.db = pymysql.connect(
            host=Config.DB_HOTE, port=Config.DB_PORT, user=Config.DB_UTILISATEUR,
            password=Config.DB_MOT_DE_PASSE, database=Config.DB_NOM, charset="utf8mb4",
            cursorclass=pymysql.cursors.DictCursor, autocommit=False,
        )
    return g.db


def fermer(_exc=None):
    db = g.pop("db", None)
    if db is not None:
        try:
            if _exc is None:
                db.commit()
            else:
                db.rollback()
        finally:
            db.close()


def _propre(v):
    """Rend les valeurs SQL sérialisables en JSON."""
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, datetime):
        return v.strftime("%Y-%m-%d %H:%M:%S")
    if isinstance(v, date):
        return v.isoformat()
    if isinstance(v, timedelta):  # colonnes TIME
        s = int(v.total_seconds())
        return f"{s // 3600:02d}:{(s % 3600) // 60:02d}"
    if isinstance(v, time):
        return v.strftime("%H:%M")
    return v


def _ligne(r):
    return {k: _propre(v) for k, v in r.items()} if r else r


def lister(sql, params=()):
    with connexion().cursor() as cur:
        cur.execute(sql, params)
        return [_ligne(r) for r in cur.fetchall()]


def un(sql, params=()):
    with connexion().cursor() as cur:
        cur.execute(sql, params)
        return _ligne(cur.fetchone())


def valeur(sql, params=()):
    r = un(sql, params)
    return list(r.values())[0] if r else None


def executer(sql, params=()):
    """INSERT / UPDATE / DELETE. Retourne l'id inséré (ou le nombre de lignes)."""
    with connexion().cursor() as cur:
        cur.execute(sql, params)
        return cur.lastrowid or cur.rowcount


def valider():
    connexion().commit()
