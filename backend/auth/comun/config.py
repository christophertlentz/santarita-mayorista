"""Configuración leída de variables de entorno.

Ninguna clave va en el código: en Lambda se configuran en
Configuración > Variables de entorno; en local, en el archivo .env (ignorado por git).
"""

import os


def _requerida(nombre: str) -> str:
    valor = os.environ.get(nombre)
    if not valor:
        raise RuntimeError(f"Falta la variable de entorno {nombre}")
    return valor


def db() -> dict:
    return {
        "server": _requerida("DB_HOST"),
        "port": int(os.environ.get("DB_PORT", "1433")),
        "user": _requerida("DB_USER"),
        "password": _requerida("DB_PASSWORD"),
        "database": os.environ.get("DB_NAME", "SantaRitaMayorista"),
    }


def jwt_secret() -> str:
    secreto = _requerida("JWT_SECRET")
    if len(secreto) < 32:
        raise RuntimeError("JWT_SECRET debe tener al menos 32 caracteres")
    return secreto


def jwt_minutos() -> int:
    return int(os.environ.get("JWT_MINUTOS", "480"))  # 8 horas: una jornada


def frontend_url() -> str:
    return os.environ.get("FRONTEND_URL", "http://localhost:4200").rstrip("/")


def cors_origin() -> str:
    return os.environ.get("CORS_ORIGIN", "http://localhost:4200")
