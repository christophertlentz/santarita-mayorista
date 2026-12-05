"""Acceso a SQL Server (RDS) mediante procedimientos almacenados."""

import re

import pymssql

from . import config

_NOMBRE_SP = re.compile(r"^usp_[A-Za-z0-9_]+$")

# La conexión se reutiliza entre invocaciones de la misma Lambda "caliente"
_conexion = None


def _conectar():
    global _conexion
    if _conexion is None:
        _conexion = pymssql.connect(
            **config.db(), login_timeout=5, timeout=15, charset="UTF-8"
        )
    return _conexion


def ejecutar_sp(nombre: str, parametros: dict) -> list[dict]:
    """Ejecuta dbo.<nombre> con parámetros nombrados y devuelve las filas como diccionarios.

    Los valores siempre van como parámetros (%s), nunca concatenados: así no hay inyección SQL.
    """
    global _conexion
    if not _NOMBRE_SP.match(nombre):
        raise ValueError(f"Nombre de procedimiento no válido: {nombre}")

    asignaciones = ", ".join(f"@{clave} = %s" for clave in parametros)
    sql = f"EXEC dbo.{nombre} {asignaciones}".strip()

    for intento in (1, 2):
        conexion = _conectar()
        try:
            with conexion.cursor(as_dict=True) as cursor:
                cursor.execute(sql, tuple(parametros.values()))
                filas = cursor.fetchall() if cursor.description else []
            conexion.commit()
            return filas
        except pymssql.OperationalError:
            # La conexión guardada pudo cerrarse (por ejemplo, si la BD se reinició): se reintenta una vez
            _conexion = None
            if intento == 2:
                raise
    return []
